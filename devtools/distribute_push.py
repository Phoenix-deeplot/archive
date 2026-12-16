"""Push new /c/{id} URLs from sitemap-articles.xml to IndexNow (Bing/Yandex) and Baidu."""
import argparse
import json
import os
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path


def load_urls(sitemap_path):
    root = ET.parse(sitemap_path).getroot()
    return [n.text.strip() for n in root.findall('{*}url/{*}loc') if n.text and n.text.strip()]


def push_indexnow(host, key, urls, key_location='', endpoint='https://api.indexnow.org/indexnow', opener=None):
    payload = {
        'host': host,
        'key': key,
        'keyLocation': key_location or f'https://{host}/{key}.txt',
        'urlList': urls[:10000],
    }
    req = urllib.request.Request(
        endpoint,
        data=json.dumps(payload).encode('utf-8'),
        headers={'Content-Type': 'application/json; charset=utf-8'},
        method='POST',
    )
    open_fn = opener or urllib.request.urlopen
    with open_fn(req, timeout=20) as r:
        return {'status': getattr(r, 'status', 200), 'pushed': len(payload['urlList'])}


def push_baidu(site, token, urls, opener=None):
    endpoint = f'http://data.zz.baidu.com/urls?site={site}&token={token}'
    body = '\n'.join(urls[:2000]).encode('utf-8')
    req = urllib.request.Request(endpoint, data=body, headers={'Content-Type': 'text/plain'}, method='POST')
    open_fn = opener or urllib.request.urlopen
    with open_fn(req, timeout=20) as r:
        return json.loads(r.read().decode('utf-8', 'replace'))


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('--sitemap', type=Path, default=Path('dist/sitemap-articles.xml'))
    ap.add_argument('--host', default='books.zhitree.cn')
    ap.add_argument('--limit', type=int, default=100)
    ap.add_argument('--dry-run', action='store_true')
    args = ap.parse_args()

    urls = load_urls(args.sitemap)[:args.limit]
    if args.dry_run:
        print(json.dumps({'dry_run': True, 'count': len(urls), 'sample': urls[:5]}, ensure_ascii=False))
        return 0
    in_key = os.environ.get('INDEXNOW_KEY', '').strip()
    bd_tok = os.environ.get('BAIDU_PUSH_TOKEN', '').strip()
    if not in_key and not bd_tok:
        print('No INDEXNOW_KEY or BAIDU_PUSH_TOKEN configured; skipping push.')
        return 0
    if in_key and urls:
        print('indexnow:', push_indexnow(args.host, in_key, urls))
    if bd_tok and urls:
        print('baidu:', push_baidu(f'https://{args.host}', bd_tok, urls))
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
