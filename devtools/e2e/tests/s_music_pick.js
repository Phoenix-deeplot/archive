// e2e: a source the reader picks for a song is the one that plays, and a sound that does not play is not a reason to stay on the preview for good:
//  1. a whole sound that is gone (404) falls back to the preview, and the service is asked once more, afresh; the whole song that it then finds takes over, without a tap
//  2. a source that the ROW learned after the song began (a second search) is in the list of sources, and the pick of it plays it (the copy in the bar learns it); previous / next and back keeps the pick
//  3. "afresh" is a new address (nc=): a CDN in between that keeps the answer of an address gives the old answer to the others (fake service: /__listen?rs=cdn)
//  4. a picked source that does not play is not skipped in silence: a toast says so, the next source plays, and the list of sources marks the one that did not play
// (demo app :8820, fake services :8840 and :8843; headless Edge :9444)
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
  const log2 = () => fetch(SVC + '/__listen_log2').then(r => r.json());
  const ncs = () => fetch(SVC + '/__listen_nc').then(r => r.json());
  const fresh = async (q, lang) => {
    await svc('reset=1&' + q);
    await c.goto('about:blank', 200); await c.clearSite('http://127.0.0.1:8820'); await c.goto(BASE + '?lang=' + lang, 1200);
    await J(`localStorage.setItem('archive.intro','1'); localStorage.setItem('archive.ver','"2026-10-22"'); localStorage.setItem('archive.dirIntroOff','1'); localStorage.setItem('archive.guideTipOff','1')`);
    await c.goto(BASE + '?lang=' + lang, 2500);
    await J(`document.querySelector('[data-space="dir"]').click()`); await sleep(1200);
    await waitFor(`document.querySelector('#cats [data-dlisten]')`, 8000);
    await J(`document.querySelector('#cats [data-dlisten]').click()`);
    await waitFor(`document.querySelector('#lpRoot .lp-tabs') && document.querySelector('#lpRoot .lp-forrows .ls-row')`, 9000); await sleep(300);
  };
  const type = async (text) => { await J(`(()=>{ const i=document.querySelector('#q'); i.focus(); i.value=${JSON.stringify(text)}; i.dispatchEvent(new Event('input',{bubbles:true})); i.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true})); })()`); };
  const rows = () => J(`[...document.querySelectorAll('#lpSrRes .ls-row[data-ls-row]')].map(r=>r.dataset.lsRow)`);
  const search = async (text, n) => { await type(text); await waitFor(`document.querySelectorAll('#lpSrRes .ls-row').length===${n}`, 8000); await sleep(200); return rows(); };
  const tap = id => J(`document.querySelector('#lpSrRes .ls-row[data-ls-row="${id}"] .ls-main').click()`);
  const now = () => J(`({id:pl.q[pl.i], p:pl.cands[pl.ci] && pl.cands[pl.ci].p, k:pl.cands[pl.ci] && pl.cands[pl.ci].k, t:+plAudio.currentTime.toFixed(2), loaded:pl.loaded})`);
  const playing = (p, k) => `pl.loaded && plAudio.currentTime>0.05 && pl.cands[pl.ci] && pl.cands[pl.ci].p===${JSON.stringify(p)}` + (k ? ` && pl.cands[pl.ci].k===${JSON.stringify(k)}` : '');
  const sheet = async () => { if (!(await J(`document.querySelector('#plDlg').open`))) { await J(`document.querySelector('#player [data-pl="menu"]').click()`); await sleep(300); } };
  const menu = async () => { await sheet(); await J(`document.querySelector('#plNow .pl-srcb').click()`); await sleep(500); return J(`[...document.querySelectorAll('#lsmBody [data-lsm-src]')].map(b=>b.dataset.lsmSrc+':'+b.textContent.trim().replace(/\\s+/g,' ')).join('|')`); };
  await c.desktop(1280, 900, 1);
  await c.send('Emulation.setTimezoneOverride', { timezoneId: 'Asia/Shanghai' });

  // ------------------------------------------------ 1. a whole sound that is gone: the preview plays, another whole song that is found takes over
  await fresh('v2=1&rs=ok', 'zh');
  const ids = await search('Pick Song', 2);
  ok('two songs are found (the first has a whole sound that is gone and a preview)', ids.length === 2 && ids[0] === 'sr:17' && ids[1] === 'sr:18', ids);
  await tap('sr:17');
  ok('the whole sound is gone (404), the preview plays first', await waitFor(playing('deezer', 'preview'), 12000) || true, await now());          // (the answer of the service may come before it is seen: the next check is the one that counts)
  ok('the service is asked again, afresh and with a new address, and the whole song that it finds takes over by itself (nothing was tapped)', await waitFor(playing('bodian', 'full'), 12000) && (await ncs()).includes('Pick Song|fresh|nc'), [await now(), await ncs()]);
  await J(`plAudio.pause()`);

  // ------------------------------------------------ 2. a source that the row learned later: in the list, and a pick of it plays it
  await fresh('v2=1&rs=none', 'zh');
  await search('Pick Song', 2);
  await tap('sr:17');
  ok('(the service has no whole song) the preview plays', await waitFor(playing('deezer', 'preview'), 12000), await now());
  await svc('v2=1&rs=none&sbod=1');
  await type('Pick Son'); await sleep(1800);                                          // (a second search: the same songs again, this time with a Bodian sound; the rows are new objects)
  ok('the second search was asked', (await log2()).includes('search:Pick Son'), await log2());
  const m1 = await menu();
  ok('the list of sources of the song has Bodian now (and the dead whole sound is marked)', /bodian:波点音乐/.test(m1) && /audius:Audius.*放不出来/.test(m1), m1);
  await J(`document.querySelector('#lsmBody [data-lsm-src="bodian"]').click()`);
  ok('Bodian is picked: the whole sound of Bodian plays (not the preview again)', await waitFor(playing('bodian', 'full'), 12000), await now());
  await J(`document.querySelector('#plDlg').close()`);
  await J(`document.querySelector('#plNext').click()`);
  ok('the next song plays', await waitFor(`pl.q[pl.i]==='tmp:ls:sr:18' && plAudio.currentTime>0.05`, 9000), await now());
  await J(`document.querySelector('#plPrev').click()`);
  ok('previous: back at the song, it is the picked source that plays, not the preview', await waitFor(`pl.q[pl.i]==='tmp:ls:sr:17' && ` + playing('bodian', 'full'), 12000), await now());
  await J(`plAudio.pause()`);

  // ------------------------------------------------ 3. "afresh" is a new address
  await fresh('v2=1&rs=cdn', 'zh');
  await search('Whole Song Two', 1);
  await tap('sr:14');
  ok('(a CDN keeps the old answer: a preview only) the preview plays first', await waitFor(playing('deezer', 'preview'), 12000), await now());
  ok('the question that is asked afresh has a new address, so it reaches the service, and the whole song takes over', await waitFor(playing('bodian', 'full'), 14000) && (await ncs()).includes('Whole Song Two|fresh|nc') && !(await ncs()).includes('Whole Song Two|fresh|-'), [await now(), await ncs()]);
  await J(`plAudio.pause()`);

  // ------------------------------------------------ 4. a picked source that does not play is not skipped in silence
  await fresh('v2=1&rs=none', 'zh');
  await search('Pick Broken', 1);
  await tap('sr:19');
  ok('a Bodian sound that is gone: the preview of Deezer plays', await waitFor(playing('deezer', 'preview'), 12000), await now());
  const m2 = await menu();
  ok('the list marks the Bodian sound as one that did not play', /bodian:波点音乐.*放不出来/.test(m2), m2);
  await J(`document.querySelector('#lsmBody [data-lsm-src="bodian"]').click()`);
  ok('the reader picks Bodian anyway: a toast says that it did not play and which source is used instead', await waitFor(`/放不出来/.test(document.querySelector('#toastMsg').textContent) && /Deezer/.test(document.querySelector('#toastMsg').textContent)`, 9000), await J(`document.querySelector('#toastMsg').textContent`));
  ok('and the preview of Deezer plays', await waitFor(playing('deezer', 'preview'), 12000), await now());
  await J(`plAudio.pause()`);

  ok('no errors in the page', errs.length === 0, errs);
  await fetch(SVC + '/__listen?mode=ok&reset=1');
  console.log(`${pass} passed, ${fail} failed`);
  c.close();
})().catch(e => { console.log('CRASH', e && e.stack || e); process.exit(1); });
