"""The services the demo page talks to, on 127.0.0.1:8840: /api/feed (the update service) and /api/sync (the sync service over an in-memory store).
GET /__peek  -> what the sync store holds (keys, sizes) and how many requests came; POST /__quota?n=  -> the vault quota (characters); POST /__reset -> forget everything;
POST /__expire -> forget the vaults (as if they had expired) but keep the poll."""
import io
import json
import os
import sys
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit, parse_qs

sys.path.insert(0, os.environ.get('SHELF_DIRECTORY', r'E:\Ztree\shelf-directory'))
import aggregate as agg  # noqa: E402
import feedapi  # noqa: E402
import syncapi  # noqa: E402
import statapi  # noqa: E402
import hotapi  # noqa: E402
import hotdetail  # noqa: E402
import listen  # noqa: E402
import translate  # noqa: E402
try:
    import translateapi  # noqa: E402
except ImportError:                                                       # (a directory without the translation service: the demo has no translate button)
    translateapi = None

agg.ALLOW_LOCAL = True
try:
    import bookapi
except ImportError:                                                       # (a directory without the shared copy of the books: the page reads them through /api/feed)
    bookapi = None
ENV = {'ALLOW_LOCAL_ORIGIN': '1', 'IP_SALT': 'dev'}
if os.environ.get('E2E_RSSHUB_BASE'):                                   # (a preview of the real wizard, not a test: the made-up directory, but the RSSHub of the site, so that the options read real things)
    ENV['RSSHUB_BASE'] = os.environ['E2E_RSSHUB_BASE']
STORE = syncapi.MemoryStore()
COUNT = {'sync': 0, 'actions': {}}
LOCK = threading.Lock()
for k in syncapi.LIMITS:                                                # the tests run from one address: no rate limits here
    syncapi.LIMITS[k] = (10**6, syncapi.LIMITS[k][1])
syncapi.CREATE_LIMIT = (10**6, 86400)
for k in feedapi.LIMITS:
    feedapi.LIMITS[k] = (10**6, feedapi.LIMITS[k][1])
TRANS_STORE = syncapi.MemoryStore()                                     # the translation service: its counters and its cache
TRANS = {'mode': 'ok', 'calls': []}                                     # mode: ok | off (not set up) | limit (a reader's day is 1000 characters) | quota | fail
BOOK = {'mode': 'ok', 'asked': 0}                                    # mode: ok | down (the server answers 503) | junk (it answers something that is not JSON)
BOOK_STORE = syncapi.MemoryStore()                                      # the shared copy of the picked books' chapters: Redis (this) and PostgreSQL (below)


class BookDurable:
    """The long-term layer in a dict: what bookapi.Durable does in PostgreSQL."""
    rows = {}

    def get(self, b, c):
        return self.rows.get((b, c))

    def put(self, b, c, rec, license):
        self.rows[(b, c)] = rec
        return True


if bookapi and not os.environ.get('E2E_REAL_BOOKS'):                    # (E2E_REAL_BOOKS=1: the real list of the directory folder, read from the real sites: for looking at the real books, not for the tests)
    # the books of the tests: chapters on the fake site of read_site.py (http, 127.0.0.1:8850); "closed" may not be kept on a server
    _chs = {'s': '127.0.0.1:' + os.environ.get('E2E_READ_PORT', '8850'), 'p': 'Tale/', 'n': ['Chapter 1', 'Chapter 2', 'Chapter 3']}
    BOOKS = {'tale': {'id': 'tale', 'license': 'public-domain', 'keep': True, 'ch': _chs, 'source': 'fake.example'},
             'closed': {'id': 'closed', 'license': 'cc-by-nc', 'ch': _chs, 'source': 'fake.example'}}
    bookapi.catalog = lambda: BOOKS
    bookapi.chapter_url = lambda ch, name: 'http://%s/wiki/%s' % (ch['s'], __import__('urllib.parse').parse.quote((ch['p'] + name).replace(' ', '_'), safe="/:()',;!*~"))
STAT_STORE = syncapi.MemoryStore()                                      # the anonymous counters (a store of their own: /__peek only knows the sync keys)
LISTEN = {'mode': 'ok', 'asked': 0, 'log': [], 'delay': 0, 'fail': set(), 'extra': False, 'v2': False, 'rs': 'ok', 'search': 'ok', 'pool': 'ok', 'ab': 'ok', 'log2': [], 'qs': [], 'nc': [], 'sbod': False, 'snap': False}      # extra: one more list, "fo-test", whose songs have several sounds each (/__listen?extra=1)

# ---- Podcast Index (podcastindex.py of shelf-directory): the real handler on a made-up index; /__pidx?on=1 gives the service a key, /__pidx?on=0 takes it away (default: no key, the page has no "播客索引")
PIDX = {'env': {}, 'calls': []}
try:
    import podcastindex
    import urllib.error as _ue

    class _PidxResp:
        def __init__(self, obj): self.body = json.dumps(obj).encode('utf-8')
        def __enter__(self): return self
        def __exit__(self, *a): return False
        def read(self, n=-1): return self.body

    def _pidx_open(req, timeout=None):
        PIDX['calls'].append(req.full_url)
        p = urlsplit(req.full_url); q = parse_qs(p.query)
        def show(i, name, **kw): return dict({'id': i, 'title': name, 'url': 'https://127.0.0.1:9/pi%d.xml' % i, 'link': 'https://show%d.example/' % i, 'description': 'A show about ' + name, 'language': 'zh-CN' if (q.get('lang') or [''])[0] == 'zh' else 'en', 'categories': {'55': 'News'}, 'trendScore': 900 - i, 'newestItemPublishTime': 1794000000, 'episodeCount': 30}, **kw)
        if p.path.endswith('/categories/list'): return _PidxResp({'status': 'true', 'feeds': [{'id': 55, 'name': 'News'}, {'id': 102, 'name': 'Technology'}, {'id': 77, 'name': 'Arts'}]})
        if p.path.endswith('/podcasts/trending'):
            cat = (q.get('cat') or [''])[0]; n = int((q.get('max') or ['10'])[0]); tag = (cat or 'Top')
            return _PidxResp({'status': 'true', 'feeds': [show(100 + i, '%s Show %d' % (tag, i)) for i in range(1, n + 1)]})
        if p.path.endswith('/search/byterm'):
            term = (q.get('q') or [''])[0]; n = int((q.get('max') or ['20'])[0])
            return _PidxResp({'status': 'true', 'feeds': [show(200 + i, '%s Result %d' % (term, i)) for i in range(1, n + 1)]})
        raise _ue.HTTPError(req.full_url, 500, 'boom', {}, io.BytesIO(b''))
    podcastindex.OPEN = _pidx_open
except ImportError:                                                       # (a directory without podcastindex.py: no such questions)
    podcastindex = None
POD = 'http://127.0.0.1:' + os.environ.get('E2E_POD_PORT', '8843')
WORDS = ['Delta', 'Alpha', 'Echo', 'Charlie', 'Bravo', 'Foxtrot', 'Hotel', 'Golf', 'India', 'Juliet', 'Kilo', 'Lima', 'Mike', 'November', 'Oscar', 'Papa', 'Quebec', 'Romeo', 'Sierra', 'Tango', 'Uniform', 'Victor', 'Whiskey', 'Xray', 'Yankee', 'Zulu']


def listen_index(mode, lang='zh'):
    """The lists of the day as /api/listen says them (what comes first follows the reader's language)."""
    g = lambda i, zh, en, kind, n=0, net='cn', typ='music', lg='': {'id': i, 'name': zh, 'name_en': en, 'kind': kind, 'type': typ, 'net': net, **({'n': n} if n else {}), **({'lang': lg} if lg else {})}
    groups = [g('daily', '每日推荐', 'Daily picks', 'daily'), g('hot-cn', '华语热歌', 'Chinese hits', 'chart', 0, 'cn', 'music', 'zh'), g('hot-west', '欧美热歌', 'Western hits', 'chart', 0, 'cn', 'music', 'en'), g('kr', '韩流', 'Korea', 'chart'),
              g('dzp-3155776842', 'Deezer 全球 Top 100', 'Deezer Top Worldwide', 'list', 100), g('dzp-1313621735', 'Deezer 美国 Top 100', 'Deezer Top USA', 'list', 100, 'cn', 'music', 'en'),
              g('dzp-1111142221', 'Deezer 英国 Top 100', 'Deezer Top UK', 'list', 100, 'cn', 'music', 'en'), g('dzp-7001', 'bedroom rave', 'bedroom rave', 'list', 50), g('dzp-7002', 'Techno Tunnel', 'Techno Tunnel', 'list', 100),
              g('aup-PLaaa', 'Hot & New', 'Hot & New', 'list', 20),
              g('rock', '摇滚', 'Rock', 'style'), g('hiphop', '说唱', 'Hip-hop & rap', 'style'), g('classical', '古典', 'Classical', 'style'), g('chill', '放松', 'Chill', 'style'),
              g('video', '音乐视频', 'Music videos', 'style', 0, 'global'),
              g('pod-hot', '热门播客', 'Top podcasts', 'chart', 0, 'cn', 'podcast', '*'), g('pod-cn', '中国大陆播客榜', 'Podcasts · mainland China', 'chart', 0, 'cn', 'podcast', 'zh'), g('pod-us', '美国播客榜', 'Podcasts · US', 'chart', 0, 'cn', 'podcast', 'en'),
              g('pc-news', '新闻', 'News', 'style', 0, 'cn', 'podcast'), g('pc-story', '故事', 'Stories', 'style', 0, 'cn', 'podcast'), g('pc-english', '英语学习', 'Learn English', 'style', 0, 'cn', 'podcast'), g('pc-business', '商业', 'Business', 'style', 0, 'cn', 'podcast')]
    if mode == 'junk':
        groups = [{'id': 'bad id!', 'name': 'x', 'name_en': 'x', 'kind': 'style'}, {'id': 'weird-1', 'name': '怪', 'name_en': 'w', 'kind': 'weird'}, 'junk', None, {'id': 'no-name', 'name': '', 'kind': 'style'},
                  g('good', '好的', 'Good', 'style'), g('good2', '也好', 'Good too', 'chart'), g('goodpod', '好播客', 'Good pod', 'chart', 0, 'cn', 'podcast')]
    if LISTEN['extra'] and mode != 'junk':
        groups.append(g('fo-test', '候选音源', 'Candidate sounds', 'list', 8))
    order = {'daily': 0, 'chart': 1, 'list': 2, 'style': 3}
    groups = sorted([x for x in groups if isinstance(x, dict)] if mode != 'junk' else groups, key=lambda x: (order.get(x['kind'], 9), 0 if x.get('lang') in (lang, '*') else 1 if not x.get('lang') else 2) if isinstance(x, dict) else (9, 9)) if mode != 'junk' else groups
    return {'ok': True, 'date': '2026-10-28', 'updated': 0, 'lang': lang, 'groups': groups}


