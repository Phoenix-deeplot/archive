"""Search entry pages backed by the same public directory and reader as the home page."""
from html import escape as e
from pathlib import Path
import json
import re

# label, page title, lead, primary action, two practical questions
PAGES = {
    'tools/epub-reader': ('EPUB 阅读器', '在线 EPUB 阅读器｜在浏览器打开电子书',
        '选一本电脑或手机里的 EPUB，确认保存后直接阅读。下次用同一浏览器打开书架，就能接着读。', '选择 EPUB 文件',
        '为什么有些 EPUB 打不开？', '请选择未加密、可提取文字的电子书。固定版式、扫描画册以及正文不足 300 个字符的短样章可能无法解析。',
        '换一台电脑还能找到书吗？', '未登录时，文件保存在当前浏览器。清除网站数据会移除本地副本，请另存原文件。'),
    'tools/pdf-reader': ('PDF 阅读器', '在线 PDF 阅读器｜打开本地 PDF 文件',
        '在浏览器里阅读手头的论文、讲义或报告。选好 PDF，核对标题后保存到本机书架。', '选择 PDF 文件',
        '手机上看论文，字太小怎么办？', '文字版 PDF 可尝试阅读器的文字排版。表格、公式或双栏顺序异常时，切回原版核对页码和图表。',
        '为什么有的 PDF 搜不到文字？', '扫描件可能只有图片。请优先查看原版，或用带文字层的文件再试。浏览器里的书架副本不能代替原件。'),
    'tools/rss-reader': ('RSS 阅读器', '在线 RSS 阅读器｜订阅博客和播客',
        '粘贴博客首页或 RSS、Atom 地址，先看最近的更新。确认订阅后，新文章会出现在自己的书架里。', '查找订阅源',
        '找不到 RSS 按钮怎么办？', '先粘贴作者的博客首页。若只找到一篇文章，再试网站提供的 Feed 或 XML 地址。需要登录的网站可能无法读取。',
        '这样会把博客提交到公共目录吗？', '查找只会把你填的网址交给解析服务。确认订阅后加入个人书架，公开推荐需另行提交。'),
    'tools/bilingual-reader': ('双语阅读', '中英双语阅读器｜英文文章对照阅读',
        '粘贴一段英文，确认保存为本地文本后打开阅读器。点工具栏的「译」，就能在原文旁核对译文。', '打开阅读器',
        '怎样用对照阅读练英语？', '先读完一段，写下你理解的意思。再打开译文，找出改变句意的否定词或转折词，最后切回原文复读。',
        '文字会发给翻译服务吗？', '使用翻译时，文字会发送给翻译服务。请勿输入敏感资料。服务暂不可用时仍能阅读原文。'),
    'listen/english': ('英语听力', '英语听力在线练习｜英文播客与 BBC 节目',
        '通勤只剩几分钟？选一期熟悉的话题，听到第一个问题就暂停，试着接一句。', '',
        '初听选哪一期？', '从 6 Minute English 开始。先看英文标题，猜两个会出现的词，听完开头再回来核对。',
        '如何从慢速练到正常语速？', '挑一段已经听过的新闻再听英语报道。第一遍抓人物和事件，第二遍专听时间、数字和原因。'),
    'picks/books/english': ('英文原著', '英文原著在线阅读｜英语经典分章读',
        '从一个有意思的问题开始读英文原版。选书后打开全文，按目录挑一章。', '',
        '第一本可以读什么？', '试读《爱丽丝梦游仙境》第一章。会说话的白兔没让爱丽丝吃惊，究竟是哪个动作让她追了出去？',
        '遇到生词要马上查吗？', '先读到人物做出下一个动作，再回头看哪个词影响了理解。需要时可在阅读工具栏尝试对照翻译。'),
    'picks/books/classics': ('公版名著', '公版名著在线阅读｜四大名著与古典文学',
        '按回读小说，按篇读古文。每本都列出章节数，点书名可查目录和原文出处。', '',
        '只想读一个故事，从哪儿开始？', '读《西游记》可以先找三打白骨精，读《红楼梦》可以从刘姥姥进荣国府读起。根据回目找人物，比按页数定位方便。',
        '为什么目录与纸质书不同？', '不同底本的分回与标点可能不同。做摘录或引用前，请从书目页的原文出处核对版本。'),
    'hot/tech': ('科技热榜', '科技热榜｜开源项目、技术讨论与数码视频',
        '分别看开发者在做什么、讨论什么，以及最近有哪些数码视频。各平台单独列出，保留原站链接。', '',
        '怎么判断一条技术消息是不是新发布的？', '上榜时间和首发时间可能不同。打开原文核对发布日期，再去项目发布记录查看对应版本。',
        '为什么不把所有榜单混排？', '项目星标、讨论数和视频播放量含义不同。按来源分开，方便从项目找到文档，再看社区如何评价。'),
}

