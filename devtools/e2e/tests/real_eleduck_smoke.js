// REAL network: Eleduck is read by a real (headless Edge) browser from the demo page, with nothing standing in for Eleduck's API. If Eleduck stopped allowing other pages to read it (CORS),
// the browser would refuse and this fails: that is what it is for. Not part of run_all (it needs the internet and Eleduck to be up).
// (demo app :8820, fake services :8840, headless Edge :9444; screenshots in ../shots/)
const path = require('path');
const { connect, sleep } = require('../cdp');
const BASE = 'http://127.0.0.1:8820/';
const SHOTS = path.join(__dirname, '..', 'shots');
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('PASS', name); } else { fail++; console.log('FAIL', name, extra === undefined ? '' : JSON.stringify(extra).slice(0, 600)); } };

(async () => {
  const c = await connect(9444, { newShell: true });
  c.autoDialog(true);
  const J = expr => c.js(`(()=>{ const {state,render,feedItems,fetchLinkText,openReader,itemById,openLinkReading}=window.__zt||{}; return eval(${JSON.stringify(expr)}); })()`);
  const wait = async (cond, ms = 20000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await J(cond)) return true; await sleep(300); } return false; };
  await c.desktop(1280, 900, 1);
  await c.goto('about:blank', 200); await c.clearSite('http://127.0.0.1:8820'); await c.goto(BASE + '?lang=zh&shell=2', 0); await sleep(1500);
  await J(`localStorage.setItem('archive.intro','1'); localStorage.setItem('archive.ver', JSON.stringify('2026-10-22')); localStorage.setItem('archive.dirIntroOff','1'); localStorage.setItem('archive.guideTipOff','1')`);
  await c.goto(BASE + '?lang=zh&shell=2', 0); await sleep(2500);
  await J(`window.__feedCalls=[]; const rf=window.fetch; window.fetch=(u,o)=>{ if(String(u).endsWith('/api/feed')) { try{ window.__feedCalls.push(JSON.parse(o.body)); }catch(e){} } return rf(u,o); }`);

  await J(`document.querySelector('#addBtn').click(); document.querySelector('[data-atab="sub"]').click()`);
  await J(`(()=>{ const e=document.querySelector('#fsUrl'); e.value='rsshub://eleduck/posts/4'; e.dispatchEvent(new Event('input')); document.querySelector('#fsFind').click(); })()`);
  ok('the real Eleduck answers the real browser: the card shows the category and recent posts', await wait(`!document.querySelector('#fsResult').hidden`), await J(`document.querySelector('#fsMsg').textContent`));
  const card = await J(`document.querySelector('#fsResult').innerText`);
  console.log('  card:', card.replace(/\s+/g, ' ').slice(0, 220));
  ok('…titled 电鸭社区 · 访谈故事, with at least 3 posts listed', /电鸭社区 · 访谈故事/.test(card) && (await J(`document.querySelectorAll('#fsResult li').length`)) >= 3, card);
  await c.shot(path.join(SHOTS, 'eleduck-card.png'));
  await J(`document.querySelector('#fsGo').click()`);
  ok('subscribed: the newest 50 posts arrive (two pages)', await wait(`state.items.filter(x=>String(x.feed).includes('svc.eleduck.com')).length>=45`), await J(`state.items.filter(x=>String(x.feed).includes('svc.eleduck.com')).length`));
  const items = await J(`state.items.filter(x=>String(x.feed).includes('svc.eleduck.com')).sort((a,b)=>String(b.date).localeCompare(String(a.date))).slice(0,3).map(x=>({url:x.url,title:x.title,date:x.date,kw:x.keywords}))`);
  console.log('  newest:', JSON.stringify(items).slice(0, 400));
  ok('each post links to eleduck.com/posts/<id> and has a date', items.length === 3 && items.every(x => /^https:\/\/eleduck\.com\/posts\/[A-Za-z0-9_-]+$/.test(x.url) && /^\d{4}-\d{2}-\d{2}$/.test(x.date) && x.title), items);
  ok('nothing was sent to the service about Eleduck', await J(`window.__feedCalls.every(b=>!JSON.stringify(b).includes('eleduck'))`), await J(`window.__feedCalls`));
  await J(`state.col=state.cols.find(x=>x.feed&&String(x.feed.url).includes('svc.eleduck.com')).id; render()`); await sleep(1200);
  await c.shot(path.join(SHOTS, 'eleduck-collection.png'));

  const first = await J(`(async()=>{ const it=state.items.find(x=>x.url===${JSON.stringify(items[0].url)}); const d=await fetchLinkText(it); return {ok:d.ok, title:d.title, len:String(d.content||'').length, script:/<script|<iframe|onerror|onclick/i.test(d.content||''), img:(String(d.content||'').match(/<img /g)||[]).length, head:String(d.content||'').replace(/<[^>]+>/g,'').replace(/\\s+/g,' ').slice(0,60)}; })()`);
  console.log('  first post read:', JSON.stringify(first));
  ok('the first post is read in full in the browser: some text, nothing that runs', first.ok === true && first.len > 200 && first.script === false, first);
  console.log(`\n${pass} passed, ${fail} failed`);
  c.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('FAIL (crash)', e && e.stack || e); process.exit(2); });
