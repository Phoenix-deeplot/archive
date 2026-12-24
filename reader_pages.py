"""Search entry pages (zh + en) backed by the SPA shell, reader, player, hot boards, and /api/translate."""
from html import escape as e
from pathlib import Path
import json
import re

PAGES = {
    'tools/epub-reader': {
        'kind': 'epub',
        'zh': (
            'EPUB 阅读器',
            '在线 EPUB 阅读器｜选书直接全屏打开电子书',
            '选择或拖入本地 EPUB，解析后跳过繁琐弹窗直接进入阅读器，并自动保存在当前浏览器书架。',
            '选择 EPUB 文件',
            '为什么有些 EPUB 打不开？',
            '请选择未加密、可提取文字的电子书。固定版式、扫描画册以及正文不足 300 个字符的短样章可能无法解析。',
            '换一台电脑还能找到书吗？',
            '未登录时，文件保存在当前浏览器。清除网站数据会移除本地副本，请另存原文件，也可登录后开启同步。',
        ),
        'en': (
            'EPUB Reader',
            'Online EPUB Reader｜Open Local Ebooks Directly in Browser',
            'Pick or drop a local EPUB file to open straight into the full-screen reader and keep it on your browser shelf.',
            'Choose EPUB file',
            'Why do some EPUB files fail to open?',
            'DRM-protected books, fixed-layout picture albums, scanned image files, and samples under 300 characters cannot be parsed as reflowable text.',
            'Will my book still be here later?',
            'Without signing in, the copy stays in this browser’s storage. Keep your original file or sign in for cross-device sync.',
        ),
    },
    'tools/pdf-reader': {
        'kind': 'pdf',
        'zh': (
            'PDF 阅读器',
            '在线 PDF 阅读器｜直接打开本地论文与文档',
            '选择电脑或手机里的 PDF，自动整理文字阅读版并在顶栏切换原版 PDF，直接开始阅读。',
            '选择 PDF 文件',
            '手机上看论文，字太小怎么办？',
            '导入时会自动生成文字阅读版；遇到表格、公式或双栏顺序异常时，可在顶栏一键切回原 PDF 核对页码与图表。',
            '为什么有的 PDF 搜不到文字？',
            '纯扫描图片可能不含文本层。此类文件请保留原版视图查看，或使用带 OCR 文字层的 PDF 再试。',
        ),
        'en': (
            'PDF Reader',
            'Online PDF Reader｜Open Local PDFs in One Step',
            'Choose a PDF on your device to jump straight into the reader with an optional text-reflow view for small screens.',
            'Choose PDF file',
            'How do I read small PDF text on a phone?',
            'The reader extracts a reflowable text view automatically. Switch back to the original PDF in the top bar whenever you need exact tables or equations.',
            'Why is search empty in some PDFs?',
            'Scanned image-only PDFs contain no text layer. View those in original PDF mode or use an OCR-processed PDF.',
        ),
    },
    'tools/rss-reader': {
        'kind': 'rss',
        'zh': (
            'RSS 阅读器',
            '在线 RSS 阅读器｜订阅博客与播客',
            '粘贴博客首页或 RSS、Atom 地址，立即解析最近更新；确认后直接订阅到你的浏览器书架。',
            '查找订阅源',
            '找不到 RSS 按钮怎么办？',
            '直接粘贴作者的博客主页网址即可自动探测；若只抓到单篇文章，再尝试网站注明的 Feed 或 XML 地址。',
            '查找会公开我的订阅吗？',
            '不会。查找仅用于解析公开 Feed 内容，订阅清单保存在当前浏览器中，公开推荐需你主动提交审核。',
        ),
        'en': (
            'RSS Reader',
            'Online RSS Reader｜Follow Blogs & Podcasts',
            'Paste any blog homepage or RSS/Atom feed URL to preview recent posts and subscribe directly to your local shelf.',
            'Find feed',
            'What if a blog hides its RSS link?',
            'Paste the site’s homepage URL first so the parser can discover the feed link automatically.',
            'Does subscribing make my list public?',
            'No. Feed lookups read public feeds only, and your subscriptions stay private in this browser.',
        ),
    },
    'tools/translate': {
        'kind': 'translate',
        'zh': (
            '在线翻译',
            '英文文章在线翻译｜逐段中英双语对照阅读',
            '粘贴英文文章、试用下方示例段落或导入文本，原地生成逐段中英双语对照，也可一键进入阅读器精读。',
            '立即对照翻译',
            '和普通划词翻译有什么不同？',
            '适合整篇英文文章与长段落精读：同屏切换“双语对照 / 仅译文 / 仅原文”，译文自动缓存在本地，不重复消耗额度。',
            '翻译会保存原文吗？',
            '点击翻译后仅当前文本段落会发往站内翻译服务，服务端不保留用户身份；请勿粘贴敏感或隐私内容。',
        ),
        'en': (
            'Bilingual Translate',
            'Online English Article Translator｜Side-by-Side Bilingual Reading',
            'Paste English text, try a sample passage, or import .txt/.md to get paragraph-by-paragraph bilingual translation right away.',
            'Translate side by side',
            'How does this differ from a snippet translator?',
            'Built for full-article reading: toggle bilingual, translated-only, or source-only views, or continue inside the full-screen reader.',
            'Are my pasted texts stored on a server?',
            'Only the paragraphs you submit are sent to the site translation endpoint when translating; avoid pasting confidential material.',
        ),
    },
    'listen/english': {
        'kind': 'listen',
        'zh': (
            '英语听力',
            '英语听力在线练习｜点击即播的英文播客与 BBC 节目',
            '挑一期英语节目点击直接开播，支持倍速、快退重听与跨设备续播；通勤几分钟也能精听一句。',
            '',
            '初听选哪一期？',
            '推荐从 6 Minute English 开始。先看英文标题猜关键词，听到第一个问题就暂停复述一遍。',
            '如何从慢速练到正常语速？',
            '第一遍用 0.8×–1× 抓人物和事件，熟悉后再切回原速或 1.25× 跟读时间、数字与因果句。',
        ),
        'en': (
            'English Listening',
            'English Listening Practice｜Play BBC & English Podcasts Inline',
            'Click any episode below to play immediately in the persistent bottom player with speed control and progress saving.',
            '',
            'Which episode should I start with?',
            'Start with BBC 6 Minute English: scan the title first, predict two keywords, and pause after the opening question.',
            'How can I build up to natural speed?',
            'Listen once at normal or 0.75× speed for key facts, then replay key segments and shadow at 1× or 1.25×.',
        ),
    },
    'picks/books/english': {
        'kind': 'books-en',
        'zh': (
            '英文原著',
            '英文原著在线阅读｜点击直达全书章节正文',
            '点击任意一本公版英文原著，直接打开第一章或接着上次进度阅读，阅读器内可随时查目录与对照翻译。',
            '',
            '第一本适合读什么？',
            '推荐直接点开《爱丽丝梦游仙境》第一章。遇到生词先顺着人物动作读完本段，需要时点工具栏「译」核对。',
            '阅读进度会丢吗？',
            '浏览器会自动记住你读到的章节和百分比位置，再次点击同一本书即可直接续读。',
        ),
        'en': (
            'English Classics',
            'Read English Classics Online｜Open Chapters Directly',
            'Click any public-domain book to jump straight into Chapter 1 or your last saved position, complete with table of contents.',
            '',
            'Which book is best to begin with?',
            'Open Alice’s Adventures in Wonderland at Chapter 1—short chapters, lively dialogue, and clear narrative pacing.',
            'Is my reading progress saved?',
            'Yes. Your current chapter and scroll progress are saved locally and reopen right where you left off.',
        ),
    },
    'picks/books/classics': {
        'kind': 'books-zh',
        'zh': (
            '公版名著',
            '中文公版名著在线阅读｜四大名著与古典名篇直读',
            '按回目直接打开经典小说与古文正文，支持全书目录跳转、护眼配色与分页阅读模式。',
            '',
            '只想读一个经典片段怎么办？',
            '点击书名直接进正文后，打开右上角「目录」即可按回目直达“三打白骨精”“刘姥姥进荣国府”等精彩段落。',
            '为什么目录分回与纸质版略有差异？',
            '公开整理底本与标点各异。如需做文献引用，可点击右侧「详情」到书目页查看原文出处与版权说明。',
        ),
        'en': (
            'Chinese Classics',
            'Chinese Public-Domain Classics Online｜Direct Chapter Reader',
            'Open classical Chinese novels and essays straight into the chapter reader with full contents navigation.',
            '',
            'How do I jump to a famous chapter?',
            'Open any book directly into the reader and use Contents in the top bar to switch chapters cleanly.',
            'Where can I check the source edition?',
            'Use the subtle Info link next to any title to inspect source attribution and edition notes.',
        ),
    },
    'hot/tech': {
        'kind': 'hot',
        'zh': (
            '科技热榜',
            '科技热榜｜GitHub、Hacker News、掘金与数码开源',
            '一键切换开发者社区、开源趋势与数码科技榜单，看清大家在做什么、讨论什么。',
            '',
            '怎么区分上榜时间和首发时间？',
            '热榜反映当下讨论度；打开原站或发布记录可核对项目首发与最新版本日期。',
            '为什么按来源分标签展示？',
            'GitHub 星标、HN 讨论度与视频播放量量纲不同。分平台切换更直观，也方便进入完整实时热榜对比。',
        ),
        'en': (
            'Tech Trending',
            'Tech Trending｜Switch GitHub, Hacker News, Dev.to & More',
            'Switch cleanly between open-source trends, developer discussions, and live tech boards in one place.',
            '',
            'Why are sources split into tabs?',
            'GitHub stars, Hacker News points, and video views measure different signals. Tabs keep comparisons clear without noisy mixing.',
            'How do I check live full-site boards?',
            'Use the top link to open the full Trending hub anytime with regional and daily/weekly filters.',
        ),
    },
}