# ---- the newer questions of /api/listen (B1: caps=resolve, search, resolve, pool): the fake service answers them from a fixed catalogue (/__listen?v2=1 turns them on; without it the service is the one of before)
REGION_OF = {'wk-zh': 'cn', 'wk-new': 'cn', 'wk-up': 'cn', 'hot-cn': 'cn', 'hot-west': 'west', 'kr': 'jp-kr', 'dzp-1313621735': 'west', 'dzp-1111142221': 'west', 'dy-hot': 'cn', 'pod-cn': 'cn', 'pod-us': 'west'}
LRC = ('[00:00.50]First line of the song\n[00:03.00]Second line of the song\n[00:06.00]Third line of the song\n[00:09.00]Fourth line of the song')
SEARCH_SONGS = [   # title, artist, dur, how it sounds: 'whole' (a whole sound), 'preview' (a preview and a stub that resolve can fill), 'stub' (only a stub)
    ('Search Alpha', 'Singer A', 200, 'whole'), ('Search Beta', 'Singer B', 210, 'preview'), ('Search Gamma', 'Singer C', 190, 'stub'), ('Search Delta', 'Singer A', 205, 'whole'),
    ('Search Epsilon', 'Singer G', 195, 'both'), ('Search Nothing', 'Singer D', 180, 'stub'), ('Moon River', 'Singer E', 170, 'whole'), ('Moonlight', 'Singer F', 160, 'preview'),
    ('Artist Song One', '测试歌手', 200, 'both'), ('Artist Song Two', '测试歌手', 210, 'preview'), ('Artist Song Three', '测试歌手', 190, 'whole'), ('Artist Song Four', '測試歌手', 205, 'preview'),
    ('Broken Whole', 'Singer H', 200, 'brokenwhole'),
                ('Whole Song One', 'Singer W', 30, 'both'), ('Whole Song Two', 'Singer W', 30, 'preview'), ('Whole Song Three', 'Singer W', 12, 'whole'), ('Whole Song Four', 'Singer W', 30, 'preview'),          # (four songs: a preview song says 30 seconds, as Apple Music does; the made-up whole sound is 12 seconds long)
                ('Pick Song', 'Piper', 30, 'deadwhole'), ('Pick Song Two', 'Piper', 30, 'whole'), ('Pick Broken', 'Piper', 30, 'brokenpick')]          # (the last three, for the choice of a source: a whole sound that is gone (404) and a preview, and from the second search on (sbod=1) a Bodian one; a whole song; a Bodian sound that is gone and a preview)
ARTIST = {'name': '测试歌手', 'cover': 'https://img.example/art.jpg', 'names': ['测试歌手', 'Test Singer', '測試歌手'], 'words': ('测试歌手', 'test singer', '測試歌手')}
SRC_NAMES = {'bodian': '波点音乐', 'deezer': 'Deezer', 'audius': 'Audius', 'apple': 'Apple Music', 'netease': '网易云音乐'}


WEEK = (('wk-zh', '本周跨平台热歌', 'Hot this week'), ('wk-new', '新歌', 'New songs'), ('wk-up', '飙升', 'Rising'))


def listen_index_v2(lang, region):
    groups = [dict(x) for x in listen_index('ok', lang)['groups']]
    groups.append({'id': 'dy-hot', 'name': '抖音热歌榜', 'name_en': 'Douyin hot songs', 'kind': 'chart', 'type': 'music', 'net': 'cn', 'lang': 'zh', 'resolve': True})
    if LISTEN['snap'] == 'ok':                                               # (a list made of all the platforms, as the catalogue makes them: wk-zh)
        for gid, szh, sen in (('zh-pop', '华语流行', 'Chinese pop'), ('zh-rap', '华语说唱', 'Chinese rap'), ('zh-folk', '民谣', 'Folk')):
            groups.append({'id': gid, 'name': szh, 'name_en': sen, 'kind': 'style', 'type': 'music', 'net': 'cn', 'lang': 'zh'})
        for wid, wzh, wen in WEEK:
            groups.append({'id': wid, 'name': wzh, 'name_en': wen, 'kind': 'chart', 'type': 'music', 'net': 'cn', 'region': 'cn', 'lang': 'zh', 'resolve': True})
    for i, (gid, zh, en) in enumerate((('workout', '运动', 'Workout'), ('commute', '通勤', 'Commute'), ('study', '学习', 'Study'))):
        groups.append({'id': gid, 'name': zh, 'name_en': en, 'kind': 'scene', 'type': 'music', 'net': 'cn'})
    for x in groups:
        if x['id'] in ('chill', 'focus', 'sleep'):
            x['kind'] = 'scene'
        if x['type'] == 'music':
            x['region'] = REGION_OF.get(x['id'], 'global') if x['kind'] != 'daily' else x.get('region', 'global')
        if x['id'] == 'dzp-7001':
            x['cover'] = 'https://img.example/pl7001.jpg'
    if lang == 'zh':
        for gid, zh, en in STORY_GROUPS:
            groups.append({'id': gid, 'name': zh, 'name_en': en, 'kind': 'list', 'type': 'podcast', 'net': 'cn', 'lang': 'zh', 'region': 'cn'})
    order = {'daily': 0, 'chart': 1, 'list': 2, 'scene': 3, 'style': 4}
    rank = {'cn': {'cn': 0, 'jp-kr': 1, 'global': 2, 'west': 3}, 'global': {'west': 0, 'global': 1, 'jp-kr': 2, 'cn': 3}}[region]
    groups.sort(key=lambda x: (order.get(x['kind'], 9), rank.get(x.get('region', 'global'), 2), 0 if x.get('lang') in (lang, '*') else 1 if not x.get('lang') else 2))
    return {'ok': True, 'date': '2026-10-28', 'updated': 0, 'lang': lang, 'region': region, 'groups': groups}


def dy_group():
    items = [{'id': 'dy:%02d' % i, 'title': 'Douyin Song %d' % i, 'artist': 'DY Artist %d' % (i % 9), 'cover': ('https://img.example/dy%d.jpg' % i) if i % 3 == 0 else '', 'dur': 0, 'mode': 'stream', 'audio': '', 'url': '', 'lic': '',
              'from': '抖音热歌榜', 'hot': i + 1, 'resolve': True, 'cands': [], 'market': 'cn'} for i in range(40)]
    return {'id': 'dy-hot', 'name': '抖音热歌榜', 'name_en': 'Douyin hot songs', 'kind': 'chart', 'type': 'music', 'net': 'cn', 'region': 'cn', 'resolve': True, 'sub': '来源：抖音热歌榜', 'sub_en': 'From Douyin hot songs', 'items': items}


def song_item(i, title, artist, dur, how):
    c = lambda p, k, path=None, **ex: {'p': p, 'k': k, **({'audio': POD + path} if path else {}), 'net': ex.pop('net', 'any'), **ex}
    if True:
        if how == 'whole':
            cs = [c('audius', 'full', '/ep1.wav', lic='Audius')]
        elif how == 'preview':
            cs = [c('deezer', 'preview', '/ep3.wav', lic='Deezer 30 秒试听')]
        elif how == 'brokenwhole':                                                # a whole sound at hand that is gone (404), a source of China that has promised another whole song (no address yet), and a preview
            cs = [c('audius', 'full', '/missing.mp3', lic='Audius'), c('bodian', 'full', big=True, lyr=True, resolve=True, net='cn', lic='波点音乐'), c('deezer', 'preview', '/ep3.wav', lic='Deezer 30 秒试听')]
        elif how == 'deadwhole':                                                  # a whole sound that is gone, and a preview (sbod: Bodian has an address too)
            cs = [c('audius', 'full', '/missing.mp3', lic='Audius'), c('deezer', 'preview', '/ep3.wav', lic='Deezer 30 秒试听')]
            if LISTEN.get('sbod'):
                cs.insert(1, c('bodian', 'full', '/ep1.wav', net='cn', lic='波点音乐'))
        elif how == 'brokenpick':                                                 # a Bodian sound that is gone, and a preview
            cs = [c('bodian', 'full', '/missing.mp3', net='cn', lic='波点音乐'), c('deezer', 'preview', '/ep3.wav', lic='Deezer 30 秒试听')]
        elif how == 'both':                                                       # a preview at hand, and a source of China that says it has the whole song (no address yet)
            cs = [c('bodian', 'full', big=True, lyr=True, resolve=True, net='cn', lic='波点音乐'), c('deezer', 'preview', '/ep3.wav', lic='Deezer 30 秒试听')]
        else:
            cs = [c('bodian', 'full', big=True, lyr=True, resolve=True, net='cn', lic='波点音乐')]
        first = next((x for x in cs if x.get('audio')), None)
        it = {'id': 'sr:%02d' % i, 'title': title, 'artist': artist, 'cover': '', 'dur': dur, 'mode': 'stream', 'audio': first['audio'] if first else '', 'url': 'https://sr.example/track/%d' % i, 'lic': (first or {}).get('lic', ''), 'from': first['p'] if first else 'bodian', 'cands': cs}
        if first and first['k'] == 'preview':
            it['preview'] = True
        if not first:
            it['resolve'] = True
        it['src'] = [{'p': x['p'], 'name': SRC_NAMES.get(x['p'], x['p']), 'k': x['k'], 'state': 'pending' if x.get('resolve') and not x.get('audio') else 'ok'} for x in cs]
        return it


def search_items(q):
    return [song_item(i, title, artist, dur, how) for i, (title, artist, dur, how) in enumerate(SEARCH_SONGS) if q.lower() in (title + ' ' + artist).lower()]


def artist_of(word):
    w = (word or '').strip().lower()
    return ARTIST if w and w in ARTIST['words'] else None


def artist_page():
    songs = [song_item(i, t, a, d, h) for i, (t, a, d, h) in enumerate(SEARCH_SONGS) if a in ('测试歌手', '測試歌手')]
    return {'artist': {'name': ARTIST['name'], 'cover': ARTIST['cover'], 'names': ARTIST['names']}, 'songs': songs,
            'lists': [{'id': 'ne:pl:555', 'name': '测试歌手热门单曲', 'cover': 'https://img.example/pl555.jpg', 'n': 48}, {'id': 'ne:pl:556', 'name': '测试歌手演唱会', 'cover': '', 'n': 30}]}


def plist_items():
    return [{'id': 'ne:%d' % (7000 + i), 'title': 'List Song %d' % i, 'artist': '测试歌手', 'cover': '', 'dur': 200 + i, 'mode': 'stream', 'audio': POD + '/ep1.wav', 'url': 'https://music.163.com/#/song?id=%d' % (7000 + i), 'lic': '网易云音乐', 'from': '网易云音乐', 'cands': []} for i in range(4)]


SNAP_SHARDS = ('zh', 'yue', 'ja', 'ko', 'en', 'ins')
SNAP_N = {'zh': 60, 'yue': 12, 'ja': 20, 'ko': 20, 'en': 60, 'ins': 0}


