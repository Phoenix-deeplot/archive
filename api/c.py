"""Vercel Serverless SSR fallback for fresh /c/<id> short-link pages not yet baked into static dist/c/.

Static files built in dist/c/*.html serve directly from Edge when cleanUrls is true;
newly enriched items created after the last deploy transparently route here via vercel.json.
"""
import json
import os
import re
import sys
import urllib.error
import urllib.parse
import urllib.request
from http.server import BaseHTTPRequestHandler

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
import seo_directory  # noqa: E402


def _load_site_cfg():
    try:
        with open(os.path.join(ROOT, 'site.json'), 'r', encoding='utf-8-sig') as f:
            d = json.load(f)
        return d if isinstance(d, dict) else {}
    except (OSError, ValueError):
        return {}


def render_ssr_response(item_id, env=None, cfg=None, fetcher=None):
    env = env or {}
    cfg = cfg if cfg is not None else _load_site_cfg()
    sid = str(item_id or '').removesuffix('.html')
    brand = str(cfg.get('name') or '知树阅读').strip()
    base = str(env.get('SITE_URL') or 'https://books.zhitree.cn').strip().rstrip('/')
    if base and not re.match(r'^https?://', base):
        base = 'https://' + base
    dir_api = str(env.get('DIRECTORY_API_URL') or cfg.get('directory') or '').strip().rstrip('/')
    if not seo_directory.VALID_ID.fullmatch(sid) or not dir_api:
        return 404, b'<!doctype html><meta name="robots" content="noindex"><h1>Not found</h1>', 'no-store'

    endpoint = '%s/api/seo/item?id=%s' % (dir_api, urllib.parse.quote(sid))
    try:
        if fetcher is not None:
            data = fetcher(endpoint)
        else:
            req = urllib.request.Request(endpoint, headers={'User-Agent': 'ZhiTree-SSR/1.0', 'Accept': 'application/json'})
            with urllib.request.urlopen(req, timeout=8) as r:
                data = json.loads(r.read().decode('utf-8', 'replace'))
    except urllib.error.HTTPError as e:
        if e.code == 404:
            return 404, b'<!doctype html><meta name="robots" content="noindex"><h1>404 Not Found</h1>', 'public, s-maxage=300'
        return 502, b'<!doctype html><meta name="robots" content="noindex"><h1>Upstream unavailable</h1>', 'no-store'
    except Exception:
        return 502, b'<!doctype html><meta name="robots" content="noindex"><h1>Upstream unavailable</h1>', 'no-store'

    if not isinstance(data, dict) or data.get('id') != sid:
        return 404, b'<!doctype html><meta name="robots" content="noindex"><h1>404 Not Found</h1>', 'public, s-maxage=300'
    if (data.get('type') or 'article') == 'article' and not seo_directory._host(data.get('url')):
        return 502, b'<!doctype html><meta name="robots" content="noindex"><h1>Invalid source</h1>', 'no-store'

    shelf = data.get('shelf') if isinstance(data.get('shelf'), dict) else {}
    related = [
        (str(r.get('title') or ''), str(r.get('href') or ''))
        for r in (data.get('related') or []) if isinstance(r, dict) and r.get('href')
    ]
    media = data.get('media') if isinstance(data.get('media'), dict) else {}
    it = {
        'id': data['id'],
        'type': data.get('type') or 'article',
        'title': data.get('title') or sid,
        'summary': data.get('summary') or data.get('quote') or '',
        'url': data.get('url') or '',
        'lang': data.get('lang') or 'zh',
        'date': data.get('date') or '',
        'author': data.get('author') or '',
        'tags': data.get('tags') or [],
        'image': data.get('cover_webp') or '',
        'gallery_images': media.get('gallery_images') or data.get('gallery_images') or [],
        'audio': {'url': media.get('audio_url') or '', 'dur': media.get('dur') or 0} if media.get('audio_url') else None,
        'bvid': media.get('bvid') or '',
        'youtube_id': media.get('youtube_id') or '',
        'video': media.get('video_url') or '',
        'ch': data.get('ch'),
    }
    html = seo_directory.render_item_page(it, base, brand, shelf=shelf, related=related, enriched=data, directory_api=dir_api)
    return 200, html.encode('utf-8'), 'public, max-age=300, s-maxage=3600, stale-while-revalidate=86400'


class handler(BaseHTTPRequestHandler):
    def do_GET(self):
        parsed = urllib.parse.urlsplit(self.path)
        params = urllib.parse.parse_qs(parsed.query)
        sid = (params.get('id') or [''])[0]
        if parsed.path.startswith('/c/'):
            sid = parsed.path[3:]
        status, body, cache = render_ssr_response(sid, env=os.environ)
        self.send_response(status)
        self.send_header('Content-Type', 'text/html; charset=utf-8')
        self.send_header('Cache-Control', cache)
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *args):
        pass