ALL_PATHS = {r for rel in PAGES for r in (rel, 'en/' + rel)}
REDIRECTS = [
    ('tools/bilingual-reader', 'tools/translate'),
    ('en/tools/bilingual-reader', 'en/tools/translate'),
]
TECH = ('hot-github', 'hot-hackernews', 'hot-juejin', 'hot-bilibili-tech', 'hot-devto', 'hot-v2ex')

SAMPLES = [
    {
        'zh': '示例 1：技术短文',
        'en': 'Sample 1: Tech Essay',
        'text': (
            'Good reading tools stay out of the way. Instead of forcing readers through account walls or '
            'complicated import dialogs, a browser-first reader lets you open a book, follow a thoughtful '
            'writer via RSS, and check an unfamiliar English paragraph side by side without losing your place.'
        ),
    },
    {
        'zh': '示例 2：爱丽丝选段',
        'en': 'Sample 2: Classic Story',
        'text': (
            'Alice was beginning to get very tired of sitting by her sister on the bank, and of having nothing to do: '
            'once or twice she had peeped into the book her sister was reading, but it had no pictures or conversations in it, '
            'and what is the use of a book, thought Alice, without pictures or conversation?'
        ),
    },
]

CSS = """
#entry{--ink:#192f2c;--green:#11695d;--green-bg:rgba(17,105,93,.1);--line:#d7e1db;--paper:#fafaf6;--panel:white;
background:var(--paper);color:var(--ink);font:16px/1.75 system-ui,sans-serif;min-height:100dvh;overflow-wrap:anywhere}
#entry *{box-sizing:border-box}#entry .wrap{width:min(92%,820px);margin:auto;padding:20px 0 96px}
#entry header,#entry nav{display:flex;align-items:center;gap:12px 20px;flex-wrap:wrap}
#entry header{justify-content:space-between;border-bottom:1px solid var(--line);padding-bottom:14px}
#entry .head-right{display:flex;align-items:center;gap:14px;flex-wrap:wrap;font-size:14.5px}
#entry a{color:var(--green);text-decoration:none}#entry a:hover{text-decoration:underline}
#entry header a:first-child{font:bold 22px Georgia,serif}#entry h1{font:bold clamp(28px,5vw,42px)/1.3 Georgia,serif;margin:32px 0 12px;color:inherit}
#entry h2{font:bold 19px/1.5 Georgia,serif;margin:28px 0 10px;color:inherit}
#entry p{margin:8px 0 16px}#entry .form{margin:22px 0;padding:24px;border:1px solid var(--line);border-radius:16px;background:var(--panel)}
#entry input[type=text],#entry textarea{width:100%;margin-bottom:14px;font:inherit;border:1px solid var(--line);padding:12px 16px;border-radius:10px;color:inherit;background:var(--paper)}
#entry button{font:inherit;border:1px solid var(--line);padding:10px 18px;border-radius:10px;background:var(--green);color:var(--panel);cursor:pointer;font-weight:600}
#entry button.btn-sec,#entry button.chip,#entry .entry-tabs button,#entry .tr-modes button{background:var(--paper);color:var(--ink);font-weight:500}
#entry button.btn-sec{border-color:var(--green);color:var(--green)}
#entry button:disabled{opacity:.58;cursor:not-allowed}#entry .file{text-align:center;border:2px dashed var(--line);padding:40px 14px;cursor:pointer}
#entry .over{border-color:var(--green);background:var(--green-bg)}#entry small{display:block;font:14px/1.6 system-ui;opacity:.82}
#entry .btn-row,#entry .samples,#entry .entry-bar,#entry .entry-tabs{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
#entry .samples{margin-bottom:12px}#entry .samples button,#entry .entry-tabs button,#entry .tr-modes button{padding:6px 12px;font-size:13.5px;border-radius:999px}
#entry .entry-tabs button[aria-selected="true"],#entry .tr-modes button[aria-pressed="true"]{background:var(--green);color:var(--panel);border-color:var(--green)}
#entry .entry-bar{justify-content:space-between;margin:18px 0 8px;padding:12px 16px;border:1px solid var(--line);border-radius:12px;background:var(--panel)}
#entry .tr-note{margin-top:10px;font-size:13px;opacity:.76}
#entry .tr-out{margin-top:18px;padding:20px;border:1px solid var(--line);border-radius:16px;background:var(--panel)}
#entry .tr-head{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;padding-bottom:12px;border-bottom:1px solid var(--line);margin-bottom:14px}
#entry .tr-modes{display:flex;gap:6px;flex-wrap:wrap}
#entry .tr-pair{padding:10px 0;border-bottom:1px dashed var(--line)}#entry .tr-pair:last-child{border-bottom:0}
#entry .tr-src{margin:0 0 6px;color:var(--ink)}#entry .tr-zh{margin:0;padding-left:10px;border-left:3px solid var(--green);opacity:.92}
#entry .tr-out[data-mode="only"] .tr-src{display:none}#entry .tr-out[data-mode="only"] .tr-zh{border-left:0;padding-left:0}
#entry .tr-out[data-mode="orig"] .tr-zh{display:none}
#entry .row{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 2px;border-bottom:1px solid var(--line)}
#entry a.row{display:flex}#entry .row-main{display:flex;align-items:center;justify-content:space-between;gap:12px;flex:1;min-width:0;color:var(--ink)}
#entry .row-main:hover{color:var(--green)}#entry .row-main>span:first-of-type{overflow:hidden;text-overflow:ellipsis}
#entry .row-ic{flex-shrink:0;color:var(--green);font-size:13px}#entry .row-sub{flex-shrink:0;font-size:13px;padding:4px 9px;border:1px solid var(--line);border-radius:8px;opacity:.85}
#entry .row small{flex-shrink:0}#entry nav{padding-top:18px;border-top:1px solid var(--line);margin-top:32px}
@media(prefers-color-scheme:dark){#entry{--ink:#e2efec;--green:#86d8c4;--green-bg:rgba(134,216,196,.12);--paper:#14211f;--panel:#1b302c;--line:#37524a}}
"""


