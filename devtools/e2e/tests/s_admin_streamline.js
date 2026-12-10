// e2e: Admin streamline verification — 7 clean top-level tabs, 5 channel-specific sub-tabs, UGC unified filters, no dynamic Cover clutter.
const path = require('path');
const http = require('http');
const { connect, sleep } = require('../cdp');
const P = require('../paths');
const API_PORT = +(process.env.E2E_FAKEGH_PORT || 8863), WEB_PORT = +(process.env.E2E_ADMIN_PORT || 8864);
const CDP_PORT = +(process.env.E2E_CDP_PORT || 9444);
const DOCS = path.join(P.SHELF_DIRECTORY, 'docs');
const fs = require('fs');
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('PASS', name); } else { fail++; console.log('FAIL', name, extra === undefined ? '' : JSON.stringify(extra).slice(0, 600)); } };

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8' };

const startFakeGh = () => new Promise(resolve => {
  const srv = http.createServer((req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, OPTIONS');
    if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }
    const u = req.url.split('?')[0];
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    if (u === '/repos/o/r') return res.end(JSON.stringify({ default_branch: 'main', permissions: { push: true } }));
    if (u === '/repos/o/r/issues') return res.end(JSON.stringify([]));
    if (u.includes('/contents/')) return res.end(JSON.stringify({ content: Buffer.from(JSON.stringify({ shelves: [] })).toString('base64') }));
    res.end(JSON.stringify({}));
  });
  srv.listen(API_PORT, '127.0.0.1', () => resolve(srv));
});

const startWeb = () => new Promise(resolve => {
  const srv = http.createServer((req, res) => {
    const p = req.url.split('?')[0];
    if (p === '/api/admin') {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      return res.end(JSON.stringify({ ok: false, password: false, repo: 'o/r' }));
    }
    const rel = p === '/' ? 'admin/index.html' : (p.endsWith('/') ? p.slice(1) + 'index.html' : p.replace(/^\//, ''));
    const fp = path.join(DOCS, rel);
    if (p === '/directory.json') { res.setHeader('Content-Type', 'application/json; charset=utf-8'); return res.end(JSON.stringify({ repo: 'o/r', shelves: [], items: [] })); }
    if (!fp.startsWith(DOCS) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { res.writeHead(404); return res.end(); }
    res.setHeader('Content-Type', MIME[path.extname(fp)] || 'application/octet-stream');
    fs.createReadStream(fp).pipe(res);
  });
  srv.listen(WEB_PORT, '127.0.0.1', () => resolve(srv));
});

(async () => {
  const gh = await startFakeGh(), web = await startWeb();
  const c = await connect(CDP_PORT);
  try {
    const J = expr => c.js(expr);
    await c.goto(`http://127.0.0.1:${WEB_PORT}/admin/?api=http://127.0.0.1:${API_PORT}`, 1500);
    for (let i = 0; i < 25; i++) { if (await J(`!!document.querySelector('#token')`)) break; await sleep(200); }
    await J(`(()=>{ document.querySelector('#token').value='test-token'; document.querySelector('#loginForm').requestSubmit(); })()`);
    for (let i = 0; i < 20; i++) { await sleep(200); if (await J(`!document.querySelector('#app').hidden`)) break; }

    // 1. 7 clean top-level tabs
    const tabs = await J(`[...document.querySelectorAll('#app > .tabs [data-tab]')].map(b=>b.dataset.tab)`);
    ok('7 clean top-level tabs rendered', JSON.stringify(tabs) === JSON.stringify(['ugc', 'subscriptions', 'channels', 'analytics', 'ads', 'feedback', 'settings']), tabs);

    // 2. Channels tab has 5 domain-specific sub-tabs
    await J(`document.querySelector('[data-tab="channels"]').click()`); await sleep(400);
    const chTabs = await J(`[...document.querySelectorAll('#channels [data-ch-tab]')].map(b=>b.dataset.chTab)`);
    ok('channels tab has 5 sub-tabs (hot, articles, recommend, listen, books)', JSON.stringify(chTabs) === JSON.stringify(['hot', 'articles', 'recommend', 'listen', 'books']), chTabs);
    await J(`document.querySelector('[data-ch-tab="listen"]').click()`); await sleep(200);
    const listenText = await J(`document.querySelector('#channels').textContent`);
    ok('listen sub-tab separates Music API and Podcast RSS', listenText.includes('音乐') && listenText.includes('播客'), listenText.slice(0, 200));

    // 3. Ads tab has no dynamic Cover clutter
    await J(`document.querySelector('[data-tab="ads"]').click()`); await sleep(300);
    const adsText = await J(`document.querySelector('#ads').textContent`);
    ok('ads tab removes dynamic Cover clutter', !adsText.includes('粒子网络预设') && !adsText.includes('动态 Cover'), adsText);

    // 4. UGC tab keeps only 投稿库 (#community) visible and hides legacy #pending
    await J(`document.querySelector('[data-tab="ugc"]').click()`); await sleep(300);
    const ugcCheck = await J(`({ commVisible: !document.querySelector('#community').hidden, pendHidden: document.querySelector('#pending').hidden })`);
    ok('ugc tab keeps only 投稿库 visible and hides pending', ugcCheck.commVisible && ugcCheck.pendHidden, ugcCheck);

    console.log(`${pass} passed, ${fail} failed`);
    process.exitCode = fail ? 1 : 0;
  } finally {
    c.close(); gh.close(); web.close();
  }
})().catch(e => { console.error('CRASH', e); process.exit(1); });
