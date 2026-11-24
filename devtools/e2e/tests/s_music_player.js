// e2e: the player of the music side (docs/work/2026-11-24-music-player.md): the bar of a phone has previous and next (and a swipe changes the song); the full-screen page: the cover and the words (page 0) and the list (page 1),
// side by side on a phone (the list button, a swipe, two dots, a double tap on the cover go from one to the other), the list on the left and the cover and words on the right of a wide screen; ⌄ in the middle of the top folds
// it (a swipe down, the Back key and Esc too); ⋯ has the settings, similar songs, add to a play list, focus, and last of all "close the player", which can be taken back. (demo app :8820, fake services :8840 and :8843; headless Edge)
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
  const J = expr => c.js(`(()=>{ const {state,LS,pl,plAudio,lpSeen}=window.__zt||{}; return eval(${JSON.stringify(expr)}); })()`);
  const waitFor = async (expr, ms = 9000) => { const t0 = Date.now(); for (;;) { let v = false; try { v = await J(expr); } catch (e) { /* the page is busy */ } if (v || Date.now() - t0 > ms) return v; await sleep(100); } };
  const SH = require('../paths').SHOTS;
  const fresh = async () => {
    await fetch(SVC + '/__listen?mode=ok&reset=1&v2=1&snap=1');
    await c.goto('about:blank', 200); await c.clearSite('http://127.0.0.1:8820'); await c.goto(BASE + '?lang=zh', 1200);
    await J(`localStorage.setItem('archive.intro','1'); localStorage.setItem('archive.ver','"2026-10-22"'); localStorage.setItem('archive.dirIntroOff','1'); localStorage.setItem('archive.guideTipOff','1'); localStorage.setItem('archive.lpAsked','1');`);
    await c.goto(BASE + '?lang=zh', 2500);
    await J(`document.querySelector('[data-space="dir"]').click()`); await sleep(1200);
    await waitFor(`document.querySelector('#cats [data-dlisten]')`, 8000);
    await J(`document.querySelector('#cats [data-dlisten]').click()`);
    await waitFor(`document.querySelector('#lpRoot .lp-forrows .ls-row')`, 9000); await sleep(400);
    await waitFor(`Object.keys(state.lp.shards).length===5`, 8000);
    await J(`document.querySelector('#lpRoot .lp-forrows .ls-row .ls-main').click()`);
    await waitFor(`pl.i>=0 && pl.loaded && plAudio.currentTime>0.05`, 9000); await sleep(300);
  };
  const touch = async (x0, y0, x1, y1, steps = 8) => {
    await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x0, y: y0 }] });
    for (let i = 1; i <= steps; i++) { await c.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x0 + (x1 - x0) * i / steps, y: y0 + (y1 - y0) * i / steps }] }); await sleep(16); }
    await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  const box = sel => J(`(()=>{ const e=document.querySelector(${JSON.stringify(sel)}); if(!e) return null; const b=e.getBoundingClientRect(); return {x:Math.round(b.left),y:Math.round(b.top),w:Math.round(b.width),h:Math.round(b.height),cx:Math.round(b.left+b.width/2),cy:Math.round(b.top+b.height/2),disp:getComputedStyle(e).display}; })()`);
  const open = () => J(`plDlg=document.getElementById('plDlg'); plDlg.open`);

  // ------------------------------------------------ a phone
  await c.mobile(390, 844, 2);
  await fresh();
  const bar = await box('#player'), prev = await box('#player [data-pl="prev"]'), next = await box('#player [data-pl="next"]'), mode = await box('#player #plMode'), tog = await box('#player #plToggle');
  ok('the bar of a phone has previous and next (40 px or more), the play button between them; the play mode is not on the bar; the bar is not higher than 80 px', prev && next && prev.disp !== 'none' && next.disp !== 'none' && prev.w >= 40 && next.w >= 40 && prev.cx < tog.cx && tog.cx < next.cx && (!mode || mode.disp === 'none') && bar.h <= 80, { bar, prev, next, mode });
  const i0 = await J(`pl.i`);
  await J(`document.querySelector('#player [data-pl="next"]').click()`);
  ok('"next" on the bar plays the next song', await waitFor(`pl.i===${i0}+1`, 6000), await J(`pl.i`));
  await waitFor(`pl.loaded && plAudio.currentTime>0.05`, 8000);
  const b2 = await box('#player');
  await touch(300, b2.cy, 80, b2.cy);
  ok('a swipe to the left on the bar goes to the next song', await waitFor(`pl.i===${i0}+2`, 6000), await J(`pl.i`));
  await waitFor(`pl.loaded && plAudio.currentTime>0.05`, 8000);
  await touch(80, b2.cy, 300, b2.cy);
  ok('a swipe to the right on the bar goes to the song before', await waitFor(`pl.i===${i0}+1`, 6000), await J(`pl.i`));
  await waitFor(`pl.loaded && plAudio.currentTime>0.05`, 8000);

  // ------------------------------------------------ the page: cover and words
  await J(`document.querySelector('#plCover').click()`); await sleep(500);
  ok('a tap on the bar opens the full-screen page (the whole screen), on the first page: the cover and the words', await open() && (await J(`pl.page`)) === 0, await box('#plDlg'));
  const dlg = await box('#plDlg .plp-in');
  ok('the page is the whole screen of the phone', dlg.w === 390 && dlg.h >= 800, dlg);
  ok('the words come (the four lines of the fake song), the cover is on top of them, the line that is sung is lit', await waitFor(`document.querySelectorAll('#plLyr p').length>=4 && document.querySelector('#plP0').classList.contains('has-lyr') && !!document.querySelector('#plLyr p.on')`, 8000), await J(`document.querySelectorAll('#plLyr p').length`));
  await c.shot(SH + '/player_phone_lyrics.png');
  const fold = await box('.plp-fold'), more = await box('#plMoreBtn');
  ok('⌄ is in the middle of the top (the centre within 12 px of the middle of the screen) and 44 px high; ⋯ is at the right; there is no × in the top bar', Math.abs(fold.cx - 195) <= 12 && fold.h >= 44 && more.cx > 300 && !(await J(`!!document.querySelector('#plDlg .plp-top #plShut')`)), { fold, more });
  const dots = await J(`[...document.querySelectorAll('#plDots [data-plpage]')].map(b=>b.getAttribute('aria-pressed')).join()`);
  ok('two dots under the page, the first is on', dots === 'true,false', dots);

  // ------------------------------------------------ the list page
  await J(`document.getElementById('plListBtn').click()`);
  ok('the list button goes to the list page: the page slides, the second dot is on, the song that plays is in the list in view', await waitFor(`pl.page===1 && document.getElementById('plStage').scrollLeft>300`, 3000) && (await J(`[...document.querySelectorAll('#plDots [data-plpage]')].map(b=>b.getAttribute('aria-pressed')).join()`)) === 'false,true' && await J(`(()=>{ const c=document.querySelector('#plList li.cur'); if(!c) return false; const r=c.getBoundingClientRect(); return r.top>0 && r.bottom<innerHeight; })()`));
  await c.shot(SH + '/player_phone_list.png');
  await J(`document.querySelector('#plDots [data-plpage="0"]').click()`);
  ok('a dot goes back to the first page', await waitFor(`pl.page===0 && document.getElementById('plStage').scrollLeft<20`, 3000));
  await touch(330, 450, 60, 450);
  ok('a swipe to the left on the page goes to the list', await waitFor(`pl.page===1`, 3000), await J(`pl.page`));
  await touch(60, 450, 330, 450);
  ok('and a swipe to the right comes back', await waitFor(`pl.page===0`, 3000), await J(`pl.page`));
  const cv = await box('#plNow .pl-hero img');
  if (cv) { await J(`(()=>{ const i=document.querySelector('#plNow .pl-hero img'); i.click(); setTimeout(()=>i.click(),120); })()`); }
  ok('a double tap on the cover goes to the list page', cv ? await waitFor(`pl.page===1`, 3000) : true, await J(`pl.page`));
  await J(`document.getElementById('plListBtn').click()`); await waitFor(`pl.page===0`, 3000);

  // ------------------------------------------------ the menu
  await J(`document.getElementById('plMoreBtn').click()`); await sleep(300);
  const items = await J(`[...document.querySelectorAll('#plMore button')].filter(b=>!b.hidden).map(b=>b.textContent.trim())`);
  ok('⋯ opens a menu: playback settings, similar songs, add to a play list, focus mode, and the last item is "close the player"', JSON.stringify(items) === JSON.stringify(['播放设置', '相似的歌', '加入歌单', '专注模式', '关闭播放器']), items);
  ok('"close the player" is red and the last of the menu', await J(`(()=>{ const b=[...document.querySelectorAll('#plMore button')].filter(x=>!x.hidden); const l=b[b.length-1]; return l.id==='plShut' && getComputedStyle(l).color!==getComputedStyle(b[0]).color; })()`));
  await c.shot(SH + '/player_phone_menu.png');
  await J(`document.querySelector('#plMore [data-plm="set"]').click()`); await sleep(300);
  ok('"playback settings" opens the settings (what the gear did)', await J(`!document.getElementById('plSetSheet').hidden`));
  await J(`document.querySelector('#plSetSheet [data-plp="setx"]').click()`); await sleep(200);
  await J(`document.getElementById('plMoreBtn').click()`); await sleep(200);
  const q0 = await J(`pl.q.length`);
  await J(`document.querySelector('#plMore [data-plm="sim"]').click()`); await sleep(500);
  ok('"similar songs" puts songs like this one right after it in the list (and goes to the list page)', (await J(`pl.q.length`)) >= q0 && (await J(`pl.q.slice(pl.i+1,pl.i+4).every(id=>lpSeen.get(id.slice(7)) && lpSeen.get(id.slice(7)).pool)`)) && (await waitFor(`pl.page===1`, 2000)), [q0, await J(`pl.q.length`), await J(`pl.page`)]);
  await J(`document.getElementById('plListBtn').click()`); await waitFor(`pl.page===0`, 3000);

  // ------------------------------------------------ folding
  await J(`document.querySelector('.plp-fold').click()`); await sleep(300);
  ok('⌄ folds the page, and the song goes on', !(await open()) && await J(`!plAudio.paused`));
  await waitFor(`!pl.backing`, 3000); await J(`document.querySelector('#plCover').click()`); await sleep(400);
  const top = await box('#plTop');
  await touch(195, top.cy, 195, top.cy + 260);
  ok('a swipe down from the top folds the page', await waitFor(`!document.getElementById('plDlg').open`, 3000));
  await waitFor(`!pl.backing`, 3000); await J(`document.querySelector('#plCover').click()`); await sleep(400);
  const url0 = await J(`location.href`);
  await J(`history.back()`);
  ok('the Back key folds the page (it does not leave the page, and the song goes on)', await waitFor(`!document.getElementById('plDlg').open`, 3000) && (await J(`location.href`)) === url0 && await J(`!plAudio.paused`), [url0, await J(`location.href`)]);
  await waitFor(`!pl.backing`, 3000); await J(`document.querySelector('#plCover').click()`); await sleep(400);
  await J(`document.querySelector('.plp-fold').click()`); await sleep(500); await waitFor(`!pl.backing`, 3000);
  ok('opened and folded again with the button: what was pushed for the Back key is taken away (the page is where it was)', await J(`!history.state || !history.state.plfull`) && (await J(`location.href`)) === url0, [await J(`JSON.stringify(history.state)`)]);

  // ------------------------------------------------ closing the player, and taking it back
  await waitFor(`!pl.backing`, 3000); await J(`document.querySelector('#plCover').click()`); await sleep(400);
  await J(`document.getElementById('plMoreBtn').click()`); await sleep(200);
  const cur = await J(`pl.q[pl.i]`);
  await J(`document.getElementById('plShut').click()`); await sleep(500);
  ok('"close the player" closes the page and the bar, the sound stops; no question is asked, a line with "撤销" comes up', !(await open()) && await J(`document.getElementById('player').hidden || pl.closed`) && await J(`plAudio.paused`) && (await J(`document.getElementById('toastAct').textContent`)) === '撤销', [await J(`document.getElementById('toastMsg').textContent`)]);
  await J(`document.getElementById('toastAct').click()`); await sleep(500);
  ok('"撤销" brings the player back with the same song and the same list', await J(`!document.getElementById('player').hidden && !pl.closed && pl.q[pl.i]===${JSON.stringify(cur)}`), [await J(`pl.q[pl.i]`), cur]);

  // ------------------------------------------------ a wide screen
  await c.desktop(1280, 800, 1);
  await sleep(400);
  await J(`document.querySelector('#plCover').click()`); await sleep(600);
  const l1 = await box('#plP1'), r0 = await box('#plP0'), dts = await box('#plDots'), lb = await box('#plListBtn');
  ok('a wide screen: the list is on the left and the cover with the words on the right, both in view; no dots and no list button', l1 && r0 && l1.x < r0.x && l1.w >= 300 && r0.w >= 500 && (!dts || dts.disp === 'none' || dts.h === 0) && (!lb || lb.disp === 'none'), { l1, r0, dts, lb });
  ok('the words are on the right and the list on the left have their rows (the song that plays is lit in the list)', await waitFor(`document.querySelectorAll('#plLyr p').length>=4 && !!document.querySelector('#plList li.cur')`, 8000));
  await c.shot(SH + '/player_wide.png');
  const f2 = await box('.plp-fold');
  ok('⌄ is in the middle of the top on a wide screen too', Math.abs(f2.cx - 640) <= 14, f2);
  await c.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await c.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  ok('Esc folds the page', await waitFor(`!document.getElementById('plDlg').open`, 3000));

  ok('no errors in the page', errs.length === 0, errs);
  console.log(`${pass} passed, ${fail} failed`);
  c.close();
})().catch(e => { console.log('CRASH', e && e.stack || e); process.exit(1); });