def _info(rel):
    """Return (base_rel, lang, entry_dict, copy_tuple) for either zh or en/<rel>."""
    lang = 'en' if rel.startswith('en/') else 'zh'
    base_rel = rel[3:] if lang == 'en' else rel
    entry = PAGES.get(base_rel)
    return (base_rel, lang, entry, entry[lang] if entry else None)


def info_for(rel):
    """Return localized (label, lead) tuple for llms.txt or navigation."""
    _, _, _, copy = _info(rel)
    return (copy[0], copy[2]) if copy else None


def links(lang='zh', exclude=''):
    prefix = '/en/' if lang == 'en' else '/'
    ex_base = exclude[3:] if exclude.startswith('en/') else exclude
    return '　'.join(
        '<a href="%s%s/">%s</a>' % (prefix, k, v[lang][0])
        for k, v in PAGES.items() if k != ex_base
    )


def _topic_link_labels(lang):
    return {
        'zh': ('▶ 播放全部', '完整「听什么」频道 ↗', '浏览全部精选读物 ↗', '进入全站实时热榜 ↗', '详情', '原站 ↗', '章', '全部'),
        'en': ('▶ Play all', 'Full Listen channel ↗', 'Browse all Reading Picks ↗', 'Open full Trending hub ↗', 'Info', 'Source ↗', 'ch.', 'All'),
    }[lang]


