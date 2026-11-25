// e2e: the question "is this worth paying for?" is gone (11-25): no dialog in the page, no counter of the time of use, nothing that opens by itself after a long use, nothing sent to the service for it.
// (demo app :8820 with the fake services; headless Edge)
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
  const J = expr => c.js(`(()=>{ const {state,LS}=window.__zt||{}; return eval(${JSON.stringify(expr)}); })()`);
  await c.desktop(1280, 900, 1);
  await c.goto('about:blank', 200); await c.clearSite('http://127.0.0.1:8820'); await c.goto(BASE + '?lang=zh', 1200);
  await J(`localStorage.setItem('archive.intro','1'); localStorage.setItem('archive.ver','"2026-10-22"'); localStorage.setItem('archive.dirIntroOff','1'); localStorage.setItem('archive.guideTipOff','1')`);
  await c.goto(BASE + '?lang=zh', 2500);

  ok('the page has no pay dialog and no text of it, in Chinese or in English', await J(`!document.querySelector('#payDlg') && !document.querySelector('#payTitle') && !/值得付费|愿意付费|worth paying/.test(document.documentElement.innerHTML)`));
  ok('nothing in the page opens one (no payMaybe / payTrack)', await J(`typeof payMaybe === 'undefined' && typeof payTrack === 'undefined'`));
  // the old page counted five seconds of use every five seconds of doing something, and asked at twenty minutes: do something for longer than that timer and look again
  await J(`LS.set('use',{ms:25*60*1000}); 0`);
  for (let i = 0; i < 4; i++) { await c.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 300 + i * 40, y: 300 }); await J(`document.dispatchEvent(new Event('pointerdown',{bubbles:true})); window.dispatchEvent(new Event('scroll')); 0`); await sleep(1700); }
  ok('after more than the old five seconds of doing something, with 25 minutes of use on record, no dialog is open and nothing was written for the question', await J(`!document.querySelector('dialog[open]') && !LS.get('pay',null) && (LS.get('use',{}).ms===25*60*1000)`), await J(`[document.querySelectorAll('dialog[open]').length, LS.get('pay',null), LS.get('use',null)]`));
  const poll = await fetch(SVC + '/api/sync').then(r => r.json()).catch(() => ({}));
  ok('and nothing was counted on the service', !((poll && poll.poll) && (poll.poll.yes || poll.poll.no)), poll);
  ok('no errors in the page', errs.length === 0, errs);
  console.log(`${pass} passed, ${fail} failed`);
  c.close();
})().catch(e => { console.log('CRASH', e && e.stack || e); process.exit(1); });
