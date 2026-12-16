#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Static & SSR pages for the public directory: clean canonical /c/<id> short URLs.

Key features:
- Supports article, video, audio (podcast), music, gallery, and book items.
- Uses enriched editorial data (intro, takeaways, faq, cluster_items, R2 WebP cover)
  from shelf-directory /api/seo/item when available, with clean local fallback.
- Enforces strict quality gating: thin stubs & hot-list bullets still get working /c/<id>
  short-link pages for sharing, but receive `noindex, follow` and stay out of sitemaps.
- Deep-links back to /<section>/?item=<id> so readers/listeners jump straight into content.
"""
import gzip
import hashlib
import json
import os
import re
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path
from html import escape as esc

VALID_ID = re.compile(r'[a-zA-Z0-9_-]{4,32}')
DEFAULT_DIRECTORY = 'https://adminbook.zhitree.cn'

UA = 'ZhiTreeBooks-SEO/2.0 (+https://books.zhitree.cn/)'
TYPES = {
    'article': ('文章', 'Article', 'picks/articles'),
    'video': ('视频', 'Video', 'watch'),
    'audio': ('播客音频', 'Audio', 'listen'),
    'music': ('音乐', 'Music', 'listen'),
    'gallery': ('图集', 'Gallery', 'watch/gallery'),
    'book': ('书籍', 'Book', 'picks/books'),
}
SECTION_TITLE = {
    'picks/articles': '精选文章',
    'watch': '看什么',
    'watch/gallery': '图集',
    'listen': '听什么',
    'picks/books': '精选读物',
}
MAX_CHAPTERS = 300
SKIP = re.compile(r'promo code|coupon code|% off|\bdiscount code\b|coupon', re.I)
STUB = re.compile(r'^第\s*\d+\s*名')
HEAT_ONLY = re.compile(r'^(?:[\d.,]+\s*[万亿kKwW]?\s*热度|热度\s*[\d.,]+)(?:\s*[·•|]\s*[^\n]{1,20})*$')
CSS = (
    'body{margin:0;background:#FBFAF7;color:#1F262C;font:16px/1.75 Georgia,"Noto Serif SC",sans-serif}'
    'main{max-width:48rem;margin:0 auto;padding:2rem 1.2rem 4rem}'
    'a{color:#1F6F5C;text-decoration:none}a:hover{text-decoration:underline}'
    '.meta,.tags,.foot{color:#5A6670;font-size:14px}.meta a{color:inherit}'
    'h1{font-size:1.68rem;line-height:1.35;margin:.25rem 0 .6rem}'
    'h2{font-size:1.12rem;margin:1.8rem 0 .5rem}'
    '.hero-img{margin:1rem 0;border-radius:12px;overflow:hidden;border:1px solid #E5E0D6;background:#F2EFE8}'
    '.hero-img img{display:block;width:100%;max-height:360px;object-fit:cover}'
    '.card-box{margin:1.1rem 0;padding:1rem 1.15rem;border:1px solid #E5E0D6;border-radius:12px;background:#FFFDF9}'
    '.card-box h2{margin:0 0 .5rem;font-size:1.02rem;color:#1F6F5C}'
    '.takeaways{margin:.3rem 0 0;padding-left:1.25rem}'
    '.takeaways li{margin:.3rem 0}'
    'blockquote.quote{margin:1rem 0;padding:.75rem 1rem;border-left:3px solid #1F6F5C;background:#F4F1EA;color:#2E3940;border-radius:0 8px 8px 0}'
    '.faq dt{font-weight:700;margin-top:.7rem}.faq dd{margin:.2rem 0 0 0;color:#45525B}'
    '.gal{display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:10px;margin:1rem 0}'
    '.gal img{display:block;width:100%;height:130px;object-fit:cover;border-radius:8px;border:1px solid #E5E0D6;cursor:zoom-in}'
    '.media-box audio{width:100%;margin:.4rem 0}.md-video-frame{width:100%;aspect-ratio:16/9;border:0;border-radius:10px;background:#000}'
    '#md-lightbox{position:fixed;inset:0;z-index:99;background:rgba(0,0,0,.88);display:flex;align-items:center;justify-content:center;padding:1rem}'
    '#md-lightbox[hidden]{display:none}#md-lightbox img{max-width:92vw;max-height:84vh;border-radius:8px;object-fit:contain}'
    '#md-lightbox button{position:fixed;background:rgba(255,255,255,.15);color:#fff;border:0;border-radius:999px;width:40px;height:40px;font-size:24px;cursor:pointer}'
    '#md-lightbox .lb-close{top:16px;right:16px}#md-lightbox .lb-prev{left:14px;top:50%}#md-lightbox .lb-next{right:14px;top:50%}'
    '#md-lightbox .lb-info{position:fixed;bottom:16px;color:#fff;font-size:14px;background:rgba(0,0,0,.5);padding:2px 12px;border-radius:999px}'
    '.md-comments{list-style:none;padding:0;margin:.75rem 0}.md-comments li{padding:.55rem 0;border-bottom:1px solid #ECE7DD}.md-comments li p{margin:.2rem 0 0}'
    '.md-quick-chips{display:flex;flex-wrap:wrap;gap:6px;margin:.45rem 0 .65rem}'
    '.md-chip{background:#F4F1EA;color:#1F262C;border:1px solid #DDD8CE;border-radius:999px;padding:3px 10px;font-size:13px;cursor:pointer}'
    '.md-chip:hover{border-color:#1F6F5C;color:#1F6F5C}'
    '.md-comment-form{display:flex;flex-wrap:wrap;gap:8px;margin-top:.5rem}.md-comment-form input{flex:1 1 180px;min-width:0;padding:6px 10px;border:1px solid #DDD8CE;border-radius:8px;font:inherit}'
    '.md-comment-form button,.md-play-video{background:#1F6F5C;color:#fff;border:0;border-radius:999px;padding:6px 14px;cursor:pointer;font:inherit}'
    '.tags span{display:inline-block;border:1px solid #DDD8CE;border-radius:999px;padding:0 .65em;margin:.2em .35em .2em 0}'
    'ol.chapters{padding-left:1.4em;columns:2;column-gap:2rem}'
    '@media (max-width:560px){ol.chapters{columns:1}}'
    '.open{display:inline-block;margin-top:1.4rem;background:#1F6F5C;color:#fff;border-radius:999px;padding:.5em 1.25em;font-weight:600}'
    '.open:hover{text-decoration:none;opacity:.92}'
    '.hub li{margin:.35em 0}'
)


def _get(url, timeout=20):
    req = urllib.request.Request(url, headers={'User-Agent': UA, 'Accept': 'application/json', 'Accept-Encoding': 'gzip'})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        raw = r.read()
        if r.headers.get('Content-Encoding') == 'gzip':
            raw = gzip.decompress(raw)
        return raw.decode('utf-8', 'replace')


def load(directory):
    if not re.match(r'^https?://', str(directory or '')):
        return None
    d = json.loads(_get(str(directory).rstrip('/') + '/directory.json'))
    return d if isinstance(d, dict) and isinstance(d.get('items'), list) else None


def load_enrichments(directory):
    """Best-effort fetch of AI/Neon structured enrichments from shelf-directory."""
    if not re.match(r'^https?://', str(directory or '')):
        return {}
    try:
        raw = _get(str(directory).rstrip('/') + '/api/seo/item?mode=export&limit=1500', timeout=15)
        data = json.loads(raw)
        items = data.get('items') if isinstance(data, dict) else None
        if not isinstance(items, list):
            return {}
        return {str(x.get('id')): x for x in items if isinstance(x, dict) and x.get('id')}
    except Exception:
        return {}


def _clean(s, limit):
    s = re.sub(r'\s+', ' ', str(s or '')).strip()
    return s[:limit]


def _weighted_len(text):
    s = _clean(text, 2000)
    cjk = sum(1 for ch in s if '\u4e00' <= ch <= '\u9fff')
    return cjk * 2 + (len(s) - cjk)


def _sid(it):
    return re.sub(r'[^a-zA-Z0-9_-]', '', str(it.get('id') or ''))[:32]


def _pid(shelf):
    return 'p-' + re.sub(r'[^a-zA-Z0-9_-]', '', str((shelf or {}).get('id') or ''))[:28]


def _item_url(base, sid):
    return ('%s/c/%s' % (base, sid)) if base else ('/c/%s' % sid)


def _program_url(base, shelf):
    return ('%s/c/%s' % (base, _pid(shelf))) if base else ('/c/%s' % _pid(shelf))


def _host(url):
    try:
        parsed = urllib.parse.urlsplit(str(url))
        return (parsed.hostname or '').removeprefix('www.') if parsed.scheme in ('http', 'https') else ''
    except Exception:
        return ''


def _prose(text, limit):
    """Keep whole sentences when the source or our own length budget cuts off."""
    value = re.sub(r'\s+', ' ', str(text or '')).strip()
    if len(value) > limit or value.endswith(('…', '...', '…]', '[…]')):
        value = value.rstrip('….[] ')[:limit]
        ends = list(re.finditer(r'[。！？!?]|\.(?=\s|$)', value))
        value = value[:ends[-1].end()] if ends else ''
    return value


def _is_indexable(it, enriched=None, shelf=None):
    if it.get('type') == 'article':
        if not _host(it.get('url')):
            return False
        if not (_prose((enriched or {}).get('intro'), 360) or _prose(it.get('summary'), 900)):
            return False
    if isinstance(enriched, dict) and 'is_indexable' in enriched:
        return bool(enriched['is_indexable'])
    kind = str(it.get('type') or 'article').lower()
    if kind not in TYPES:
        return False
    title = _clean(it.get('title'), 200)
    if len(title) < 4 or SKIP.search(title):
        return False
    summary = _prose(it.get('summary'), 900) if kind == 'article' else _clean(it.get('summary'), 1200)
    if STUB.match(summary) or HEAT_ONLY.match(summary):
        summary = ''
    shelf_id = str(it.get('shelf') or '')
    shelf_desc = _clean((shelf or {}).get('description'), 400)
    ch = it.get('ch') if isinstance(it.get('ch'), dict) else None
    has_chapters = bool(ch and isinstance(ch.get('n'), list) and ch['n'])
    if kind == 'book' and (has_chapters or _weighted_len(summary) >= 60):
        return True
    if shelf_id.startswith('hot-') and _weighted_len(summary) < 90:
        return False
    if kind == 'music' and not it.get('is_collection') and _weighted_len(summary) < 80:
        return False
    if kind == 'gallery' and (it.get('gallery_images') or it.get('image')) and _weighted_len(summary) >= 30:
        return True
    if kind == 'audio' and (_weighted_len(summary) >= 55 or _weighted_len(shelf_desc) >= 60):
        return True
    if kind == 'video' and (_weighted_len(summary) >= 50 or (it.get('image') and len(title) >= 10)):
        return True
    return _weighted_len(summary) >= 75


def _ld(it, url, base, brand, desc, cover, shelf, enriched):
    kind = str(it.get('type') or 'article').lower()
    title = _clean(it.get('seo_title') or it.get('title'), 200)
    date = str(it.get('date') or '')
    ld = {
        '@context': 'https://schema.org',
        '@type': 'Article',
        'headline': title,
        'description': desc,
        'url': url,
        'inLanguage': 'en' if it.get('lang') == 'en' else 'zh-CN',
        'publisher': {'@type': 'Organization', 'name': brand, 'url': (base or '') + '/'},
    }
    if it.get('url'):
        ld['isBasedOn'] = it['url']
    if date:
        ld['datePublished'] = date
    if cover:
        ld['image'] = cover
    if kind == 'book':
        ld['@type'] = 'Book'
        if it.get('author'):
            ld['author'] = {'@type': 'Person', 'name': _clean(it.get('author'), 80)}
        ld['bookFormat'] = 'https://schema.org/EBook'
    elif kind == 'video':
        ld['@type'] = 'VideoObject'
        ld['name'] = title
        if cover:
            ld['thumbnailUrl'] = cover
        if date:
            ld['uploadDate'] = date
    elif kind == 'audio':
        ld['@type'] = 'PodcastEpisode' if shelf and shelf.get('name') else 'AudioObject'
        ld['name'] = title
        a = (enriched or {}).get('media') or it.get('audio') or {}
        a_url = a.get('audio_url') or a.get('url') or ''
        if a_url:
            ld['associatedMedia'] = {'@type': 'MediaObject', 'contentUrl': a_url}
        if shelf and shelf.get('name'):
            ld['partOfSeries'] = {'@type': 'PodcastSeries', 'name': _clean(shelf['name'], 120), 'url': _program_url(base, shelf)}
        if date:
            ld['datePublished'] = date
    elif kind == 'music':
        ld['@type'] = 'MusicPlaylist' if it.get('is_collection') else 'MusicRecording'
        ld['name'] = title
    elif kind == 'gallery':
        ld['@type'] = 'ImageGallery'
        ld['name'] = title
    return ld


def render_item_page(it, base, brand, shelf=None, related=(), enriched=None, directory_api=DEFAULT_DIRECTORY):
    """Render one canonical /c/<id> page (used by both static build and Vercel SSR)."""
    en = enriched if isinstance(enriched, dict) else {}
    sid = _sid(it)
    kind = str(en.get('type') or it.get('type') or 'article').lower()
    zh, _, rel = TYPES.get(kind, ('内容', 'Item', 'discover'))
    raw_title = _clean(it.get('title'), 120) or sid
    page_title = _clean(en.get('seo_title'), 120) or raw_title
    summary = _prose(it.get('summary'), 900) if kind == 'article' else _clean(it.get('summary'), 900)
    if STUB.match(summary) or HEAT_ONLY.match(summary):
        summary = ''
    intro = _prose(en.get('intro'), 400)
    if summary == raw_title:
        summary = ''
    if intro == raw_title:
        intro = ''
    takeaways = []
    for text in en.get('takeaways') or []:
        point = _prose(text, 120)
        if point and point not in intro and point not in takeaways and len(takeaways) < 5:
            takeaways.append(point)
    faq = [f for f in (en.get('faq') or []) if isinstance(f, dict) and f.get('q') and f.get('a')][:3]
    quote = _prose(en.get('quote'), 110)
    if quote in (intro or summary) or quote in takeaways or (len(quote) == 110 and quote[-1] not in '。！？.!?'):
        quote = ''
    entities = [e for e in (en.get('entities') or []) if isinstance(e, str) and e.strip()][:8]
    cluster_items = [c for c in (en.get('cluster_items') or []) if isinstance(c, dict) and c.get('href')][:5]

    date = str(en.get('date') or it.get('date') or '')
    url = _item_url(base, sid)
    where = _clean((shelf or {}).get('name') or (en.get('shelf') or {}).get('name'), 80)
    cover = str(en.get('cover_webp') or it.get('cover_webp') or it.get('image') or '').strip()
    indexable = _is_indexable(it, enriched=en if en else None, shelf=shelf)
    robots = 'index, follow, max-image-preview:large' if indexable else 'noindex, follow'

    desc = _clean(intro or summary, 155)
    if not desc:
        desc = '《%s》是%s%s%s，在%s查看导读、关联内容与原始出处。' % (
            raw_title, ('「%s」的' % where) if where else '', zh, ('，作者 %s' % _clean(it.get('author'), 40)) if it.get('author') else '', brand)

    head = [
        '<meta charset="utf-8">',
        '<meta name="viewport" content="width=device-width, initial-scale=1">',
        '<title>%s · %s · %s</title>' % (esc(page_title, quote=False), zh, esc(brand, quote=False)),
        '<meta name="description" content="%s">' % esc(desc),
        '<meta name="robots" content="%s">' % robots,
        '<meta property="og:type" content="article">',
        '<meta property="og:title" content="%s">' % esc(page_title),
        '<meta property="og:description" content="%s">' % esc(desc),
    ]
    if base:
        head += [
            '<link rel="canonical" href="%s">' % esc(url),
            '<meta property="og:url" content="%s">' % esc(url),
            '<meta property="og:site_name" content="%s">' % esc(brand, quote=False),
        ]
    if cover:
        head.append('<meta property="og:image" content="%s">' % esc(cover))
    head.append('<script type="application/ld+json">%s</script>' % json.dumps(
        _ld(it, url, base, brand, desc, cover, shelf, en), ensure_ascii=False).replace('</', '<\\/'))
    if faq:
        faq_ld = {
            '@context': 'https://schema.org',
            '@type': 'FAQPage',
            'mainEntity': [{'@type': 'Question', 'name': f['q'], 'acceptedAnswer': {'@type': 'Answer', 'text': f['a']}} for f in faq],
        }
        head.append('<script type="application/ld+json">%s</script>' % json.dumps(faq_ld, ensure_ascii=False).replace('</', '<\\/'))
    if base and rel:
        sec_title = SECTION_TITLE.get(rel, zh)
        crumbs = {'@context': 'https://schema.org', '@type': 'BreadcrumbList', 'itemListElement': [
            {'@type': 'ListItem', 'position': 1, 'name': brand, 'item': base + '/'},
            {'@type': 'ListItem', 'position': 2, 'name': sec_title, 'item': base + '/' + rel + '/'},
            {'@type': 'ListItem', 'position': 3, 'name': page_title, 'item': url}]}
        head.append('<script type="application/ld+json">%s</script>' % json.dumps(crumbs, ensure_ascii=False).replace('</', '<\\/'))
    head.append('<style>%s</style>' % CSS)
    head.append('<script defer src="/media-direct.js"></script>')
    if kind == 'article':
        head.append('<style>#reader{font-size:1.1rem;line-height:1.9;overflow-wrap:anywhere}#reader img{max-width:100%;height:auto}#reader pre{overflow:auto}#reader button{font:inherit;color:inherit;background:none;border:1px solid;border-radius:1em;padding:0 1em;cursor:pointer}</style>')
        head.append('<script defer src="/article-reader.js"></script>')

    byline = ['<span>%s</span>' % zh]
    author = _clean(en.get('author') or it.get('author'), 80)
    if author:
        byline.append('<span>%s</span>' % esc(author))
    if date:
        byline.append('<time>%s</time>' % esc(date))
    h = _host(it.get('url'))
    if h:
        byline.append('<a href="%s" rel="nofollow noopener" target="_blank">原文出处：%s</a>' % (esc(it['url']), esc(h)))

    sec_name = SECTION_TITLE.get(rel, zh)
    body = [
        '<main>',
        '<p class="meta"><a href="/">%s</a> / <a href="/%s/">%s</a> / %s</p>' % (esc(brand, quote=False), rel, esc(sec_name, quote=False), zh),
        '<h1>%s</h1>' % esc(page_title, quote=False),
        '<p class="meta">%s</p>' % ' · '.join(byline),
    ]
    if cover and kind != 'gallery':
        body.append('<figure class="hero-img"><img src="%s" alt="%s" loading="eager" referrerpolicy="no-referrer"></figure>' % (esc(cover), esc(page_title)))

    gal_imgs = ((en.get('media') or {}).get('gallery_images') or it.get('gallery_images') or [])[:24]
    if kind == 'gallery' and gal_imgs:
        body.append('<p class="meta">共 %d 张图片 · 点击任意图片打开大图与左右切换</p>' % len(gal_imgs))
        body.append('<div class="gal">%s</div>' % ''.join(
            '<img src="%s" alt="%s · 配图 %d" loading="lazy" referrerpolicy="no-referrer">' % (esc(u), esc(page_title), idx + 1)
            for idx, u in enumerate(gal_imgs) if u
        ))

    media_info = en.get('media') if isinstance(en.get('media'), dict) else {}
    audio_url = str(media_info.get('audio_url') or (it.get('audio') or {}).get('url') if isinstance(it.get('audio'), dict) else media_info.get('audio_url') or '').strip()
    if kind in ('audio', 'music') and audio_url:
        body.append('<section class="card-box media-box"><h2>站内收听</h2>'
                    '<audio id="md-audio" controls preload="metadata" src="%s"></audio>'
                    '<p id="md-audio-status" class="meta"></p></section>' % esc(audio_url))

    bvid = str(media_info.get('bvid') or it.get('bvid') or '').strip()
    yt_id = str(media_info.get('youtube_id') or it.get('youtube_id') or '').strip()
    video_url = str(media_info.get('video_url') or it.get('video') or '').strip()
    if kind == 'video' and (bvid or yt_id or video_url):
        body.append('<section id="md-video" class="card-box media-box" data-bvid="%s" data-yt="%s" data-video="%s">'
                    '<h2>站内播放</h2><div class="md-video-slot"></div>'
                    '<p><button type="button" class="md-play-video">站内播放视频 ▶</button></p></section>'
                    % (esc(bvid), esc(yt_id), esc(video_url)))

    if intro:
        body.append('<section class="card-box"><h2>编辑导读</h2><p>%s</p>' % esc(intro, quote=False))
        if takeaways:
            body.append('<ul class="takeaways">%s</ul>' % ''.join('<li>%s</li>' % esc(x, quote=False) for x in takeaways))
        body.append('</section>')
    elif summary:
        body.append('<p class="card-box">%s</p>' % esc(summary, quote=False))
    elif kind != 'article':
        body.append('<p class="meta">《%s》%s%s，可在%s「%s」打开。</p>' % (
            esc(raw_title, quote=False), ('来自「%s」的' % esc(where)) if where else '是', zh, esc(brand, quote=False), esc(sec_name, quote=False)))

    if quote and (intro or len(quote) >= 24) and quote != intro:
        src_attr = (' cite="%s"' % esc(it['url'])) if it.get('url') else ''
        body.append('<blockquote class="quote"%s>“%s”</blockquote>' % (src_attr, esc(quote, quote=False)))

    if faq:
        body.append('<section class="card-box"><h2>核心问答</h2><dl class="faq">%s</dl></section>' % ''.join(
            '<dt>%s</dt><dd>%s</dd>' % (esc(f['q'], quote=False), esc(f['a'], quote=False)) for f in faq))

    if kind == 'article' and h:
        body.append('<article id="reader" data-item-id="%s" data-source="%s" data-api="%s">'
                    '<p class="meta" role="status"></p><div id="article-content"></div>'
                    '<button type="button" hidden>重试</button> '
                    '<a class="open" href="%s" rel="noopener nofollow" target="_blank">阅读原文 ↗</a></article>'
                    % (esc(sid), esc(it['url']), esc(directory_api.rstrip('/')), esc(it['url'])))
    if where and shelf and shelf.get('id'):
        body.append('<p class="meta">所属节目/订阅源：<a href="%s">%s</a></p>' % (esc(_program_url(base, shelf)), esc(where)))
    about = _clean((shelf or {}).get('description') or (en.get('shelf') or {}).get('description'), 500)
    if about and (intro or summary or kind in ('audio', 'video')):
        body.append('<h2>关于「%s」</h2><p>%s</p>' % (esc(where or zh, quote=False), esc(about, quote=False)))

    if cluster_items:
        body.append('<h2>同话题跨源对照</h2><ul>%s</ul>' % ''.join(
            '<li><a href="%s">%s</a>%s</li>' % (
                esc(c['href']), esc(c.get('title') or '', quote=False),
                (' <span class="meta">· %s</span>' % esc(c['source'], quote=False)) if c.get('source') else '')
            for c in cluster_items))

    series_items = en.get('series') if isinstance(en.get('series'), list) else []
    if series_items:
        body.append('<h2>所属合集 · 更多内容</h2><ul class="series-list">%s</ul>' % ''.join(
            '<li><a href="%s">%s</a>%s</li>' % (
                esc(s.get('href') or ('/c/' + str(s.get('id') or ''))),
                esc(s.get('title') or '', quote=False),
                (' <span class="meta">· %s</span>' % esc(s['date'], quote=False)) if s.get('date') else '')
            for s in series_items[:8] if s.get('title')))

    if related:
        body.append('<h2>同系列推荐</h2><ul>%s</ul>' % ''.join(
            '<li><a href="%s">%s</a></li>' % (esc(u), esc(t, quote=False)) for t, u in related))

    interact = en.get('interact') if isinstance(en.get('interact'), dict) else {}
    comments = interact.get('comments') if isinstance(interact.get('comments'), list) else []
    comment_html = ''.join(
        '<li><strong>%s</strong>%s<p>%s</p></li>' % (
            esc(c.get('author') or '知树读者', quote=False),
            (' <span class="meta">· %s</span>' % esc(c['created_at'], quote=False)) if c.get('created_at') else '',
            esc(c.get('text') or '', quote=False),
        ) for c in comments[:20] if c.get('text')
    ) or '<p class="meta">还没有微评，点一下标签或写一句话开头吧。</p>'
    body.append(
        '<section id="md-interact" class="card-box" data-item-id="%s" data-api="%s">'
        '<h2>微评</h2>'
        '<div class="md-quick-chips">'
        '<button type="button" class="md-chip" data-text="💡 有启发，视角很独到">💡 有启发</button>'
        '<button type="button" class="md-chip" data-text="🔥 干货满满，已收藏">🔥 值得收藏</button>'
        '<button type="button" class="md-chip" data-text="📌 留个标记，回头细看">📌 留个标记</button>'
        '<button type="button" class="md-chip" data-text="🤔 有个地方想继续讨论">🤔 有疑问</button>'
        '</div>'
        '<form class="md-comment-form">'
        '<input type="text" name="text" maxlength="200" required placeholder="留下一句你的想法，或点击上方标签一键表达（200字内）">'
        '<button type="submit">发送微评</button>'
        '</form><p class="meta md-interact-msg" role="status"></p>'
        '<ul class="md-comments">%s</ul></section>'
        % (esc(sid), esc(directory_api.rstrip('/')), comment_html)
    )

    all_tags = []
    for t in list(it.get('tags') or []) + entities:
        ts = _clean(t, 30)
        if ts and ts not in all_tags:
            all_tags.append(ts)
    if all_tags:
        body.append('<p class="tags">%s</p>' % ''.join('<span>%s</span>' % esc(t) for t in all_tags[:12]))

    ch = it.get('ch') if isinstance(it.get('ch'), dict) else None
    if ch and isinstance(ch.get('n'), list) and ch['n']:
        names = ch['n'][:MAX_CHAPTERS]
        titles = ch.get('t') if isinstance(ch.get('t'), list) and len(ch.get('t')) == len(ch['n']) else []
        body.append('<h2>目录（%d 章）</h2><ol class="chapters">%s</ol>' % (len(ch['n']), ''.join(
            '<li>%s</li>' % esc((titles[i] if titles else '') or names[i], quote=False) for i in range(len(names)))))

    if rel and kind != 'article':
        deep_href = '/%s/?item=%s' % (rel, urllib.parse.quote(sid))
        btn_lbl = '在知树阅读立即播放' if kind in ('audio', 'music', 'video') else '在知树阅读打开全文'
        body.append('<p><a class="open" href="%s">%s</a></p>' % (esc(deep_href), btn_lbl))

    body.append('<p class="foot"><a href="/c/">全部条目</a> · <a href="/llms.txt">LLMs 索引</a> · <a href="/">%s</a></p>' % esc(brand, quote=False))
    body.append('</main>')
    return '<!DOCTYPE html>\n<html lang="%s">\n<head>\n%s\n</head>\n<body>\n%s\n</body>\n</html>\n' % (
        'en' if it.get('lang') == 'en' else 'zh-CN', '\n'.join(head), '\n'.join(body))


def _hub(rows, base, brand):
    title = '全部精选条目 · %s' % brand
    desc = '知树阅读收录并已生成结构化导读的 %d 条高质量内容索引，涵盖精选文章、播客节目、视频更新、音乐专题、视觉图集与读书笔记，支持查看摘要与原出处。' % len(rows)
    url = base + '/c/' if base else '/c/'
    head = [
        '<meta charset="utf-8">',
        '<meta name="viewport" content="width=device-width, initial-scale=1">',
        '<title>%s</title>' % esc(title, quote=False),
        '<meta name="description" content="%s">' % esc(desc),
        '<meta name="robots" content="index, follow">',
    ]
    if base:
        head += ['<link rel="canonical" href="%s">' % esc(url), '<meta property="og:title" content="%s">' % esc(title)]
    listing = [{'@type': 'ListItem', 'position': n, 'url': r['url'], 'name': r['title']} for n, r in enumerate(rows[:1000], 1)]
    head.append('<script type="application/ld+json">%s</script>' % json.dumps(
        {'@context': 'https://schema.org', '@type': 'CollectionPage', 'name': title, 'url': url, 'description': desc,
         'isPartOf': {'@type': 'WebSite', 'name': brand, 'url': base + '/'},
         'mainEntity': {'@type': 'ItemList', 'itemListElement': listing}}, ensure_ascii=False).replace('</', '<\\/'))
    head.append('<style>%s</style>' % CSS)
    body = ['<main class="hub">', '<p class="meta"><a href="/">%s</a></p>' % esc(brand, quote=False), '<h1>全部精选条目</h1>', '<p>%s</p>' % esc(desc, quote=False)]
    seen_rel = set()
    for _, _, rel in TYPES.values():
        if rel in seen_rel:
            continue
        seen_rel.add(rel)
        group = [r for r in rows if r['rel'] == rel]
        if not group:
            continue
        body.append('<h2>%s（%d）</h2><ul>' % (SECTION_TITLE.get(rel, rel), len(group)))
        for r in group:
            body.append('<li><a href="%s">%s</a>%s</li>' % (esc(r['url']), esc(r['title'], quote=False), ' <span class="meta">%s</span>' % esc(r['date']) if r['date'] else ''))
        body.append('</ul>')
    body.append('</main>')
    return '<!DOCTYPE html>\n<html lang="zh-CN">\n<head>\n%s\n</head>\n<body>\n%s\n</body>\n</html>\n' % ('\n'.join(head), '\n'.join(body))


def _program_page(shelf, its, base, brand):
    name = _clean(shelf.get('name'), 120) or _pid(shelf)
    first_kind = its[0].get('type') if its else 'article'
    zh, _, rel = TYPES.get(first_kind, ('内容', 'Item', 'listen'))
    url = _program_url(base, shelf)
    about = _clean(shelf.get('description'), 600)
    desc = _clean(about, 150) or '「%s」的 %d 期%s合集，支持查看单期导读、摘要与播放入口。' % (name, len(its), zh)
    title = '%s · %s · %s' % (name, zh, brand)
    head = [
        '<meta charset="utf-8">',
        '<meta name="viewport" content="width=device-width, initial-scale=1">',
        '<title>%s</title>' % esc(title, quote=False),
        '<meta name="description" content="%s">' % esc(desc),
        '<meta name="robots" content="index, follow, max-image-preview:large">',
        '<meta property="og:title" content="%s">' % esc(title),
    ]
    if base:
        head += ['<link rel="canonical" href="%s">' % esc(url), '<meta property="og:url" content="%s">' % esc(url),
                 '<meta property="og:site_name" content="%s">' % esc(brand, quote=False)]
    ld = {'@context': 'https://schema.org', '@type': 'CollectionPage', 'name': name, 'description': desc, 'url': url,
          'inLanguage': 'zh-CN', 'isPartOf': {'@type': 'WebSite', 'name': brand, 'url': base + '/'},
          'mainEntity': {'@type': 'ItemList', 'numberOfItems': len(its), 'itemListElement': [
              {'@type': 'ListItem', 'position': n, 'url': x['url'], 'name': x['title']} for n, x in enumerate(its[:100], 1)]}}
    head.append('<script type="application/ld+json">%s</script>' % json.dumps(ld, ensure_ascii=False).replace('</', '<\\/'))
    if base:
        crumbs = {'@context': 'https://schema.org', '@type': 'BreadcrumbList', 'itemListElement': [
            {'@type': 'ListItem', 'position': 1, 'name': brand, 'item': base + '/'},
            {'@type': 'ListItem', 'position': 2, 'name': SECTION_TITLE.get(rel, zh), 'item': base + '/' + rel + '/'},
            {'@type': 'ListItem', 'position': 3, 'name': name, 'item': url}]}
        head.append('<script type="application/ld+json">%s</script>' % json.dumps(crumbs, ensure_ascii=False).replace('</', '<\\/'))
    head.append('<style>%s</style>' % CSS)
    body = [
        '<main>',
        '<p class="meta"><a href="/">%s</a> / <a href="/%s/">%s</a> / %s</p>' % (
            esc(brand, quote=False), rel, esc(SECTION_TITLE.get(rel, zh), quote=False), esc(zh, quote=False)),
        '<h1>%s</h1>' % esc(name, quote=False),
        '<p class="meta">%d 条目 · 每条均可打开独立导读与播放</p>' % len(its),
    ]
    if about:
        body.append('<p class="card-box">%s</p>' % esc(about, quote=False))
    body.append('<h2>全部内容（%d）</h2><ol class="chapters">%s</ol>' % (len(its), ''.join(
        '<li><a href="%s">%s</a>%s</li>' % (esc(x['url']), esc(x['title'], quote=False),
                                           (' <span class="meta">%s</span>' % esc(x['date'])) if x.get('date') else '') for x in its)))
    body.append('<p><a class="open" href="/%s/">在知树阅读浏览栏目</a></p>' % rel)
    body.append('<p class="foot"><a href="/c/">全部条目</a> · <a href="/">%s</a></p>' % esc(brand, quote=False))
    body.append('</main>')
    return '<!DOCTYPE html>\n<html lang="zh-CN">\n<head>\n%s\n</head>\n<body>\n%s\n</body>\n</html>\n' % ('\n'.join(head), '\n'.join(body))


def _write_if_changed(path, text):
    try:
        with open(path, 'r', encoding='utf-8') as f:
            if f.read() == text:
                return
    except OSError:
        pass
    with open(path, 'w', encoding='utf-8', newline='\n') as f:
        f.write(text)


def write(out, base, brand, directory, enrichments=None, directory_api=DEFAULT_DIRECTORY):
    """Write c/<id>.html (for clean URL /c/<id>), c/p-<programme>.html, c/index.html; return (indexable_rows, sections)."""
    shelves = {str(s.get('id')): s for s in (directory.get('shelves') or []) if isinstance(s, dict) and s.get('id')}
    en_map = enrichments if isinstance(enrichments, dict) else {}
    picked = []
    seen = set()
    for it in directory.get('items') or []:
        if not isinstance(it, dict) or str(it.get('type') or '').lower() not in TYPES or not _clean(it.get('title'), 10):
            continue
        if SKIP.search(_clean(it.get('title'), 200)):
            continue
        sid = _sid(it)
        if it.get('type') == 'article' and (not VALID_ID.fullmatch(str(it.get('id') or '')) or not _host(it.get('url'))):
            raise ValueError('Invalid article ID or source: ' + sid)
        if len(sid) < 4:
            continue
        if sid.casefold() in seen:
            raise ValueError('Duplicate directory ID: ' + sid)
        seen.add(sid.casefold())
        picked.append(it)

    folder = os.path.join(out, 'c')
    os.makedirs(folder, exist_ok=True)

    by_shelf = {}
    for it in picked:
        by_shelf.setdefault(str(it.get('shelf') or ''), []).append(it)

    rows, sections = [], {}
    for key, its in by_shelf.items():
        shelf = shelves.get(key)
        if not shelf or len(its) < 2 or key.startswith('hot-'):
            continue
        sorted_its = sorted(its, key=lambda x: (str(x.get('date') or ''), _clean(x.get('title'), 120)), reverse=True)
        prog_items = [
            {'url': _item_url(base, _sid(x)), 'title': _clean(x.get('title'), 120), 'date': str(x.get('date') or ''), 'type': x.get('type')}
            for x in sorted_its
        ]
        url = _program_url(base, shelf)
        page = _program_page(shelf, prog_items, base, brand)
        _write_if_changed(os.path.join(folder, _pid(shelf) + '.html'), page)
        rel = TYPES.get(sorted_its[0].get('type'), ('', '', 'listen'))[2]
        rows.append({'url': url, 'title': _clean(shelf.get('name'), 120), 'date': str(sorted_its[0].get('date') or ''), 'rel': rel, 'kind': 'programme', 'image': ''})

    for it in picked:
        sid = _sid(it)
        kind = str(it.get('type') or 'article').lower()
        rel = TYPES[kind][2]
        shelf = shelves.get(str(it.get('shelf') or ''))
        enriched = en_map.get(sid)
        if enriched and any(enriched.get(k) and enriched[k] != it.get(k) for k in ('id', 'url', 'type')):
            raise ValueError('Mismatched enrichment: ' + sid)
        url = _item_url(base, sid)
        others = [x for x in by_shelf.get(str(it.get('shelf') or ''), []) if _sid(x) != sid][:5]
        related = [(_clean(x.get('title'), 120), _item_url(base, _sid(x))) for x in others]
        html = render_item_page(it, base, brand, shelf=shelf, related=related, enriched=enriched, directory_api=directory_api)
        _write_if_changed(os.path.join(folder, sid + '.html'), html)

        if _is_indexable(it, enriched=enriched, shelf=shelf):
            cover = str((enriched or {}).get('cover_webp') or it.get('cover_webp') or it.get('image') or '').strip()
            rows.append({'url': url, 'title': _clean((enriched or {}).get('seo_title') or it['title'], 120), 'date': str(it.get('date') or ''), 'rel': rel, 'kind': kind, 'image': cover})
            sections.setdefault(rel, []).append({'title': _clean(it['title'], 120), 'url': url, 'date': str(it.get('date') or ''), 'summary': _clean((enriched or {}).get('intro') or it.get('summary'), 160)})

    hub = _hub(rows, base, brand)
    _write_if_changed(os.path.join(folder, 'index.html'), hub)
    for rel in sections:
        sections[rel].sort(key=lambda x: x['title'])
    return rows, sections


def verify_article_links(out, base, directory, rows, directory_api=DEFAULT_DIRECTORY):
    """Read the actual XML and HTML artifacts before a sitemap can be published."""
    root = Path(out)
    articles = {it['id']: it for it in directory['items']
                if it.get('type') == 'article' and it.get('title') and not SKIP.search(_clean(it['title'], 200))}
    expected = {r['url'] for r in rows if r.get('kind') == 'article'}
    errors = []
    if articles and not (root / 'article-reader.js').is_file():
        errors.append('Missing article-reader.js')
    try:
        index = ET.parse(root / 'sitemap.xml')
        shards = [n.text for n in index.findall('{*}sitemap/{*}loc')]
        name = 'sitemap-articles.xml'
        if shards.count(base + '/' + name) != int(bool(expected)):
            errors.append('Invalid article shard in sitemap.xml')
        if expected:
            urls = [n.text for n in ET.parse(root / name).findall('{*}url/{*}loc')]
            if len(urls) != len(expected) or set(urls) != expected:
                errors.append('Article sitemap URLs differ from indexable IDs: ' + str(sorted(set(urls) ^ expected, key=str)[:4]))
    except (ET.ParseError, OSError) as exc:
        errors.append('Unreadable article sitemap: ' + str(exc))
    for sid, it in articles.items():
        url = _item_url(base, sid)
        if re.fullmatch('[0-9a-f]{10}', sid) and hashlib.sha1(it['url'].encode()).hexdigest()[:10] != sid:
            errors.append('Article ID does not match source URL: ' + sid)
        path = root / 'c' / (sid + '.html')
        source = esc(it['url'])
        checks = ['<link rel="canonical" href="%s">' % esc(url),
                  '<article id="reader" data-item-id="%s" data-source="%s" data-api="%s">' % (sid, source, esc(directory_api.rstrip('/'))),
                  '<a class="open" href="%s"' % source, '<script defer src="/article-reader.js"></script>',
                  'name="robots" content="%s,' % ('index' if url in expected else 'noindex')]
        html = path.read_text(encoding='utf-8') if path.is_file() else ''
        if any(html.count(marker) != 1 for marker in checks):
            errors.append('Invalid article page or reader: ' + url)
    if expected - {_item_url(base, sid) for sid in articles}:
        errors.append('Unknown article ID in sitemap')
    return errors
