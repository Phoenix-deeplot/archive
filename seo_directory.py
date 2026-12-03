#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Static pages for the public directory (the items the app shows): one page per item.

Why: every route of the site is the same application shell and the items are fetched
from the directory service by JavaScript, so a search engine that does not run the
application finds no title, no text and nothing to index. This module reads the
published directory.json at build time and writes, for every item, a small page with
its own title, description, canonical address, structured data and readable text
(summary, author, source, date, tags, and the chapter titles of a book).

Pages:  <base>/c/<id>.html   one item
        <base>/c/index.html  every item, grouped by type (the hub the section pages link to)

The pages are plain HTML; the app is never needed to read them. They link back to the
section page where the item is opened in the app.

Nothing here fails the build: a directory that cannot be read is reported and skipped.
"""
import gzip
import json
import os
import re
import urllib.parse
import urllib.request
from html import escape as esc

UA = 'ZhiTreeBooks-SEO/1.0 (+https://books.zhitree.cn/)'
TYPES = {
    'article': ('文章', 'Article', 'picks/articles'),
    'video': ('视频', 'Video', 'watch'),
    'audio': ('音频', 'Audio', 'listen'),
    'book': ('书籍', 'Book', 'picks/books'),
}
SECTION_TITLE = {'picks/articles': '精选文章', 'watch': '看什么', 'listen': '听什么', 'picks/books': '精选读物'}
MAX_PER_SECTION = 200                      # links near a section page: enough for a crawler, not a second listing
MAX_CHAPTERS = 300
SKIP = re.compile(r'promo code|coupon code|% off|\bdiscount code\b|coupon', re.I)              # thin affiliate pages: not given a page of their own (a spam-policy risk, nothing to read)
STUB = re.compile(r'^第\s*\d+\s*名')                                                    # a hot-list placeholder: rebuilt every day, nothing to read
CSS = (
    'body{margin:0;background:#FBFAF7;color:#1F262C;font:16px/1.75 Georgia,"Noto Serif SC",serif}'
    'main{max-width:46rem;margin:0 auto;padding:2.2rem 1.2rem 4rem}'
    'a{color:#1F6F5C;text-decoration:none}a:hover{text-decoration:underline}'
    '.meta,.tags,.foot{color:#5A6670;font-size:14px}'
    '.meta a{color:inherit}'
    'h1{font-size:1.7rem;line-height:1.35;margin:.2rem 0 .6rem}'
    'h2{font-size:1.15rem;margin:2rem 0 .5rem}'
    '.summary{margin:1rem 0 0}'
    '.tags span{display:inline-block;border:1px solid #DDD8CE;border-radius:999px;padding:0 .6em;margin:.2em .3em .2em 0}'
    'ol.chapters{padding-left:1.4em;columns:2;column-gap:2rem}'
    '@media (max-width:560px){ol.chapters{columns:1}}'
    '.open{display:inline-block;margin-top:1.6rem;border:1px solid #1F6F5C;border-radius:999px;padding:.45em 1.1em}'
    '.hub li{margin:.35em 0}'
)


def _get(url, timeout=25):
    req = urllib.request.Request(url, headers={'User-Agent': UA, 'Accept': 'application/json', 'Accept-Encoding': 'gzip'})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        raw = r.read()
        if r.headers.get('Content-Encoding') == 'gzip':
            raw = gzip.decompress(raw)
        return raw.decode('utf-8', 'replace')


def load(directory):
    """The published directory.json of site.json "directory", or None."""
    if not re.match(r'^https?://', str(directory or '')):
        return None
    d = json.loads(_get(str(directory).rstrip('/') + '/directory.json'))
    return d if isinstance(d, dict) and isinstance(d.get('items'), list) else None


def _clean(s, limit):
    s = re.sub(r'\s+', ' ', str(s or '')).strip()
    return s[:limit]


def _sid(it):
    return re.sub(r'[^a-z0-9]', '', str(it.get('id') or ''))[:24]


def _pid(shelf):
    return 'p-' + re.sub(r'[^a-z0-9]', '', str((shelf or {}).get('id') or ''))[:24]


def _program_url(base, shelf):
    return ('%s/c/%s.html' % (base, _pid(shelf))) if base else ('/c/%s.html' % _pid(shelf))


def _host(url):
    try:
        return urllib.parse.urlsplit(str(url)).netloc.replace('www.', '')
    except Exception:
        return ''


def _ld(it, url, base, brand):
    kind = it.get('type')
    title, summary = _clean(it.get('title'), 200), _clean(it.get('summary'), 500)
    date = str(it.get('date') or '')
    ld = {'@context': 'https://schema.org', '@type': 'Article', 'headline': title, 'description': summary, 'url': url, 'inLanguage': it.get('lang') or 'zh'}
    if date:
        ld['datePublished'] = date
    if kind == 'book':
        ld['@type'] = 'Book'
        if it.get('author'):
            ld['author'] = {'@type': 'Person', 'name': _clean(it.get('author'), 80)}
        ld['bookFormat'] = 'https://schema.org/EBook'
    elif kind == 'video':
        ld['@type'] = 'VideoObject'
        if it.get('image'):
            ld['thumbnailUrl'] = it['image']
        if date:
            ld['uploadDate'] = date
    elif kind == 'audio':
        ld['@type'] = 'AudioObject'
        a = it.get('audio') or {}
        if a.get('url'):
            ld['contentUrl'] = a['url']
        if date:
            ld['uploadDate'] = date
    ld['publisher'] = {'@type': 'Organization', 'name': brand, 'url': base + '/'}
    return ld


def _page(it, base, brand, shelf=None, related=()):
    sid, kind = _sid(it), it.get('type')
    zh, en, rel = TYPES.get(kind, ('内容', 'Item', ''))
    title = _clean(it.get('title'), 120) or sid
    summary = _clean(it.get('summary'), 1200)
    date = str(it.get('date') or '')
    url = '%s/c/%s.html' % (base, sid) if base else '/c/%s.html' % sid
    where = _clean((shelf or {}).get('name'), 80)
    desc = _clean(summary, 150)
    if not desc:
        desc = '《%s》是%s%s%s，在知树阅读查看简介、来源和相关信息。' % (
            title, ('「%s」的' % where) if where else '', zh, ('，作者 %s' % _clean(it.get('author'), 40)) if it.get('author') else '')
    head = ['<meta charset="utf-8">', '<meta name="viewport" content="width=device-width, initial-scale=1">',
            '<title>%s · %s · %s</title>' % (esc(title, quote=False), zh, esc(brand, quote=False)),
            '<meta name="description" content="%s">' % esc(desc),
            '<meta name="robots" content="index, follow, max-image-preview:large">',
            '<meta property="og:type" content="article">', '<meta property="og:title" content="%s">' % esc(title),
            '<meta property="og:description" content="%s">' % esc(desc)]
    if base:
        head += ['<link rel="canonical" href="%s">' % esc(url), '<meta property="og:url" content="%s">' % esc(url),
                 '<meta property="og:site_name" content="%s">' % esc(brand, quote=False)]
    if it.get('image'):
        head.append('<meta property="og:image" content="%s">' % esc(it['image']))
    head.append('<script type="application/ld+json">%s</script>' % json.dumps(_ld(it, url, base, brand), ensure_ascii=False).replace('</', '<\\/'))
    if base:                                                                                  # 首页 / 栏目 / 这一条: what a result shows above the link
        crumbs = {'@context': 'https://schema.org', '@type': 'BreadcrumbList', 'itemListElement': [
            {'@type': 'ListItem', 'position': 1, 'name': brand, 'item': base + '/'},
            {'@type': 'ListItem', 'position': 2, 'name': SECTION_TITLE.get(rel, zh), 'item': base + '/' + rel + '/'},
            {'@type': 'ListItem', 'position': 3, 'name': title, 'item': url}]}
        head.append('<script type="application/ld+json">%s</script>' % json.dumps(crumbs, ensure_ascii=False).replace('</', '<\\/'))
    head.append('<style>%s</style>' % CSS)

    byline = ['<span>%s</span>' % zh]
    if it.get('author'):
        byline.append('<span>%s</span>' % esc(_clean(it['author'], 80)))
    if date:
        byline.append('<time>%s</time>' % esc(date))
    h = _host(it.get('url'))
    if h:
        byline.append('<a href="%s" rel="nofollow noopener" target="_blank">%s</a>' % (esc(it['url']), esc(h)))

    body = ['<main>', '<p class="meta"><a href="/">%s</a> / <a href="/%s/">%s</a> / %s</p>' % (esc(brand, quote=False), rel, esc(SECTION_TITLE.get(rel, zh), quote=False), zh),
            '<h1>%s</h1>' % esc(title, quote=False), '<p class="meta">%s</p>' % ' · '.join(byline)]
    if summary:
        body.append('<p class="summary">%s</p>' % esc(summary, quote=False))
    else:                                                                                     # an item with no summary still says what it is and where it belongs
        body.append('<p class="summary">《%s》%s%s，%s。</p>' % (
            esc(title, quote=False), ('是「%s」的' % esc(where)) if where else '是', zh,
            '可以在知树阅读的「%s」里打开' % esc(SECTION_TITLE.get(rel, zh), quote=False)))
    if where and summary:
        body.append('<p class="meta">来自：<a href="%s">%s</a></p>' % (esc(_program_url(base, shelf)), esc(where)))
    if related:                                                                               # the other episodes / books of the same programme: a way on for a reader and for a crawler
        body.append('<h2>同节目</h2><ul>%s</ul>' % ''.join('<li><a href="%s">%s</a></li>' % (esc(u), esc(t, quote=False)) for t, u in related))
    about = _clean((shelf or {}).get('description'), 500)
    if about and (summary or kind in ('audio', 'video')):                                      # the programme or channel this episode or video belongs to
        body.append('<h2>关于这档节目</h2><p>%s</p>' % esc(about, quote=False))
    tags = [t for t in (it.get('tags') or []) if isinstance(t, str) and t.strip()][:12]
    if tags:
        body.append('<p class="tags">%s</p>' % ''.join('<span>%s</span>' % esc(t) for t in tags))
    ch = it.get('ch') if isinstance(it.get('ch'), dict) else None
    if ch and isinstance(ch.get('n'), list) and ch['n']:
        names = ch['n'][:MAX_CHAPTERS]
        titles = ch.get('t') if isinstance(ch.get('t'), list) and len(ch.get('t')) == len(ch['n']) else []
        body.append('<h2>目录（%d 章）</h2><ol class="chapters">%s</ol>' % (len(ch['n']), ''.join(
            '<li>%s</li>' % esc((titles[i] if titles else '') or names[i], quote=False) for i in range(len(names)))))
    if rel:
        body.append('<p><a class="open" href="/%s/">在知树阅读打开</a></p>' % rel)
    body.append('<p class="foot"><a href="/c/">全部条目</a> · <a href="/">%s</a></p>' % esc(brand, quote=False))
    body.append('</main>')
    return '<!DOCTYPE html>\n<html lang="%s">\n<head>\n%s\n</head>\n<body>\n%s\n</body>\n</html>\n' % ('en' if it.get('lang') == 'en' else 'zh-CN', '\n'.join(head), '\n'.join(body))


def _hub(rows, base, brand):
    """One page that links every item page, grouped by type: the hub a crawler starts from."""
    title = '全部条目 · %s' % brand
    desc = '知树阅读收录的 %d 条内容：文章、音频、视频与书籍，每条都有独立页面，可直接查看简介并打开。' % len(rows)
    url = base + '/c/' if base else '/c/'
    head = ['<meta charset="utf-8">', '<meta name="viewport" content="width=device-width, initial-scale=1">',
            '<title>%s</title>' % esc(title, quote=False), '<meta name="description" content="%s">' % esc(desc),
            '<meta name="robots" content="index, follow">']
    if base:
        head += ['<link rel="canonical" href="%s">' % esc(url), '<meta property="og:title" content="%s">' % esc(title)]
    listing = [{'@type': 'ListItem', 'position': n, 'url': r['url'], 'name': r['title']} for n, r in enumerate(rows[:1000], 1)]
    head.append('<script type="application/ld+json">%s</script>' % json.dumps(
        {'@context': 'https://schema.org', '@type': 'CollectionPage', 'name': title, 'url': url, 'description': desc,
         'isPartOf': {'@type': 'WebSite', 'name': brand, 'url': base + '/'},
         'mainEntity': {'@type': 'ItemList', 'itemListElement': listing}}, ensure_ascii=False).replace('</', '<\\/'))
    head.append('<style>%s</style>' % CSS)
    body = ['<main class="hub">', '<p class="meta"><a href="/">%s</a></p>' % esc(brand, quote=False), '<h1>全部条目</h1>', '<p>%s</p>' % esc(desc, quote=False)]
    for zh, en, rel in TYPES.values():
        group = [r for r in rows if r['rel'] == rel]
        if not group:
            continue
        body.append('<h2>%s（%d）</h2><ul>' % (zh, len(group)))
        for r in group:
            body.append('<li><a href="%s">%s</a>%s</li>' % (esc(r['url']), esc(r['title'], quote=False), ' <span class="meta">%s</span>' % esc(r['date']) if r['date'] else ''))
        body.append('</ul>')
    body.append('</main>')
    return '<!DOCTYPE html>\n<html lang="zh-CN">\n<head>\n%s\n</head>\n<body>\n%s\n</body>\n</html>\n' % ('\n'.join(head), '\n'.join(body))


def _program_page(shelf, its, base, brand):
    name = _clean(shelf.get('name'), 120) or _pid(shelf)
    zh = TYPES.get(its[0].get('type'), ('内容', 'Item', ''))[0] if its else '内容'
    rel = TYPES.get(its[0].get('type'), ('内容', 'Item', ''))[2] if its else 'listen'
    url = _program_url(base, shelf)
    about = _clean(shelf.get('description'), 600)
    desc = _clean(about, 150) or '「%s」的 %d 期%s，按时间列出，每一期都能单独查看。' % (name, len(its), zh)
    title = '%s · %s · %s' % (name, zh, brand)
    head = ['<meta charset="utf-8">', '<meta name="viewport" content="width=device-width, initial-scale=1">',
            '<title>%s</title>' % esc(title, quote=False), '<meta name="description" content="%s">' % esc(desc),
            '<meta name="robots" content="index, follow, max-image-preview:large">',
            '<meta property="og:title" content="%s">' % esc(title)]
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
    body = ['<main>', '<p class="meta"><a href="/">%s</a> / <a href="/%s/">%s</a> / %s</p>' % (
        esc(brand, quote=False), rel, esc(SECTION_TITLE.get(rel, zh), quote=False), esc(zh, quote=False)),
            '<h1>%s</h1>' % esc(name, quote=False),
            '<p class="meta">%d 期 · 每期都可以单独打开</p>' % len(its)]
    if about:
        body.append('<p class="summary">%s</p>' % esc(about, quote=False))
    body.append('<h2>全部期数（%d）</h2><ol class="chapters">%s</ol>' % (len(its), ''.join(
        '<li><a href="%s">%s</a>%s</li>' % (esc(x['url']), esc(x['title'], quote=False),
                                           (' <span class="meta">%s</span>' % esc(x['date'])) if x.get('date') else '') for x in its)))
    body.append('<p><a class="open" href="/%s/">在知树阅读打开</a></p>' % rel)
    body.append('<p class="foot"><a href="/c/">全部条目</a> · <a href="/">%s</a></p>' % esc(brand, quote=False))
    body.append('</main>')
    return '<!DOCTYPE html>\n<html lang="zh-CN">\n<head>\n%s\n</head>\n<body>\n%s\n</body>\n</html>\n' % ('\n'.join(head), '\n'.join(body))


def write(out, base, brand, directory):
    """Write c/<id>.html for every item, c/p-<programme>.html for each programme, c/index.html; return (sitemap rows, links per section)."""
    shelves = {str(s.get('id')): s for s in (directory.get('shelves') or []) if isinstance(s, dict) and s.get('id')}
    picked = []
    for it in directory.get('items') or []:
        if not isinstance(it, dict) or it.get('type') not in TYPES or not _clean(it.get('title'), 10):
            continue
        if it.get('type') == 'article' and (SKIP.search(_clean(it.get('title'), 200)) or STUB.match(_clean(it.get('summary'), 40))):
            continue
        sid = _sid(it)
        if len(sid) < 4:
            continue
        picked.append(it)
    folder = os.path.join(out, 'c')
    os.makedirs(folder, exist_ok=True)

    by_shelf = {}
    for it in picked:
        by_shelf.setdefault(str(it.get('shelf') or ''), []).append(it)

    rows, sections, programmes = [], {}, {}
    for key, its in by_shelf.items():
        shelf = shelves.get(key)
        if not shelf or len(its) < 2 or key.startswith('hot-'):
            continue
        its = sorted(its, key=lambda x: (str(x.get('date') or ''), _clean(x.get('title'), 120)), reverse=True)
        url = _program_url(base, shelf)
        page = _program_page(shelf, its, base, brand)
        path = os.path.join(folder, _pid(shelf) + '.html')
        try:
            old = open(path, encoding='utf-8').read()
        except OSError:
            old = None
        if old != page:
            with open(path, 'w', encoding='utf-8', newline='\n') as f:
                f.write(page)
        programmes[key] = {'url': url, 'name': _clean(shelf.get('name'), 120), 'date': str(its[0].get('date') or '')}
        rows.append({'url': url, 'title': _clean(shelf.get('name'), 120), 'date': str(its[0].get('date') or ''), 'rel': TYPES[its[0]['type']][2]})

    for it in picked:
        sid, rel = _sid(it), TYPES[it['type']][2]
        shelf = shelves.get(str(it.get('shelf') or ''))
        url = '%s/c/%s.html' % (base, sid) if base else '/c/%s.html' % sid
        others = [x for x in by_shelf.get(str(it.get('shelf') or ''), []) if _sid(x) != sid][:5]
        related = [(_clean(x.get('title'), 120), '%s/c/%s.html' % (base, _sid(x)) if base else '/c/%s.html' % _sid(x)) for x in others]
        path = os.path.join(folder, sid + '.html')
        html = _page(it, base, brand, shelf, related)
        try:
            old = open(path, encoding='utf-8').read()
        except OSError:
            old = None
        if old != html:
            with open(path, 'w', encoding='utf-8', newline='\n') as f:
                f.write(html)
        rows.append({'url': url, 'title': _clean(it['title'], 120), 'date': str(it.get('date') or ''), 'rel': rel})
        sections.setdefault(rel, []).append({'title': _clean(it['title'], 120), 'url': url, 'date': str(it.get('date') or ''), 'summary': _clean(it.get('summary'), 160)})

    hub = _hub(rows, base, brand)
    hub_path = os.path.join(folder, 'index.html')
    try:
        old = open(hub_path, encoding='utf-8').read()
    except OSError:
        old = None
    if old != hub:
        with open(hub_path, 'w', encoding='utf-8', newline='\n') as f:
            f.write(hub)
    for rel in sections:
        sections[rel].sort(key=lambda x: x['title'])
    return rows, sections
