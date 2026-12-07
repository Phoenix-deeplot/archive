#!/usr/bin/env python3
"""Push newly added indexable URLs from sitemap.xml to Baidu Search Resource API.

Reads BAIDU_PUSH_SITE (default https://books.zhitree.cn) and BAIDU_PUSH_TOKEN from env.
Supports sharded <sitemapindex> and tracks pushed URLs in .baidu-state.json.
"""
import argparse
import json
import os
import sys
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET

ROOT = os.path.dirname(os.path.abspath(__file__))
STATE_FILE = os.path.join(ROOT, '.baidu-state.json')
BATCH_LIMIT = 500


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


def push_urls(urls, site, token, dry_run=False):
    if dry_run or not urls:
        return {'pushed': len(urls), 'dry_run': dry_run, 'remain': None}
    endpoint = 'http://data.zz.baidu.com/urls?site=%s&token=%s' % (
        urllib.parse.quote(site, safe=''),
        urllib.parse.quote(token, safe=''),
    )
    req = urllib.request.Request(
        endpoint,
        data=('\n'.join(urls) + '\n').encode('utf-8'),
        headers={'Content-Type': 'text/plain'},
        method='POST',
    )
    with urllib.request.urlopen(req, timeout=20) as resp:
        res = json.loads(resp.read().decode('utf-8', 'replace'))
    return {'pushed': int(res.get('success') or len(urls)), 'remain': res.get('remain'), 'raw': res}


def main(argv=None):
    ap = argparse.ArgumentParser(description='Push new indexable URLs to Baidu Search Resource platform.')
    ap.add_argument('--dist', default=os.path.join(ROOT, 'dist'), help='Built dist/ directory')
    ap.add_argument('--all', action='store_true', help='Push all URLs regardless of .baidu-state.json')
    ap.add_argument('--dry-run', action='store_true', help='Print count without sending')
    ap.add_argument('--limit', type=int, default=BATCH_LIMIT, help='Max URLs per push')
    args = ap.parse_args(argv)

    urls = _collect_local_sitemap(args.dist)
    try:
        prev = set(json.loads(open(STATE_FILE, 'r', encoding='utf-8').read())) if os.path.isfile(STATE_FILE) else set()
    except (OSError, ValueError):
        prev = set()

    todo = [u for u in urls if args.all or u not in prev][:max(1, args.limit)]
    site = str(os.environ.get('BAIDU_PUSH_SITE') or 'https://books.zhitree.cn').strip()
    token = str(os.environ.get('BAIDU_PUSH_TOKEN') or '').strip()
    if not todo:
        print('baidu_push: nothing new to send (%d total urls)' % len(urls))
        return 0
    if not args.dry_run and not token:
        print('baidu_push: BAIDU_PUSH_TOKEN not set; skipping (%d pending urls)' % len(todo))
        return 0
    out = push_urls(todo, site, token, dry_run=args.dry_run)
    print('baidu_push:', out)
    if not args.dry_run:
        prev.update(todo)
        with open(STATE_FILE, 'w', encoding='utf-8', newline='\n') as f:
            json.dump(sorted(prev), f, ensure_ascii=False, indent=2)
    return 0


if __name__ == '__main__':
    sys.exit(main())
