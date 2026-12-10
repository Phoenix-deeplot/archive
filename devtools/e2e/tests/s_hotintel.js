// e2e: the new hot-event timeline, evidence labels, market window, and cited analysis.
const { connect, sleep } = require('../cdp');
const { writeDir } = require('../dir_fixture.js');
const APP_PORT = Number(process.env.E2E_APP_PORT || 8820);
const HOT_PORT = Number(process.env.E2E_HOT_PORT || 8840);
const CDP_PORT = Number(process.env.E2E_CDP_PORT || 9444);
const BASE = `http://127.0.0.1:${APP_PORT}/`;
const SVC = `http://127.0.0.1:${HOT_PORT}`;
let pass = 0, fail = 0;
const ok = (name, condition, extra) => {
  if (condition) { pass++; console.log('PASS', name); }
  else { fail++; console.log('FAIL', name, extra === undefined ? '' : JSON.stringify(extra).slice(0, 700)); }
};

(async () => {
  writeDir();
  await fetch(SVC + '/__hot?reset=1');
  const c = await connect(CDP_PORT);
  c.autoDialog(true);
  await c.send('Network.enable');
  await c.send('Network.setCacheDisabled', { cacheDisabled: true });
  await c.desktop(1280, 900, 1);
  const J = expr => c.js(`(()=>{const {state,LS,render}=window.__zt||{};return eval(${JSON.stringify(expr)});})()`);
  const waitFor = async (expr, ms = 10000) => {
    const end = Date.now() + ms;
    while (Date.now() < end) { if (await J(expr)) return true; await sleep(120); }
    return false;
  };
  await c.goto('about:blank', 150);
  await c.clearSite(BASE.slice(0, -1));
  await c.goto(BASE + '?lang=zh', 1600);
  await J(`localStorage.setItem('archive.intro','1');localStorage.setItem('archive.ver','"2026-10-22"');localStorage.setItem('archive.dirIntroOff','1');localStorage.setItem('archive.guideTipOff','1')`);
  await c.goto(BASE, 2200);
  await J(`document.querySelector('[data-space="dir"]').click()`);
  await sleep(1000);
  await J(`document.querySelector('[data-dhot]').click()`);
  const entered = await waitFor(`document.querySelector('#dirReco [data-hot-view="mix"]')`);
  if (entered) await J(`document.querySelector('#dirReco [data-hot-view="mix"]').click()`);
  const shown = await waitFor(`document.querySelectorAll('#dirReco .hot-focus-card[data-hot-event-open]').length>=2`);
  const prompt = shown && await J(`document.querySelector('#dirReco .hot-focus-card')?.innerText||''`);
  ok('today focus tells readers to open the event timeline', shown && /查看事件脉络/.test(prompt), { entered, shown, prompt });

  if (shown) {
    await J(`document.querySelector('#dirReco .hot-focus-card[data-hot-event-open]').click()`);
    await sleep(120);
  }
  const opened = await waitFor(`document.querySelector('#dirReco .hot-event-page .hot-event-timeline li')`);
  const detail = await J(`(()=>{const p=document.querySelector('#dirReco .hot-event-page'),a=p?.querySelector('.hot-event-page-analysis');return {opened:!!p,title:p?.querySelector('h2')?.textContent||'',nodes:p?.querySelectorAll('.hot-event-timeline li').length||0,text:p?.innerText||'',citations:p?.querySelectorAll('.hot-event-page-sources a').length||0,market:p?.querySelector('.hot-event-market-item')?.innerText||'',forecasts:a?.querySelectorAll('.hot-event-forecast').length||0}})()`);
  ok('clicking a focus item opens its event timeline page', opened && detail.opened && /伊以局势/.test(detail.title) && detail.nodes >= 2 && /外交措施/.test(detail.text), detail);
  const hasTimelineTime=await J(`/\\d{4}[/-]\\d{1,2}[/-]\\d{1,2}/.test(document.querySelector('.hot-event-timeline time')?.textContent||'')`);
  ok('timeline keeps key content and hides noisy evidence labels', hasTimelineTime && !/近期展示样本|标题簇|multiple_sources_unverified|reportedTime/.test(detail.text));
  ok('market values distinguish observed and abnormal returns', /1\.50%/.test(detail.market) && /观测/.test(detail.market), detail.market);
  ok('AI forecast appears with source links', /AI 研判与可能走向/.test(detail.text) && /未来一周/.test(detail.text) && detail.forecasts >= 1 && detail.citations >= 2, detail);
  const hiddenAnalysis=await J(`(()=>{state.hot.analysisVisible=false;render();const root=document.querySelector('.hot-event-page');return !!root?.querySelector('.hot-event-timeline li')&&!root.querySelector('.hot-event-page-analysis');})()`);
  ok('switching off AI display keeps the timeline and hides the analysis panel',hiddenAnalysis);
  await J(`state.hot.analysisVisible=true;render()`);
  await c.shot(require('../paths').SHOTS + '/hot_event_intelligence.png');

  await c.mobile(390, 844, 2);
  await sleep(250);
  const mobile = await J(`({width:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth,page:!!document.querySelector('#dirReco .hot-event-page'),items:document.querySelectorAll('#dirReco .hot-event-timeline li').length})`);
  ok('mobile event timeline fits the viewport', mobile.width === mobile.scroll && mobile.page && mobile.items >= 2, mobile);
  await c.shot(require('../paths').SHOTS + '/hot_event_intelligence_mobile.png');
  await J(`document.querySelector('#dirReco [data-hot-event-back]')?.click()`);
  const returned = await waitFor(`document.querySelector('#dirReco .hot-focus-grid')`);
  ok('timeline back action returns to today focus', returned);
  await J(`document.querySelector('#dirReco .hot-focus-card[data-hot-event-open]')?.click()`);
  await waitFor(`document.querySelector('#dirReco .hot-event-page')`);
  await c.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:24,y:360}]});
  await c.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:112,y:364}]});
  await c.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  const swipeBack=await waitFor(`document.querySelector('#dirReco .hot-focus-grid')`);
  ok('right-edge swipe returns from timeline to focus',swipeBack);
  const recommended = await J(`(()=>{const h=state.hot,platforms=[{id:'weread_rising',col:'learning'},{id:'gutenberg',col:'learning'},{id:'bbc',col:'learning'},{id:'qqmusic',col:'media'},{id:'apple_pod_cn',col:'media'},{id:'gtrends',col:'world'},{id:'guardian',col:'world'}];h.idx={columns:[{id:'learning'},{id:'media'},{id:'world'}],platforms};h.data=new Map(platforms.map(p=>[p.id+'|'+h.period,{state:'ok',rows:[{title:p.id,url:'https://example.org/'+p.id}],at:Date.now()/1000,t:Date.now()}]));h.mixRows=[];render();return [...document.querySelectorAll('#dirReco .hot-mix-link')].map(a=>a.textContent.trim());})()`);
  ok('recommendations skip book, music and Google Trends lists while filling with news and podcasts', recommended.length===3 && ['bbc','apple_pod_cn','guardian'].every(x=>recommended.includes(x)), recommended);
  const curated=await J(`(()=>{const h=state.hot;h.idx.platforms.find(x=>x.id==='bbc').today=false;h.idx.platforms.find(x=>x.id==='guardian').today_weight=30;h.mixRows=[];render();return [...document.querySelectorAll('#dirReco .hot-mix-link')].map(a=>a.textContent.trim());})()`);
  ok('today picks honor disabled sources and editorial boost',curated[0]==='guardian'&&!curated.includes('bbc'),curated);
  c.close();
  console.log(`${pass} passed, ${fail} failed`);
  process.exitCode = fail ? 1 : 0;
})().catch(error => { console.log('CRASH', error.stack || String(error)); process.exitCode = 1; });