def topics(rel, directory, folder, lang='zh'):
    """Render SSR topic HTML (listen-en, books-en, books-zh, hot-tech)."""
    groups = {}
    names = {s['id']: s.get('name') for s in directory.get('shelves', [])}
    play_all_lbl, listen_hub_lbl, books_hub_lbl, hot_hub_lbl, info_lbl, ext_lbl, ch_lbl, all_lbl = _topic_link_labels(lang)
    base_prefix = '/en' if lang == 'en' else ''
    for it in directory.get('items', []):
        sid, shelf = it.get('id', ''), it.get('shelf', '')
        if not re.fullmatch('[a-zA-Z0-9_-]{4,32}', sid) or not it.get('title'):
            continue
        title = it.get('title_en') if lang == 'en' and it.get('title_en') else it['title']
        if rel == 'hot/tech':
            if shelf not in TECH or not re.match(r'^https?://', it.get('url', '')):
                continue
            row = '<a class="row" href="%s" target="_blank" rel="noopener noreferrer"><span>%s</span><small>%s</small></a>' % (
                e(it['url']), e(title), e(ext_lbl))
            rows = groups.setdefault(shelf, [])
            if len(rows) < 6:
                rows.append(row)
            continue
        if not (folder / 'c' / (sid + '.html')).is_file():
            continue
        if rel == 'listen/english':
            audio_url = ((it.get('audio') or {}).get('url') or '').strip()
            if it.get('type') != 'audio' or it.get('lang') != 'en' or not re.match(r'^https?://', audio_url):
                continue
            rows = groups.setdefault(shelf, [])
            if len(rows) < 6:
                dt = str(it.get('date') or '')[:10]
                src_name = names.get(shelf) or shelf
                rows.append(
                    '<div class="row" data-pod-sid="%s" data-audio="%s" data-title="%s" data-from="%s" data-date="%s">'
                    '<a class="row-main" href="/listen/?item=%s" data-entry-play="%s">'
                    '<span class="row-ic" aria-hidden="true">▶</span><span>%s</span><small>%s</small></a>'
                    '<a class="row-sub" href="/c/%s">%s</a></div>' % (
                        e(sid), e(audio_url), e(title), e(src_name), e(dt),
                        e(sid), e(sid), e(title), e(dt), e(sid), e(info_lbl),
                    )
                )
        else:
            chapters = (it.get('ch') or {}).get('n')
            want_lang = 'en' if rel.endswith('english') else 'zh'
            if shelf != 'books' or not chapters or it.get('lang') != want_lang:
                continue
            rows = groups.setdefault('books', [])
            rows.append(
                '<div class="row">'
                '<a class="row-main" href="/picks/books/?item=%s" data-entry-book="%s">'
                '<span class="row-ic" aria-hidden="true">📖</span><span>%s</span><small>%d %s</small></a>'
                '<a class="row-sub" href="/c/%s">%s</a></div>' % (
                    e(sid), e(sid), e(title), len(chapters), e(ch_lbl), e(sid), e(info_lbl),
                )
            )
    if not groups:
        return ''
    if rel == 'hot/tech':
        order = [k for k in TECH if k in groups]
        tabs = '<button type="button" role="tab" aria-selected="true" data-hot-tab="all">%s</button>' % e(all_lbl)
        tabs += ''.join(
            '<button type="button" role="tab" aria-selected="false" data-hot-tab="%s">%s</button>' % (e(k), e(names.get(k) or k))
            for k in order
        )
        bar = '<div class="entry-bar"><div class="entry-tabs" role="tablist">%s</div><a href="/hot/">%s</a></div><div id="entryHotLive" hidden></div>' % (tabs, e(hot_hub_lbl))
        sections = ''.join(
            '<section class="hot-group" data-hot-group="%s"><h2>%s</h2>%s</section>' % (e(k), e(names.get(k) or k), ''.join(groups[k]))
            for k in order
        )
        return bar + '<div class="entry-ssr-groups">' + sections + '</div>'
    if rel == 'listen/english':
        order = sorted(groups, key=lambda k: k != 'podcasts-files-bbci-co-uk')
        bar = '<div class="entry-bar"><button type="button" id="entryPlayAll">%s</button><a href="/listen/">%s</a></div><small role="status"></small>' % (e(play_all_lbl), e(listen_hub_lbl))
        return bar + ''.join('<h2>%s</h2>%s' % (e(names.get(k) or k), ''.join(groups[k])) for k in order if k in groups)
    order = ['books']
    bar = '<div class="entry-bar"><a href="/picks/books/">%s</a></div><small role="status"></small>' % e(books_hub_lbl)
    return bar + ''.join('<h2>%s</h2>%s' % (e(names.get(k) or ('书目' if lang == 'zh' else 'Books')), ''.join(groups[k])) for k in order)


