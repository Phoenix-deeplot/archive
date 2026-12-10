// e2e: the admin page of the directory service (shelf-directory/docs/admin): an application that was approved and is still open after a while is said to be stuck and can be retried.
// The page is served from the folder of the directory service (SHELF_DIRECTORY, the worktree under test) and talks to a fake GitHub (?api=) in this test.
//   approved 2 minutes ago          -> nothing is said (the Action is on its way)
//   approved 20 minutes ago         -> "已批准 20 分钟前 ..." and the buttons "重试" and "看运行记录 ↗"
//   not approved                    -> neither
//   "重试"                          -> the batch workflow is asked to decide exactly this issue (what a password session may ask); the card follows it to the end
const fs = require('fs');
const path = require('path');
const http = require('http');
const { connect, sleep } = require('../cdp');
const P = require('../paths');
const API_PORT = +(process.env.E2E_FAKEGH_PORT || 8861), WEB_PORT = +(process.env.E2E_ADMIN_PORT || 8862);
const DOCS = path.join(P.SHELF_DIRECTORY, 'docs');
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('PASS', name); } else { fail++; console.log('FAIL', name, extra === undefined ? '' : JSON.stringify(extra).slice(0, 800)); } };

const minsAgo = m => new Date(Date.now() - m * 60000).toISOString();
const BODY = u => '### 网址\n\n' + u + '\n\n### 标签（可选）\n\n故事\n\n### 权利确认\n\n- [x] 我有权发布这些内容\n\n<!-- via:web ip:abc -->\n';
const issue = (number, labels, updatedMin, url) => ({ number, title: '[收录] ' + url, state: 'open', created_at: minsAgo(updatedMin + 60), updated_at: minsAgo(updatedMin), labels: labels.map(name => ({ name })), body: BODY(url), html_url: 'https://github.com/o/r/issues/' + number, user: { login: 'x' } });
let ISSUES, DISPATCHES, DISPATCH_STATUS;
const reset = status => {
  ISSUES = [issue(1, ['shelf-submission', 'approved'], 2, 'https://one.example/feed.xml'), issue(2, ['shelf-submission', 'approved'], 20, 'https://two.example/feed.xml'), issue(3, ['shelf-submission', 'checked'], 30, 'https://three.example/feed.xml')];
  DISPATCHES = []; DISPATCH_STATUS = status || 204;
};
reset();

const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Authorization, Content-Type, X-GitHub-Api-Version', 'Access-Control-Allow-Methods': 'GET, POST, DELETE, PATCH, OPTIONS' };
const fakeGithub = http.createServer((req, res) => {
  let raw = ''; req.on('data', d => { raw += d; });
  req.on('end', () => {
    const send = (code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json', ...cors }); res.end(code === 204 ? '' : JSON.stringify(obj)); };
    if (req.method === 'OPTIONS') { res.writeHead(204, cors); return res.end(); }
    const u = new URL(req.url, 'http://x'), p = u.pathname;
    if (p === '/repos/o/r') return send(200, { default_branch: 'main', permissions: { push: true } });
    if (p === '/repos/o/r/issues') {
      const st = u.searchParams.get('state'), lb = u.searchParams.get('labels');
      return send(200, ISSUES.filter(i => i.state === st && i.labels.some(l => l.name === lb)));
    }
    let m = p.match(/^\/repos\/o\/r\/issues\/(\d+)$/); if (m) { const i = ISSUES.find(x => x.number === +m[1]); return i ? send(200, i) : send(404, { message: 'Not Found' }); }
    if (/^\/repos\/o\/r\/issues\/\d+\/comments$/.test(p)) return send(200, []);
    if (p === '/repos/o/r/actions/workflows/batch.yml/dispatches' && req.method === 'POST') {
      let body = null; try { body = JSON.parse(raw); } catch (e) {}
      DISPATCHES.push(body);
      if (DISPATCH_STATUS !== 204) return send(DISPATCH_STATUS, { message: 'Resource not accessible by personal access token' });
      setTimeout(() => {                                                  // the Action decides the issue: listed and closed
        const n = +String((body && body.inputs && body.inputs.numbers) || ''), i = ISSUES.find(x => x.number === n);
        if (i) { i.state = 'closed'; i.labels = [{ name: 'shelf-submission' }, { name: 'approved' }, { name: 'listed' }]; i.updated_at = new Date().toISOString(); i.closed_at = i.updated_at; }
      }, 1200);
      return send(204, null);
    }
    return send(404, { message: 'Not Found' });
  });
});
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8' };
const web = http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname); if (p.endsWith('/')) p += 'index.html';
  const f = path.join(DOCS, p);
  if (!f.startsWith(DOCS) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end('not found'); }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); res.end(fs.readFileSync(f));
});

