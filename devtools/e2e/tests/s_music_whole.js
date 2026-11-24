// e2e: "whole first" is the way a song is played: a song that has only a 30-second preview (Apple Music, Deezer) is looked for as a whole song when it is played, for every reader (in China or not); a preview that came back
// with no whole song is looked for AGAIN when the reader plays it again, or when the reader chooses "whole first" (the song in the bar takes over from the same place, and the songs after it are whole too); the "now playing" page
// says which source plays and opens the list of sources. (demo app :8820, fake services :8840 and :8843; headless Edge; the fake service: /__listen?v2=1&rs=none|ok)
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
  const sheet = async () => { if (!(await J(`document.querySelector('#plDlg').open`))) { await J(`document.querySelector('#player [data-pl="menu"]').click()`); await sleep(300); } };
  const src = async which => { await sheet(); if (await J(`document.querySelector('#plSetSheet').hidden`)) await J(`document.querySelector('#plMoreBtn').click(); document.querySelector('#plMore [data-plm="set"]').click()`); await sleep(150); await J(`document.querySelector('#plDlg [data-plsrc="${which}"]').click()`); };
  await c.desktop(1280, 900, 1);
  const zone = tz => c.send('Emulation.setTimezoneOverride', { timezoneId: tz });
  await zone('Asia/Shanghai');

  // ------------------------------------------------ "whole first" is what is chosen when nothing was chosen
  await fresh('v2=1&rs=none', 'zh');
  ok('the default of "which sounds to prefer" is "whole first"', (await J(`LS.get('plSet',{}).src||'whole'`)) === 'whole');
  const ids = await search('Whole Song', 4);
  ok('four songs (each preview says 30 seconds, as Apple Music does): a preview and a promise of a whole song (One), a preview (Two), a whole song (Three), a preview (Four)', ids.length === 4 && ids[1] === 'sr:14' && ids[3] === 'sr:16', ids);

  // ------------------------------------------------ the service has no whole song for the preview: the preview plays
  await tap('sr:14');
  ok('nothing found (the source of whole songs has nothing for it just now): the preview plays', await waitFor(`pl.loaded && plAudio.currentTime>0.05 && pl.cands[pl.ci] && pl.cands[pl.ci].p==='deezer'`, 12000) && (await log2()).includes('resolve:Whole Song Two'), [await now(), await log2()]);
  await sheet();
  const chip1 = await J(`(()=>{ const b=document.querySelector('#plNow .pl-srcb'); return b ? b.textContent.trim() : '' })()`);
  ok('the "now playing" page names the source that plays and says it is a preview', /Deezer/.test(chip1) && /试听/.test(chip1), chip1);
  await J(`document.querySelector('#plDlg').close()`);

  // ------------------------------------------------ "whole first" chosen (again): the whole song takes over at once, and the songs after it are whole
  await sleep(2400);                                                                // (the page's own second question, a little after the first, has gone out and found nothing too: only the choice of the reader can find the whole song now)
  await svc('v2=1&rs=ok');
  const before = (await log2()).length;
  await src('whole');
  ok('"whole first" chosen while a preview plays: the service is asked again (afresh) and the whole song takes over, for the same song', await waitFor(`pl.q[pl.i]==='tmp:ls:sr:14' && pl.loaded && plAudio.currentTime>0.05 && pl.cands[pl.ci] && pl.cands[pl.ci].p==='bodian' && pl.cands[pl.ci].k==='full'`, 12000) && (await log2()).includes('resolve:Whole Song Two:fresh'), [await now(), (await log2()).slice(before)]);
  await sheet();
  const chip2 = await J(`(()=>{ const b=document.querySelector('#plNow .pl-srcb'); return b ? b.textContent.trim() : '' })()`);
  ok('and the page now names the whole source', /波点/.test(chip2) && /整首/.test(chip2), chip2);
  await J(`document.querySelector('#plNow .pl-srcb').click()`); await sleep(500);
  const menu = await J(`[...document.querySelectorAll('#lsmBody [data-lsm-src]')].map(b=>b.textContent.trim().replace(/\\s+/g,' ')).join('|')`);
  ok('a tap on it opens the list of sources of the song (the one that plays is marked)', /波点.*✓/.test(menu) && /Deezer/.test(menu), menu);
  await J(`document.querySelector('#lsMenu').close(); document.querySelector('#plDlg').close()`);
  await J(`document.querySelector('#plNext').click()`);
  ok('the next song (a whole song) plays', await waitFor(`pl.q[pl.i]==='tmp:ls:sr:15' && plAudio.currentTime>0.05`, 8000), await now());
  await J(`document.querySelector('#plNext').click()`);
  ok('the next but one (a preview that was asked for with no answer before) is whole too: it was forgotten when "whole first" was chosen', await waitFor(`pl.q[pl.i]==='tmp:ls:sr:16' && plAudio.currentTime>0.05 && pl.cands[pl.ci] && pl.cands[pl.ci].p==='bodian' && pl.cands[pl.ci].k==='full'`, 12000), [await now(), await log2()]);
  await J(`plAudio.pause()`);

  // ------------------------------------------------ "free sounds only" counts at once too
  await tap('sr:14');
  await waitFor(`pl.q[pl.i]==='tmp:ls:sr:14' && plAudio.currentTime>0.05`, 12000);
  await src('free');
  ok('"only free sounds" chosen while a whole song of Bodian plays: the song goes on with a free source that it has (the preview of Deezer)', await waitFor(`pl.loaded && plAudio.currentTime>0.05 && pl.cands[pl.ci] && pl.cands[pl.ci].p==='deezer'`, 9000), await now());
  await src('whole');
  await waitFor(`pl.cands[pl.ci] && pl.cands[pl.ci].p==='bodian'`, 9000);
  await J(`plAudio.pause()`);

  // ------------------------------------------------ playing it again looks for the whole song again
  await fresh('v2=1&rs=none', 'zh');
  await search('Whole Song Two', 1);
  await tap('sr:14');
  ok('(the service has nothing) the preview plays', await waitFor(`pl.loaded && plAudio.currentTime>0.05 && pl.cands[pl.ci] && pl.cands[pl.ci].p==='deezer'`, 12000), await now());
  await J(`plAudio.pause()`);
  await sleep(3300);                                                                // (the page's own second question has gone out and found nothing too)
  await svc('v2=1&rs=ok');
  await tap('sr:14');
  ok('the reader plays it again (the source of whole songs is back): it is looked for again, not given up for good, and the whole song plays', await waitFor(`pl.loaded && plAudio.currentTime>0.05 && pl.cands[pl.ci] && pl.cands[pl.ci].p==='bodian' && pl.cands[pl.ci].k==='full'`, 12000) && (await log2()).filter(x => x === 'resolve:Whole Song Two:fresh').length >= 2, [await now(), await log2()]);          // (two afresh questions at least: the page's own second one, and the one of this play)
  await J(`plAudio.pause()`);

  // ------------------------------------------------ a song that was looked for beforehand (at a look at the rows) is whole when its turn comes by itself
  await fresh('v2=1&rs=slow', 'zh');                                               // (a slow service: the look at the rows is answered after the songs of the list were put in the bar, so that the bar's copies are the ones that are behind)
  await search('Whole Song', 4);
  await tap('sr:13');
  ok('(the service has the whole songs) the first song plays whole, though its preview says 30 seconds and the whole song is not 30 seconds long (the length of a preview is not the length of the song)', await waitFor(`pl.loaded && plAudio.currentTime>0.05 && pl.cands[pl.ci] && pl.cands[pl.ci].p==='bodian' && pl.cands[pl.ci].k==='full'`, 12000) && (await sleep(1500), await J(`pl.ci===0 && !plAudio.paused`)), await now());
  const t0 = Date.now(); while (!(await log2()).includes('resolve:Whole Song Four') && Date.now() - t0 < 9000) await sleep(200);
  ok('the rows that stay on the screen are looked for beforehand: the last song (a preview) was asked for without being played', (await log2()).includes('resolve:Whole Song Four'), await log2());
  await sleep(2500);                                                                // (the slow answer has come)
  const finish = async id => { await J(`plAudio.currentTime=Math.max(0,plAudio.duration-0.4)`); return waitFor(`pl.q[pl.i]==='tmp:ls:${id}' && plAudio.currentTime>0.05`, 12000); };
  await finish('sr:14'); await finish('sr:15');
  ok('and when its turn comes (the songs end one after the other by themselves) it plays whole: the song in the bar knows what the look found', await finish('sr:16') && await J(`pl.q[pl.i]==='tmp:ls:sr:16' && pl.ci===0 && pl.cands[pl.ci] && pl.cands[pl.ci].p==='bodian' && pl.cands[pl.ci].k==='full'`), [await now(), await log2()]);          // (at once: a preview of 6 seconds that ended would go on to the next song, and the first one of the list is whole)
  await J(`plAudio.pause()`);

  // ------------------------------------------------ a reader outside China: the same
  await zone('America/New_York');
  await fresh('v2=1&rs=ok', 'en');
  await search('Whole Song Two', 1);
  await tap('sr:14');
  ok('a reader outside China: a preview is looked for as a whole song when it is played, too (whole first is the default for everyone)', await waitFor(`pl.loaded && plAudio.currentTime>0.05 && pl.cands[pl.ci] && pl.cands[pl.ci].p==='bodian' && pl.cands[pl.ci].k==='full'`, 12000) && (await log2()).includes('resolve:Whole Song Two'), [await now(), await log2()]);
  await J(`plAudio.pause()`);

  ok('no errors in the page', errs.length === 0, errs);
  await fetch(SVC + '/__listen?mode=ok&reset=1');                                  // (the fake service answers as it did before again)
  await zone('Asia/Shanghai');
  console.log(`${pass} passed, ${fail} failed`);
  c.close();
})().catch(e => { console.log('CRASH', e && e.stack || e); process.exit(1); });
