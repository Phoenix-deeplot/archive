// e2e: the first tab of the music side with the catalogue (docs/work/2026-11-24-music-home-and-charts.md, M4): "继续" (the song that was playing, my songs, my lists), "今日为你" (radio cards that play), "因为你喜欢 /
// 你搜过" (rows of songs), "逛" (the language, the kind of music and the scene; hot / new / rising of the language, or the songs that fit), then the artists, the lists of the editors and "为你推荐"; on a phone the kind of
// music and the scene are in a sheet from below; a service with no catalogue keeps the page of before. (demo app :8820, fake services :8840 and :8843; headless Edge)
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
  const svc = q => fetch(SVC + '/__listen?mode=ok&' + q).then(r => r.json());
  const fresh = async (q = 'v2=1&snap=1', ls = '') => {
    await svc('reset=1&' + q);
    await c.goto('about:blank', 200); await c.clearSite('http://127.0.0.1:8820'); await c.goto(BASE + '?lang=zh', 1200);
    await J(`localStorage.setItem('archive.intro','1'); localStorage.setItem('archive.ver','"2026-10-22"'); localStorage.setItem('archive.dirIntroOff','1'); localStorage.setItem('archive.guideTipOff','1'); localStorage.setItem('archive.lpAsked','1'); ${ls}`);
    await c.goto(BASE + '?lang=zh', 2500);
    await J(`document.querySelector('[data-space="dir"]').click()`); await sleep(1200);
    await waitFor(`document.querySelector('#cats [data-dlisten]')`, 8000);
    await J(`document.querySelector('#cats [data-dlisten]').click()`);
    await waitFor(`document.querySelector('#lpRoot .lp-forrows .ls-row')`, 9000); await sleep(300);
    if (q.includes('snap=1')) { await waitFor(`Object.keys(state.lp.shards).length===5`, 8000); await sleep(600); }
  };
  const heads = () => J(`[...document.querySelectorAll('#lpRoot .lp-h')].map(h=>h.textContent)`);
  await c.desktop(1280, 900, 1);
  await c.send('Emulation.setTimezoneOverride', { timezoneId: 'Asia/Shanghai' });

  // ------------------------------------------------ the order of the page
  await fresh();
  const h0 = await heads();
  ok('the order: 继续, 精选歌单, 热门歌手, 逛, 为你推荐 (the radio cards and the "because you like" rows are gone: the songs for you say it)', h0.join('|') === '继续|精选歌单|热门歌手|逛|为你推荐', h0);
  const cont = await J(`[...document.querySelectorAll('#lpRoot .lp-shelf')][0].textContent.replace(/\\s+/g,'')`);
  ok('"继续" has my three squares (liked, recent, lists) and no card for a song that was playing (none was)', /我喜欢的/.test(cont) && /最近播放/.test(cont) && /我的歌单/.test(cont) && !/继续播放/.test(cont), cont);

  // ------------------------------------------------ the songs for you
  ok('no radio cards on the page', await J(`!document.querySelector('#lpRoot .lp-radio') && !document.querySelector('#lpRoot [data-lp-rc]')`));
  await J(`document.querySelector('#lpRoot .lp-forrows .ls-row .ls-main').click()`);
  ok('a tap on a song of "为你推荐" plays it: the songs of the list are the list of the bar (many songs, the first one plays)', await waitFor(`pl.q.length>=8 && pl.loaded && plAudio.currentTime>0.05`, 9000), [await J(`pl.q.length`), await J(`pl.i`)]);
  const first = await J(`pl.q[pl.i]`);
  await J(`plAudio.pause(); window.scrollTo(0,0); state.lp.snapRev++; document.querySelector('#lpRoot [data-lp-tab="chart"]').click()`); await sleep(300);
  await J(`document.querySelector('#lpRoot [data-lp-tab="rec"]').click()`); await sleep(500);
  ok('now "继续" has a card "继续播放" with the song that was playing', await J(`!!document.querySelector('#lpRoot [data-lp-cont]')`));
  await J(`document.querySelector('#lpRoot [data-lp-cont]').click()`);
  ok('a tap on it plays that song again', await waitFor(`pl.q[pl.i]==='tmp:ls:'+LS.get('lpRecent',[])[0].id || pl.q[pl.i]==='${first}'`, 8000), [await J(`pl.q[pl.i]`), first]);
  await J(`plAudio.pause()`);

  // ------------------------------------------------ browsing
  const sub = await J(`[...document.querySelectorAll('#lpRoot .lp-sub')].map(e=>e.textContent)`);
  ok('"逛" without a choice: this week\'s hot songs, new and rising, each a row of cards that slides sideways', sub.join('|') === '本周热歌|新歌|飙升' && await J(`[...document.querySelectorAll('#lpRoot .lp-hrow')].every(r=>getComputedStyle(r).overflowX==='auto')`), sub);
  const rows3 = await J(`['language','style','scene'].map((k,i)=>0)`);
  ok('three rows of choices: language, kind of music, scene (all of them on a wide screen)', await J(`document.querySelectorAll('#lpRoot .lp-fl').length===3 && [...document.querySelectorAll('#lpRoot .lp-fll')].map(e=>e.textContent).join()==='语言,风格,场景'`));
  await J(`document.querySelector('#lpRoot [data-lp-lang="ja"]').click()`); await sleep(400);
  const sub2 = await J(`[...document.querySelectorAll('#lpRoot .lp-sub')].map(e=>e.textContent)`);
  ok('"日语": the rows are of Japanese songs only (a row with fewer than four songs is left out)', sub2.join('|') === '本周热歌' && await J(`[...document.querySelectorAll('#lpRoot .lp-hrow .lp-mc')].every(b=>{ const x=lpSeen.get(b.dataset.lsGo); return x && x.lang==='ja'; })`), sub2);
  await J(`document.querySelector('#lpRoot [data-lp-lang=""]').click()`); await sleep(300);
  await J(`document.querySelector('#lpRoot [data-lp-fl="style:rap"]').click()`); await sleep(400);
  const lst = await J(`({n:document.querySelectorAll('#lpRoot .lp-browse .ls-row').length, subs:document.querySelectorAll('#lpRoot .lp-sub').length, on:document.querySelector('#lpRoot [data-lp-fl="style:rap"]').getAttribute('aria-pressed'), ok:[...document.querySelectorAll('#lpRoot .lp-browse .ls-row')].every(r=>{ const x=lpSeen.get(r.dataset.lsRow); return x && (x.tags||[]).some(v=>v==='zh-rap'||v==='hiphop'); })})`);
  ok('"说唱": the rows of cards become a list of the songs that fit (rap only), the chip is the pressed one', lst.n >= 10 && lst.n <= 30 && lst.subs === 0 && lst.on === 'true' && lst.ok, lst);
  await J(`document.querySelector('#lpRoot .lp-browse .ls-row .ls-main').click()`);
  ok('a click on one plays it and the list that fits is the list of the bar', await waitFor(`pl.q.length===${lst.n} && pl.loaded`, 8000), [await J(`pl.q.length`), lst.n]);
  await J(`plAudio.pause()`);
  await J(`document.querySelector('#lpRoot [data-lp-fl="style:rap"]').click()`); await sleep(300);
  ok('the pressed chip again takes the choice away: the rows of cards are back', (await J(`document.querySelectorAll('#lpRoot .lp-sub').length`)) === 3);
  await J(`document.querySelector('#lpRoot [data-lp-fl="scene:chill"]').click()`);
  ok('a scene ("放松") shows the songs of that scene', await waitFor(`document.querySelectorAll('#lpRoot .lp-browse .ls-row').length>0`, 8000), await J(`document.querySelectorAll('#lpRoot .lp-browse .ls-row').length`));
  await J(`document.querySelector('#lpRoot [data-lp-fl="scene:"]').click()`); await sleep(300);

  // ------------------------------------------------ the list of all the platforms has no places; the sort of the podcast side does not touch the songs
  await J(`LS.set('lpSort','dur'); state.lp.sort='dur'; window.scrollTo(0,0); document.querySelector('#lpRoot [data-lp-tab="chart"]').click()`); await sleep(500);
  await J(`document.querySelector('#lpRoot [data-lp-cgb="wk-zh"]').click()`);
  await waitFor(`document.querySelectorAll('#lpRoot .lp-rows .ls-row').length>=30`, 8000);
  const wk = await J(`({n:document.querySelectorAll('#lpRoot .lp-rows .ls-row').length, places:document.querySelectorAll('#lpRoot .lp-rows .ls-n').length, first:[...document.querySelectorAll('#lpRoot .lp-rows .ls-row .ls-t')].slice(0,3).map(e=>e.firstChild.textContent)})`);
  ok('"本周跨平台热歌" (all the platforms together) has no place number in front of the songs, and its order is the service\'s although the sort of the podcast side is on "length"', wk.n >= 30 && wk.places === 0 && wk.first.join() === 'Snap Zh Song 0,Snap Zh Song 1,Snap Zh Song 2', wk);
  await J(`document.querySelector('#lpRoot [data-lp-cgb="hot-cn"]').click()`); await waitFor(`document.querySelectorAll('#lpRoot .lp-rows .ls-n').length>0`, 8000);
  ok('a chart of one platform keeps its places (1, 2, 3 ...) in the order of the chart', await J(`[...document.querySelectorAll('#lpRoot .lp-rows .ls-n em')].slice(0,3).map(e=>e.textContent).join()`) === '1,2,3');
  await J(`LS.set('lpSort','rank'); state.lp.sort='rank'; document.querySelector('#lpRoot [data-lp-tab="rec"]').click()`); await sleep(400);

  // ------------------------------------------------ the charts of a part of the world are folded: a few, then "more"
  await fresh();
  await J(`document.querySelector('#lpRoot [data-lp-tab="chart"]').click()`); await sleep(500);
  const wide = await J(`({chips:document.querySelectorAll('#lpRoot .lp-cgs [data-lp-cgb]').length, more:!!document.querySelector('#lpRoot [data-lp-cgmore]'), wrap:getComputedStyle(document.querySelector('#lpRoot .lp-cgs')).flexWrap, ox:getComputedStyle(document.querySelector('#lpRoot .lp-cgs')).overflowX})`);
  ok('a wide screen: the five charts of China are all there (eight fit), no "more" button, the row wraps and does not slide', wide.chips === 5 && !wide.more && wide.wrap === 'wrap' && wide.ox === 'visible', wide);

  // ------------------------------------------------ a taste and a search do not add rows
  await fresh('v2=1&snap=1', `localStorage.setItem('archive.lpTaste', JSON.stringify({v:1, a:{'Zh Artist 3':[4,Date.now()]}, g:{}, m:{}, l:{zh:[2,Date.now()]}, n:6})); localStorage.setItem('archive.lpSearchHist', JSON.stringify(['Zh Artist 4']));`);
  const h1 = await heads();
  ok('with a taste and a search: the same rows, no "因为你喜欢" / "你搜过"', h1.join('|') === '继续|精选歌单|热门歌手|逛|为你推荐', h1);

  // ------------------------------------------------ a phone: the language stays on the page, the kind of music and the scene are in a sheet
  await c.mobile(390, 844, 2);
  await fresh();
  const ph = await J(`({fopen:!!document.querySelector('#lpRoot [data-lp-fopen]'), lang:!!document.querySelector('#lpRoot .lp-fl .lp-langs'), inlineSty:!!document.querySelector('#lpRoot [data-lp-fl="style:rap"]'), x:document.documentElement.scrollWidth-document.documentElement.clientWidth})`);
  ok('a phone: a "筛选" button and the language row on the page, the chips of music and scene not on the page; nothing scrolls sideways', ph.fopen && ph.lang && !ph.inlineSty && ph.x <= 1, ph);
  await J(`document.querySelector('#lpRoot [data-lp-fopen]').click()`); await sleep(400);
  ok('the button opens a sheet from below with the kinds of music and the scenes', await J(`(()=>{ const d=document.querySelector('dialog.lpf'); return !!d && d.open && !!d.querySelector('[data-lp-fl="style:rap"]') && !!d.querySelector('[data-lp-fl="scene:chill"]'); })()`));
  await J(`document.querySelector('dialog.lpf [data-lp-fl="style:rap"]').click()`); await sleep(500);
  ok('a choice in the sheet counts at once (the sheet stays, the page behind shows the list that fits, the button says 1)', await J(`document.querySelector('dialog.lpf').open && document.querySelector('dialog.lpf [data-lp-fl="style:rap"]').getAttribute('aria-pressed')==='true' && document.querySelectorAll('#lpRoot .lp-browse .ls-row').length>=10 && /1/.test(document.querySelector('#lpRoot [data-lp-fopen]').textContent)`));
  await c.shot(require('../paths').SHOTS + '/rec_phone_sheet.png');
  await J(`document.querySelector('dialog.lpf [data-lpf-x]').click()`); await sleep(300);
  ok('the cross closes the sheet', await J(`!document.querySelector('dialog.lpf').open`));
  await J(`window.scrollTo(0,0)`); await c.shot(require('../paths').SHOTS + '/rec_phone_top.png');
  await J(`document.querySelector('dialog.lpf') && document.querySelector('dialog.lpf').open && document.querySelector('dialog.lpf').close(); document.querySelector('#lpRoot [data-lp-tab="chart"]').click()`); await sleep(500);
  const fold = await J(`({chips:[...document.querySelectorAll('#lpRoot .lp-cgs [data-lp-cgb]')].map(b=>b.dataset.lpCgb), more:(document.querySelector('#lpRoot [data-lp-cgmore]')||{}).textContent, x:document.documentElement.scrollWidth-document.documentElement.clientWidth})`);
  ok('a phone: four charts and "更多 1 ▾" (the fifth is behind it), nothing slides sideways', fold.chips.length === 4 && fold.more === '更多 1 ▾' && fold.x <= 1, fold);
  await J(`document.querySelector('#lpRoot [data-lp-cgmore]').click()`); await sleep(300);
  const unfold = await J(`({chips:document.querySelectorAll('#lpRoot .lp-cgs [data-lp-cgb]').length, more:document.querySelector('#lpRoot [data-lp-cgmore]').textContent, exp:document.querySelector('#lpRoot [data-lp-cgmore]').getAttribute('aria-expanded')})`);
  ok('"更多" opens all five and says "收起 ▴"', unfold.chips === 5 && unfold.more === '收起 ▴' && unfold.exp === 'true', unfold);
  const hid = await J(`[...document.querySelectorAll('#lpRoot .lp-cgs [data-lp-cgb]')].map(b=>b.dataset.lpCgb).find(id=>!${JSON.stringify(fold.chips)}.includes(id))`);
  await J(`document.querySelector('#lpRoot [data-lp-cgb="${hid}"]').click()`); await sleep(500);
  ok('the chart that was behind it can be chosen and is the one shown', await J(`document.querySelector('#lpRoot [data-lp-cgb="${hid}"]').getAttribute('aria-selected')==='true'`), hid);
  await J(`document.querySelector('#lpRoot [data-lp-cgmore]').click()`); await sleep(300);
  ok('folded again, the chosen chart stays in the row (four charts, the last is the chosen one)', await J(`(()=>{ const b=[...document.querySelectorAll('#lpRoot .lp-cgs [data-lp-cgb]')]; return b.length===4 && b[3].dataset.lpCgb==='${hid}' && b[3].getAttribute('aria-selected')==='true'; })()`));
  await J(`document.querySelector('#lpRoot [data-lp-tab="rec"]').click()`); await sleep(300);

  // ------------------------------------------------ a service with no catalogue: the page of before
  await c.desktop(1280, 900, 1);
  await fresh('v2=1&snap=0');
  const h2 = await heads();
  ok('no catalogue: the page of before ("精选歌单", "为你推荐": no "继续", no choices)', h2.join('|') === '精选歌单|为你推荐' && await J(`!document.querySelector('#lpRoot .lp-radio') && !document.querySelector('#lpRoot [data-lp-fl]')`), h2);

  ok('no errors in the page', errs.length === 0, errs);
  console.log(`${pass} passed, ${fail} failed`);
  c.close();
})().catch(e => { console.log('CRASH', e && e.stack || e); process.exit(1); });
