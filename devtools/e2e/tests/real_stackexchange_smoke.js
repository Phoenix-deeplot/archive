// REAL network: Stack Overflow is read by a real (headless Edge) browser from the demo page, with nothing standing in for api.stackexchange.com. If the API stopped letting other pages read it (CORS), the
// browser would refuse and this fails: that is what it is for. Needs the real table in the demo (python devtools/e2e/wizard_preview.py, SHELF_DIRECTORY at the directory folder). Not part of run_all
// (it needs the internet; it uses about 8 of the 300 requests a day of this address).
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
  const J = expr => c.js(`(()=>{ const {state,fetchLinkText,feedItems}=window.__zt||{}; return eval(${JSON.stringify(expr)}); })()`);
  const wait = async (cond, ms = 25000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await J(cond)) return true; await sleep(300); } return false; };
  await c.desktop(1280, 900, 1);
  await c.goto('about:blank', 200); await c.clearSite('http://127.0.0.1:8820'); await c.goto(BASE + '?lang=zh&shell=2', 0); await sleep(1500);
  await J(`localStorage.setItem('archive.intro','1'); localStorage.setItem('archive.ver', JSON.stringify('2026-10-22')); localStorage.setItem('archive.dirIntroOff','1'); localStorage.setItem('archive.guideTipOff','1')`);
  await c.goto(BASE + '?lang=zh&shell=2', 0); await sleep(2500);
  await c.js(`window.__feedCalls=[]; const rf=window.fetch; window.fetch=(u,o)=>{ if(String(u).endsWith('/api/feed')) { try{ window.__feedCalls.push(JSON.parse(o.body)); }catch(e){} } return rf(u,o); }`);
  const settled = async () => { await wait(`document.querySelector('#fsFind').textContent!=='正在查找…' && (!document.querySelector('#fsResult').hidden || !document.querySelector('#fsMsg').hidden)`, 30000); await sleep(200); };
  const click = sel => J(`document.querySelector(${JSON.stringify(sel)}).click()`);
  const typeIn = (sel, v) => J(`(()=>{ const e=document.querySelector(${JSON.stringify(sel)}); e.value=${JSON.stringify(v)}; e.dispatchEvent(new Event('input',{bubbles:true})); document.querySelector('#fsFind') && 0; })()`);

  await J(`document.querySelector('#addBtn').click(); document.querySelector('[data-atab="sub"]').click()`);
  await typeIn('#fsUrl', 'https://stackoverflow.com/questions/tagged/python'); await click('#fsFind'); await settled();
  const names = await J(`[...document.querySelectorAll('#fsResult .wz-opt .st-name')].map(x=>x.textContent)`);
  console.log('  options:', names.join(' | '));
  ok('a link to a real tag: the options, made by the page (the real browser, no service)', names.length === 4 && /最新问题/.test(names[0]) && (await J(`window.__feedCalls.length`)) === 0, names);
  await c.shot(path.join(SHOTS, 'stackexchange-real-1-options.png'));
  await click('#fsResult [data-opt-go="0"]'); await settled();
  const card = await J(`document.querySelector('#fsResult').innerText.replace(/\\s+/g,' ').slice(0,260)`);
  console.log('  card:', card);
  ok('the real API answers the real browser: the card lists real questions', await J(`!document.querySelector('#fsResult').hidden && document.querySelectorAll('#fsResult li').length>=3 && /Stack Overflow · python/.test(document.querySelector('#fsResult h3').textContent)`), await J(`document.querySelector('#fsMsg').textContent`));
  await c.shot(path.join(SHOTS, 'stackexchange-real-2-card.png'));
  await click('#fsGo');
  ok('subscribed: the newest 50 questions arrive', await wait(`state.items.filter(x=>String(x.feed).includes('api.stackexchange.com')).length>=40`), await J(`state.items.filter(x=>String(x.feed).includes('api.stackexchange.com')).length`));
  const first = await J(`(async()=>{ const it=state.items.filter(x=>String(x.feed).includes('api.stackexchange.com')).sort((a,b)=>String(b.date).localeCompare(String(a.date)))[0]; const d=await fetchLinkText(it); return {url:it.url, ok:d.ok, title:d.title, len:String(d.content||'').length, answers:/<h2>回答/.test(d.content||''), script:/<script|<iframe|onerror|onclick/i.test(d.content||''), head:String(d.content||'').replace(/<[^>]+>/g,' ').replace(/\\s+/g,' ').slice(0,90)}; })()`);
  console.log('  first question read:', JSON.stringify(first));
  ok('a question is read with its text (and its answers when it has any), nothing that runs', first.ok === true && first.len > 150 && first.script === false && /^https:\/\/stackoverflow\.com\/questions\/\d+/.test(first.url), first);
  ok('nothing about Stack Exchange went through the service', await J(`window.__feedCalls.every(b=>!JSON.stringify(b).includes('stackexchange') && !JSON.stringify(b).includes('stackoverflow'))`), await J(`window.__feedCalls`));

  await J(`document.querySelectorAll('dialog[open]').forEach(d=>d.close()); document.querySelector('#addBtn').click(); document.querySelector('[data-atab="sub"]').click()`);
  await wait(`!!document.querySelector('#wzBox [data-wz-site="stackexchange"]')`);
  await click('#wzBox [data-wz-site="stackexchange"]'); await click('#wzBox [data-wz-go="tag-hot"]');
  await typeIn('#wzBox [data-wz-p="tag"]', 'pyth');
  ok('the real tag search: a few letters list real tags with their counts', await wait(`[...document.querySelectorAll('#wzBox .wz-sugg button b')].some(b=>b.textContent==='python')`, 15000), await J(`document.querySelector('#wzBox .wz-sugg').innerHTML.slice(0,200)`));
  await c.shot(path.join(SHOTS, 'stackexchange-real-3-search.png'));
  await click('#wzBox [data-wz-pick="python"]'); await click('#wzBox [data-wz-run="tag-hot"]'); await settled();
  ok('a picked tag gives its hot questions', await J(`!document.querySelector('#fsResult').hidden && /Stack Overflow · python · 热门/.test(document.querySelector('#fsResult h3').textContent) && document.querySelectorAll('#fsResult li').length>=3`), await J(`document.querySelector('#fsMsg').textContent`));

  console.log(`\n${pass} passed, ${fail} failed`);
  c.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('FAIL (crash)', e && e.stack || e); process.exit(2); });
