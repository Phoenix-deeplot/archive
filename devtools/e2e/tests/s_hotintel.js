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
  const shown = await waitFor(`document.querySelectorAll('#dirReco .hot-focus-details .hot-event-detail').length>=2`);
  const collapsed = shown && await J(`![...document.querySelectorAll('#dirReco .hot-focus-details .hot-event-toggle')].some(x=>x.getAttribute('aria-expanded')==='true')`);
  ok('today focus shows collapsed event details', shown && collapsed, { entered, shown, collapsed });

  if (shown) {
    const point = await J(`(()=>{const r=document.querySelector('#dirReco .hot-focus-details .hot-event-toggle').getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}})()`);
    await c.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: point.x, y: point.y });
    await c.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: point.x, y: point.y, button: 'left', clickCount: 1 });
    await c.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: point.x, y: point.y, button: 'left', clickCount: 1 });
    await sleep(120);
  }
  const detail = await J(`(()=>{const d=document.querySelector('#dirReco .hot-focus-details .hot-event-detail'),b=d?.querySelector('.hot-event-toggle'),p=d?.querySelector('.hot-event-panel');return {open:b?.getAttribute('aria-expanded')==='true'&&!p.hidden,stateOpen:state.hot.eventOpen[b?.dataset.hotEventToggle],nodes:p?.querySelectorAll('.hot-event-timeline li').length||0,text:p?.innerText||'',citations:p?.querySelectorAll('.hot-event-analysis a').length||0,market:p?.querySelector('.hot-event-market-item')?.innerText||''}})()`);
  ok('timeline labels reports, political updates, and market observations', detail.open && detail.nodes >= 3 && /外交措施/.test(detail.text) && /同期观测/.test(detail.text), {open:detail.open,stateOpen:detail.stateOpen,nodes:detail.nodes});
  ok('evidence text states its sample size and avoids raw status codes', /近期展示样本 2 条/.test(detail.text) && /多标题来源，未核实/.test(detail.text) && !/multiple_sources_unverified/.test(detail.text));
  ok('market values distinguish observed and abnormal returns', /1\.50%/.test(detail.market) && /观测/.test(detail.market) && /异常/.test(detail.market), detail.market);
  ok('AI finding links to its cited source', /AI 分析候选/.test(detail.text) && detail.citations >= 1, detail);
  await c.shot(require('../paths').SHOTS + '/hot_event_intelligence.png');

  await c.mobile(390, 844, 2);
  await sleep(250);
  const mobile = await J(`({width:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth,details:document.querySelectorAll('#dirReco .hot-focus-details .hot-event-detail').length,summary:document.querySelector('#dirReco .hot-focus-details .hot-event-toggle')?.textContent||''})`);
  ok('mobile event details fit the viewport and remain expandable', mobile.width === mobile.scroll && mobile.details >= 2 && /事件脉络与分析/.test(mobile.summary), mobile);
  c.close();
  console.log(`${pass} passed, ${fail} failed`);
  process.exitCode = fail ? 1 : 0;
})().catch(error => { console.log('CRASH', error.stack || String(error)); process.exitCode = 1; });