(async () => {
  await new Promise(r => fakeGithub.listen(API_PORT, '127.0.0.1', r)); await new Promise(r => web.listen(WEB_PORT, '127.0.0.1', r));
  const c = await connect(+(process.env.E2E_CDP_PORT || 9444));
  c.autoDialog(true);
  const J = expr => c.js(expr);
  const URL0 = `http://127.0.0.1:${WEB_PORT}/admin/?api=${encodeURIComponent('http://127.0.0.1:' + API_PORT)}&repo=o/r`;
  const login = async () => {
    await c.goto('about:blank', 200); await c.clearSite('http://127.0.0.1:' + WEB_PORT); await c.goto(URL0, 1500);
    await J(`(()=>{ document.querySelector('#token').value='test-token'; document.querySelector('#loginForm').requestSubmit(); })()`);
    for (let i = 0; i < 30; i++) { await sleep(300); if ((await J(`document.querySelectorAll('#pending article.card').length`)) >= 3) break; }
  };
  const cardOf = n => `document.querySelector('#pending article.card[data-n="${n}"]')`;
  const info = n => J(`(()=>{ const c=${cardOf(n)}; if(!c) return null; const bs=[...c.querySelectorAll('.actions button')].map(b=>b.textContent), as=[...c.querySelectorAll('.actions a')].map(a=>({t:a.textContent,h:a.href})); return {buttons:bs, links:as, status:c.querySelector('.msg').textContent, badge:[...c.querySelectorAll('.badge')].map(b=>b.textContent).join('|')}; })()`);
  await c.desktop(1100, 900, 1);

  // ------------------------------------------------ what is said, and of which card
  await login();
  ok('three applications are listed', (await J(`document.querySelectorAll('#pending article.card').length`)) === 3);
  const c1 = await info(1), c2 = await info(2), c3 = await info(3);
  ok('approved 2 minutes ago: nothing is said, no retry', c1 && !c1.buttons.includes('重试') && !c1.links.some(l => /actions/.test(l.h)) && c1.status === '', c1);
  ok('not approved: no retry', c3 && !c3.buttons.includes('重试') && c3.status === '', c3);
  ok('approved 20 minutes ago and still open: it is said, with how long', c2 && /已批准 20 分钟前/.test(c2.status) && /还没有处理/.test(c2.status), c2);
  ok('...and there are the buttons "重试" and "看运行记录 ↗" (to the runs of the workflow)', c2 && c2.buttons.includes('重试') && c2.links.some(l => l.t === '看运行记录 ↗' && l.h === 'https://github.com/o/r/actions/workflows/submissions.yml'), c2);
  ok('...and its badge still says it is approved and being handled', c2 && /已批准，处理中/.test(c2.badge), c2);
  await c.shot(P.SHOTS + '/admin_retry_stuck.png');

  // ------------------------------------------------ retry: the batch workflow is asked to decide this issue, the card follows it
  await J(`[...${cardOf(2)}.querySelectorAll('.actions button')].find(b=>b.textContent==='重试').click()`);
  await sleep(500);
  ok('"重试" asks the batch workflow to approve exactly this issue', DISPATCHES.length === 1 && JSON.stringify(DISPATCHES[0]) === JSON.stringify({ ref: 'main', inputs: { mode: 'approve', numbers: '2' } }), DISPATCHES);
  const after = await info(2);
  ok('...the card says it was asked again and the buttons are locked meanwhile', after && /已重新提交/.test(after.status), after);
  let done = false;
  for (let i = 0; i < 30 && !done; i++) { await sleep(500); done = /已收录/.test((await info(2) || { status: '' }).status); }
  ok('...and when the Action has listed and closed it, the card says so', done, await info(2));

  // ------------------------------------------------ the request is refused: the reason is on the card, nothing stays locked
  reset(403);
  await login();
  await J(`[...${cardOf(2)}.querySelectorAll('.actions button')].find(b=>b.textContent==='重试').click()`); await sleep(700);
  const bad = await info(2);
  ok('refused (HTTP 403): the card says what happened', bad && /触发 batch\.yml/.test(bad.status) && /403/.test(bad.status), bad);
  ok('...and the buttons can be used again', await J(`[...${cardOf(2)}.querySelectorAll('.actions button')].every(b=>!b.disabled)`));

  console.log(`\n${pass} passed, ${fail} failed`);
  c.close(); fakeGithub.close(); web.close();
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('ERROR', e.message); try { fakeGithub.close(); web.close(); } catch (x) {} process.exit(2); });