TECH = ('hot-github', 'hot-hackernews', 'hot-juejin', 'hot-bilibili-tech', 'hot-devto', 'hot-v2ex')
CSS = """
#entry{--ink:#192f2c;--green:#11695d;--line:#d7e1db;--paper:#fafaf6;--panel:white;
background:var(--paper);color:var(--ink);font:16px/1.75 system-ui,sans-serif;min-height:100dvh;overflow-wrap:anywhere}
#entry *{box-sizing:border-box}#entry .wrap{width:min(92%,800px);margin:auto;padding:20px 0 65px}
#entry header,#entry nav{display:flex;align-items:center;gap:12px 22px;flex-wrap:wrap}
#entry header{justify-content:space-between;border-bottom:1px solid var(--line);padding-bottom:15px}
#entry a{color:var(--green);text-decoration:none}#entry a:hover{text-decoration:underline}
#entry header a:first-child{font:bold 22px Georgia,serif}#entry h1{font:bold clamp(29px,5vw,43px)/1.3 Georgia,serif;margin:36px 0 14px;color:inherit}
#entry h2{font:bold 20px/1.5 Georgia,serif;margin:30px 0 8px;color:inherit}
#entry p{margin:8px 0 18px}#entry .form{margin:25px 0;padding:26px;border:1px solid var(--line);border-radius:16px;background:var(--panel)}
#entry :is(input,textarea,button){font:inherit;border:1px solid var(--line);padding:12px 17px;border-radius:10px;color:inherit;background:var(--paper)}
#entry :is(textarea,input:not([type=file])){width:100%;margin-bottom:14px}
#entry button{background:var(--green);color:var(--panel);cursor:pointer;font-weight:600}
#entry button:disabled{opacity:.6}#entry .file{text-align:center;border:2px dashed var(--line);padding:42px 12px}
#entry .over{border-color:var(--green)}#entry small{display:block;font:14px/1.6 system-ui;opacity:.8}
#entry .row{display:flex;justify-content:space-between;gap:12px;padding:14px 2px;border-bottom:1px solid var(--line)}
#entry .row small{flex-shrink:0}#entry nav{padding-top:18px;border-top:1px solid var(--line);margin-top:32px}
@media(prefers-color-scheme:dark){#entry{--ink:#e2efec;--green:#86d8c4;--paper:#14211f;--panel:#1b302c;--line:#37524a}}
"""
def topics(rel, directory, folder):
    groups = {}
    names = {s['id']:s.get('name') for s in directory.get('shelves', [])}
    for it in directory.get('items', []):
        sid, shelf = it.get('id',''), it.get('shelf','')
        if not re.fullmatch('[a-zA-Z0-9_-]{4,32}', sid) or not it.get('title'):
            continue
        href, note = '/c/' + sid, ''
        if rel == 'hot/tech':
            if shelf not in TECH or not re.match(r'^https?://', it.get('url','')):
                continue
            group, href, note = shelf, it['url'], '原站 ↗'
        elif not (folder/'c'/(sid+'.html')).is_file():
            continue
        elif rel == 'listen/english':
            if it.get('type') != 'audio' or it.get('lang') != 'en' or not (it.get('audio') or {}).get('url'):
                continue
            group, note = shelf, it.get('date','')[:10]
        else:
            chapters = (it.get('ch') or {}).get('n')
            if shelf != 'books' or not chapters or it.get('lang') != ('en' if rel.endswith('english') else 'zh'):
                continue
            group, note = 'books', '%d 章' % len(chapters)
        rows = groups.setdefault(group, [])
        if group == 'books' or len(rows)<6:
            rows.append('<a class="row" href="%s"><span>%s</span><small>%s</small></a>' % (e(href), e(it['title']), e(note)))
    order = TECH if rel == 'hot/tech' else sorted(groups, key=lambda k:k!='podcasts-files-bbci-co-uk')
    return ''.join('<h2>%s</h2>%s' % (e(names.get(k) or k), ''.join(groups[k])) for k in order if k in groups)


