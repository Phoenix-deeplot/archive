// e2e: "申请进入栏目" in the window that asks for a public listing (and the window of a subscription's public application): the sections that the operations page has switched on are named and
// really chosen. state.dirOps.modules is a Map slug -> {enabled, device, limit, config} (the slug is the KEY); reading m.slug gave five empty buttons that sent nothing. Here the page is given the data in the
// shape the live service gives it.
const { connect, sleep } = require('../cdp');
const BASE = 'http://127.0.0.1:8820/';
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('PASS', name); } else { fail++; console.log('FAIL', name, extra === undefined ? '' : JSON.stringify(extra).slice(0, 800)); } };

const FIVE = ['featured', 'selected', 'personalized', 'trending', 'latest'];
const mods = list => `new Map(${JSON.stringify(list)}.map(([s,en])=>[s,{enabled:en!==false,device:'all',limit:6,config:{}}]))`;
const opsWith = list => `state.dirOps={programs:new Map(),items:new Map(),ads:new Map(),subscriptions:[],modules:${mods(list)}}`;
const CHECK = { what: 'url', kind: 'feed', kind_zh: '订阅源', kind_en: 'Feed', name: '故事FM', source: 'https://feeds.storyfm.cn/storyfm.xml', found: 20, lang: 'zh', tags: ['故事'], latest: [], warnings: [],
  content_type: 'podcast', category: 'audio', language: 'zh', topics: ['故事'], placements: ['latest'] };

(async () => {
  const c = await connect(9444);
  c.autoDialog(true);
  const J = expr => c.js(`(()=>{ const {state,renderCheck,openSubmit,placementSlugs,sourceApplyModules}=window.__zt||{}; return eval(${JSON.stringify(expr)}); })()`);
  const fresh = async (lang = 'zh', theme = 'light') => {
    await c.goto('about:blank', 200); await c.clearSite('http://127.0.0.1:8820'); await c.goto(BASE, 1500);
    await J(`localStorage.setItem('archive.lang', JSON.stringify('${lang}')); localStorage.setItem('archive.intro','1'); localStorage.setItem('archive.dirIntroOff','1'); localStorage.setItem('archive.guideTipOff','1'); localStorage.setItem('archive.theme', JSON.stringify('${theme}'))`);
    await c.goto(BASE, 2200);
  };
  const open = async () => { await J(`openSubmit({tab:'url'})`); await sleep(300); await J(`renderCheck(${JSON.stringify(CHECK)})`); await sleep(250); };
  const labels = () => J(`[...document.querySelectorAll('#submitCheck .apply-placement-list label')].map(l=>({text:l.textContent.trim(), value:l.querySelector('input').dataset.placement, checked:l.querySelector('input').checked}))`);
  const close = () => J(`document.querySelector('#submitDlg').close()`);
  await c.desktop(900, 900, 1);

  // ------------------------------------------------ no operations data: the five that every directory has
  await fresh();
  ok('(the test has its hooks)', await J(`typeof placementSlugs==='function' && typeof sourceApplyModules==='function'`));
  await J(`state.dirOps=null`); await open();
  let l = await labels();
  ok('no operations data: five sections, with their names and their values', l.map(x => x.text).join() === '精选,推荐,为你推荐,正在发生,最新' && l.map(x => x.value).join() === FIVE.join(), l);
  ok('...the one the check suggested is ticked, the others are not', l.filter(x => x.checked).map(x => x.value).join() === 'latest', l);
  await close();

  // ------------------------------------------------ the shape of the live service: a Map by slug (this was five empty buttons)
  await J(opsWith(FIVE.map(s => [s]))); await open();
  l = await labels();
  ok('live data (a Map by slug): five sections with their names, not five empty buttons', l.length === 5 && l.every(x => x.text && x.value && x.text !== 'undefined' && x.value !== 'undefined'), l);
  ok('...the names and the values are the right ones, in the order of the Map', l.map(x => x.text).join() === '精选,推荐,为你推荐,正在发生,最新' && l.map(x => x.value).join() === FIVE.join(), l);
  // tick two more: what is sent is the sections that were ticked
  await J(`document.querySelector('#submitCheck [data-placement="featured"]').click(); document.querySelector('#submitCheck [data-placement="trending"]').click()`);
  ok('ticking sends the ticked sections (the one suggested stays)', (await J(`[...document.querySelectorAll('#submitCheck [data-placement]:checked')].map(x=>x.dataset.placement).join()`)) === 'featured,trending,latest');
  await c.shot(require('../paths').SHOTS + '/submit_sections_live.png');
  await close();

  // ------------------------------------------------ one switched off, one that has no name of its own
  await J(opsWith([['featured'], ['selected', false], ['weekly'], ['latest']])); await open();
  l = await labels();
  ok('a section that is switched off is not offered; one with no name here is offered under its slug', l.map(x => x.value).join() === 'featured,weekly,latest' && l.find(x => x.value === 'weekly').text === 'weekly' && l.find(x => x.value === 'featured').text === '精选', l);
  ok('the window of a public application takes the same sections, those it has a name for', (await J(`sourceApplyModules().join()`)) === 'featured,latest', await J(`sourceApplyModules().join()`));
  await close();
  await J(opsWith([['featured', false], ['selected', false]]));
  ok('every section switched off: the five of every directory (as with no data)', (await J(`placementSlugs().join()`)) === FIVE.join());

  // ------------------------------------------------ English, dark
  await fresh('en', 'dark');
  await J(opsWith(FIVE.map(s => [s]))); await open();
  l = await labels();
  ok('English: the names are English', l.map(x => x.text).join() === 'Featured,Recommended,For you,Trending,Latest', l);
  const vis = await J(`(()=>{ const a=document.querySelector('#submitCheck .apply-placement-list label span'), d=getComputedStyle(document.querySelector('#submitDlg')); return {w:Math.round(a.getBoundingClientRect().width), color:getComputedStyle(a).color, bg:d.backgroundColor}; })()`);
  ok('dark theme: the name is drawn (it has a width, and a colour other than the background)', vis.w > 10 && vis.color !== vis.bg, vis);
  await close();

  console.log(`\n${pass} passed, ${fail} failed`);
  c.close();
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('ERROR', e.message); process.exit(2); });
