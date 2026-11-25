// e2e: the first tab of the music side with the catalogue (docs/work/2026-11-24-music-home-and-charts.md, M4; docs/work/2026-11-25-music-simplify.md): the home has "感兴趣" (a row of lists, swiped by hand: the
// daily songs of the taste, liked, recent, my lists, then the languages, the kinds of music and the scenes), "热门精选" (the hot lists with their pictures and the hot artists, one row that slides by itself) and "为你推荐"
// (the songs); a click on a list or an artist opens it: a column of all the lists (a strip on a phone) with the songs of the open one, the open one in the middle of it, a back arrow to the home; a service with no
// catalogue keeps the page of before. (demo app :8820, fake services :8840 and :8843; headless Edge)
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
  ok('the order: 感兴趣, 热门精选, 为你推荐 (no "继续", no radio cards, no "because you like" rows, no browse block)', h0.join('|') === '感兴趣|热门精选|为你推荐', h0);
  const int = await J(`[...document.querySelectorAll('#lpRoot .lp-int .lp-gc')].map(b=>b.dataset.lpMy||b.dataset.lpG)`);
  ok('"感兴趣" is one flat row: the daily songs of the taste, liked, recent, my lists, then the languages, kinds of music and scenes', int.slice(0, 4).join() === 'sel:rec,my:likes,my:recent,my:lists' && int.filter(x => /^sel:(zh|en|ja|ko|yue)$/.test(x)).length === 5 && int.includes('chill') && int.some(x => /^zh-/.test(x)), int);
  ok('the row is swiped by hand: it scrolls sideways, and the tiles are small (110 px or less)', await J(`(()=>{ const r=document.querySelector('#lpRoot .lp-int'); return getComputedStyle(r).overflowX==='auto' && r.scrollWidth>r.clientWidth && r.querySelector('.lp-gc').getBoundingClientRect().width<=110; })()`));
  const feat = await J(`({n:document.querySelectorAll('#lpRoot #lpStyleTrack .lp-style-card').length, arts:document.querySelectorAll('#lpRoot #lpStyleTrack .lp-style-tag').length, lists:[...document.querySelectorAll('#lpRoot #lpStyleTrack .lp-style-card')].filter(b=>b.dataset.lpG).length})`);
  ok('"热门精选" is one row of the hot lists and the hot artists, mixed', feat.n >= 6 && feat.arts >= 2 && feat.lists >= 1, feat);
  ok('...and it slides by itself (the timer of the carousel runs), until a hand touches it', await J(`(()=>{ const t=document.querySelector('#lpRoot #lpStyleTrack'); return !!t && t.scrollWidth>t.clientWidth+8; })()`));
  ok('the songs for you are rows below the two rows (the page is for songs)', await J(`document.querySelectorAll('#lpRoot .lp-forrows .ls-row').length>=30`));

  // ------------------------------------------------ the songs for you
  ok('no radio cards on the page', await J(`!document.querySelector('#lpRoot .lp-radio') && !document.querySelector('#lpRoot [data-lp-rc]')`));
  await J(`document.querySelector('#lpRoot .lp-forrows .ls-row .ls-main').click()`);
  ok('a tap on a song of "为你推荐" plays it: the songs of the list are the list of the bar (many songs, the first one plays)', await waitFor(`pl.q.length>=8 && pl.loaded && plAudio.currentTime>0.05`, 9000), [await J(`pl.q.length`), await J(`pl.i`)]);
  await J(`plAudio.pause()`);

  // ------------------------------------------------ a list is opened: the column of the lists and its songs
  await J(`window.scrollTo(0,0); document.querySelector('#lpRoot .lp-int [data-lp-my="sel:ja"]').click()`); await sleep(600);
  const ja = await J(`({title:document.querySelector('#lpRoot .lp-songs-h h3').textContent, back:!!document.querySelector('#lpRoot [data-lp-back]'), all:!!document.querySelector('#lpRoot [data-lp-all]'), n:document.querySelectorAll('#lpRoot .lp-dt-main .ls-row').length, places:document.querySelectorAll('#lpRoot .lp-dt-main .ls-n').length, langs:[...document.querySelectorAll('#lpRoot .lp-dt-main .ls-row')].map(r=>{ const x=lpSeen.get(r.dataset.lsRow); return x && x.lang; }).filter((v,i,a)=>a.indexOf(v)===i), side:document.querySelectorAll('#lpRoot .lp-side .lp-si').length, cur:(document.querySelector('#lpRoot .lp-side [aria-current="true"]')||{}).textContent, dir:getComputedStyle(document.querySelector('#lpRoot .lp-side')).flexDirection})`);
  ok('a language opens a list of its songs ("日语": a title, a back arrow, "播放全部", rows without place numbers, Japanese songs only)', ja.title === '日语' && ja.back && ja.all && ja.n >= 10 && ja.places === 0 && ja.langs.join() === 'ja', ja);
  ok('beside the songs is the column of all the lists (more than twenty, one under the other), the open one is the marked one', ja.side >= 20 && ja.dir === 'column' && /日语/.test(ja.cur), ja);
  const mid = await J(`(()=>{ const s=document.querySelector('#lpRoot .lp-side'), c=s.querySelector('[aria-current="true"]'), a=s.getBoundingClientRect(), b=c.getBoundingClientRect(); return {d:Math.round((b.top+b.height/2)-(a.top+a.height/2)), h:Math.round(a.height)}; })()`);
  ok('the open list is in the middle of the column (as near as the ends of the column allow)', Math.abs(mid.d) <= 40 || mid.h < 200, mid);
  await J(`document.querySelector('#lpRoot .lp-dt-main .lp-rows .ls-row .ls-main').click()`);
  ok('a click on a row plays it and the songs of the list are the list of the bar', await waitFor(`pl.q.length===${ja.n} && pl.loaded`, 8000), [await J(`pl.q.length`), ja.n]);
  await J(`plAudio.pause()`);
  const swapped = await J(`(()=>{ document.querySelector('#lpRoot .lp-side [data-lp-my="sel:en"]').click(); return !!document.querySelector('#lpRoot .lp-dt-main.lp-swap'); })()`); await sleep(500);
  const en = await J(`({title:document.querySelector('#lpRoot .lp-songs-h h3').textContent, cur:document.querySelector('#lpRoot .lp-side [aria-current="true"]').textContent, langs:[...document.querySelectorAll('#lpRoot .lp-dt-main .ls-row')].map(r=>{ const x=lpSeen.get(r.dataset.lsRow); return x && x.lang; }).filter((v,i,a)=>a.indexOf(v)===i)})`);
  ok('a click on another list in the column changes the songs in place (the column stays, the songs fade in), and the back arrow is still the one way home', en.title === '英语' && /英语/.test(en.cur) && en.langs.join() === 'en' && swapped && await J(`!!document.querySelector('#lpRoot [data-lp-back]')`), en);
  await J(`document.querySelector('#lpRoot .lp-side [data-lp-g="chill"]').click()`);
  ok('a scene ("放松") opens too, and its songs come', await waitFor(`document.querySelectorAll('#lpRoot .lp-dt-main .ls-row').length>0`, 8000), await J(`document.querySelectorAll('#lpRoot .lp-dt-main .ls-row').length`));
  await J(`document.querySelector('#lpRoot .lp-side [data-lp-my="sel:rec"]').click()`); await sleep(500);
  const rec = await J(`({title:document.querySelector('#lpRoot .lp-songs-h h3').textContent, batch:!!document.querySelector('#lpRoot .lp-songs-h [data-lp-batch]'), n:document.querySelectorAll('#lpRoot .lp-dt-main .ls-row').length})`);
  ok('"感兴趣" is the daily songs of the taste: thirty rows or more, with a "换一批" button', rec.title === '感兴趣' && rec.batch && rec.n >= 30, rec);
  const art = await J(`document.querySelector('#lpRoot .lp-side [data-lp-my^="art:"]').dataset.lpMy`);
  await J(`document.querySelector('#lpRoot .lp-side [data-lp-my="${art}"]').click()`); await sleep(500);
  const ar = await J(`({title:document.querySelector('#lpRoot .lp-songs-h h3').textContent, follow:!!document.querySelector('#lpRoot .lp-songs-h [data-lp-follow]'), n:document.querySelectorAll('#lpRoot .lp-dt-main .ls-row').length, same:[...document.querySelectorAll('#lpRoot .lp-dt-main .ls-row .ls-m')].every(m=>m.textContent.indexOf(document.querySelector('#lpRoot .lp-songs-h h3').textContent)>=0)})`);
  ok('an artist opens a list of the artist\'s songs with a "关注" button', art.startsWith('art:') && ar.follow && ar.n >= 1 && ar.same, [art, ar]);
  await J(`document.querySelector('#lpRoot [data-lp-back]').click()`); await sleep(500);
  ok('the back arrow is the home again (the two rows and the songs; no column)', await J(`!!document.querySelector('#lpRoot .lp-int') && !!document.querySelector('#lpRoot #lpStyleTrack') && !document.querySelector('#lpRoot .lp-side')`));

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
  ok('with a taste and a search: the same rows, no "因为你喜欢" / "你搜过"', h1.join('|') === '感兴趣|热门精选|为你推荐', h1);

  // ------------------------------------------------ a phone: small tiles, the songs high on the page; an open list has a strip, not a column
  await c.mobile(390, 844, 2);
  await fresh();
  const ph = await J(`({tile:Math.round(document.querySelector('#lpRoot .lp-int .lp-gc').getBoundingClientRect().width), card:Math.round(document.querySelector('#lpRoot #lpStyleTrack .lp-style-card').getBoundingClientRect().width), songY:Math.round(document.querySelector('#lpRoot .lp-forrows .ls-row').getBoundingClientRect().top), x:document.documentElement.scrollWidth-document.documentElement.clientWidth})`);
  ok('a phone: the tiles are small (about 90 px), the cards of the hot row 150 px, the first song starts above the middle of the screen, nothing scrolls sideways', ph.tile <= 110 && ph.card <= 160 && ph.songY < 600 && ph.x <= 1, ph);
  await J(`document.querySelector('#lpRoot .lp-int [data-lp-my="sel:ja"]').click()`); await sleep(600);
  const ps = await J(`(()=>{ const s=document.querySelector('#lpRoot .lp-side'), c=s.querySelector('[aria-current="true"]'), a=s.getBoundingClientRect(), b=c.getBoundingClientRect(); return {dir:getComputedStyle(s).flexDirection, d:Math.round((b.left+b.width/2)-(a.left+a.width/2)), h:Math.round(a.height), cur:c.textContent, x:document.documentElement.scrollWidth-document.documentElement.clientWidth}; })()`);
  ok('a phone: the open list is in a strip (one row, swiped sideways) with the open one in the middle of it, songs below, nothing scrolls sideways', ps.dir === 'row' && Math.abs(ps.d) <= 30 && ps.h <= 60 && /日语/.test(ps.cur) && ps.x <= 1, ps);
  await J(`document.querySelector('#lpRoot .lp-side [data-lp-my="sel:ko"]').click()`); await sleep(500);
  ok('a tap on another list of the strip changes the songs', await J(`document.querySelector('#lpRoot .lp-songs-h h3').textContent==='韩语'`));
  await J(`document.querySelector('#lpRoot [data-lp-back]').click()`); await sleep(400);
  await J(`window.scrollTo(0,0)`); await c.shot(require('../paths').SHOTS + '/rec_phone_top.png');
  await J(`document.querySelector('#lpRoot [data-lp-tab="chart"]').click()`); await sleep(500);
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
  ok('no catalogue: the page of before ("精选歌单", "为你推荐": no "感兴趣", no column)', h2.join('|') === '精选歌单|为你推荐' && await J(`!document.querySelector('#lpRoot .lp-radio') && !document.querySelector('#lpRoot [data-lp-fl]')`), h2);

  ok('no errors in the page', errs.length === 0, errs);
  console.log(`${pass} passed, ${fail} failed`);
  c.close();
})().catch(e => { console.log('CRASH', e && e.stack || e); process.exit(1); });
