// E2E: /tools/* and /hot/tech, /listen/english, /picks/books/* discoverability, desktop+mobile direct flows, error & empty states.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const { execFileSync } = require('node:child_process');
const { connect, sleep } = require('../cdp');
const P = require('../paths');

const CDP_PORT = +(process.env.E2E_CDP_PORT || 9457);
const APP_PORT = +(process.env.E2E_APP_PORT || 8957);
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
    const rel = p.endsWith('/') ? p.slice(1) + 'index.html' : p.replace(/^\//, '');
    const fp = path.join(dir, rel);
    if (!fp.startsWith(path.resolve(dir)) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(fp)] || 'application/octet-stream' });
    fs.createReadStream(fp).pipe(res);
  });
  srv.listen(0, '127.0.0.1', () => resolve({ srv, base: `http://127.0.0.1:${srv.address().port}` }));
});

async function waitFor(c, expr, ms = 15000) {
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
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'reader-tools-pop-'));
  let popSrv = null;
  try {
    await c.clearSite(BASE);

    const toolPages = ['tools/epub-reader', 'tools/pdf-reader', 'tools/rss-reader', 'tools/bilingual-reader'];
    const topicPages = ['listen/english', 'picks/books/english', 'picks/books/classics', 'hot/tech'];
    const allPages = [...toolPages, ...topicPages];

    // 1. Built dist/ (empty directory at build time): all 8 linked on home & all.html;
    //    4 tool pages indexed in sitemap & llms.txt; 4 empty topic pages fall back to noindex, follow.
    const homeHtml = fs.readFileSync(path.join(P.DIST, 'index.html'), 'utf8');
    const allHtml = fs.readFileSync(path.join(P.DIST, 'all.html'), 'utf8');
    const llmsTxt = fs.readFileSync(path.join(P.DIST, 'llms.txt'), 'utf8');
    const pagesXml = fs.existsSync(path.join(P.DIST, 'sitemap-pages.xml'))
      ? fs.readFileSync(path.join(P.DIST, 'sitemap-pages.xml'), 'utf8')
      : fs.readFileSync(path.join(P.DIST, 'sitemap.xml'), 'utf8');
    for (const rel of allPages) {
      assert.ok(homeHtml.includes('/' + rel + '/'), 'missing home link ' + rel);
      assert.ok(allHtml.includes('/' + rel + '/'), 'missing all.html link ' + rel);
      const html = fs.readFileSync(path.join(P.DIST, rel, 'index.html'), 'utf8');
      assert.match(html, /FAQPage/);
      if (rel.startsWith('tools/')) {
        assert.ok(llmsTxt.includes('/' + rel + '/'), 'missing llms.txt link ' + rel);
        assert.ok(pagesXml.includes('/' + rel + '/'), 'missing sitemap link ' + rel);
        assert.match(html, /<meta name="robots" content="index, follow"/);
        assert.match(html, /WebApplication/);
      } else {
        assert.match(html, /<meta name="robots" content="noindex, follow"/);
        assert.match(html, /CollectionPage/);
        assert.ok(html.includes('目录正在更新，请稍后再试。'), 'missing empty fallback on ' + rel);
      }
    }

    // 2. Desktop: /tools/epub-reader/ wrong file format error state
    await c.desktop();
    await c.goto(BASE + '/tools/epub-reader/');
    await waitFor(c, '!!document.querySelector("#entry button") && !document.querySelector("#entry button").disabled');
    await c.js(`(() => {
      const inp = document.querySelector('#entry input[type=file]');
      const dt = new DataTransfer();
      dt.items.add(new File(['hello'], 'wrong.txt', { type: 'text/plain' }));
      inp.files = dt.files;
      inp.dispatchEvent(new Event('change'));
    })()`);
    await waitFor(c, '/请选择对应格式的文件/.test(document.querySelector("#entry [role=status]")?.textContent || "")');
    assert.equal(await c.js('!!document.getElementById("addDlg")?.open'), false);

    // 3. Desktop: /tools/bilingual-reader/ paste -> #addSave -> reader opens directly
    await c.goto(BASE + '/tools/bilingual-reader/');
    await waitFor(c, '!!document.querySelector("#entry button") && !document.querySelector("#entry button").disabled');
    await c.js(`(() => {
      document.querySelector('#entry textarea').value = 'Local-first reading keeps your notes private.\\n\\nSecond paragraph for bilingual testing.';
      document.querySelector('#entry button').click();
    })()`);
    await waitFor(c, 'document.getElementById("addDlg")?.open && !document.getElementById("addSave").disabled');
    await c.js('document.getElementById("addSave").click()');
    await waitFor(c, 'document.getElementById("reader") && !document.getElementById("reader").hidden');
    assert.equal(await c.js('!!document.getElementById("entry")'), false);
    assert.equal(await c.js('location.pathname'), '/');

    // 4. Mobile (390x844): /tools/rss-reader/ submit -> find -> subscribe; empty /hot/tech/ mobile check
    await c.mobile(390, 844, 2);
    await c.goto(BASE + '/tools/rss-reader/');
    await waitFor(c, '!!document.querySelector("#entry button") && !document.querySelector("#entry button").disabled');
    assert.equal(await c.js('document.documentElement.scrollWidth <= innerWidth'), true);
    const feedTarget = process.env.E2E_APP_PORT ? `http://127.0.0.1:${FEED_PORT}/blog/` : 'https://feed.example/rss.xml';
    await c.js(`(() => {
      const inp = document.querySelector('#entry input[type=text]');
      inp.value = ${JSON.stringify(feedTarget)};
      document.querySelector('#entry button').click();
    })()`);
    await waitFor(c, 'document.getElementById("addDlg")?.open && !document.getElementById("fsFind")?.disabled && !document.getElementById("fsGo")?.disabled');
    await c.js('document.getElementById("fsGo").click()');
    await waitFor(c, '(window.__zt?.state?.cols || []).length > 0 && (window.__zt?.state?.items || []).some(i => i.feed)');

    await c.goto(BASE + '/hot/tech/');
    assert.ok(await c.js('!!document.querySelector("#entry h1")'));
    assert.equal(await c.js('document.documentElement.scrollWidth <= innerWidth'), true);

    // 5. Populated directory topic build: all 8 indexed, topic rows rendered, mobile 390x844 clean layout
    const repoRoot = path.resolve(P.DIST, '..', '..', '..', '..');
    const popDirJson = {
      shelves: [
        { id: 'hot-github', name: 'GitHub 今日热榜' },
        { id: 'podcasts-files-bbci-co-uk', name: 'BBC 6 Minute English' },
        { id: 'books', name: '精选书架' },
      ],
      items: [
        { id: 'tech01', title: 'Open Reader Engine', shelf: 'hot-github', url: 'https://github.com/example/open-reader' },
        { id: 'pod001', title: 'Commute Listening Episode 1', shelf: 'podcasts-files-bbci-co-uk', type: 'audio', lang: 'en', date: '2026-12-20', audio: { url: 'https://audio.example/1.mp3' } },
        { id: 'bk_en1', title: 'Alice in Wonderland', shelf: 'books', lang: 'en', ch: { n: ['Ch1', 'Ch2'] } },
        { id: 'bk_zh1', title: '西游记', shelf: 'books', lang: 'zh', ch: { n: ['第一回', '第二回'] } },
      ],
    };
    fs.mkdirSync(path.join(tmpDir, 'c'), { recursive: true });
    for (const id of ['pod001', 'bk_en1', 'bk_zh1']) {
      fs.writeFileSync(path.join(tmpDir, 'c', `${id}.html`), '<!doctype html><h1>item</h1>');
    }
    execFileSync('python', [
      '-X', 'utf8', '-c',
      `import json, sys; sys.path.insert(0, ${JSON.stringify(repoRoot)}); import reader_pages; ` +
      `inc = reader_pages.build(${JSON.stringify(tmpDir)}, 'https://example.test', '知树阅读', '<html><head><title>x</title></head><body></body></html>', ${JSON.stringify(popDirJson)}); ` +
      `assert len(inc) == 8, inc`,
    ]);
    for (const topic of topicPages) {
      const html = fs.readFileSync(path.join(tmpDir, topic, 'index.html'), 'utf8');
      assert.match(html, /<meta name="robots" content="index, follow"/, 'populated topic not indexed: ' + topic);
      assert.match(html, /CollectionPage/);
    }
    const popped = await serveDir(tmpDir);
    popSrv = popped.srv;
    for (const topic of topicPages) {
      await c.goto(popped.base + '/' + topic + '/');
      assert.ok(await c.js('!!document.querySelector("#entry h1")'), 'missing h1 on populated ' + topic);
      assert.ok(await c.js('document.querySelectorAll("#entry a.row").length > 0'), 'missing rows on populated ' + topic);
      assert.equal(await c.js('document.documentElement.scrollWidth <= innerWidth'), true, 'overflow on populated ' + topic);
    }

    console.log('1 passed, 0 failed');
  } finally {
    if (popSrv) popSrv.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
    if (srv) srv.close();
    c.close();
  }
})().then(() => process.exit(0), e => { console.log('FAIL s_reader_tools:', e && (e.stack || e.message) || e); process.exit(1); });