def snap_song(lg, n):
    """A song of the catalogue as the service gives it (music_catalog.py: k, t, a, c, d, i, u, p, ap, l, g, r, ch, nw, up); the 'u' of every third is a whole sound at hand, the English ones have a preview and no whole sound."""
    who = {'zh': 'Zh', 'yue': 'Yue', 'ja': 'Ja', 'ko': 'Ko', 'en': 'En'}[lg]
    tags = {'zh': ['zh-pop', 'zh-rap', 'zh-folk', 'zh-rock'], 'yue': ['yue'], 'ja': ['acg'], 'ko': ['kpop'], 'en': ['pop', 'rock', 'hiphop', 'electronic']}[lg]
    o = {'k': 'snap%s%03d|%s%d' % (lg, n, who.lower(), n % 10), 't': 'Snap %s Song %d' % (who, n), 'a': '%s Artist %d' % (who, n % 10), 'c': '', 'd': 190 + n % 30, 'i': ('ap:%d' % (900000 + n)) if lg == 'en' else ('ne:%d' % ({'zh': 800000, 'yue': 810000, 'ja': 820000, 'ko': 830000}[lg] + n)),
         'l': lg, 'g': [tags[n % len(tags)]], 'r': max(1, 99 - n), 'ch': [['hot-cn' if lg != 'en' else 'hot-west', n + 1]]}
    if lg == 'en':
        o['p'] = POD + '/ep3.wav'; o['ap'] = str(900000 + n)
    elif n % 3 == 0:
        o['u'] = POD + '/ep1.wav'
    if n % 7 == 0:
        o['nw'] = 1
    if n % 11 == 0:
        o['up'] = 1
    return o


def snap_pack(o):
    p = {'i': o['i'], 't': o['t'], 'a': o['a'], 'd': o['d'], 'l': o['l']}
    if o.get('u'):
        p['u'] = o['u']
    elif o.get('p'):
        p['u'] = o['p']; p['p'] = 1
    else:
        p['r'] = 1
    return p


def snap_home(lang):
    zh = [snap_song('zh', n) for n in range(SNAP_N['zh'])]
    en = [snap_song('en', n) for n in range(SNAP_N['en'])]
    jk = [snap_song('ja', n) for n in range(10)] + [snap_song('ko', n) for n in range(10)]
    charts = [{'id': 'hot-cn', 'name': '华语热歌', 'name_en': 'Chinese hits', 'kind': 'chart', 'region': 'cn', 'lang': 'zh', 'period': 'day', 'n': 100, 'at': 1}, {'id': 'hot-west', 'name': '欧美热歌', 'name_en': 'Western hits', 'kind': 'chart', 'region': 'west', 'lang': 'en', 'period': 'day', 'n': 100, 'at': 1}]
    artists = [{'a': 'Zh Artist %d' % i, 'c': '', 'l': 'zh'} for i in range(6)] + [{'a': 'En Artist %d' % i, 'c': '', 'l': 'en'} for i in range(4)]
    return {'v': 'snapv1', 'at': 1, 'lang': lang, 'charts': charts, 'artists': artists,
            'top': {'wk-zh': [snap_pack(x) for x in zh[:30]], 'wk-west': [snap_pack(x) for x in en[:30]], 'wk-jk': [snap_pack(x) for x in jk], 'wk-new': [snap_pack(x) for x in zh if x.get('nw')], 'wk-up': [snap_pack(x) for x in zh if x.get('up')]}}


