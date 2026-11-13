// e2e: the songs of a chart on the listening page: two columns on a wide screen (like "for you"), one column on a narrow screen and on a phone. (demo app :8820, fake service :8840; headless Edge)
const { connect, sleep } = require('../cdp');
const BASE = 'http://127.0.0.1:8820/', SVC = 'http://127.0.0.1:8840';
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('PASS', name); } else { fail++; console.log('FAIL', name, extra === undefined ? '' : JSON.stringify(extra).slice(0, 700)); } };

(async () => {
  const c = await connect(9444);
  c.autoDialog(true, []);
  const errs = [];
  c.on(m => { if (m.method === 'Runtime.exceptionThrown') errs.push(JSON.stringify(m.params.exceptionDetails.exception && m.params.exceptionDetails.exception.description || m.params.exceptionDetails.text).slice(0, 300)); });
  await c.send('Network.enable'); await c.send('Network.setCacheDisabled', { cacheDisabled: true });
  const J = expr => c.js(`(()=>{ const {state,LS,pl,plAudio,render}=window.__zt||{}; return eval(${JSON.stringify(expr)}); })()`);
  const waitFor = async (expr, ms = 9000) => { const t0 = Date.now(); for (;;) { let v = false; try { v = await J(expr); } catch (e) { /* the page is busy */ } if (v || Date.now() - t0 > ms) return v; await sleep(100); } };
  const svc = q => fetch(SVC + '/__listen?mode=ok&' + q).then(r => r.json());
  await svc('reset=1&v2=1');
  await c.desktop(1280, 900, 1);
  await c.goto('about:blank', 200); await c.clearSite('http://127.0.0.1:8820'); await c.goto(BASE + '?lang=zh', 1200);
  await J(`localStorage.setItem('archive.intro','1'); localStorage.setItem('archive.ver','"2026-10-22"'); localStorage.setItem('archive.dirIntroOff','1'); localStorage.setItem('archive.guideTipOff','1')`);
  await c.goto(BASE, 2500);
  await J(`document.querySelector('[data-space="dir"]').click()`); await sleep(1200);
  await waitFor(`document.querySelector('#cats [data-dlisten]')`, 8000);
  await J(`document.querySelector('#cats [data-dlisten]').click()`);
  await waitFor(`document.querySelector('#lpRoot .lp-tabs') && document.querySelector('#lpRoot .lp-forrows .ls-row')`, 9000); await sleep(300);

  // what the first row, the columns and the right edge of the songs are
  const look = sel => J(`(()=>{ const o=document.querySelector(${JSON.stringify(sel)}); if(!o) return null; const rows=[...o.querySelectorAll('.ls-row')], tops=rows.slice(0,4).map(e=>Math.round(e.getBoundingClientRect().top)), b=o.getBoundingClientRect(), a=document.querySelector('#lpRoot').getBoundingClientRect(); return {cols:getComputedStyle(o).gridTemplateColumns.split(' ').length, tops, reach:b.right>=a.right-12, n:rows.length, sw:document.documentElement.scrollWidth, iw:innerWidth}; })()`);

  // ------------------------------------------------ "for you" is as it was
  const rec = await look('#lpRoot .lp-forrows');
  ok('1280 px: the songs for you are in two columns (as before)', rec && rec.cols === 2 && rec.reach, rec);

  // ------------------------------------------------ a chart on a wide screen
  await J(`window.scrollTo(0,0); document.querySelector('#lpRoot [data-lp-tab="chart"]').click()`); await sleep(500);
  await J(`document.querySelector('#lpRoot [data-lp-cgb="dy-hot"]').click()`); await waitFor(`document.querySelectorAll('#lpRoot .lp-rows .ls-row').length>=30`, 8000); await sleep(300);
  const w = await look('#lpRoot .lp-rows');
  ok('1280 px: the songs of a chart are in two columns, reaching the right edge; 1 and 2 stand in one row, 3 and 4 in the next', w && w.cols === 2 && w.tops[0] === w.tops[1] && w.tops[2] > w.tops[0] && w.tops[2] === w.tops[3] && w.reach && w.n >= 30, w);
  ok('1280 px: the place of a song is still its number (1 first, then 2)', await J(`[...document.querySelectorAll('#lpRoot .lp-rows .ls-row .ls-n em')].slice(0,3).map(e=>e.textContent).join(',')`) === '1,2,3');

  // ------------------------------------------------ a narrow screen, a phone
  await c.desktop(820, 900, 1); await sleep(600);
  const n820 = await look('#lpRoot .lp-rows');
  ok('820 px: one column (it was always one under 900 px)', n820 && n820.cols === 1, n820);
  await c.mobile(390, 844, 2); await sleep(900);
  const ph = await look('#lpRoot .lp-rows');
  ok('a phone: one column, and the page is not wider than the screen', ph && ph.cols === 1 && ph.sw <= ph.iw, ph);

  // ------------------------------------------------ back to a wide screen: two again
  await c.desktop(1280, 900, 1); await sleep(800);
  const back = await look('#lpRoot .lp-rows');
  ok('back at 1280 px: two columns again', back && back.cols === 2 && back.reach, back);
  ok('no errors in the page', errs.length === 0, errs.slice(0, 3));
  console.log(pass + ' passed, ' + fail + ' failed');
  c.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.error('CRASH', e.message); process.exit(2); });
