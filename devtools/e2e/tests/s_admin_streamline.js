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
const simulation=require('../fixtures/admin_simulation').createSimulation();
const {calls,subIds}=simulation;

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
  const srv = http.createServer(async (req, res) => {
    const p = req.url.split('?')[0];
    const json=data=>{res.setHeader('Content-Type','application/json; charset=utf-8');res.end(JSON.stringify(data));};
    let body={};
    if(req.method==='POST'){
      const chunks=[];for await(const chunk of req) chunks.push(chunk);
      body=JSON.parse(Buffer.concat(chunks).toString()||'{}');
    }
    const result=simulation.handle(req.method,req.url,body);
    if(result){res.statusCode=result.status;return json(result.body);}
    if(p==='/__simulation.js'){
      res.setHeader('Content-Type','application/javascript; charset=utf-8');
      return res.end(`(()=>{const bar=document.createElement('aside');bar.className='simulation-bar';bar.style.cssText='padding:8px 16px;background:#e8f2ed;color:#225b45;font:13px system-ui;display:flex;align-items:center;gap:12px;flex-wrap:wrap';bar.textContent='本地模拟后台 · 修改保存在内存，重启后重置';const b=document.createElement('button');b.textContent='重置模拟数据';b.onclick=async()=>{if(confirm('重置本地模拟数据？')){await fetch('/__simulation/reset',{method:'POST'});location.reload();}};bar.append(b);document.body.prepend(bar);})();`);
    }
    const rel = p === '/' ? 'admin/index.html' : (p.endsWith('/') ? p.slice(1) + 'index.html' : p.replace(/^\//, ''));
    const fp = path.resolve(DOCS, rel);
    if (p === '/directory.json') { res.setHeader('Content-Type', 'application/json; charset=utf-8'); return res.end(JSON.stringify(simulation.state.directory)); }
    if (!fp.startsWith(DOCS) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { res.writeHead(404); return res.end(); }
    res.setHeader('Content-Type', MIME[path.extname(fp)] || 'application/octet-stream');
    if(path.extname(fp)==='.html'){return res.end(fs.readFileSync(fp,'utf8').replace('</body>','<script src="/__simulation.js"></script></body>'));}
    fs.createReadStream(fp).pipe(res);
  });
  srv.listen(WEB_PORT, '127.0.0.1', () => resolve(srv));
});

(async () => {
  const gh = await startFakeGh(), web = await startWeb();
  if(process.argv.includes('--preview')){
    console.log(`http://127.0.0.1:${WEB_PORT}/admin/?repo=o/r · fixture-password (local fixtures)`);
    return new Promise(()=>{});
  }
  const c = await connect(CDP_PORT);
  const pageErrors=[];
  c.on(m=>{if(m.method==='Runtime.exceptionThrown')pageErrors.push(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text);});
  try {
    const J = expr => c.js(expr);
    const wait=async expr=>{for(let i=0;i<30;i++){if(await J(expr))return true;await sleep(100);}return false;};
    await c.goto(`http://127.0.0.1:${WEB_PORT}/admin/?api=http://127.0.0.1:${API_PORT}&repo=o/r`, 700);
    await wait(`!document.querySelector('#pwBox').hidden`);
    await J(`(()=>{ document.querySelector('#pw').value='fixture-password'; document.querySelector('#pwForm').requestSubmit(); })()`);
    if(!await wait(`!document.querySelector('#app').hidden`))throw new Error(await J(`document.querySelector('#loginMsg').textContent`));

    // 1. 7 clean top-level tabs
    const tabs = await J(`[...document.querySelectorAll('#app > .tabs [data-tab]')].map(b=>b.dataset.tab)`);
    ok('7 clean top-level tabs rendered', JSON.stringify(tabs) === JSON.stringify(['ugc', 'subscriptions', 'channels', 'analytics', 'ads', 'feedback', 'settings']), tabs);

    // 2. Channels tab has 6 domain-specific sub-tabs
    await J(`document.querySelector('[data-tab="channels"]').click()`); await sleep(400);
    const chTabs = await J(`[...document.querySelectorAll('#channels [data-ch-tab]')].map(b=>b.dataset.chTab)`);
    ok('channels tab has 6 sub-tabs (hot, articles, recommend, listen, watch, books)', JSON.stringify(chTabs) === JSON.stringify(['hot', 'articles', 'recommend', 'listen', 'watch', 'books']), chTabs);
    await J(`document.querySelector('[data-ch-tab="watch"]').click()`); await sleep(500);
    ok('watch offers video and gallery management', await wait(`document.querySelector('#channels').textContent.includes('视频管理') && document.querySelector('#channels').textContent.includes('图集管理')`));
    await J(`[...document.querySelectorAll('#channels button')].find(b=>b.textContent==='视频管理').click()`); await sleep(300);
    if(await wait(`!!document.querySelector('[data-watch-row]')`)){
      await J(`document.querySelector('[data-watch-row] button[role="switch"]').click()`); await sleep(250);
      ok('a video source can be taken down', simulation.calls.some(x=>x.action==='save_program'&&x.public_enabled===false));
      await J(`[...document.querySelectorAll('[data-watch-row] button')].find(b=>b.textContent==='测试更新').click()`); await sleep(250);
      ok('a video source can be probed', await wait(`document.querySelector('#channels').textContent.includes('读到 3 条')`));
    }
    await J(`document.querySelector('[data-ch-tab="hot"]').click()`); await sleep(300);
    await wait(`!!document.querySelector('[data-admin-tab="analysis"]')`);
    await J(`[...document.querySelectorAll('[data-board-id="github"] button')].find(x=>x.textContent==='测试采集').click()`);
    ok('hot source probe shows actual item count',await wait(`document.querySelector('[data-board-id="github"]').textContent.includes('读到 1 条')`));
    await J(`document.querySelector('[data-admin-tab="analysis"]').click();const p=document.querySelector('[aria-label="热榜设置"]').parentElement;const i=[...p.querySelectorAll('label')].find(x=>x.textContent.includes('在事件详情显示')).querySelector('input');i.checked=false;i.closest('section').querySelector('button').click()`);
    await wait(`document.querySelector('[aria-label="热榜设置"]').parentElement.textContent.includes('已保存')`);
    ok('AI display and generation are separate settings',calls.some(x=>x.action==='save_hot_settings'&&x.analysis_visible===false&&x.analysis_enabled===true));
    await J(`document.querySelector('[data-ch-tab="recommend"]').click()`);
    await wait(`!!document.querySelector('[data-admin-tab="preview"]')`);
    await J(`[...document.querySelectorAll('#channels button')].find(x=>x.textContent==='查询候选').click()`);
    ok('recommendation preview shows actual candidate and reason',await wait(`document.querySelector('#channels').textContent.includes('算法候选文章')&&document.querySelector('#channels').textContent.includes('近期更新')`));
    await J(`document.querySelector('[data-ch-tab="listen"]').click()`); await sleep(200);
    const listenText = await J(`document.querySelector('#channels').textContent`);
    ok('listen sub-tab separates Music API and Podcast RSS', listenText.includes('音乐') && listenText.includes('播客'), listenText.slice(0, 200));

    await J(`document.querySelector('[data-tab="subscriptions"]').click()`);
    if(!await wait(`document.querySelectorAll('[data-sub-id]').length===2`))
      throw new Error('subscription pool did not load: '+await J(`document.querySelector('#subscriptions').innerText`));
    await J(`const q=document.querySelector('[aria-label="搜索订阅"]');q.value='金融';q.dispatchEvent(new Event('input'));document.querySelector('[data-sub-id] input').click();const a=document.querySelector('[aria-label="批量操作"]');a.value='sync_on';a.dispatchEvent(new Event('change'));[...document.querySelectorAll('#subscriptions button')].find(x=>x.textContent==='应用').click()`);
    ok('filtered batch operation only updates the selected source ID',await wait(`document.querySelector('#status').textContent.includes('已更新 1')`)&&
      JSON.stringify(calls.find(x=>x.action==='batch_subscriptions')?.ids)===JSON.stringify([subIds[1]]));

    // 3. Ads tab has no dynamic Cover clutter
    await J(`document.querySelector('[data-tab="ads"]').click()`); await sleep(300);
    const adsText = await J(`document.querySelector('#ads').textContent`);
    ok('ads tab supports actual in-feed modules without dynamic cover', adsText.includes('信息流模块')&&adsText.includes('平台榜单')&&!adsText.includes('动态 Cover'), adsText);

    await J(`document.querySelector('[data-tab="feedback"]').click()`);
    await wait(`!!document.querySelector('#feedback article')`);
    await J(`[...document.querySelectorAll('#feedback button')].find(x=>x.textContent==='标为已处理').click()`);
    await wait(`!document.querySelector('#feedback article')&&!!document.querySelector('[aria-label="处理状态"]')`);
    await J(`const s=document.querySelector('[aria-label="处理状态"]');s.value='done';s.dispatchEvent(new Event('change'))`);
    ok('marking moves feedback into processed filter',await wait(`document.querySelector('#feedback').textContent.includes('重新打开')`));

    // 4. UGC tab keeps only 投稿库 (#community) visible and hides legacy #pending
    await J(`document.querySelector('[data-tab="ugc"]').click()`); await sleep(300);
    const ugcCheck = await J(`({ commVisible: !document.querySelector('#community').hidden, pendHidden: !document.querySelector('#ugcLegacy') })`);
    ok('ugc tab keeps only 投稿库 visible and hides pending', ugcCheck.commVisible && ugcCheck.pendHidden, ugcCheck);

    await require('./admin_simulation_flows')(c,simulation,ok);
    await require('./admin_catalog_flows')(c,simulation,ok);
    await c.mobile(390,844,1);
    await J(`document.querySelector('[data-tab="subscriptions"]').click()`);
    await wait(`!!document.querySelector('#subscriptions .admin-scroll')`);
    const mobile=await J(`(()=>{const panel=document.querySelector('#subscriptions .admin-scroll');return {page:document.documentElement.scrollWidth,view:document.documentElement.clientWidth,content:panel.scrollWidth,panel:panel.clientWidth,editRight:document.querySelector('.sub-actions-cell button').getBoundingClientRect().right};})()`);
    ok('mobile subscription table scrolls within its panel and edit stays visible',mobile.page===mobile.view&&mobile.content>mobile.panel&&mobile.editRight<=mobile.view,mobile);
    await c.desktop(1280,900,1);
    ok('no uncaught browser errors during admin flows',pageErrors.length===0,pageErrors);

    console.log(`${pass} passed, ${fail} failed`);
    process.exitCode = fail ? 1 : 0;
  } finally {
    c.close(); gh.close(); web.close();
  }
})().then(()=>process.exit(process.exitCode||0)).catch(e => { console.error('CRASH', e); process.exit(1); });
