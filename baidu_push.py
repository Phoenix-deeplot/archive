#!/usr/bin/env python3
"""Push newly added indexable URLs from sitemap.xml to Baidu Search Resource API.

Reads BAIDU_PUSH_SITE (or SITE_URL, default https://books.zhitree.cn) and BAIDU_PUSH_TOKEN
(falling back to BAIDU_TOKEN / baidu_token) from process env, .env.local, and .env.
Supports sharded <sitemapindex> and tracks pushed URLs in .baidu-state.json.
"""
import argparse
import json
import os
import re
import sys
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET

ROOT = os.path.dirname(os.path.abspath(__file__))
STATE_FILE = os.path.join(ROOT, '.baidu-state.json')
BATCH_LIMIT = 500


def _read_env_file(path):
    """Parse KEY=VALUE lines from a .env file (handles UTF-8 BOM, quotes, export, and # comments)."""
    out = {}
    try:
        with open(path, encoding='utf-8-sig') as f:
            for line in f:
                line = line.strip()
                if not line or line.startswith('#') or '=' not in line:
                    continue
                k, v = line.split('=', 1)
                k, v = k.strip(), v.strip()
                if k.startswith('export '):
                    k = k[7:].strip()
                if len(v) >= 2 and v[0] in '"\'':
                    end = v.find(v[0], 1)
                    if end != -1 and (end == len(v) - 1 or v[end + 1:].lstrip().startswith('#')):
                        v = v[1:end]
                elif ' #' in v:
                    v = v.split(' #', 1)[0].strip()
                if re.match(r'^[A-Za-z_][A-Za-z0-9_]*$', k):
                    out[k] = v
    except OSError:
        return {}
    return out


def _load_env(environ=None, folder=None, env_file=None):
    """Return merged env dict: shell env > --env-file > .env.local > .env (non-empty shell values win)."""
    env = {k: v for k, v in (os.environ if environ is None else environ).items() if str(v).strip()}
    folders = [folder] if folder else [ROOT] + ([os.getcwd()] if os.getcwd() != ROOT else [])
    candidates = [env_file] if env_file else [os.path.join(d, name) for d in folders for name in ('.env.local', '.env')]
    for p in candidates:
        if p and os.path.isfile(p):
            for k, v in _read_env_file(p).items():
                if str(v).strip():
                    env.setdefault(k, v)
    return env


def _collect_local_sitemap(dist_dir):
    sm = os.path.join(dist_dir, 'sitemap.xml')
    if not os.path.isfile(sm):
        return []
    ns = {'s': 'http://www.sitemaps.org/schemas/sitemap/0.9'}
    root = ET.parse(sm).getroot()
    urls = []
    if root.tag.endswith('sitemapindex'):
        for node in root.findall('s:sitemap', ns):
            loc = node.find('s:loc', ns)
            if loc is None or not (loc.text or '').strip():
                continue
            fn = os.path.basename(urllib.parse.urlsplit(loc.text.strip()).path)
            sub_path = os.path.join(dist_dir, fn)
            if os.path.isfile(sub_path):
                sub = ET.parse(sub_path).getroot()
                for u in sub.findall('s:url', ns):
                    ul = u.find('s:loc', ns)
                    if ul is not None and (ul.text or '').strip():
                        urls.append(ul.text.strip())
    else:
        for u in root.findall('s:url', ns):
            ul = u.find('s:loc', ns)
            if ul is not None and (ul.text or '').strip():
                urls.append(ul.text.strip())
    return list(dict.fromkeys(urls))


class BaiduPushError(RuntimeError):
    """Error returned by the Baidu Search Resource push API (never includes the token)."""

    def __init__(self, status, payload):
        self.status = status
        self.payload = payload if isinstance(payload, dict) else {'message': str(payload)}
        msg = self.payload.get('message') or str(self.payload)
        super().__init__(f'Baidu push failed ({status}): {msg}')


def _build_endpoint(site, token):
    clean_site = str(site or '').strip().rstrip('/')
    return 'http://data.zz.baidu.com/urls?site=%s&token=%s' % (
        # Baidu rejects percent-encoded "://", so keep scheme delimiters unescaped.
        urllib.parse.quote(clean_site, safe=':/'),
        urllib.parse.quote(str(token or '').strip(), safe=''),
    )


def _post_batch(urls, site, token):
    endpoint = _build_endpoint(site, token)
    req = urllib.request.Request(
        endpoint,
        data=('\n'.join(urls) + '\n').encode('utf-8'),
        headers={'Content-Type': 'text/plain'},
        method='POST',
    )
    try:
        with urllib.request.urlopen(req, timeout=20) as resp:
            raw = resp.read().decode('utf-8', 'replace')
            return resp.status, json.loads(raw)
    except urllib.error.HTTPError as e:
        raw = e.read().decode('utf-8', 'replace')
        try:
            payload = json.loads(raw)
        except ValueError:
            payload = {'error': e.code, 'message': raw[:300] or e.reason}
        return e.code, payload


