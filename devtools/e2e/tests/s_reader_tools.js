// E2E: one-step EPUB/PDF direct reader, /tools/translate bilingual output, inline audio listen, direct book reading, /hot/tech tabs, zh+en SEO & hreflang.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const { execFileSync } = require('node:child_process');
const { connect, sleep } = require('../cdp');
const P = require('../paths');

const CDP_PORT = +(process.env.E2E_CDP_PORT || 9444);
const APP_PORT = +(process.env.E2E_APP_PORT || 8820);
const FEED_PORT = +(process.env.E2E_FEED_PORT || 8841);
const BASE = `http://127.0.0.1:${APP_PORT}`;
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.xml': 'application/xml; charset=utf-8', '.txt': 'text/plain; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp' };

const startStaticIfNeeded = () => new Promise(resolve => {
  if (process.env.E2E_APP_PORT) return resolve(null);
  const srv = http.createServer((req, res) => {
    const p = req.url.split('?')[0];
    if (p === '/api/feed') {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ ok: true, kind: 'feed', feed: 'https://feed.example/rss.xml', title: 'Test Tech RSS', home: 'https://feed.example/', items: [{ title: 'Post 1', url: 'https://feed.example/1', summary: 'Summary 1' }] }));
    }
    const rel = p.endsWith('/') ? p.slice(1) + 'index.html' : p.replace(/^\//, '');
    const fp = path.join(P.DIST, rel);
    if (!fp.startsWith(path.resolve(P.DIST)) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(fp)] || 'application/octet-stream' });
    fs.createReadStream(fp).pipe(res);
  });
  srv.listen(APP_PORT, '127.0.0.1', () => resolve(srv));
});

const serveDir = dir => new Promise(resolve => {
  const srv = http.createServer((req, res) => {
    const p = req.url.split('?')[0];
    if (p === '/dir/directory.json' || p === '/dir/') {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(fs.readFileSync(path.join(dir, 'dir', 'directory.json')));
    }
    if (p === '/api/hot') {
      const q = new URL('http://x' + req.url).searchParams.get('p') || '';
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      if (!q) {
        return res.end(JSON.stringify({
          ok: true,
          columns: [{ id: 'tech', name: 'AI 与科技', name_en: 'AI & Tech', enabled: true }],
          platforms: [
            { id: 'github', col: 'tech', name: 'GitHub Trending', name_en: 'GitHub Trending', lang: 'en', ranked: true },
            { id: 'hackernews', col: 'tech', name: 'Hacker News', name_en: 'Hacker News', lang: 'en', ranked: true },
          ],
        }));
      }
      return res.end(JSON.stringify({
        ok: true,
        updated: Math.floor(Date.now() / 1000),
        items: [{ title: `Live ${q} Item 1`, url: `https://example.org/${q}/1`, heat: '999' }],
      }));
    }
    if (p === '/api/feed') {
      const target = new URL('http://x' + req.url).searchParams.get('url') || '';
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ ok: true, kind: 'article', title: 'Chapter 1', url: target, html: '<p>Once upon a time Alice read a chapter directly.</p>', text: 'Once upon a time Alice read a chapter directly.' }));
    }
    if (p === '/fake.mp3') {
      res.writeHead(200, { 'Content-Type': 'audio/mpeg' });
      return res.end(Buffer.alloc(1024));
    }
    const rel = p.endsWith('/') ? p.slice(1) + 'index.html' : p.replace(/^\//, '');
    const fp = path.join(dir, rel);
    if (!fp.startsWith(path.resolve(dir)) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(fp)] || 'application/octet-stream' });
    fs.createReadStream(fp).pipe(res);
  });
  srv.listen(0, '127.0.0.1', () => resolve({ srv, base: `http://127.0.0.1:${srv.address().port}` }));
});

async function waitFor(c, expr, ms = 18000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await c.js(expr)) return true;
    await sleep(100);
  }
  throw new Error('Timed out waiting for: ' + expr);
}

