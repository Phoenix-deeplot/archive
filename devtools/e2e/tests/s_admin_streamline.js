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
const calls=[];
const subIds=['11111111-1111-1111-1111-111111111111','22222222-2222-2222-2222-222222222222'];
const subscriptions=['技术订阅','金融订阅'].map((name,i)=>({id:subIds[i],name,feed_url:'https://example.com/'+i,source_type:'native',category:i?'business':'tech',status:'active',updated_at:'2026-12-10'}));
const hot={columns:[{id:'news',name:'综合'},{id:'tech',name:'科技'}],analysis_enabled:true,analysis_visible:true,
  boards:[{id:'github',name:'GitHub',col:'tech',available:true,today_eligible:true,today:true,today_weight:0,sort_order:100}]};
let feedbackDone=false;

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
      body=JSON.parse(Buffer.concat(chunks).toString()||'{}');calls.push(body);
    }
    if (p === '/api/admin') {
      if(req.method==='GET')return json({service:'shelf-admin',configured:true});
      if(body.action==='login')return json({ok:true,session:'local-fixture'});
      if(body.action==='gh')return json({ok:true,status:200,data:body.path==='/repos/o/r'?{default_branch:'main',permissions:{push:true}}:
        body.path.includes('/issues')?[]:{repo:'o/r',shelves:[],items:[],topics:[]}});
      if(body.action==='feedback_list')return json({ok:true,total:1,items:body.state===(feedbackDone?'done':'open')?[{id:1,k:'bug',m:'测试反馈',handled:feedbackDone}]:[]});
      if(body.action==='feedback_mark'){feedbackDone=body.handled;return json({ok:true});}
      return json({ok:true,data:{}});
    }
    if(p==='/api/ops'){
      return json({ok:true,data:({schema_status:{ready:true},hot_settings:hot,batch_subscriptions:{updated:1},subscriptions,modules:[],programs:[],
        ads:[{slug:'infeed',name:'信息流广告',placement:'infeed',enabled:true,device:'all',after_item:6,config:{modules:['card']}}]})[body.action]||[]});
    }
    if(p==='/api/community')return json({ok:true,items:[]});
    if(p==='/api/hot')return json({ok:true,updated:1796803200,items:[{title:'测试榜单'}]});
    if(p==='/api/recommend')return json({ok:true,strategy_version:'fixture',items:[{title:'算法候选文章',source:'测试节目',reason:'近期更新'}]});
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
  if(process.argv.includes('--preview')){
    console.log(`http://127.0.0.1:${WEB_PORT}/admin/?repo=o/r · fixture-password (local fixtures)`);
    return new Promise(()=>{});
  }
  const c = await connect(CDP_PORT);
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

    // 2. Channels tab has 5 domain-specific sub-tabs
    await J(`document.querySelector('[data-tab="channels"]').click()`); await sleep(400);
    const chTabs = await J(`[...document.querySelectorAll('#channels [data-ch-tab]')].map(b=>b.dataset.chTab)`);
    ok('channels tab has 5 sub-tabs (hot, articles, recommend, listen, books)', JSON.stringify(chTabs) === JSON.stringify(['hot', 'articles', 'recommend', 'listen', 'books']), chTabs);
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
    const ugcCheck = await J(`({ commVisible: !document.querySelector('#community').hidden, pendHidden: document.querySelector('#ugcLegacy').hidden })`);
    ok('ugc tab keeps only 投稿库 visible and hides pending', ugcCheck.commVisible && ugcCheck.pendHidden, ugcCheck);

    await c.mobile(390,844,1);
    await J(`document.querySelector('[data-tab="subscriptions"]').click()`);
    await wait(`!!document.querySelector('#subscriptions .admin-scroll')`);
    const mobile=await J(`(()=>{const panel=document.querySelector('#subscriptions .admin-scroll');return {page:document.documentElement.scrollWidth,view:document.documentElement.clientWidth,content:panel.scrollWidth,panel:panel.clientWidth,editRight:document.querySelector('.sub-actions-cell button').getBoundingClientRect().right};})()`);
    ok('mobile subscription table scrolls within its panel and edit stays visible',mobile.page===mobile.view&&mobile.content>mobile.panel&&mobile.editRight<=mobile.view,mobile);
    await c.desktop(1280,900,1);

    console.log(`${pass} passed, ${fail} failed`);
    process.exitCode = fail ? 1 : 0;
  } finally {
    c.close(); gh.close(); web.close();
  }
})().then(()=>process.exit(process.exitCode||0)).catch(e => { console.error('CRASH', e); process.exit(1); });