def _accepted_from_response(batch, res):
    bad = set(res.get('not_same_site') or []) | set(res.get('not_valid') or [])
    candidates = [u for u in batch if u not in bad]
    try:
        success = int(res.get('success') or 0)
    except (TypeError, ValueError):
        success = 0
    return candidates[:max(0, success)]


def _is_over_quota(status, payload):
    return status == 400 and 'over quota' in str((payload or {}).get('message') or '').lower()


def push_urls(urls, site, token, dry_run=False):
    if dry_run or not urls:
        return {'pushed': len(urls), 'dry_run': dry_run, 'remain': None, 'accepted': []}
    status, res = _post_batch(urls, site, token)
    if status == 200:
        accepted = _accepted_from_response(urls, res)
        return {
            'pushed': int(res.get('success') or len(accepted)),
            'remain': res.get('remain'),
            'accepted': accepted,
            'raw': res,
        }
    if not _is_over_quota(status, res):
        raise BaiduPushError(status, res)
    if len(urls) == 1:
        return {'pushed': 0, 'remain': 0, 'quota_exhausted': True, 'accepted': [], 'raw': res}

    # Probe remaining daily quota with 1 URL, then send up to remain URLs.
    st1, res1 = _post_batch(urls[:1], site, token)
    if _is_over_quota(st1, res1):
        return {'pushed': 0, 'remain': 0, 'quota_exhausted': True, 'accepted': [], 'raw': res1}
    if st1 != 200:
        raise BaiduPushError(st1, res1)
    accepted = _accepted_from_response(urls[:1], res1)
    remain = int(res1.get('remain') or 0)
    raw = res1
    if remain > 0:
        tail = urls[1:1 + remain]
        st2, res2 = _post_batch(tail, site, token)
        if st2 != 200:
            raise BaiduPushError(st2, res2)
        accepted.extend(_accepted_from_response(tail, res2))
        remain = res2.get('remain')
        raw = res2
    return {'pushed': len(accepted), 'remain': remain, 'quota_capped': True, 'accepted': accepted, 'raw': raw}


def main(argv=None, environ=None, env_folder=None):
    ap = argparse.ArgumentParser(description='Push new indexable URLs to Baidu Search Resource platform.')
    ap.add_argument('--dist', default=os.path.join(ROOT, 'dist'), help='Built dist/ directory')
    ap.add_argument('--env-file', default=None, help='Explicit .env file path')
    ap.add_argument('--all', action='store_true', help='Push all URLs regardless of .baidu-state.json')
    ap.add_argument('--dry-run', action='store_true', help='Print count without sending')
    ap.add_argument('--limit', type=int, default=BATCH_LIMIT, help='Max URLs per push')
    args = ap.parse_args(argv)

    env = _load_env(environ=environ, folder=env_folder, env_file=args.env_file)
    urls = _collect_local_sitemap(args.dist)
    try:
        prev = set(json.loads(open(STATE_FILE, 'r', encoding='utf-8').read())) if os.path.isfile(STATE_FILE) else set()
    except (OSError, ValueError):
        prev = set()

    todo = [u for u in urls if args.all or u not in prev][:max(1, args.limit)]
    site = str(env.get('BAIDU_PUSH_SITE') or env.get('SITE_URL') or 'https://books.zhitree.cn').strip()
    token = str(env.get('BAIDU_PUSH_TOKEN') or env.get('BAIDU_TOKEN') or env.get('baidu_token') or '').strip()
    if not todo:
        print('baidu_push: nothing new to send (%d total urls)' % len(urls))
        return 0
    if not args.dry_run and not token:
        print('baidu_push: BAIDU_PUSH_TOKEN not set; skipping (%d pending urls)' % len(todo))
        return 0
    try:
        out = push_urls(todo, site, token, dry_run=args.dry_run)
    except BaiduPushError as exc:
        print('baidu_push:', exc, file=sys.stderr)
        return 1
    summary = {k: v for k, v in out.items() if k != 'accepted'}
    print('baidu_push:', summary)
    done_urls = out.get('accepted') if isinstance(out.get('accepted'), list) else todo[:int(out.get('pushed') or 0)]
    if not args.dry_run and done_urls:
        prev.update(done_urls)
        with open(STATE_FILE, 'w', encoding='utf-8', newline='\n') as f:
            json.dump(sorted(prev), f, ensure_ascii=False, indent=2)
    return 0


if __name__ == '__main__':
    sys.exit(main())