def _tool_form(kind, action, lang, base_prefix):
    if kind == 'rss':
        lbl = '博客或订阅地址' if lang == 'zh' else 'Blog or Feed URL'
        ph = 'https://example.org/feed.xml'
        status = '正在准备订阅工具…' if lang == 'zh' else 'Preparing feed finder…'
        return '<form class="form"><input required aria-label="%s" placeholder="%s" type="text" inputmode="url"><button type="submit" disabled>%s</button><small role="status">%s</small></form>' % (lbl, ph, e(action), status)
    if kind == 'translate':
        lbl = '英文原文' if lang == 'zh' else 'English text'
        ph = '粘贴英文文章或段落，或先点上方示例体验对照翻译' if lang == 'zh' else 'Paste English paragraphs here or pick a sample above'
        samples_html = '<div class="samples">' + ''.join(
            '<button type="button" class="chip" data-tr-sample="%d">%s</button>' % (i, e(s[lang]))
            for i, s in enumerate(SAMPLES)
        ) + '<button type="button" class="chip" id="entryTxtPick">%s</button><input type="file" id="entryTxtFile" hidden accept=".txt,.md,.markdown"></div>' % (
            '导入 .txt / .md' if lang == 'zh' else 'Open .txt / .md'
        )
        reader_btn = '在阅读器中精读' if lang == 'zh' else 'Open in Reader'
        books_href = base_prefix + '/picks/books/english/'
        books_lbl = '查看英文原著 →' if lang == 'zh' else 'Browse English Classics →'
        note = '翻译时仅发送当前段落至站内翻译服务，请勿粘贴敏感资料。' if lang == 'zh' else 'Only submitted paragraphs are sent to the translation service; avoid sensitive texts.'
        out_title = '中英双语对照' if lang == 'zh' else 'Side-by-Side Translation'
        modes = ('双语对照', '仅译文', '仅原文') if lang == 'zh' else ('Bilingual', 'Translated', 'Original')
        out_box = (
            '<div id="entryTrOut" class="tr-out" data-mode="both" hidden>'
            '<div class="tr-head"><strong>%s</strong><div class="tr-modes" role="group">'
            '<button type="button" data-tr-mode="both" aria-pressed="true">%s</button>'
            '<button type="button" data-tr-mode="only" aria-pressed="false">%s</button>'
            '<button type="button" data-tr-mode="orig" aria-pressed="false">%s</button>'
            '</div></div><div id="entryTrBody"></div></div>'
        ) % (out_title, modes[0], modes[1], modes[2])
        status = '正在准备翻译与阅读器…' if lang == 'zh' else 'Preparing translator & reader…'
        return (
            '<form class="form">%s<textarea required rows="6" aria-label="%s" placeholder="%s"></textarea>'
            '<div class="btn-row"><button type="submit" disabled>%s</button>'
            '<button type="button" class="btn-sec" id="entryReaderGo" disabled>%s</button>'
            '<a href="%s">%s</a></div>'
            '<p class="tr-note">%s</p><small role="status">%s</small></form>%s'
        ) % (samples_html, lbl, ph, e(action), reader_btn, books_href, books_lbl, note, status, out_box)
    hint = '将 %s 文件拖到这里，或点击直接打开阅读' % kind.upper() if lang == 'zh' else 'Drop a %s file here or click to open directly' % kind.upper()
    status = '正在准备阅读器…' if lang == 'zh' else 'Preparing reader…'
    return '<form class="form file"><input type="file" hidden accept=".%s"><p>%s</p><button type="submit" disabled>%s</button><small role="status">%s</small></form>' % (kind, hint, e(action), status)


