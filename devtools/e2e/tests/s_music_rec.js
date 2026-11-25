// e2e: the first tab of the music side with the catalogue (docs/work/2026-11-24-music-home-and-charts.md, M4; docs/work/2026-11-25-music-simplify.md): "继续" (the song that was playing, my songs, my lists), "精选歌单" (ONE list of
// picked play lists: the languages, the kinds of music and the scenes mixed, then the lists of the day; folded), "热门歌手" and "为你推荐"; a service with no catalogue keeps the page of before. (demo app :8820, fake services :8840 and :8843; headless Edge)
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
  ok('the order: 继续, 精选歌单, 热门歌手, 为你推荐 (no radio cards, no "because you like" rows, no browse block: the picked lists are the way in)', h0.join('|') === '继续|精选歌单|热门歌手|为你推荐', h0);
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

  // ------------------------------------------------ the picked lists: ONE grid
  const pk = await J(`[...document.querySelectorAll('#lpRoot .lp-picks .lp-gc')].map(b=>b.dataset.lpMy||b.dataset.lpG)`);
  ok('the picked lists are one grid: the languages (华语 first), the kinds of music and the scenes mixed, so that the first ones are of each kind', pk.length >= 9 && pk[0] === 'sel:zh' && pk.slice(0, 6).some(x => /^zh-/.test(x)) && pk.slice(0, 6).some(x => ['chill', 'workout', 'commute', 'study'].includes(x)), pk);
  ok('there is no row of choices, no sheet and no "筛选" button any more', await J(`!document.querySelector('#lpRoot .lp-fl') && !document.querySelector('#lpRoot [data-lp-fopen]') && !document.querySelector('#lpRoot [data-lp-fl]') && !document.querySelector('dialog.lpf')`));
  ok('on a wide screen the grid wraps (it does not slide sideways) and shows at most twelve', await J(`(()=>{ const g=document.querySelector('#lpRoot .lp-picks'); return getComputedStyle(g).display==='grid' && g.scrollWidth<=g.clientWidth+1 && g.children.length<=12; })()`));
  await J(`document.querySelector('#lpRoot [data-lp-my="sel:ja"]').click()`); await sleep(500);
  const ja = await J(`({title:document.querySelector('#lpRoot .lp-songs-h h3').textContent, back:!!document.querySelector('#lpRoot [data-lp-back]'), all:!!document.querySelector('#lpRoot [data-lp-all]'), n:document.querySelectorAll('#lpRoot .lp-rows .ls-row').length, places:document.querySelectorAll('#lpRoot .lp-rows .ls-n').length, langs:[...document.querySelectorAll('#lpRoot .lp-rows .ls-row')].map(r=>{ const x=lpSeen.get(r.dataset.lsRow); return x && x.lang; }).filter((v,i,a)=>a.indexOf(v)===i)})`);
  ok('a language is a list of its songs ("日语": one level: a title, a back arrow, "播放全部", rows without place numbers, Japanese songs only)', ja.title === '日语' && ja.back && ja.all && ja.n >= 10 && ja.places === 0 && ja.langs.join() === 'ja', ja);
  await J(`document.querySelector('#lpRoot .lp-rows .ls-row .ls-main').click()`);
  ok('a click on a row plays it and the songs of the list are the list of the bar', await waitFor(`pl.q.length===${ja.n} && pl.loaded`, 8000), [await J(`pl.q.length`), ja.n]);
  await J(`plAudio.pause()`);
  await J(`document.querySelector('#lpRoot [data-lp-back]').click()`); await sleep(400);
  ok('the back arrow is back at the page with the grid', await J(`!!document.querySelector('#lpRoot .lp-picks') && !document.querySelector('#lpRoot .lp-songs')`));
  await J(`document.querySelector('#lpRoot .lp-picks [data-lp-g="chill"]').click()`);
  ok('a scene ("放松") is a list of its songs, with the back arrow too', await waitFor(`document.querySelectorAll('#lpRoot .lp-songs .ls-row').length>0 && !!document.querySelector('#lpRoot [data-lp-back]')`, 8000), await J(`document.querySelectorAll('#lpRoot .lp-songs .ls-row').length`));
  await J(`document.querySelector('#lpRoot [data-lp-back]').click()`); await sleep(400);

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
  ok('with a taste and a search: the same rows, no "因为你喜欢" / "你搜过"', h1.join('|') === '继续|精选歌单|热门歌手|为你推荐', h1);

  // ------------------------------------------------ a phone: the picked lists are folded (six, then "more")
  await c.mobile(390, 844, 2);
  await fresh();
  const ph = await J(`({n:document.querySelectorAll('#lpRoot .lp-picks .lp-gc').length, more:(document.querySelector('#lpRoot [data-lp-pkmore]')||{}).textContent, cols:getComputedStyle(document.querySelector('#lpRoot .lp-picks')).gridTemplateColumns.split(' ').length, x:document.documentElement.scrollWidth-document.documentElement.clientWidth})`);
  ok('a phone: six cards in a grid of three columns and "更多 n ▾"; nothing scrolls sideways', ph.n === 6 && /^更多 \d+ ▾$/.test(ph.more) && ph.cols === 3 && ph.x <= 1, ph);
  await J(`document.querySelector('#lpRoot [data-lp-pkmore]').click()`); await sleep(300);
  const ph2 = await J(`({n:document.querySelectorAll('#lpRoot .lp-picks .lp-gc').length, more:document.querySelector('#lpRoot [data-lp-pkmore]').textContent, exp:document.querySelector('#lpRoot [data-lp-pkmore]').getAttribute('aria-expanded')})`);
  ok('"更多" opens the rest (all the picked lists) and says "收起 ▴"', ph2.n > 6 && ph2.more === '收起 ▴' && ph2.exp === 'true', ph2);
  await J(`document.querySelector('#lpRoot [data-lp-pkmore]').click()`); await sleep(300);
  ok('"收起" folds it again to six', (await J(`document.querySelectorAll('#lpRoot .lp-picks .lp-gc').length`)) === 6);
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
