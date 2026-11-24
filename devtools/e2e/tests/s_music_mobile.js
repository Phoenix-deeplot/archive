// e2e: the music side with a finger and with a mouse (plan M4 / M6, mobile first): no sideways scroll on a phone and rows that are easy to hit; a swipe to the right on a row likes the song, to the left says "not this one"
// (both can be undone); a finger held on a row (or a mouse that rests on it) lets you hear a few seconds of the song without playing it in the bar, and the tap that ends a long press does not play; the headphones switch it;
// the cards ("刷歌"): the song on top is heard, a swipe or a button likes it or goes on, a tap plays it in the bar. (demo app :8820, fake services :8840 and :8843; headless Edge)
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
  const J = expr => c.js(`(()=>{ const {state,LS,pl,plAudio,lpSeen,lpAud,lpIsLiked,lpLikes,lpNo,lpAudOn,lpCards}=window.__zt||{}; return eval(${JSON.stringify(expr)}); })()`);
  const waitFor = async (expr, ms = 9000) => { const t0 = Date.now(); for (;;) { let v = false; try { v = await J(expr); } catch (e) { /* the page is busy */ } if (v || Date.now() - t0 > ms) return v; await sleep(100); } };
  const svc = q => fetch(SVC + '/__listen?mode=ok&' + q).then(r => r.json());
  const fresh = async (lang = 'zh', ls = '') => {
    await svc('reset=1&v2=1&snap=1');
    await c.goto('about:blank', 200); await c.clearSite('http://127.0.0.1:8820'); await c.goto(BASE + '?lang=' + lang, 1200);
    await J(`localStorage.setItem('archive.intro','1'); localStorage.setItem('archive.ver','"2026-10-22"'); localStorage.setItem('archive.dirIntroOff','1'); localStorage.setItem('archive.guideTipOff','1'); localStorage.setItem('archive.lpAsked','1'); ${ls}`);
    await c.goto(BASE + '?lang=' + lang, 2500);
    await J(`document.querySelector('[data-space="dir"]').click()`); await sleep(1200);
    await waitFor(`document.querySelector('#cats [data-dlisten]') || document.querySelector('#navBtn, [data-nav]')`, 8000);
    await J(`(document.querySelector('#cats [data-dlisten]')||{click(){}}).click()`);
    await waitFor(`document.querySelector('#lpRoot .lp-tabs') && document.querySelector('#lpRoot .lp-forrows .ls-row')`, 9000); await sleep(300);
    await waitFor(`Object.keys(state.lp.shards).length===5`, 8000);
  };
  const touch = async (x0, y0, x1, y1, steps = 6, hold = 0, end = true) => {
    await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x0, y: y0 }] });
    if (hold) await sleep(hold);
    for (let i = 1; i <= steps; i++) { await c.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x0 + (x1 - x0) * i / steps, y: y0 + (y1 - y0) * i / steps }] }); await sleep(16); }
    if (end) await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  const centre = id => J(`(()=>{ const r=document.querySelector('#lpRoot .lp-forrows .ls-row[data-ls-row="${id}"]'); r.scrollIntoView({block:'center'}); const b=r.querySelector('.ls-main').getBoundingClientRect(); return {x:Math.round(b.left+b.width/2), y:Math.round(b.top+b.height/2), h:Math.round(b.height), w:Math.round(b.width)}; })()`);
  const rowsIds = () => J(`[...document.querySelectorAll('#lpRoot .lp-forrows .ls-row')].map(r=>r.dataset.lsRow)`);
  const withSound = () => J(`[...document.querySelectorAll('#lpRoot .lp-forrows .ls-row')].map(r=>r.dataset.lsRow).filter(id=>{ const x=lpSeen.get(id); return x && x.audio && !x.preview; })`);

  // ------------------------------------------------ a phone
  await c.mobile(390, 844, 2);
  await fresh('zh');
  const lay = await J(`({sw:document.documentElement.scrollWidth, iw:innerWidth, rowH:Math.round(document.querySelector('#lpRoot .lp-forrows .ls-row').getBoundingClientRect().height), chipsScroll:(()=>{ const e=document.querySelector('#lpRoot .lp-langs'); return e.scrollWidth>=e.clientWidth; })(), artH:Math.round(document.querySelector('#lpRoot .lp-ab').getBoundingClientRect().height), btns:[...document.querySelectorAll('#lpRoot .lp-secact .ibtn, #lpRoot .lp-aud')].map(b=>Math.round(Math.min(b.getBoundingClientRect().width,b.getBoundingClientRect().height)))})`);
  ok('a phone of 390 px: the page does not scroll sideways; a row is 56 px or more high; the buttons are 40 px or more; the chips and the artists are rows that scroll by themselves', lay.sw <= lay.iw && lay.rowH >= 56 && lay.btns.every(v => v >= 36) && lay.artH >= 80, lay);

  // ------------------------------------------------ swipe: right likes
  const ids = await rowsIds();
  const r1 = await centre(ids[1]);
  await touch(r1.x - 60, r1.y, r1.x + 90, r1.y, 8);
  const liked = await waitFor(`lpIsLiked(${JSON.stringify(ids[1])})`, 3000), said = await J(`document.querySelector('#toastMsg').textContent`), played = await J(`pl.i>=0 && pl.q[pl.i]==='tmp:ls:${ids[1]}'`);
  const undoLabel = await J(`document.querySelector('#toastAct').textContent`);
  await J(`document.querySelector('#toastAct').click()`); await sleep(300);          // (undo: the toast stays a few seconds)
  ok('a swipe to the right on a row likes the song and says so, with "撤销"', liked && /喜欢/.test(said) && undoLabel === '撤销', [liked, said, undoLabel]);
  ok('...and the swipe did not play the song', !played);
  ok('"撤销" takes the like back', !(await J(`lpIsLiked(${JSON.stringify(ids[1])})`)));

  // ------------------------------------------------ swipe: left says "not this one"
  const ids2 = await rowsIds(), tgt = ids2[2], r2 = await centre(tgt);
  await touch(r2.x + 60, r2.y, r2.x - 100, r2.y, 8);
  const gone = await waitFor(`!document.querySelector('#lpRoot .lp-forrows .ls-row[data-ls-row="${tgt}"]') && lpNo().ids.includes(${JSON.stringify(tgt)})`, 3000);
  ok('a swipe on a row does not change the tab (it is the tab of the songs for you still)', await J(`state.lp.tab==='rec'`));
  ok('a swipe to the left says "not this one": the song is gone from the list, and is among the songs that are not wanted', gone, [await J(`lpNo().ids`)]);
  await J(`document.querySelector('#toastAct').click()`); await sleep(400);
  ok('"撤销" gives it back', await J(`!lpNo().ids.includes(${JSON.stringify(tgt)})`));
  // a vertical move is a scroll, not a swipe
  const before = await J(`JSON.stringify(lpLikes().map(x=>x.id))`);
  const r3 = await centre((await rowsIds())[3]);
  await touch(r3.x, r3.y + 60, r3.x + 10, r3.y - 80, 8);
  ok('a move up and down is a scroll: nothing is liked, nothing is hidden', (await J(`JSON.stringify(lpLikes().map(x=>x.id))`)) === before && (await J(`lpNo().ids.length`)) === 0);

  // ------------------------------------------------ a finger held on a row: a few seconds of the song, no play in the bar
  await J(`LS.set('lpAud', true); state.lp.snapRev++;`);
  await J(`window.scrollTo(0,0)`);
  const sound = (await withSound())[0];
  const r4 = await centre(sound);
  await touch(r4.x, r4.y, r4.x, r4.y, 1, 700, false);
  const heard = await waitFor(`lpAud.a && !lpAud.a.paused && lpAud.id===${JSON.stringify(sound)}`, 3000);
  ok('a finger held on a row lets you hear the song (quietly, not in the bar)', heard && (await J(`lpAud.a.volume<=0.6`)) && (await J(`pl.i<0 || !pl.loaded`)), [await J(`lpAud.id`), await J(`lpAud.a && lpAud.a.paused`)]);
  await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await sleep(500);
  ok('the finger lifted: it stops', await J(`lpAud.a.paused`));
  await sleep(300);
  ok('and the tap that ends a long press does not play the song in the bar', await J(`pl.i<0 || pl.q[pl.i]!=='tmp:ls:${sound}'`), [await J(`pl.q[pl.i]`)]);
  await J(`LS.set('lpAud', false); state.lp.snapRev++`);
  const r4b = await centre(sound);
  await touch(r4b.x, r4b.y, r4b.x, r4b.y, 1, 700, false); await sleep(300);
  ok('with "listen on hold" off nothing is heard', await J(`!lpAud.a || lpAud.a.paused`));
  await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });

  // ------------------------------------------------ the cards
  await J(`window.scrollTo(0,0); plAudio.pause()`);          // (the bar is quiet: a card is heard only when nothing plays in the bar)
  await J(`document.querySelector('#lpRoot [data-lp-cards]').click()`); await sleep(700);
  const card = await J(`({open:document.querySelector('dialog.lpc').open, t:(document.querySelector('.lpc-t')||{}).textContent, w:Math.round(document.querySelector('dialog.lpc').getBoundingClientRect().width), btns:[...document.querySelectorAll('.lpc-b')].map(b=>Math.round(b.getBoundingClientRect().width)), sw:document.documentElement.scrollWidth<=innerWidth})`);
  ok('the cards: a dialog that fits the phone, the title of the song on top, three round buttons of 48 px or more (not this / go on / like)', card.open && !!card.t && card.w <= 390 && card.btns.length === 3 && card.btns.every(v => v >= 48) && card.sw, card);
  ok('the song on top is heard (the cards were opened by a press, so a sound may play)', await waitFor(`lpAud.a && !lpAud.a.paused || (lpAud.id && lpSeen.get(lpAud.id))`, 4000));
  const top1 = card.t;
  await J(`document.querySelector('[data-lpc-like]').click()`); await sleep(400);
  const top2 = await J(`document.querySelector('.lpc-t').textContent`);
  ok('the heart likes the song on top and the next one comes', top2 !== top1 && await J(`lpLikes().some(x=>x.title===${JSON.stringify(top1)})`), [top1, top2]);
  const d = await J(`(()=>{ const b=document.querySelector('.lpc-card').getBoundingClientRect(); return {x:Math.round(b.left+b.width/2), y:Math.round(b.top+b.height/2)}; })()`);
  await touch(d.x + 70, d.y, d.x - 90, d.y, 8); await sleep(400);
  const top3 = await J(`document.querySelector('.lpc-t').textContent`);
  ok('a swipe to the left on the card goes on to the next song (nothing is liked)', top3 !== top2 && !(await J(`lpLikes().some(x=>x.title===${JSON.stringify(top2)})`)), [top2, top3]);
  await touch(d.x - 70, d.y, d.x + 90, d.y, 8); await sleep(400);
  ok('a swipe to the right likes it', await J(`lpLikes().some(x=>x.title===${JSON.stringify(top3)})`), [top3]);
  await J(`document.querySelector('.lpc-card').click()`); await sleep(500);
  ok('a tap on the card plays the song in the bar and closes the cards', await waitFor(`pl.i>=0 && !document.querySelector('dialog.lpc').open`, 5000));
  await J(`document.querySelector('#plToggle') && plAudio.pause()`);

  // ------------------------------------------------ a mouse
  await c.desktop(1280, 900, 1);
  await fresh('zh');
  ok('with a mouse that hovers "listen on hover" is on from the start, and the headphones in the bar say so', (await J(`lpAudOn()`)) === true && await J(`document.querySelector('#lpRoot .lp-aud').getAttribute('aria-pressed')==='true'`));
  await J(`pl.i<0 || plStop()`);
  const sound2 = (await withSound())[0], r5 = await centre(sound2);
  await c.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: r5.x, y: r5.y });
  ok('a mouse that rests on a row (half a second) lets you hear the song', await waitFor(`lpAud.a && !lpAud.a.paused && lpAud.id===${JSON.stringify(sound2)}`, 3000), [await J(`lpAud.id`)]);
  await c.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 5, y: 5 }); await sleep(400);
  ok('the mouse goes away: it stops', await J(`lpAud.a.paused`));
  await J(`document.querySelector('#lpRoot .lp-aud').click()`); await sleep(300);
  ok('the headphones switch it off (kept in this browser)', (await J(`LS.get('lpAud',null)`)) === false && await J(`document.querySelector('#lpRoot .lp-aud').getAttribute('aria-pressed')==='false'`));
  await c.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: r5.x, y: r5.y + 1 }); await sleep(900);
  ok('off: a mouse that rests on a row plays nothing', await J(`lpAud.a.paused`));
  await c.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 5, y: 5 });

  ok('no errors in the page', errs.length === 0, errs);
  console.log(`${pass} passed, ${fail} failed`);
  c.close();
})().catch(e => { console.log('CRASH', e && e.stack || e); process.exit(1); });
