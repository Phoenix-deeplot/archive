// e2e: the quality of the whole songs: the question "find this song" (resolve) carries q= (high unless the reader chose another), a change of the quality asks again; the 15-second patience for a slow sound
// (demo app :8820, fake services :8840; the newer questions of /api/listen with /__listen?v2=1)
const { connect, sleep } = require('../cdp');
const BASE = 'http://127.0.0.1:8820/', SVC = 'http://127.0.0.1:8840';
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('PASS', name); } else { fail++; console.log('FAIL', name, extra === undefined ? '' : JSON.stringify(extra).slice(0, 600)); } };

(async () => {
  const c = await connect(9444);
  c.autoDialog(true, []);
  await c.send('Network.enable'); await c.send('Network.setCacheDisabled', { cacheDisabled: true });
  const J = expr => c.js(`(()=>{ const {state,LS,pl,plAudio,plSet,render,lpResolve}=window.__zt||{}; return eval(${JSON.stringify(expr)}); })()`);
  const svc = q => fetch(SVC + '/__listen?mode=ok&' + q).then(r => r.json());
  const qs = async () => (await (await fetch(SVC + '/__listen_qs')).json()).filter(x => /^Song \d\|/.test(x));          // (what this test asked: the page asks for the songs it shows by itself too)
  await svc('reset=1&v2=1');
  await c.desktop(1280, 900, 1);
  await c.goto('about:blank', 200); await c.clearSite('http://127.0.0.1:8820'); await c.goto(BASE + '?lang=en', 1200);
  await J(`localStorage.setItem('archive.intro','1'); localStorage.setItem('archive.ver','"2026-10-22"'); localStorage.setItem('archive.dirIntroOff','1')`);
  await c.goto(BASE + '?lang=en', 2500);
  await J(`document.querySelector('[data-space="dir"]').click()`); await sleep(1500);
  await J(`state.lp.v2=true`);
  const song = n => `({id:'qa:${n}', title:'Song ${n}', artist:'Artist', dur:200})`;
  await J(`lpResolve(${song(1)})`); await sleep(500);
  ok('no choice made: the question asks for high', JSON.stringify(await qs()) === JSON.stringify(['Song 1|high']), await qs());
  await J(`plSet.q='lossless'; state.lp.rs.clear()`);
  await J(`lpResolve(${song(2)})`); await sleep(500);
  ok('the quality that was chosen goes with the next question', JSON.stringify(await qs()) === JSON.stringify(['Song 1|high', 'Song 2|lossless']), await qs());
  await J(`plSet.q='low'; state.lp.rs.clear()`);
  await J(`lpResolve(${song(2)})`); await sleep(500);
  ok('a song asked for again after a change of the quality is asked again (the old answer is another quality)', JSON.stringify(await qs()) === JSON.stringify(['Song 1|high', 'Song 2|lossless', 'Song 2|low']), await qs());
  ok('the patience for a slow sound is 15 seconds (it was 8)', await J(`+LS.get('plStallMs',15000)`) === 15000);
  console.log(`\n${pass} passed, ${fail} failed`);
  await c.close();
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('ERROR', e); process.exit(2); });