def build(out, base, brand, index, directory, brand_en='ZhiTree Books', alt_links=None):
    included = []
    out_dir = Path(out)
    shell = re.sub(r'<title>.*?</title>|<meta (?:name="(?:description|robots|keywords)"|property="og:[^"]+")[^>]*>', '', index, flags=re.S)
    hide = '<style>body:has(#entry)>:not(#entry,dialog,script,#player,#plMini,#plAudio,#reader,#toast){display:none!important}body:has(#entry){margin:0;overflow:auto}</style>'
    for base_rel, spec in PAGES.items():
        kind = spec['kind']
        zh_rel, en_rel = base_rel, 'en/' + base_rel
        zh_url, en_url = (base + '/' + zh_rel + '/') if base else '', (base + '/' + en_rel + '/') if base else ''
        pairs = [('zh-CN', zh_url), ('en', en_url), ('x-default', en_url)] if base else []
        alt_tags = ''.join('<link rel="alternate" hreflang="%s" href="%s">' % (h, e(u)) for h, u in pairs)
        for lang, rel, use_brand in (('zh', zh_rel, brand), ('en', en_rel, brand_en)):
            label, title, lead, action, q, a, q2, a2 = spec[lang]
            base_prefix = '/en' if lang == 'en' else ''
            content = _tool_form(kind, action, lang, base_prefix) if action else topics(base_rel, directory or {}, out_dir, lang=lang)
            if content:
                included.append(rel)
            robots = 'index, follow' if content else 'noindex, follow'
            url = (base + '/' + rel + '/') if base else ('/' + rel + '/')
            if content and base and alt_links is not None:
                alt_links[url] = pairs
            data = {
                '@context': 'https://schema.org',
                '@type': 'WebApplication' if action else 'CollectionPage',
                'name': title, 'url': url, 'description': lead,
                'inLanguage': 'zh-CN' if lang == 'zh' else 'en',
            }
            if action:
                data.update(applicationCategory='EducationalApplication', operatingSystem='Web')
            faq = {'@context': 'https://schema.org', '@type': 'FAQPage', 'mainEntity': [
                {'@type': 'Question', 'name': q, 'acceptedAnswer': {'@type': 'Answer', 'text': a}},
                {'@type': 'Question', 'name': q2, 'acceptedAnswer': {'@type': 'Answer', 'text': a2}},
            ]}
            head = (
                '<title>%s · %s</title><meta name="description" content="%s"><meta name="robots" content="%s">'
                '%s%s<meta property="og:title" content="%s"><meta property="og:description" content="%s">'
                '<script type="application/ld+json">%s</script><script type="application/ld+json">%s</script><style>%s</style>'
                % (
                    e(title), e(use_brand), e(lead), robots,
                    '<link rel="canonical" href="%s"><meta property="og:url" content="%s">' % (e(url), e(url)) if base else '',
                    alt_tags, e(title), e(lead),
                    json.dumps(data, ensure_ascii=False).replace('</', '<\\/'),
                    json.dumps(faq, ensure_ascii=False).replace('</', '<\\/'), CSS,
                )
            )
            switch_href = ('/' + zh_rel + '/') if lang == 'en' else ('/' + en_rel + '/')
            switch_lbl = '中文' if lang == 'en' else 'English'
            home_href = '/en/' if lang == 'en' else '/'
            home_lbl = brand_en if lang == 'en' else brand
            guide_href = '/notes/guide/en/' if lang == 'en' else '/notes/guide/'
            guide_lbl = 'Guide ↗' if lang == 'en' else '使用指南 ↗'
            empty_msg = '<p>Catalog is updating. Please try again soon.</p>' if lang == 'en' else '<p>目录正在更新，请稍后再试。</p>'
            body = (
                '<main id="entry" data-tool="%s" data-lang="%s"><div class="wrap">'
                '<header><a href="%s">%s</a><div class="head-right"><a href="%s">%s</a><a href="%s">%s</a></div></header>'
                '<h1>%s</h1><p>%s</p>%s<h2>%s</h2><p>%s</p><h2>%s</h2><p>%s</p><nav>%s</nav></div></main>'
                % (
                    e(kind), lang, home_href, e(home_lbl), switch_href, switch_lbl, guide_href, guide_lbl,
                    e(title.split('｜')[0]), e(lead), content or empty_msg,
                    e(q), e(a), e(q2), e(a2), links(lang, rel),
                )
            )
            page = shell.replace('</head>', head + hide + '</head>', 1).replace('<body>', '<body>' + body, 1)
            if lang == 'en':
                page = re.sub(r'<html\b[^>]*>', '<html lang="en">', page, count=1)
            path = out_dir / rel / 'index.html'
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(page, encoding='utf-8')
    return included