def pool_items(side):
    mk = ['cn', 'cn', 'cn', 'jp-kr', 'west'] if side == 'cn' else ['west', 'west', 'west', 'jp-kr', 'cn']
    tags = ['pop', 'rock', 'hiphop', 'electronic', 'jazz', 'folk', 'classical']
    out = []
    for i in range(120):
        m = mk[i % 5]
        out.append({'id': 'pool:%s%03d' % (side, i), 'title': 'Pool %s Song %d' % (m, i), 'artist': 'Pool Artist %s%d' % (m[:2].upper(), (i // 5) % 12), 'cover': '', 'dur': 180 + i % 40, 'rank': i % 50 + 1, 'market': m, 'tags': [tags[i % 7]], 'from': 'Test'})
    return out


# ---- the story podcasts and the audiobooks of /api/listen (for a page that sends caps=resolve; /__listen?v2=1&ab=ok|down|empty|slow)
STORY_GROUPS = (('st-mystery', '悬疑怪谈', 'Mystery'), ('st-crime', '真实罪案', 'True crime'), ('st-hot-ximalaya', '喜马拉雅 · 故事热门', 'Ximalaya · hot stories'), ('st-hot-xiaoyuzhou', '小宇宙 · 故事热门', 'Xiaoyuzhou · hot stories'),
                ('st-hot-lizhi', '荔枝FM · 故事热门', 'Lizhi FM · hot stories'))
AB_STYLES = [{'id': 'classic', 'name': '经典名著', 'name_en': 'Classics'}, {'id': 'story', 'name': '故事悬疑', 'name_en': 'Stories & mystery'}, {'id': 'fairy', 'name': '童话寓言', 'name_en': 'Fairy tales & fables'},
             {'id': 'guoxue', 'name': '国学经典', 'name_en': 'Chinese classics'}]
AB_BOOKS = [  # id, title, English title, author, narrator, language, styles, hot, chapters, cover
    ('cn-hlm', '红楼梦', 'Dream of the Red Chamber', '曹雪芹', '男中音朗读', 'zh', ['guoxue', 'classic'], 1, 30, ''),
    ('lv-200', '爱丽丝梦游仙境', "Alice's Adventures in Wonderland", 'Lewis Carroll', 'LibriVox 志愿者', 'en', ['fairy', 'classic'], 2, 12, 'https://img.example/alice.jpg'),
    ('lv-314', '福尔摩斯探案集：冒险史', 'Adventures of Sherlock Holmes', 'Arthur Conan Doyle', 'LibriVox 志愿者', 'en', ['story'], 3, 12, ''),
    ('cn-lz', '聊斋志异', 'Strange Tales from a Chinese Studio', '蒲松龄', 'AI 朗读', 'zh', ['guoxue', 'story'], 4, 8, '')]


def story_group(gid, lang='zh'):
    names = {g[0]: g for g in STORY_GROUPS}
    if gid not in names:
        return None
    sounds = ['/ep1.wav', '/ep2.wav', '/ep3.wav']
    plat = {'st-hot-ximalaya': 'ximalaya', 'st-hot-xiaoyuzhou': 'xiaoyuzhou', 'st-hot-lizhi': 'lizhi'}.get(gid, 'ximalaya')
    items = [{'id': 'pc:%s-%d' % (gid, i), 'title': 'Story episode %d of %s' % (i, gid[3:]), 'artist': 'Story show %s%d' % (gid[3:6], i), 'cover': ('https://img.example/st%d.jpg' % i) if i % 2 == 0 else '', 'dur': 1200 + i * 60, 'mode': 'stream',
              'audio': POD + sounds[i % 3], 'url': 'https://podcasts.apple.com/cn/podcast/x/id%d' % (7000 + i), 'lic': '', 'from': 'Apple Podcasts', 'date': '2026-11-%02d' % (5 - i % 5), 'show': str(90000 + i), 'plat': plat} for i in range(8)]          # (Apple's number of the show, five digits: the page asks Apple's directory for the show first)
    return {'id': gid, 'name': names[gid][1], 'name_en': names[gid][2], 'kind': 'list', 'type': 'podcast', 'net': 'cn', 'region': 'cn', 'lang': 'zh', 'sub': '来源：Apple Podcasts', 'sub_en': 'From Apple Podcasts', 'items': items}


def ab_public(row, chapters=False):
    bid, zh, en, au, nar, lg, st, hot, n, cover = row
    sounds, durs = ['/ep1.wav', '/ep2.wav', '/ep3.wav'], (12, 9, 6)
    b = {'id': bid, 'title': zh, 'title_en': en, 'author': au, 'narrator': nar, 'lang': lg, 'style': st, 'rights': 'public-domain', 'net': 'global' if bid.startswith('lv-') else 'cn', 'source': 'librivox' if bid.startswith('lv-') else 'ximalaya.com', 'cover': cover, 'summary': 'The summary of %s.' % en,
         'n': n, 'secs': sum(durs[i % 3] for i in range(n)), 'hot': hot, 'url': ''}
    if chapters:
        b['chapters'] = [{'n': i + 1, 'title': ('第%d回 %s' % (i + 1, zh)) if lg == 'zh' else 'Chapter %d' % (i + 1), 'audio': POD + sounds[i % 3], 'dur': durs[i % 3]} for i in range(n)]
    return b


def listen_group(gid, mode, lang='zh'):
    """The songs of one list as /api/listen?g=ID says them (made-up songs; the sounds are the fake podcast's tones, so they really play); None for a list there is not."""
    ids = [x['id'] for x in listen_index('ok')['groups'] if isinstance(x, dict)]
    if mode == 'junk' and gid in ('good', 'good2', 'goodpod'):
        return {'id': gid, 'name': '好的', 'name_en': 'Good', 'kind': 'style', 'type': 'podcast' if gid == 'goodpod' else 'music', 'sub': '来源：Test', 'sub_en': 'From Test', 'items': [
            {'id': 'x1', 'title': '<img src=x onerror=alert(1)>', 'artist': '<b>a</b>', 'cover': 'http://insecure.example/c.jpg', 'dur': 30, 'mode': 'stream', 'audio': POD + '/ep1.wav', 'url': 'javascript:alert(2)', 'lic': '', 'from': 'x', 'date': 'not a date', 'show': 'x' * 40},
            {'id': 'x2', 'title': 'bad sound', 'mode': 'stream', 'audio': 'javascript:alert(3)', 'url': 'https://example.org/'}, {'id': 'x3', 'title': 'bad mode', 'mode': 'script', 'audio': POD + '/ep1.wav'},
            {'id': '', 'title': 'no id', 'mode': 'embed', 'url': 'https://music.163.com/#/song?id=1'}, 'junk', None]}
    if gid == 'fo-test' and LISTEN['extra']:                                     # songs with several sounds: how the bar goes from one sound to the next (see s_music_failover)
        c = lambda p, k, path, **ex: {'p': p, 'k': k, 'audio': path if path.startswith('http') else POD + path, 'net': ex.pop('net', 'any'), **ex}
        rows = [('Bad first', 200, [c('netease', 'full', '/missing.mp3'), c('audius', 'full', '/ep1.wav')]),                      # the first sound is gone (404): the second plays
                ('Hangs first', 200, [c('bodian', 'full', 'http://127.0.0.1:%s/__hang.wav' % PORT), c('audius', 'full', '/ep2.wav')]),   # the first sound never answers: after a few seconds the second plays
                ('Wrong length', 3000, [c('netease', 'full', '/ep1.wav'), c('audius', 'full', '/ep2.wav')]),                           # the first sound is a few seconds long, the song 50 minutes: the second is tried
                ('Preview then whole', 6, [c('apple', 'preview', '/ep1.wav'), c('audius', 'full', '/ep3.wav')]),                        # a whole sound is tried before a preview (ep3 is 6 seconds long: the length of the song)
                ('Big and small', 12, [c('bodian', 'full', '/ep1.wav', big=True, size=30000000), c('audius', 'full', '/ep2.wav')]),     # on mobile data the small one (ep1 is 12 seconds long)
                ('Only big', 200, [c('bodian', 'full', '/ep3.wav', big=True, size=30000000)]),                                           # on mobile data it is asked for
                ('Only bad', 12, [c('netease', 'full', '/missing2.mp3')]),                                                             # nothing plays: on to the next song
                ('Last one', 200, [c('audius', 'full', '/ep1.wav')])]
        items = [{'id': 'fo:%d' % i, 'title': 'fo %s' % name, 'artist': 'Artist F%d' % i, 'cover': '', 'dur': dur, 'mode': 'stream', 'audio': cs[0]['audio'], 'url': 'https://fo.example/track/%d' % i, 'lic': '', 'from': 'Test', 'cands': cs} for i, (name, dur, cs) in enumerate(rows)]
        return {'id': gid, 'name': '候选音源', 'name_en': 'Candidate sounds', 'kind': 'list', 'type': 'music', 'net': 'cn', 'sub': '来源：Test', 'sub_en': 'From Test', 'items': items}
    if gid not in ids:
        return None
    x = next(y for y in listen_index('ok')['groups'] if y['id'] == gid)
    kind, podcast = x['kind'], x['type'] == 'podcast'
    n = 200 if gid in ('rock', 'pod-hot', 'pc-news') else {'daily': 100, 'hot-cn': 90, 'hot-west': 40, 'kr': 24, 'chill': 18, 'video': 6, 'aup-PLaaa': 20, 'dzp-7001': 50}.get(gid, 100 if kind == 'list' else 40)
    sounds = ['/ep1.wav', '/ep2.wav', '/ep3.wav']
    tag = '%s-%s' % (gid, lang) if podcast or gid == 'daily' else gid                       # (the daily picks and the podcasts of the reader's language are other songs)
    frms = {'daily': ['Deezer', 'Audius', 'Apple Music'], 'hot-cn': ['Apple Music'], 'hot-west': ['Deezer', 'Apple Music'], 'kr': ['Apple Music'], 'rock': ['Deezer', 'Audius', 'Apple Music'], 'chill': ['Audius', 'Apple Music']}.get(gid, ['Deezer'] if kind == 'list' and gid.startswith('dzp') else ['Audius'] if kind == 'list' else ['Deezer', 'Audius'])
    items = []
    for i in range(n):
        if podcast:
            items.append({'id': 'pc:%s-%d' % (gid, i), 'title': 'Episode %d of %s' % (i, tag), 'artist': 'Show %d' % i, 'cover': ('https://img.example/p%d.jpg' % i) if i % 2 == 0 else '', 'dur': 1200 + (i * 53) % 1800, 'mode': 'stream', 'audio': POD + sounds[i % 3],
                          'url': 'https://podcasts.apple.com/us/podcast/x/id%d' % i, 'lic': '', 'from': 'Apple Podcasts', 'date': '2026-10-%02d' % (28 - (i * 7) % 20), 'show': str(1000 + i)})
            continue
        frm = frms[i % len(frms)]
        pv = frm in ('Deezer', 'Apple Music')
        it = {'id': '%s:%s-%d' % (frm[:2].lower(), gid, i), 'title': '%s %s %d' % (tag, WORDS[(i * 7) % 26], i), 'artist': 'Artist %s' % chr(65 + (i * 5) % 26), 'cover': ('https://img.example/%s%d.jpg' % (gid, i)) if i % 2 == 0 else '',
              'dur': 30 if pv else 150 + (i * 37) % 200, 'mode': 'stream', 'audio': POD + sounds[i % 3], 'url': 'https://%s.example/track/%d' % (frm[:2].lower(), i), 'lic': ('%s 30 秒试听' % frm) if pv else frm, 'from': frm}
        if pv:
            it['preview'] = True
        items.append(it)
    if gid == 'rock':
        items[3]['audio'] = POD + '/gone.mp3'                                  # a song whose sound is gone (404): the bar goes on to the next one
        items[3]['title'] = 'rock Gone Track'
    if gid == 'video':
        items = [{'id': 'yt:abcdefghi%02d' % i, 'title': 'Video %d' % i, 'artist': 'Channel %d' % i, 'cover': 'https://i.ytimg.com/vi/x/mq.jpg', 'dur': 0, 'mode': 'embed', 'url': 'https://www.youtube.com/watch?v=abcdefghi%02d' % i, 'from': 'YouTube', 'net': 'global'} for i in range(n)]
    names = list(dict.fromkeys(y['from'] for y in items))
    return {**{k: x[k] for k in ('id', 'name', 'name_en', 'kind', 'type', 'net')}, 'sub': '来源：' + ' · '.join(names), 'sub_en': 'From ' + ' · '.join(names), 'items': items}


HOT = {'down': False, 'fail': set(), 'delay': 0, 'asked': [], 'events': 'ok'}  # events: ok | empty | fail; deterministic event-response control for the browser tests
ANALYTICS = {'enabled': True, 'events': []}
NUMS = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二']


REAL = {                                                                  # rows that look like the real ones (the pages of the "rich" tests): /__hot?real=1
    'bilibili': [{'title': '一个视频', 'url': 'https://www.bilibili.com/video/BV1VvHK6FEV5', 'heat': '播放 94.5 万', 'note': '阿狸', 'img': 'https://i0.hdslb.com/a.jpg', 'body': '视频的简介，足够长的一段文字，用来显示在播放窗里面。' * 2}],
    'weibo': [{'title': '姆巴佩事件', 'url': 'https://s.weibo.com/weibo?q=%23x%23', 'heat': '热度 1070 万', 'note': '爆'}, {'title': 'fail 的话题', 'url': 'https://s.weibo.com/weibo?q=%23f%23', 'heat': '热度 9 万'}],
    'zhihu': [{'title': '一个知乎问题', 'url': 'https://www.zhihu.com/question/2098356191105643056', 'heat': '2800 万热度', 'note': '3365 回答', 'body': '这是问题的摘录，大概有一两句话的长度，用来显示在卡片里面。', 'img': 'https://picx.zhimg.com/a.jpg'}],
    'v2ex': [{'title': '停电了', 'url': 'https://www.v2ex.com/t/1252074', 'heat': '回复 149', 'note': '生活', 'body': '昨天早上'}],
    'github': [{'title': 'o/r', 'url': 'https://github.com/o/r', 'heat': '今日 +1,500 ★', 'note': 'Rust · A tool', 'body': 'A tool'}],
    'netease': [{'title': '季候风 — 王菲', 'url': 'https://music.163.com/#/song?id=300591', 'note': '执迷不悔', 'img': 'https://p2.music.126.net/a.jpg'}],
    'apple_pod_cn': [{'title': '声动早咖啡', 'url': 'https://podcasts.apple.com/cn/podcast/x/id1573189055', 'note': '声动活泼 · 商务', 'img': 'https://is1.example/a.jpg'}],
    'steam': [{'title': '影之刃零', 'url': 'https://store.steampowered.com/app/4115450/', 'heat': '¥268'}],
}
DETAIL_ASKED = []
_https0 = hotdetail._https
hotdetail._https = lambda u: u if str(u).startswith('http://127.0.0.1') else _https0(u)


def fake_get(url, accept='*/*', limit=0, headers=None):
    DETAIL_ASKED.append(url)
    if url.startswith('https://www.v2ex.com/api/topics/show.json'):
        body = json.dumps([{'id': 1252074, 'title': '停电了', 'content': 'x', 'replies': 2, 'member': {'username': 'alice'}, 'node': {'title': '生活'}, 'content_rendered': '<p>昨天早上停电，没有提前通知。</p>'}])
    elif url.startswith('https://www.v2ex.com/api/replies/show.json'):
        body = json.dumps([{'member': {'username': 'bob'}, 'content_rendered': '<p>第一条回复的内容</p>'}])
    elif url.startswith('https://raw.githubusercontent.com/o/r/HEAD/README.md'):
        body = '# Hello repo\n\nA short readme.\n\n![pic](https://img.example/a.png)\n\n[docs](docs/x.md)\n'
    elif url.startswith('https://news-at.zhihu.com/api/4/news/'):
        body = json.dumps({'title': '日报的一篇', 'image': 'https://pic.zhimg.com/x.jpg', 'body': '<div class="answer"><p>日报的正文。</p></div>'})
    elif url.startswith('https://www.bing.com/news/search'):
        if 'fail' in url:
            raise agg.Refused('现在连不上', 'down', 500)
        item = lambda t, u, s: '<item><title>%s</title><link>http://www.bing.com/news/apiclick.aspx?url=%s&amp;c=1</link><description>%s的一句摘要</description><pubDate>Mon, 26 Oct 2026 10:00:00 GMT</pubDate><News:Source xmlns:News="x">%s</News:Source></item>' % (t, u, t, s)
        body = ('<?xml version="1.0" encoding="utf-8"?><rss version="2.0"><channel><title>x</title>' + item('第一篇相关报道', 'http%3a%2f%2f127.0.0.1%3a8850%2fa%2f1', '来源甲')
                + item('第二篇相关报道', 'http%3a%2f%2f127.0.0.1%3a8850%2fa%2f2', '来源乙') + '</channel></rss>')
    else:
        raise agg.Refused('没有', 'no', 404)
    return url, {'content-type': 'text/plain; charset=utf-8'}, body.encode('utf-8')


hotdetail._get = fake_get
hotdetail.DETAILS = [(rx, (lambda m: {'kind': 'podcast', 'title': 'English Learning Show', 'feed': 'http://127.0.0.1:8843/feed.xml', 'image': '', 'content': '', 'meta': 'Tester · 商务 · 4 集'}) if 'podcasts' in rx.pattern else fn)
                     for rx, fn in hotdetail.DETAILS]


def fake_entries(pid, now=None, env=None, region='', timeout=None, period='day'):
    HOT['asked'].append(pid + (':' + region if region else ''))
    if HOT.get('real') and pid in REAL:
        return [hotapi._norm(r) for r in REAL[pid]], time.time() - 120
    if HOT['delay']:
        time.sleep(HOT['delay'] / 1000)
    if pid in HOT['fail']:
        raise agg.Refused('网站返回了错误（HTTP 500）', 'The site answered with HTTP 500')
    spec = hotapi.platforms(env)[pid]
    heat = ['1.2 万', '9000', '800'] + [''] * 9
    rows = [{'title': '项目 %s%s %s' % (pid, (' ' + region) if region else '', NUMS[i]), 'url': 'https://example.org/%s/%d' % (pid, i + 1), 'heat': heat[i], 'note': ('说明 %s' % pid) if i == 0 else '',
             'alt': ('https://example.org/%s/talk' % pid) if i == 0 and pid in ('hackernews', 'lobsters') else '', 'date': '' if spec['ranked'] else '2026-10-26'} for i in range(12)]
    return rows, time.time() - 120


hotapi.entries = fake_entries
STAT = {'off': False, 'log': []}                                        # off: answer "not configured"; log: what the page posted
ENV['STAT_DAILY_EVENTS'] = '5000'
CHECKS = []                                                             # the "check" requests (they create nothing)
SUBMITS = []                                                            # what the page sent to the (fake) submission service
SUBMIT = {'limit': None}                                                # accepted per "day"; None: no limit
IMG = {'log': [], 'mode': 'ok'}                                     # the fake relay of the thumbnails (/api/img): what the page asked for, and whether it answers
PNG1 = __import__('base64').b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==')
FEEDBACK = {'on': True, 'mode': 'ok', 'log': []}                        # the fake feedback service: set up or not, how it answers, what the page sent
PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8840


class H(BaseHTTPRequestHandler):
    def route(self, method):
        p = urlsplit(self.path)
        if p.path == '/api/recommend' and method == 'OPTIONS':
            self.send_response(204); self.cors(); self.end_headers(); return
        if p.path == '/api/recommend' and method == 'POST':
            raw = self.rfile.read(int(self.headers.get('Content-Length') or 0))
            try: events = json.loads(raw).get('events', [])
            except (ValueError, AttributeError): events = []
            ANALYTICS['events'].extend(events)
            return self.reply(200, {'ok': True, 'accepted': len(events)})
        if p.path == '/api/recommend' and method == 'GET':
            # Deliberately reverse the fixture: the preview proves the page uses API order.
            fixture = os.path.join(os.path.dirname(__file__), '..', 'fixtures', 'directory.base.json')
            with open(fixture, encoding='utf-8') as source:
                items = json.load(source).get('items', [])
            return self.reply(200, {'ok': True, 'items': [{'content_key': 'dir:' + str(it['id'])} for it in reversed(items[:40])],
                                    'next_cursor': None, 'request_id': '00000000-0000-4000-8000-000000000001', 'strategy_version': 'featured-v1-demo'})
        if p.path == '/api/analytics/config' and method == 'GET':
            if not ANALYTICS['enabled']:
                return self.reply(200, {'ok': True, 'experiment': {'id': 'hot-layout-v1', 'status': 'off', 'allocation': {}, 'variants': []}})
            return self.reply(200, {'ok': True, 'experiment': {'id': 'hot-layout-v1', 'status': 'active', 'allocation': {'control': 50, 'treatment': 50}, 'variants': [{'id': 'control', 'label': 'Cards'}, {'id': 'treatment', 'label': 'Compact'}]}})
        if p.path == '/api/analytics/events':
            if method == 'OPTIONS':
                self.send_response(204); self.cors(); self.end_headers(); return
            if method != 'POST': return self.reply(405, {'ok': False, 'error': 'method'})
            try: payload = json.loads(self.rfile.read(int(self.headers.get('Content-Length') or 0)) or b'{}')
            except (ValueError, TypeError): payload = {}
            events = payload.get('events', []) if isinstance(payload, dict) else []
            if isinstance(events, list): ANALYTICS['events'].extend(x for x in events if isinstance(x, dict))
            return self.reply(200, {'ok': True, 'accepted': len(events) if isinstance(events, list) else 0})
        if p.path == '/__analytics':
            q = parse_qs(p.query)
            if q.get('reset'): ANALYTICS['events'].clear()
            if 'enabled' in q: ANALYTICS['enabled'] = q['enabled'][0] != '0'
            return self.json({'ok': True, 'enabled': ANALYTICS['enabled']})
        if p.path == '/__analytics_events': return self.json(ANALYTICS['events'])
        if p.path == '/api/feed':
            if method == 'POST':                                             # a stand-in for the RSSHub of the directory: rsshub://fake/ok answers like the made-up blog's feed, rsshub://fake/down says RSSHub is not set up
                n = int(self.headers.get('Content-Length') or 0); raw_body = self.rfile.read(n) if n else b''
                try: body = json.loads(raw_body or b'{}')
                except ValueError: body = {}
                u = str(body.get('url') or '') if isinstance(body, dict) else ''
                if isinstance(body, dict) and body.get('action') == 'discover' and u.startswith('rsshub://fake/'):
                    if u.endswith('/down'): return self.reply(200, {'ok': False, 'error': 'rsshub_config', 'message': '这个站点没有配置 RSSHub', 'message_en': 'RSSHub is not set up on this site'})
                    d = feedapi.discover('http://127.0.0.1:8841/blog/feed.xml?r=rsshub', ENV)
                    return self.reply(200, dict({'ok': True}, **d))
                self.rfile = io.BytesIO(raw_body)                            # (the real handler reads the body itself)
            return feedapi.respond(self, ENV, method)
        if p.path == '/api/submit':                                          # a stand-in for the submission service: addresses with "listed" / "pending" in them are answered like the real one
            if method == 'OPTIONS':
                self.send_response(204)
                self.cors()
                self.end_headers()
                return
            n = int(self.headers.get('Content-Length') or 0)
            try:
                payload = json.loads(self.rfile.read(n) or b'{}')
            except ValueError:
                payload = {}
            url = str(payload.get('url') or '')
            if payload.get('kind') == 'check':                                    # "check": what the bot would make of the address (nothing is created)
                CHECKS.append(payload)
                if payload.get('what') == 'url':
                    repo = 'github.com' in url
                    return self.reply(200, {'ok': True, 'result': {'what': 'url', 'kind': 'repo' if repo else 'feed', 'kind_zh': 'GitHub 仓库书架' if repo else '订阅源书架（整个网站 / 博客 / 频道）', 'kind_en': 'GitHub repository shelf' if repo else 'Feed shelf (a whole site, blog or channel)',
                                                          'name': '测试站', 'source': url, 'found': 3, 'lang': 'zh', 'description': '', 'license': '', 'tags': [], 'latest': [], 'warnings': [], 'unread': False}})
                return self.reply(400, {'ok': False, 'error': 'x', 'message': 'x', 'message_en': 'x'})
            SUBMITS.append(payload)
            if payload.get('rights') is not True:
                return self.reply(400, {'ok': False, 'error': 'rights', 'message': '请勾选“我有权发布这些内容”', 'message_en': 'Please confirm the rights'})
            if 'listed' in url:
                return self.reply(409, {'ok': False, 'error': 'listed', 'message': '这个网址已经在目录里了', 'message_en': 'This address is in the directory already'})
            if 'pending' in url:
                return self.reply(409, {'ok': False, 'error': 'pending', 'message': '这个网址已经提交过了，正在审核', 'message_en': 'This address is waiting for review already'})
            accepted = sum(1 for x in SUBMITS[:-1] if x.get('_ok'))
            if SUBMIT['limit'] is not None and accepted >= SUBMIT['limit']:
                SUBMITS[-1]['_rate'] = True
                return self.reply(429, {'ok': False, 'error': 'rate', 'message': '今天提交得太多了，请明天再试', 'message_en': 'Too many submissions today; please try again tomorrow'})
            SUBMITS[-1]['_ok'] = True
            return self.reply(200, {'ok': True, 'status': 'queued', 'kind': 'feed'})
        if p.path == '/api/feedback':                                         # a stand-in for the feedback service (the real one is tested in shelf-directory): GET says whether it is set up, POST keeps what the page sent
            if method == 'OPTIONS':
                self.send_response(204)
                self.cors()
                self.end_headers()
                return
            if method == 'GET':
                return self.reply(200, {'ok': True, 'service': 'shelf-feedback', 'configured': FEEDBACK['on']})
            n = int(self.headers.get('Content-Length') or 0)
            try:
                payload = json.loads(self.rfile.read(n) or b'{}')
            except ValueError:
                payload = {}
            FEEDBACK['log'].append(payload)
            if FEEDBACK['mode'] == 'rate':
                return self.reply(429, {'ok': False, 'error': 'rate', 'message': '今天发得够多了，明天再来', 'message_en': 'That is enough for today; come back tomorrow'})
            if FEEDBACK['mode'] == 'bad':
                return self.reply(400, {'ok': False, 'error': 'request', 'message': '请求格式不对（内容不能为空，最多 1000 字）', 'message_en': 'Bad request (write something; at most 1000 characters)'})
            if FEEDBACK['mode'] == 'down':
                return self.reply(503, {'ok': False, 'error': 'storage', 'message': '反馈服务暂时不可用', 'message_en': 'Feedback is unavailable for the moment'})
            return self.reply(200, {'ok': True})
        if p.path == '/__fb':                                                 # ?on=0|1&mode=ok|rate|bad|down ; /__fb?reset=1 forgets what was sent
            q = parse_qs(p.query)
            if q.get('reset'):
                FEEDBACK['log'].clear()
            if q.get('on'):
                FEEDBACK['on'] = q['on'][0] == '1'
            if q.get('mode'):
                FEEDBACK['mode'] = q['mode'][0]
            return self.json({'on': FEEDBACK['on'], 'mode': FEEDBACK['mode'], 'log': FEEDBACK['log']})
        if p.path == '/__pidx':
            q = parse_qs(p.query)
            if (q.get('on') or [''])[0] == '1': PIDX['env'] = {'PODCASTINDEX_KEY': 'fake-key', 'PODCASTINDEX_SECRET': 'fake-secret'}
            elif (q.get('on') or [''])[0] == '0': PIDX['env'] = {}
            if q.get('reset'): PIDX['calls'].clear(); import music_cache; music_cache.MEM.clear()
            return self.json({'ok': True, 'on': bool(PIDX['env']), 'calls': PIDX['calls']})
        if p.path == '/apple/lookup':                                          # a stand-in for Apple's public directory (itunes.apple.com/lookup, open to any page): a show, or its episodes (the newest 200 at most)
            q = parse_qs(p.query); aid = (q.get('id') or [''])[0]; ent = (q.get('entity') or [''])[0]
            AP = {'91002': ('Blocked Show', 'Hidden', 'https://feed.xyzfm.space/abcdef', 12, 12), '91003': ('Huge Show', 'Many', POD + '/gone.xml', 300, 200), '90001': ('Story show mys1', 'Tales', POD + '/long.xml', 25, 25), '90003': ('Story show mys3', 'Tales', 'https://feed.xyzfm.space/q3', 12, 12)}
            if aid not in AP:
                return self.reply(200, {'resultCount': 0, 'results': []})
            name, who, feed, count, given = AP[aid]
            show = {'kind': 'podcast', 'collectionId': int(aid), 'collectionName': name, 'artistName': who, 'feedUrl': feed, 'artworkUrl600': 'https://img.example/%s.jpg' % aid, 'trackCount': count}
            rows = [show]
            if ent == 'podcastEpisode':
                for i in range(given):                                          # the newest first, as Apple gives them; the sound has a Xiaoyuzhou-like address (/track/<24 hex>/...)
                    n = count - i
                    rows.append({'kind': 'podcast-episode', 'trackId': 5000000 + int(aid) * 1000 + n, 'trackName': '%s ep %d' % (name.split(' ')[0], n), 'releaseDate': '2026-11-%02dT08:00:00Z' % max(1, 25 - i // 7), 'trackTimeMillis': (5 + n % 3) * 1000,
                                 'episodeUrl': POD + '/track/625635587bfca4e73e990703/e%d/ep%d.wav' % (n, 1 + n % 3), 'trackViewUrl': 'https://podcasts.apple.com/cn/podcast/x/id%s?i=%d' % (aid, 5000000 + n)})
            return self.reply(200, {'resultCount': len(rows), 'results': rows})
        if p.path == '/api/listen' and (parse_qs(p.query).get('pidx') or [''])[0]:
            status, ctype, body, cache = listen.handle(parse_qs(p.query), dict(PIDX['env']))
            self.send_response(status); self.send_header('Content-Type', ctype); self.cors(); self.send_header('Content-Length', str(len(body))); self.end_headers(); self.wfile.write(body)
            return
        if p.path == '/api/listen':                                           # today's listening: /__listen?mode=ok|down|junk|empty&delay=ms&fail=ID
            q = parse_qs(p.query)
            gid = (q.get('g') or [''])[0]
            if 'HeadlessChrome' in (self.headers.get('User-Agent') or ''):         # (only the test browser is counted: a page the user has open on the same rig does not disturb the tests)
                LISTEN['asked'] += 1
                LISTEN['log'].append(gid + ('@en' if (q.get('lang') or [''])[0].startswith('en') else ''))
            if LISTEN['mode'] == 'down':
                return self.reply(503, {'ok': False, 'error': 'down'})
            if LISTEN['delay']:
                time.sleep(LISTEN['delay'] / 1000)
            if LISTEN['mode'] in ('real', 'real0'):                                # the real service on the real sources (real0: without the direct play of NetEase)
                env = {k: v for k, v in os.environ.items() if k in ('JAMENDO_CLIENT_ID', 'YOUTUBE_API_KEY', 'YOUTUBE_REGION')}
                if LISTEN['mode'] == 'real':
                    env['LISTEN_NETEASE_DIRECT'] = '1'
                status, ctype, body, cache = listen.handle(q, env)
                self.send_response(status)
                self.send_header('Content-Type', ctype)
                self.cors()
                self.send_header('Content-Length', str(len(body)))
                self.end_headers()
                self.wfile.write(body)
                return
            lang = 'en' if (q.get('lang') or [''])[0].startswith('en') else 'zh'
            if LISTEN['v2'] and LISTEN['mode'] == 'ok':
                caps = (q.get('caps') or [''])[0].split(',')
                region = (q.get('region') or [''])[0]
                region = region if region in ('cn', 'global') else ('cn' if lang == 'zh' else 'global')
                UA = 'HeadlessChrome' in (self.headers.get('User-Agent') or '')
                if (q.get('search') or [''])[0]:
                    word = (q.get('search') or [''])[0]
                    if UA:
                        LISTEN['log2'].append('search:' + word)
                    if LISTEN['search'] == 'down':
                        return self.reply(503, {'ok': False, 'error': 'down'})
                    if LISTEN['search'] == 'slow':
                        time.sleep(1.2)
                    items = [] if LISTEN['search'] == 'empty' else search_items(word)
                    art = artist_of(word)
                    pend = LISTEN['search'] == 'pending' and art                                                   # (the lookup of the artist is not done yet: the answer says so and has no artist)
                    return self.reply(200, {'ok': True, 'q': word, 'items': items, **({'partial': True} if LISTEN['search'] == 'partial' else {}), **({'artist': {'name': art['name'], 'cover': art['cover']}} if art and items and not pend else {}), **({'artist_pending': True} if pend else {})})
                if (q.get('artist') or [''])[0]:
                    word = (q.get('artist') or [''])[0]
                    if UA:
                        LISTEN['log2'].append('artist:' + word)
                    if LISTEN.get('artist') == 'down':
                        return self.reply(502, {'ok': False, 'error': 'empty'})
                    if not artist_of(word):
                        return self.reply(200, {'ok': True, 'q': word, 'artist': None, 'songs': [], 'lists': []})
                    return self.reply(200, {'ok': True, 'q': word, **artist_page()})
                if (q.get('plist') or [''])[0]:
                    pid = (q.get('plist') or [''])[0]
                    if UA:
                        LISTEN['log2'].append('plist:' + pid)
                    return self.reply(200, {'ok': True, 'items': plist_items()})
                if (q.get('psearch') or [''])[0]:
                    word = (q.get('psearch') or [''])[0]
                    if UA:
                        LISTEN['log2'].append('psearch:' + word)
                    shows = [{'id': '1234567', 'name': 'Test Podcast Show', 'artist': 'Tester', 'cover': 'https://img.example/pod.jpg', 'feed': POD + '/feed.xml', 'n': 12}, {'id': '1234568', 'name': 'Another Podcast', 'artist': 'Other', 'cover': '', 'feed': POD + '/feed.xml?b=1', 'n': 3}] if 'pod' in word.lower() else []
                    if word.lower().startswith('long'):                      # a show with 25 episodes (its page lists ten, then ten more)
                        shows = [{'id': '1234569', 'name': 'Long Podcast', 'artist': 'Many', 'cover': 'https://img.example/long.jpg', 'feed': POD + '/long.xml', 'n': 25}]
                    elif word.lower().startswith('blocked'):                 # a show of Xiaoyuzhou: its feed address is the one that gives a "403" page, Apple's directory has the episodes
                        shows = [{'id': '91002', 'name': 'Blocked Show', 'artist': 'Hidden', 'cover': 'https://img.example/bl.jpg', 'feed': 'https://feed.xyzfm.space/abcdef', 'n': 12}]
                    elif word.lower().startswith('huge'):                    # 300 episodes, the feed is gone: Apple's directory gives the newest 200
                        shows = [{'id': '91003', 'name': 'Huge Show', 'artist': 'Many', 'cover': '', 'feed': POD + '/gone.xml', 'n': 300}]
                    elif word.lower().startswith('vlong'):                   # 80 episodes in its feed: the page reads thirty, the rest when "from the start" is chosen
                        shows = [{'id': '91004', 'name': 'VLong Podcast', 'artist': 'Lots', 'cover': '', 'feed': POD + '/vlong.xml', 'n': 80}]
                    elif word.lower().startswith('story show'):              # the show of an episode of a story list, looked up by its name: found when the name ends in an odd digit, else not found
                        shows = [{'id': '1234570', 'name': word, 'artist': '', 'cover': '', 'feed': POD + '/long.xml', 'n': 25}] if word[-1:] in ('1', '3') else []
                    return self.reply(200, {'ok': True, 'q': word, 'shows': shows})
                if (q.get('resolve') or [''])[0]:
                    title = (q.get('t') or [''])[0]
                    fresh = (q.get('fresh') or [''])[0] == '1'
                    LISTEN['qs'].append('%s|%s' % (title, (q.get('q') or [''])[0]))
                    if UA:
                        LISTEN['log2'].append('resolve:' + title + (':fresh' if fresh else ''))
                    nc = bool((q.get('nc') or [''])[0])
                    if UA:
                        LISTEN['nc'].append('%s|%s|%s' % (title, 'fresh' if fresh else '-', 'nc' if nc else '-'))
                    if LISTEN['rs'] == 'cdn' and not nc:                   # a CDN in between: the same address gets the answer that it kept (a preview only); only an address made new (nc=) reaches the service
                        return self.reply(200, {'ok': True, 'id': (q.get('id') or [''])[0], 'ttl': 60, 'cands': [{'p': 'deezer', 'k': 'preview', 'audio': POD + '/ep3.wav', 'net': 'any', 'lic': 'Deezer 30 秒试听'}]})
                    if LISTEN['rs'] == 'miss1' and not fresh:              # the first question comes back with a preview only (the source of whole songs was slow for a moment); the second (fresh=1) has the whole song
                        return self.reply(200, {'ok': True, 'id': (q.get('id') or [''])[0], 'ttl': 60, 'cands': [{'p': 'deezer', 'k': 'preview', 'audio': POD + '/ep3.wav', 'net': 'any', 'lic': 'Deezer 30 秒试听'}]})
                    if LISTEN['rs'] == 'down':
                        return self.reply(503, {'ok': False, 'error': 'down'})
                    if LISTEN['rs'] == 'slow':
                        time.sleep(1.5)
                    if LISTEN['rs'] == 'none' or 'Nothing' in title:
                        return self.reply(200, {'ok': True, 'id': (q.get('id') or [''])[0], 'ttl': 60, 'cands': []})
                    cand = {'p': 'bodian', 'k': 'full', 'audio': POD + '/ep1.wav', 'net': 'cn', 'lyr': True, 'lic': '波点音乐'}
                    if LISTEN['rs'] == 'big':
                        cand.update(big=True, size=31457280)
                    if LISTEN['rs'] == 'short':
                        cand['ttl_test'] = True
                    body = {'ok': True, 'id': (q.get('id') or [''])[0], 'ttl': 2 if LISTEN['rs'] == 'short' else 600, 'cands': [cand]}
                    if LISTEN['rs'] != 'nolyr':
                        body['lyrics'] = {'fmt': 'lrc', 'text': LRC, 'from': '波点音乐'}
                    return self.reply(200, body)
                if (q.get('home') or [''])[0]:
                    if UA:
                        LISTEN['log2'].append('home')
                    if LISTEN['snap'] != 'ok':
                        return self.reply(404, {'ok': False, 'error': 'nosnap', 'message': '还没有建好的目录', 'message_en': 'No catalogue was built yet'})
                    return self.reply(200, {'ok': True, 'home': snap_home(lang)})
                if (q.get('pool') or [''])[0] in SNAP_SHARDS:
                    shard = (q.get('pool') or [''])[0]
                    if UA:
                        LISTEN['log2'].append('shard:' + shard)
                    if LISTEN['snap'] != 'ok':
                        return self.reply(404, {'ok': False, 'error': 'nosnap', 'message': '还没有建好的目录', 'message_en': 'No catalogue was built yet'})
                    return self.reply(200, {'ok': True, 'v': 'snapv1', 'items': [snap_song(shard, n) for n in range(SNAP_N[shard])]})
                if (q.get('resolve_many') or [''])[0]:
                    ts, ids = q.get('t') or [], q.get('id') or []
                    if UA:
                        LISTEN['log2'].append('many:%d' % len(ts))
                    out = []
                    for i, title in enumerate(ts[:12]):
                        if 'Nothing' in title:
                            out.append({'ok': False, 'id': ids[i] if i < len(ids) else ''})
                        else:
                            out.append({'ok': True, 'id': ids[i] if i < len(ids) else '', 'ttl': 600, 'cands': [{'p': 'bodian', 'k': 'full', 'audio': POD + '/ep1.wav', 'net': 'cn', 'lyr': True, 'lic': '波点音乐'}]})
                    return self.reply(200, {'ok': True, 'items': out})
                if (q.get('pool') or [''])[0]:
                    side = (q.get('pool') or [''])[0]
                    if UA:
                        LISTEN['log2'].append('pool:' + side)
                    if LISTEN['pool'] == 'down':
                        return self.reply(503, {'ok': False, 'error': 'down'})
                    return self.reply(200, {'ok': True, 'updated': 0, **({'stale': True} if LISTEN['pool'] == 'stale' else {}), 'items': pool_items(side) if side in ('cn', 'global') else []})
                if (q.get('books') or [''])[0]:
                    if UA:
                        LISTEN['log2'].append('books')
                    if LISTEN['ab'] == 'down':
                        return self.reply(503, {'ok': False, 'error': 'down'})
                    if LISTEN['ab'] == 'slow':
                        time.sleep(1.2)
                    return self.reply(200, {'ok': True, 'styles': AB_STYLES, 'books': [] if LISTEN['ab'] == 'empty' else [ab_public(r) for r in AB_BOOKS]})
                if (q.get('book') or [''])[0]:
                    bid = (q.get('book') or [''])[0]
                    if UA:
                        LISTEN['log2'].append('book:' + bid)
                    if LISTEN['ab'] == 'down':
                        return self.reply(502, {'ok': False, 'error': 'down'})
                    if LISTEN['ab'] == 'slow':
                        time.sleep(1.2)
                    row = next((r for r in AB_BOOKS if r[0] == bid), None)
                    if row is None:
                        return self.reply(404, {'ok': False, 'error': 'none'})
                    return self.reply(200, {'ok': True, **({'stale': True} if LISTEN['ab'] == 'stale' else {}), 'book': ab_public(row, True)})
                if 'resolve' in caps:
                    if gid.startswith('st-'):
                        g = story_group(gid, lang)
                        return self.reply(200, {'ok': True, 'date': '2026-10-28', 'updated': 0, 'group': g}) if g and lang == 'zh' else self.reply(404, {'ok': False, 'error': 'none'})
                    if not gid:
                        if UA:
                            LISTEN['log2'].append('index:' + region)
                        return self.reply(200, listen_index_v2(lang, region))
                    if gid == 'dy-hot':
                        return self.reply(200, {'ok': True, 'date': '2026-10-28', 'updated': 0, 'group': dy_group()})
                    if gid in [w[0] for w in WEEK] and LISTEN['snap'] == 'ok':
                        wzh, wen = [(w[1], w[2]) for w in WEEK if w[0] == gid][0]
                        items = [{'id': o['i'], 'title': o['t'], 'artist': o['a'], 'cover': '', 'dur': o['d'], 'mode': 'stream', 'audio': o.get('u', ''), 'url': '', 'lic': '', 'from': '', 'lang': 'zh', **({} if o.get('u') else {'resolve': True}), 'cands': []} for o in (snap_song('zh', n) for n in range(40))]
                        return self.reply(200, {'ok': True, 'date': '2026-10-28', 'updated': 0, 'group': {'id': gid, 'name': wzh, 'name_en': wen, 'kind': 'chart', 'type': 'music', 'net': 'cn', 'region': 'cn', 'lang': 'zh', 'items': items}})
            if not gid:
                return self.reply(200, listen_index(LISTEN['mode'], lang))
            if LISTEN['mode'] == 'empty' or gid in LISTEN['fail']:
                return self.reply(502, {'ok': False, 'error': 'empty', 'message': '这个榜单现在读不到', 'message_en': 'This list cannot be read right now'})
            g = listen_group(gid, LISTEN['mode'], lang)
            if g is None:
                return self.reply(404, {'ok': False, 'error': 'none', 'message': '没有这个榜单', 'message_en': 'No such list'})
            return self.reply(200, {'ok': True, 'date': '2026-10-28', 'updated': 0, 'group': g})
        if p.path == '/__hang.wav':                                           # a sound that never comes: the bar gives it up after a few seconds
            time.sleep(40)
            return
        if p.path == '/__listen':
            q = parse_qs(p.query)
            LISTEN['extra'] = q.get('extra', [''])[0] == '1'
            LISTEN['mode'] = q.get('mode', ['ok'])[0]
            LISTEN['delay'] = int(q.get('delay', ['0'])[0] or 0)
            LISTEN['fail'] = {x for x in q.get('fail', [''])[0].split(',') if x}
            LISTEN['v2'] = q.get('v2', [''])[0] == '1'                      # the newer questions (caps=resolve, search, resolve, pool)
            LISTEN['rs'] = q.get('rs', ['ok'])[0]                           # resolve: ok | none | down | big | slow | nolyr | short (an address that is good for 2 seconds) | cdn (the answer without nc= is a preview only)
            LISTEN['sbod'] = q.get('sbod', [''])[0] == '1'                  # the songs of the search that are made for the choice of a source: with a Bodian sound too
            LISTEN['search'] = q.get('search', ['ok'])[0]                    # search: ok | partial | down | empty | slow
            LISTEN['artist'] = q.get('artist', ['ok'])[0]                   # artist: ok | down
            LISTEN['pool'] = q.get('pool', ['ok'])[0]                       # pool: ok | stale | down
            LISTEN['ab'] = q.get('ab', ['ok'])[0]                           # the audiobooks: ok | down | empty | slow | stale
            LISTEN['snap'] = 'ok' if q.get('snap', [''])[0] in ('1', 'ok') else ''     # the catalogue of music_catalog.py: ?home=1 and ?pool=zh|yue|ja|ko|en|ins (without it: 404 "nosnap", as a service with no catalogue built)
            if q.get('reset'):
                LISTEN['asked'] = 0
                LISTEN['log'].clear()
                LISTEN['log2'].clear(); LISTEN['qs'].clear(); LISTEN['nc'].clear()
            return self.json({'ok': True})
        if p.path == '/__listen_log2':
            return self.json(LISTEN['log2'])
        if p.path == '/__listen_nc':                                       # every resolve question of the page: title|fresh|nc
            return self.json(LISTEN['nc'])
        if p.path == '/__listen_qs':                                       # the quality (q=) of every resolve question the page asked
            return self.json(LISTEN['qs'])
        if p.path == '/__listen_asked':
            return self.json(LISTEN['asked'])
        if p.path == '/__listen_log':
            return self.json(LISTEN['log'])
        if p.path == '/api/hot/events':
            if HOT['down'] or HOT['events'] == 'fail':
                return self.reply(503, {'ok': False, 'error': 'events_down'})
            if HOT['delay']:
                time.sleep(HOT['delay'] / 1000)
            if HOT['events'] == 'empty':
                return self.reply(200, {'ok': True, 'updated': int(time.time()), 'events': []})
            lang = parse_qs(p.query).get('lang', ['zh'])[0]
            now = int(time.time())
            events = [
                {'id': 'iran-israel', 'title': '伊以局势持续发展' if lang != 'en' else 'Iran–Israel tensions continue', 'category': 'world', 'last_updated': now - 90, 'source_count': 3, 'trend': 'rising', 'items': [
                    {'title': '外交与安全局势最新进展', 'url': 'https://example.org/world/iran-israel', 'source': 'Example World Desk', 'published_at': now - 120, 'excerpt': '多家来源持续更新相关报道，事件仍在发展中。'},
                    {'title': 'Regional situation update', 'url': 'https://example.net/world/iran-israel', 'source': 'Example Global News', 'published_at': now - 240, 'excerpt': 'A second source reports new developments.'}],
                 'evidence': {'source_domain_count': 2, 'headline_cluster_count': 2, 'official_source_candidates': 1, 'label': 'multiple_headline_clusters_unverified', 'cluster_method': 'normalized_exact_headline', 'sample_size': 2},
                 'timeline': [
                    {'id': 'report:101', 'at': now - 120, 'time_basis': 'published_at', 'kind': 'report', 'status': 'reported', 'actor': '', 'title': '外交与安全局势最新进展', 'summary': '多家来源持续更新相关报道，事件仍在发展中。', 'sources': [{'source_id': 101, 'url': 'https://example.org/world/iran-israel', 'label': 'Example World Desk', 'relation': 'context'}]},
                    {'id': 'claim:1', 'at': now - 100, 'time_basis': 'source_reported', 'kind': 'political_action', 'status': 'reported', 'actor': '相关政府', 'title': '有关方面宣布新的外交措施', 'summary': 'announced', 'evidence_status': 'multiple_sources_unverified', 'sources': [{'source_id': 101, 'url': 'https://example.org/world/iran-israel', 'label': 'Example World Desk', 'relation': 'supports'}, {'source_id': 102, 'url': 'https://example.net/world/iran-israel', 'label': 'Example Global News', 'relation': 'context'}]},
                    {'id': 'market:WTI:1', 'at': now - 50, 'time_basis': 'market_observed_at', 'kind': 'market_observation', 'status': 'observed', 'actor': '', 'title': 'WTI event-window observation', 'summary': '同期观察指标，不构成因果证明', 'sources': [{'url': 'https://www.eia.gov/', 'label': 'EIA', 'relation': 'context'}]},
                    {'id': 'analysis:iran-israel:1', 'at': now - 40, 'time_basis': 'analysis_created_at', 'kind': 'analysis', 'status': 'analysis', 'actor': 'AI', 'title': '报道显示外交措施仍处于早期阶段。', 'summary': '', 'sources': [{'source_id': 101, 'url': 'https://example.org/world/iran-israel', 'label': 'Example World Desk', 'relation': 'context'}]}],
                 'claims': [{'id': 1, 'text': '有关方面宣布新的外交措施', 'kind': 'political_action', 'actor': '相关政府', 'action_state': 'statement', 'occurred_at': now - 100, 'time_basis': 'source_reported', 'evidence_status': 'multiple_sources_unverified', 'sources': []}],
                 'market': [{'asset': 'WTI spot', 'event_date': '2026-12-02', 'source': 'EIA', 'benchmark': '', 'window_start': '2026-12-01', 'window_end': '2026-12-03', 'observed_return': 0.021, 'expected_return': 0.006, 'abnormal_return': 0.015, 'z_score': 1.2, 'status': 'available', 'details': {'method': 'historical_mean', 'unit': 'USD/barrel'}, 'updated_at': now - 50}],
                 'analysis': {'status': 'ready', 'findings': [{'text': '报道显示外交措施仍处于早期阶段。', 'source_ids': [101, 102]}],
                    'predictions': [{'outcome': '若外交渠道持续推进，未来一周紧张态势可能维持但仍有反复。', 'horizon': '未来一周',
                        'kind': 'political_action', 'likelihood': 'plausible', 'basis': '两条来源均描述局势仍在发展。',
                        'watch': '后续官方声明与实际措施', 'source_ids': [101, 102]},
                        {'outcome': '若局势继续升级，WTI 短期波动可能增大；现有数据不能说明由该事件导致。', 'horizon': '未来一周',
                        'kind': 'market', 'likelihood': 'plausible', 'asset': 'WTI spot', 'basis': '事件窗口观测到 WTI 异常变动。',
                        'watch': '后续 WTI 日价和官方事件进展', 'source_ids': [101, 102]}],
                    'source_hash': 'demo', 'model': 'DeepSeek demo', 'updated_at': now - 40}},
                {'id': 'ai-news', 'title': 'AI 模型与产品更新' if lang != 'en' else 'New AI model and product updates', 'category': 'ai', 'last_updated': now - 300, 'source_count': 2, 'trend': 'steady', 'items': [
                    {'title': '模型能力与产品发布动态', 'url': 'https://example.org/technology/ai-update', 'source': 'Example Tech', 'published_at': now - 360, 'excerpt': '官方发布与行业报道持续跟进。'}]}
            ]
            return self.reply(200, {'ok': True, 'updated': now, 'events': events})
        if p.path == '/api/hot':
            if HOT['down']:
                return self.reply(503, {'ok': False, 'error': 'down'})
            return hotapi.respond(self, ENV, method)
        if p.path == '/__hot':                                               # ?enable=a,b  &disable=a,b  &down=1  &fail=a,b  &delay=500  &key=KEY (the YouTube key)  &reset=1 (forget what was asked)
            q = parse_qs(p.query)
            ENV['HOT_ENABLE'] = q.get('enable', [''])[0]
            ENV['HOT_DISABLE'] = q.get('disable', [''])[0]
            if q.get('key', [''])[0]:
                ENV['YOUTUBE_API_KEY'] = q['key'][0]
            else:
                ENV.pop('YOUTUBE_API_KEY', None)
            HOT['down'] = q.get('down', ['0'])[0] == '1'
            HOT['fail'] = {x for x in q.get('fail', [''])[0].split(',') if x}
            HOT['delay'] = int(q.get('delay', ['0'])[0] or 0)
            HOT['real'] = q.get('real', ['0'])[0] == '1'
            HOT['events'] = q.get('events', ['ok'])[0]
            DETAIL_ASKED.clear()
            if q.get('reset'):
                HOT['asked'].clear()
            return self.json({'ok': True})
        if p.path == '/__hot_asked':
            return self.json(HOT['asked'])
        if p.path == '/__detail_asked':
            return self.json(DETAIL_ASKED)
        if p.path == '/api/book' and bookapi:
            BOOK['asked'] += 1
            if BOOK['mode'] == 'down':
                return self.reply(503, {'ok': False, 'error': 'down'})
            if BOOK['mode'] == 'junk':
                self.send_response(200)
                self.send_header('Content-Type', 'text/html')
                self.cors()
                self.send_header('Content-Length', '6')
                self.end_headers()
                self.wfile.write(b'<html>')
                return
            return bookapi.respond(self, ENV, method, BOOK_STORE, BookDurable())
        if p.path == '/__book_reset':                                        # forget the copies (Redis and the long-term layer) and the counters; ?hot=1: only what Redis holds; ?mode=down|junk|ok
            q = parse_qs(p.query)
            BOOK_STORE.d.clear()
            BOOK_STORE.exp.clear()
            if q.get('hot', ['0'])[0] != '1':
                BookDurable.rows.clear()
            BOOK['mode'], BOOK['asked'] = q.get('mode', ['ok'])[0], 0
            bookapi._LOCAL_USED.clear()
            return self.json({'ok': True})
        if p.path == '/__book_state':                                        # what is kept where
            return self.json({'hot': sorted(k for k in BOOK_STORE.d if k.startswith('bk:1:')), 'durable': sorted('%s:%d' % k for k in BookDurable.rows), 'asked': BOOK['asked']})
        if p.path == '/api/translate' and translateapi:
            env = {'ALLOW_LOCAL_ORIGIN': '1', 'IP_SALT': 'dev', **({} if TRANS['mode'] == 'off' else {'DEEPL_API_KEY': 'fake:fx'}), **({'TRANSLATE_DAY_CHARS': '1000'} if TRANS['mode'] == 'limit' else {})}

            def fake(texts, to, src, env_):
                TRANS['calls'].append({'to': to, 'n': len(texts), 'chars': sum(len(x) for x in texts), 'first': texts[0] if texts else ''})
                if TRANS['mode'] in ('quota', 'fail'):
                    raise translate.Unavailable(TRANS['mode'])
                return 'deepl', ['译:' + x if to == 'zh' else 'EN:' + x for x in texts]
            return translateapi.respond(self, env, method, TRANS_STORE, translator=fake)
        if p.path == '/__trans':                                             # ?mode=ok|off|limit|quota|fail  &reset=1 (forget the counters, the cache and the log)
            q = parse_qs(p.query)
            if q.get('reset', ['0'])[0] == '1':
                TRANS_STORE.d.clear()
                TRANS_STORE.exp.clear()
                TRANS['calls'].clear()
            TRANS['mode'] = q.get('mode', ['ok'])[0]
            return self.json({'ok': True, 'mode': TRANS['mode']})
        if p.path == '/__trans_log':
            return self.json(TRANS['calls'])
        if p.path == '/api/stat':
            if method == 'POST':
                n = int(self.headers.get('Content-Length') or 0)
                raw = self.rfile.read(n)
                STAT['log'].append({'body': raw.decode('utf-8', 'replace'), 'dnt': self.headers.get('DNT') or '', 'cookie': self.headers.get('Cookie') or '', 'cred': self.headers.get('Authorization') or ''})
                self.rfile = __import__('io').BytesIO(raw)
            return statapi.respond(self, ENV, method, None if STAT['off'] else STAT_STORE)
        if p.path == '/__stat_reset':
            STAT_STORE.d.clear()
            STAT_STORE.exp.clear()
            STAT['log'].clear()
            STAT['off'] = parse_qs(p.query).get('off', ['0'])[0] == '1'
            return self.json({'ok': True})
        if p.path == '/__stat_log':
            return self.json(STAT['log'])
        if p.path == '/__stat_seed':                                         # ?d=[{"t":"open","k":"item","id":"x","n":12}]: n readers, each does it once
            for i, row in enumerate(json.loads(parse_qs(p.query)['d'][0])):
                for r in range(int(row.get('n', 1))):
                    statapi.count(STAT_STORE, {'events': [{'t': row['t'], 'k': row['k'], 'id': row['id']}]}, '10.%d.%d.%d' % (i, r // 250, r % 250), ENV)
            return self.json({'ok': True})
        if p.path == '/api/img':                                             # (the relay: a listed host answers with a one-pixel picture; ?mode=fail on /__img makes it not answer)
            u = (parse_qs(p.query).get('u') or [''])[0]
            w = (parse_qs(p.query).get('w') or [''])[0]
            IMG['log'].append(u + ('|w=' + w if w else ''))                  # (a width asked for: the original of a listed host is made smaller; without it only a thumbnail is relayed; mode=nosize: the relay cannot shrink, a 501 as without Pillow)
            if w and IMG['mode'] == 'nosize':
                return self.reply(501, {'ok': False, 'error': 'resize'})
            if IMG['mode'] == 'fail' or urlsplit(u).hostname not in (('th.wallhaven.cc', 'konachan.net', 'www.artic.edu', 'w.wallhaven.cc') if w else ('th.wallhaven.cc', 'konachan.net', 'www.artic.edu')):
                return self.reply(502, {'ok': False, 'error': 'upstream'})
            self.send_response(200); self.send_header('Content-Type', 'image/png'); self.send_header('Access-Control-Allow-Origin', '*'); self.send_header('Content-Length', str(len(PNG1))); self.end_headers(); self.wfile.write(PNG1)
            return
        if p.path == '/__img':                                               # ?reset=1 forgets what was asked; ?mode=ok|fail|nosize
            q = parse_qs(p.query)
            if q.get('reset'): IMG['log'].clear()
            if q.get('mode'): IMG['mode'] = q['mode'][0]
            return self.json({'ok': True, 'mode': IMG['mode'], 'log': IMG['log']})
        if p.path == '/__submits':
            return self.json(SUBMITS)
        if p.path == '/__submit_reset':
            SUBMITS.clear()
            q = parse_qs(p.query).get('limit')
            SUBMIT['limit'] = int(q[0]) if q else None
            return self.json({'ok': True})
        if p.path == '/api/sync':
            if method == 'POST':
                n = int(self.headers.get('Content-Length') or 0)
                raw = self.rfile.read(n)
                try:
                    act = json.loads(raw).get('action')
                except ValueError:
                    act = '?'
                with LOCK:
                    COUNT['sync'] += 1
                    COUNT['actions'][act] = COUNT['actions'].get(act, 0) + 1
                self.rfile = __import__('io').BytesIO(raw)           # (respond() reads the body itself)
            return syncapi.respond(self, ENV, method, STORE)
        if p.path == '/__peek':
            dump = {k: (len(v) if isinstance(v, str) else {f: len(x) for f, x in v.items()}) for k, v in STORE.d.items()}
            return self.json({'keys': dump, 'count': COUNT, 'raw': json.dumps(STORE.d)})
        if p.path == '/__quota':
            ENV['SYNC_QUOTA'] = parse_qs(p.query)['n'][0]
            return self.json(ENV)
        if p.path == '/__reset':
            STORE.d.clear()
            STORE.exp.clear()
            COUNT['sync'], COUNT['actions'] = 0, {}
            ENV.pop('SYNC_QUOTA', None)
            return self.json({'ok': True})
        if p.path == '/__expire':
            for k in [k for k in STORE.d if k.startswith('v:')]:
                STORE.d.pop(k, None)
                STORE.exp.pop(k, None)
            return self.json({'ok': True})
        if p.path == '/__count':
            return self.json(COUNT)
        self.send_response(404)
        self.end_headers()

    def cors(self):
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type')
        self.send_header('Access-Control-Allow-Methods', 'POST, OPTIONS')

    def reply(self, status, obj):
        data = json.dumps(obj).encode()
        self.send_response(status)
        self.send_header('Content-Type', 'application/json')
        self.cors()
        self.send_header('Content-Length', str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def json(self, obj):
        data = json.dumps(obj).encode()
        self.send_response(200)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_OPTIONS(self): self.route('OPTIONS')
    def do_GET(self): self.route('GET')
    def do_POST(self): self.route('POST')
    def log_message(self, *a): pass


ThreadingHTTPServer(('127.0.0.1', PORT), H).serve_forever()
