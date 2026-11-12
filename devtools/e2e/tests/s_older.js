// e2e: the past of a subscription. A new subscription asks the service for 200 articles (not the usual 50) and keeps them; "更早的" (in the window of the collections) asks for the next 50 older than the
// oldest one that is held, as long as the feed has them, and the articles that come are not "new"; a refresh asks for the usual 50 and drops nothing; a short feed shows no "更早的" at all.
// (demo app :8820, fake services :8840 (the real update service of SHELF_DIRECTORY), the made-up blog :8841 with a feed of 300 entries, headless Edge)
const { connect, sleep } = require('../cdp');
const BASE = 'http://127.0.0.1:8820/', BLOG = 'http://127.0.0.1:8841';
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('PASS', name); } else { fail++; console.log('FAIL', name, extra === undefined ? '' : JSON.stringify(extra).slice(0, 700)); } };

(async () => {
  const c = await connect(9444, { newShell: true });
  c.autoDialog(true);
  await c.send('Network.enable'); await c.send('Network.setCacheDisabled', { cacheDisabled: true });
  const J = expr => c.js(`(()=>{ const {state,idb,LS,render,refreshSubs,subscribeNow,loadOlder,feedItems}=window.__zt||{}; return eval(${JSON.stringify(expr)}); })()`);
  const wait = async (cond, ms = 12000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await J(cond)) return true; await sleep(250); } return false; };
  await fetch(BLOG + '/__reset'); await fetch(BLOG + '/__set?d=long&n=300'); await fetch(BLOG + '/__set?d=short&n=40');
  await c.desktop(1280, 900, 1);
  await c.goto('about:blank', 200); await c.clearSite('http://127.0.0.1:8820'); await c.goto(BASE + '?lang=zh&shell=2', 0); await sleep(1500);
  await J(`localStorage.setItem('archive.intro','1'); localStorage.setItem('archive.ver', JSON.stringify('2026-10-22')); localStorage.setItem('archive.dirIntroOff','1'); localStorage.setItem('archive.guideTipOff','1')`);
  await c.goto(BASE + '?lang=zh&shell=2', 0); await sleep(2500);

  const cid = (url) => J(`(()=>{ const c=state.cols.find(x=>x.feed && x.feed.url===${JSON.stringify(url)}); return c ? c.id : ''; })()`);
  const info = (id) => J(`(()=>{ const c=state.cols.find(x=>x.id===${JSON.stringify(id)}); const its=feedItems(c); return { n:its.length, urls:new Set(its.map(x=>x.url)).size, unread:its.filter(x=>x.unread).length, end:!!c.feed.end, keep:c.feed.keep||0, error:c.feed.error||'' }; })()`);

  // ------------------------------------------------ a long feed
  const LONG = BLOG + '/blog/feed.xml?d=long', SHORT = BLOG + '/blog/feed.xml?d=short';
  await J(`subscribeNow('Long', ${JSON.stringify(LONG)}, ${JSON.stringify(BLOG + '/blog/')})`);
  const id = await cid(LONG);
  ok('a new subscription of a feed with 300 entries holds 200 of them (the usual 50 would be a quarter)', await wait(`feedItems(state.cols.find(x=>x.feed&&x.feed.url===${JSON.stringify(LONG)})).length>=200`), await info(id));
  let s = await info(id);
  ok('…they are 200 different articles, none of them is "new" (the first reading), and the subscription knows that there are older ones', s.n === 200 && s.urls === 200 && s.unread === 0 && s.end === false, s);

  await J(`document.querySelector('#colManage').click()`); await sleep(800);
  const btn = () => J(`(()=>{ const b=document.querySelector('[data-older="${id}"]'); return b ? { text:b.textContent, off:b.disabled } : null; })()`);
  let b = await btn();
  ok('in the window of the collections, the row of the subscription has "更早的" beside the refresh button', !!b && b.text === '更早的' && !b.off, b);
  await J(`document.querySelector('[data-older="${id}"]').click()`);
  ok('pressed: 50 older ones are added (250), they are not new, and the toast says so', await wait(`feedItems(state.cols.find(x=>x.id===${JSON.stringify(id)})).length>=250`), await info(id));
  s = await info(id);
  ok('…250 different articles, none new, the subscription now keeps 250, the button is still there', s.n === 250 && s.urls === 250 && s.unread === 0 && s.keep >= 250 && !s.end && !!(await btn()), s);
  ok('the toast says how many were loaded', /加载了 50 篇更早的/.test(await J(`document.querySelector('#toastMsg').textContent`)), await J(`document.querySelector('#toastMsg').textContent`));
  await sleep(300);
  await J(`document.querySelector('[data-older="${id}"]').click()`);
  ok('pressed again: the last 50 (300), and the feed has no more: the button goes', await wait(`feedItems(state.cols.find(x=>x.id===${JSON.stringify(id)})).length>=300`), await info(id));
  await sleep(500);
  s = await info(id);
  ok('…300 different articles, none new, nothing older is promised any more', s.n === 300 && s.urls === 300 && s.unread === 0 && s.end === true && (await btn()) === null, [s, await btn()]);

  // ------------------------------------------------ a refresh drops nothing and does not bring the button back
  await J(`refreshSubs({ids:[${JSON.stringify(id)}], force:true, manual:true})`); await sleep(3500);
  s = await info(id);
  ok('a refresh asks for the usual 50: the 300 that are held stay, and "更早的" does not come back (everything that the feed has is held)', s.n === 300 && s.end === true && (await btn()) === null, [s, await btn()]);
  await fetch(BLOG + '/__add?d=long'); await J(`refreshSubs({ids:[${JSON.stringify(id)}], force:true, manual:true})`); await sleep(3500);
  s = await info(id);
  ok('the feed gets a new article: it comes and is new; the subscription keeps the 300 it has chosen to keep, so the oldest one goes, and "更早的" is there again (an older one exists now that is not held)', s.n === 300 && s.unread === 1 && s.keep >= 300 && s.end === false && !!(await btn()), [s, await btn()]);

  // ------------------------------------------------ a short feed
  await J(`subscribeNow('Short', ${JSON.stringify(SHORT)}, ${JSON.stringify(BLOG + '/blog/')})`);
  const sid = await cid(SHORT);
  ok('a feed of 40 entries: all 40 are held at the first reading, and nothing older is promised', await wait(`feedItems(state.cols.find(x=>x.feed&&x.feed.url===${JSON.stringify(SHORT)})).length>=40`), await info(sid));
  await sleep(500);
  s = await info(sid);
  ok('…the button "更早的" is not there for it', s.n === 40 && s.end === true && (await J(`document.querySelector('[data-older="${sid}"]')`)) === null, s);

  // ------------------------------------------------ a subscription from before: 60 held, older ones are asked for after the oldest of them
  await J(`(async()=>{ const c=state.cols.find(x=>x.id===${JSON.stringify(id)}); const its=feedItems(c).sort((a,b)=>String(b.date).localeCompare(String(a.date))); for(const it of its.slice(60)){ await idb.del(it.id); state.items=state.items.filter(x=>x!==it); } c.feed.end=false; c.feed.keep=0; return true; })()`);
  s = await info(id);
  ok('(set up) a subscription of the old kind: 60 held', s.n === 60 && s.keep === 0, s);
  await J(`loadOlder(${JSON.stringify(id)})`);
  ok('"更早的" on it gives the 50 after the 60th (110)', await wait(`feedItems(state.cols.find(x=>x.id===${JSON.stringify(id)})).length>=110`), await info(id));
  s = await info(id);
  ok('…110 different articles, none of them new', s.n === 110 && s.urls === 110 && s.unread === 0, s);

  ok('no error is left on the subscriptions', (await J(`state.cols.filter(x=>x.feed && x.feed.error).length`)) === 0, await J(`state.cols.map(x=>x.feed&&x.feed.error)`));
  console.log(`\n${pass} passed, ${fail} failed`);
  c.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('FAIL (crash)', e && e.stack || e); process.exit(2); });