def links(exclude=''):
    return '　'.join('<a href="/%s/">%s</a>' % (k,v[0]) for k,v in PAGES.items() if k!=exclude)


def build(out, base, brand, index, directory):
    included = []
    for rel, (label, title, lead, action, q, a, q2, a2) in PAGES.items():
        kind = rel.split('/')[-1].split('-')[0]
        if action:
            field = {'rss':'<input required aria-label="博客或订阅地址" placeholder="https://example.org/feed.xml" type="text" inputmode="url">',
                     'bilingual':'<textarea required rows="6" aria-label="英文原文" placeholder="粘贴英文段落，避免输入敏感资料"></textarea>'}.get(kind)
            file = not field
            if file:
                field = '<input type="file" hidden accept=".%s"><p>将 %s 文件拖到这里，或从设备中选择</p>' % (kind,kind.upper())
            content = '<form class="form%s">%s<button disabled>%s</button><small role="status">正在准备阅读器…</small></form>' % (' file' if file else '',field,action)
        else:
            content = topics(rel, directory or {}, Path(out))
        url = base + '/' + rel + '/'
        if content:
            included.append(rel)
        robots = 'index, follow' if content else 'noindex, follow'
        data = {'@context':'https://schema.org','@type':'WebApplication' if action else 'CollectionPage',
                'name':title,'url':url,'description':lead,'inLanguage':'zh-CN'}
        if action:
            data.update(applicationCategory='EducationalApplication', operatingSystem='Web')
        faq = {'@context':'https://schema.org','@type':'FAQPage','mainEntity':[
            {'@type':'Question','name':q,'acceptedAnswer':{'@type':'Answer','text':a}},
            {'@type':'Question','name':q2,'acceptedAnswer':{'@type':'Answer','text':a2}},
        ]}
        head = ('<title>%s · %s</title><meta name="description" content="%s"><meta name="robots" content="%s">'
                '<link rel="canonical" href="%s"><meta property="og:title" content="%s"><meta property="og:url" content="%s">'
                '<meta property="og:description" content="%s"><script type="application/ld+json">%s</script>'
                '<script type="application/ld+json">%s</script><style>%s</style>'
                % (e(title),e(brand),e(lead),robots,e(url),e(title),e(url),e(lead),
                   json.dumps(data,ensure_ascii=False).replace('</','<\\/'),
                   json.dumps(faq,ensure_ascii=False).replace('</','<\\/'),CSS))
        body = ('<main id="entry" data-tool="%s"><div class="wrap"><header><a href="/">知树阅读</a><a href="/notes/guide/">使用指南 ↗</a></header>'
                '<h1>%s</h1><p>%s</p>%s<h2>%s</h2><p>%s</p><h2>%s</h2><p>%s</p><nav>%s</nav></div></main>'
                % (kind,e(title.split('｜')[0]),e(lead),content or '<p>目录正在更新，请稍后再试。</p>',q,a,q2,a2,links(rel)))
        if action:
            shell = re.sub(r'<title>.*?</title>|<meta (?:name="(?:description|robots|keywords)"|property="og:[^"]+")[^>]*>', '', index, flags=re.S)
            hide = '<style>body:has(#entry)>:not(#entry,dialog,script){display:none!important}body:has(#entry){margin:0;overflow:auto}</style>'
            page = shell.replace('</head>', head + hide + '</head>',1).replace('<body>', '<body>'+body,1)
        else:
            page = '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+head+'</head><body style="margin:0">'+body+'</body></html>'
        path = Path(out)/rel/'index.html'
        path.parent.mkdir(parents=True,exist_ok=True)
        path.write_text(page,encoding='utf-8')
    return included