(async () => {
  const srv = await startStaticIfNeeded();
  const c = await connect(CDP_PORT, { newShell: true });
  await c.send('DOM.enable');
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'reader-tools-v2-'));
  const fxDir = path.join(os.tmpdir(), 'zt_epub_rt2');
  fs.mkdirSync(fxDir, { recursive: true });
  execFileSync('python', ['-X', 'utf8', path.join(__dirname, '..', 'epub_fixture.py'), fxDir]);
  let popSrv = null;

  try {
    await c.clearSite(BASE);

    const toolBase = ['tools/epub-reader', 'tools/pdf-reader', 'tools/rss-reader', 'tools/translate'];
    const topicBase = ['listen/english', 'picks/books/english', 'picks/books/classics', 'hot/tech'];
    const allBase = [...toolBase, ...topicBase];

    // 1. Discoverability & bilingual SEO in built dist/ + main SPA visible links
    const homeHtml = fs.readFileSync(path.join(P.DIST, 'index.html'), 'utf8');
    const allHtml = fs.readFileSync(path.join(P.DIST, 'all.html'), 'utf8');
    const llmsTxt = fs.readFileSync(path.join(P.DIST, 'llms.txt'), 'utf8');
    const vercelJson = JSON.parse(fs.readFileSync(path.join(P.SRC, 'vercel.json'), 'utf8'));
    assert.ok(vercelJson.redirects.some(r => r.source === '/tools/bilingual-reader' && r.destination === '/tools/translate/'));
    assert.ok(homeHtml.includes('id="toolLinks"'), 'missing visible #toolLinks in main SPA shell');

    const pagesXml = fs.existsSync(path.join(P.DIST, 'sitemap-pages.xml'))
      ? fs.readFileSync(path.join(P.DIST, 'sitemap-pages.xml'), 'utf8')
      : fs.readFileSync(path.join(P.DIST, 'sitemap.xml'), 'utf8');
    for (const rel of allBase) {
      for (const p of [rel, 'en/' + rel]) {
        assert.ok(homeHtml.includes('/' + p + '/'), 'missing home link ' + p);
        assert.ok(allHtml.includes('/' + p + '/'), 'missing all.html link ' + p);
        const html = fs.readFileSync(path.join(P.DIST, p, 'index.html'), 'utf8');
        assert.match(html, /FAQPage/);
        assert.match(html, /hreflang="zh-CN"/);
        assert.match(html, /hreflang="en"/);
        if (rel.startsWith('tools/')) {
          assert.ok(llmsTxt.includes('/' + p + '/'), 'missing llms.txt link ' + p);
          assert.ok(pagesXml.includes('/' + p + '/'), 'missing sitemap link ' + p);
          assert.match(html, /<meta name="robots" content="index, follow"/);
          assert.match(html, /WebApplication/);
        } else {
          assert.match(html, /<meta name="robots" content="noindex, follow"/);
          assert.match(html, /CollectionPage/);
        }
      }
    }

    // 2. Desktop /tools/epub-reader/: wrong format error + real EPUB one-step directly into #reader (no #addDlg!)
    await c.desktop();
    await c.goto(BASE + '/tools/epub-reader/');
    await waitFor(c, '!!document.querySelector("#entry button[type=submit]") && !document.querySelector("#entry button[type=submit]").disabled');
    await c.js(`(() => {
      const inp = document.querySelector('#entry input[type=file]');
      const dt = new DataTransfer();
      dt.items.add(new File(['hello'], 'wrong.txt', { type: 'text/plain' }));
      inp.files = dt.files;
      inp.dispatchEvent(new Event('change'));
    })()`);
    await waitFor(c, '/请选择对应格式的文件/.test(document.querySelector("#entry [role=status]")?.textContent || "")');
    assert.equal(await c.js('!!document.getElementById("addDlg")?.open'), false);

    const doc = await c.send('DOM.getDocument', { depth: 1 });
    const epubInp = await c.send('DOM.querySelector', { nodeId: doc.root.nodeId, selector: '#entry input[type=file]' });
    await c.send('DOM.setFileInputFiles', { files: [path.join(fxDir, 'book2.epub')], nodeId: epubInp.nodeId });
    await waitFor(c, 'document.getElementById("reader") && !document.getElementById("reader").hidden', 25000);
    assert.equal(await c.js('!!document.getElementById("addDlg")?.open'), false, 'EPUB flow must skip #addDlg');
    assert.equal(await c.js('!!document.getElementById("entry")'), false);

    // 3. Bilingual English page /en/tools/epub-reader/: English UI + English validation message
    await c.goto(BASE + '/en/tools/epub-reader/');
    await waitFor(c, '!!document.querySelector("#entry button[type=submit]") && !document.querySelector("#entry button[type=submit]").disabled');
    assert.equal(await c.js('document.documentElement.lang'), 'en');
    await c.js(`(() => {
      const inp = document.querySelector('#entry input[type=file]');
      const dt = new DataTransfer();
      dt.items.add(new File(['hello'], 'wrong.txt', { type: 'text/plain' }));
      inp.files = dt.files;
      inp.dispatchEvent(new Event('change'));
    })()`);
    await waitFor(c, '/Please choose a \\.epub file/i.test(document.querySelector("#entry [role=status]")?.textContent || "")');

    // 4. /tools/translate/: sample button -> mocked /api/translate -> inline bilingual view & mode switches -> Open in Reader
    await c.goto(BASE + '/tools/translate/');
    await waitFor(c, '!!document.querySelector("#entry button[type=submit]") && !document.querySelector("#entry button[type=submit]").disabled');
    await c.js(`(() => {
      window.__origFetch = window.fetch;
      window.fetch = (url, opt) => {
        if (String(url).endsWith('/translate')) {
          if (opt && opt.method === 'POST') {
            const body = JSON.parse(opt.body || '{}');
            return Promise.resolve(new Response(JSON.stringify({ ok: true, texts: (body.texts || []).map((t, i) => '【译文】' + t.slice(0, 32)), left: { day: 2900 } }), { status: 200, headers: { 'Content-Type': 'application/json' } }));
          }
          return Promise.resolve(new Response(JSON.stringify({ ok: true, configured: true }), { status: 200, headers: { 'Content-Type': 'application/json' } }));
        }
        return window.__origFetch(url, opt);
      };
      document.querySelector('[data-tr-sample="0"]').click();
      document.querySelector('#entry button[type=submit]').click();
    })()`);
    await waitFor(c, '!document.getElementById("entryTrOut").hidden && document.querySelectorAll("#entryTrBody .tr-pair").length > 0');
    assert.match(await c.js('document.getElementById("entryTrBody").textContent'), /【译文】/);
    await c.js('document.querySelector("[data-tr-mode=only]").click()');
    assert.equal(await c.js('document.getElementById("entryTrOut").dataset.mode'), 'only');
    await c.js('document.getElementById("entryReaderGo").click()');
    await waitFor(c, 'document.getElementById("reader") && !document.getElementById("reader").hidden');
    assert.equal(await c.js('!!document.getElementById("addDlg")?.open'), false);
    assert.equal(await c.js('!!document.getElementById("entry")'), false);

    // 5. Mobile (390x844): /tools/rss-reader/ subscribe + no overflow
    await c.mobile(390, 844, 2);
    await c.goto(BASE + '/tools/rss-reader/');
    await waitFor(c, '!!document.querySelector("#entry button[type=submit]") && !document.querySelector("#entry button[type=submit]").disabled');
    assert.equal(await c.js('document.documentElement.scrollWidth <= innerWidth'), true);
    const feedTarget = process.env.E2E_APP_PORT ? `http://127.0.0.1:${FEED_PORT}/blog/` : 'https://feed.example/rss.xml';
    await c.js(`(() => {
      document.querySelector('#entry input[type=text]').value = ${JSON.stringify(feedTarget)};
      document.querySelector('#entry button[type=submit]').click();
    })()`);
    await waitFor(c, 'document.getElementById("addDlg")?.open && !document.getElementById("fsFind")?.disabled && !document.getElementById("fsGo")?.disabled');
    await c.js('document.getElementById("fsGo").click()');
    await waitFor(c, '(window.__zt?.state?.cols || []).length > 0 && (window.__zt?.state?.items || []).some(i => i.feed)');

    // 6. Populated topic pages: /listen/english/ inline #player, /picks/books/english/ direct book reader, /hot/tech/ platform switch tabs
    fs.mkdirSync(path.join(tmpDir, 'c'), { recursive: true });
    fs.mkdirSync(path.join(tmpDir, 'dir'), { recursive: true });
    for (const id of ['pod001', 'bk_en1', 'bk_zh1']) {
      fs.writeFileSync(path.join(tmpDir, 'c', `${id}.html`), '<!doctype html><h1>item</h1>');
    }
    const popped = await serveDir(tmpDir);
    popSrv = popped.srv;
    const popDirJson = {
      spec: 1,
      submit_api: popped.base + '/api/submit',
      hot_api: popped.base,
      shelves: [
        { id: 'hot-github', name: 'GitHub Trending' },
        { id: 'hot-hackernews', name: 'Hacker News' },
        { id: 'podcasts-files-bbci-co-uk', name: 'BBC 6 Minute English' },
        { id: 'books', name: '精选书架' },
      ],
      items: [
        { id: 'tech01', title: 'Open Reader Repo', shelf: 'hot-github', url: 'https://github.com/example/open-reader' },
        { id: 'tech02', title: 'HN Engineering Thread', shelf: 'hot-hackernews', url: 'https://news.ycombinator.com/item?id=1' },
        { id: 'pod001', title: 'Commute English Ep 1', shelf: 'podcasts-files-bbci-co-uk', type: 'audio', lang: 'en', date: '2026-12-20', url: popped.base + '/c/pod001', audio: { url: popped.base + '/fake.mp3' } },
        { id: 'bk_en1', title: 'Alice in Wonderland', shelf: 'books', lang: 'en', type: 'book', url: 'https://en.wikisource.org/wiki/Alice', ch: { s: 'en.wikisource.org', p: 'Alice/', n: ['Ch1', 'Ch2'] } },
        { id: 'bk_zh1', title: '西游记', shelf: 'books', lang: 'zh', type: 'book', url: 'https://zh.wikisource.org/wiki/西游记', ch: { s: 'zh.wikisource.org', p: '西游记/', n: ['第001回', '第002回'] } },
      ],
    };
    fs.writeFileSync(path.join(tmpDir, 'dir', 'directory.json'), JSON.stringify(popDirJson));
    fs.writeFileSync(path.join(tmpDir, 'manifest.json'), JSON.stringify({ directory: popped.base + '/dir/', generated: '2026-12-24', items: [] }));
    execFileSync('python', [
      '-X', 'utf8', '-c',
      `import json, sys; sys.path.insert(0, ${JSON.stringify(P.SRC)}); import reader_pages; ` +
      `tpl = open(${JSON.stringify(path.join(P.SRC, 'index.html'))}, encoding='utf-8').read(); ` +
      `inc = reader_pages.build(${JSON.stringify(tmpDir)}, ${JSON.stringify(popped.base)}, '知树阅读', tpl, ${JSON.stringify(popDirJson)}); ` +
      `assert len(inc) == 16, inc`,
    ]);
    await c.goto(popped.base + '/listen/english/');
    await waitFor(c, 'document.querySelectorAll("[data-entry-play]").length > 0');
    assert.equal(await c.js('document.documentElement.scrollWidth <= innerWidth'), true);
    await c.js('document.querySelector("[data-entry-play]").click()');
    await waitFor(c, '!document.getElementById("player").hidden && document.getElementById("plTitle").textContent.includes("Commute English Ep 1")');

    await c.goto(popped.base + '/hot/tech/');
    await waitFor(c, 'document.querySelectorAll("[data-hot-tab]").length >= 3 && !document.getElementById("entryHotLive").hidden');
    await waitFor(c, '/Live (github|hackernews) Item 1/.test(document.getElementById("entryHotLive").textContent)');
    assert.equal(await c.js('document.documentElement.scrollWidth <= innerWidth'), true);
    await c.js('document.querySelector("[data-hot-tab=hackernews]").click()');
    await waitFor(c, '/Live hackernews Item 1/.test(document.getElementById("entryHotLive").textContent)');

    // /picks/books/english/ direct click opens book chapter reader directly (not /c/ intro!)
    await c.goto(popped.base + '/picks/books/english/');
    await waitFor(c, '!!document.querySelector("[data-entry-book=bk_en1]")');
    assert.match(await c.js('document.querySelector("#entry .row-sub").getAttribute("href")'), /^\/c\//);
    await c.js('document.querySelector("[data-entry-book=bk_en1]").click()');
    await waitFor(c, 'document.getElementById("reader") && !document.getElementById("reader").hidden', 15000);
    assert.equal(await c.js('document.documentElement.scrollWidth <= innerWidth'), true);

    console.log('1 passed, 0 failed');
  } finally {
    if (popSrv) popSrv.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
    fs.rmSync(fxDir, { recursive: true, force: true });
    if (srv) srv.close();
    c.close();
  }
})().then(() => process.exit(0), e => { console.log('FAIL s_reader_tools:', e && (e.stack || e.message) || e); process.exit(1); });
