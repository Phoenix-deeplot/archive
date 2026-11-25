// e2e: the catalogue of the music side (shelf-directory music_catalog.py; plan M1/M3/M4): the home in one answer and the songs of each language are asked for after the first paint, the songs for you come from them,
// a language chip filters, the artists of the home are a row, an artist can be followed and the songs of the followed ones are a row, "similar songs" is in the menu of a song, the search shows what the catalogue has
// before the service answers, a preview waits 0.7 s for a whole song; a service with no catalogue changes nothing. (demo app :8820, fake services :8840 and :8843; headless Edge)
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
  const fresh = async (q = 'v2=1&snap=1', lang = 'zh', ls = '') => {
    await svc('reset=1&' + q);
    await c.goto('about:blank', 200); await c.clearSite('http://127.0.0.1:8820'); await c.goto(BASE + '?lang=' + lang, 1200);
    await J(`localStorage.setItem('archive.intro','1'); localStorage.setItem('archive.ver','"2026-10-22"'); localStorage.setItem('archive.dirIntroOff','1'); localStorage.setItem('archive.guideTipOff','1'); localStorage.setItem('archive.lpAsked','1'); ${ls}`);
    await c.goto(BASE + '?lang=' + lang, 2500);
    await J(`document.querySelector('[data-space="dir"]').click()`); await sleep(1200);
    await waitFor(`document.querySelector('#cats [data-dlisten]')`, 8000);
    await J(`document.querySelector('#cats [data-dlisten]').click()`);
    await waitFor(`document.querySelector('#lpRoot .lp-tabs') && document.querySelector('#lpRoot .lp-forrows .ls-row')`, 9000); await sleep(300);
  };
  const rows = () => J(`[...document.querySelectorAll('#lpRoot .lp-forrows .ls-row')].map(r=>({id:r.dataset.lsRow, t:r.querySelector('.ls-t').firstChild.textContent, a:r.querySelector('.ls-m').textContent}))`);
  await c.desktop(1280, 900, 1);
  await c.send('Emulation.setTimezoneOverride', { timezoneId: 'Asia/Shanghai' });

  // ------------------------------------------------ a service with a catalogue
  await fresh();
  await waitFor(`Object.keys(state.lp.shards).length===5`, 8000);
  const lg = await log2();
  ok('the home is asked for once and the five languages one after the other (the reader\'s own first); the older pool of the charts is not asked for', lg.filter(x => x === 'home').length === 1 && lg.filter(x => x.startsWith('shard:')).join() === 'shard:zh,shard:en,shard:yue,shard:ja,shard:ko' && !lg.some(x => x.startsWith('pool:')), lg);
  const r0 = await rows();
  ok('the songs for you: thirty rows, and they come from the catalogue (its songs are in them)', r0.length === 30 && r0.some(x => /^Snap /.test(x.t)), r0.slice(0, 4));
  const langCards = await J(`[...document.querySelectorAll('#lpRoot .lp-int [data-lp-my^="sel:"]')].filter(b=>b.dataset.lpMy!=='sel:rec').map(b=>b.querySelector('.lp-gct').textContent).sort().join('|')`);
  ok('no row of language chips over the songs: the languages are tiles of the row "感兴趣" (华语, 英语, 日语, 韩语, 粤语 as the catalogue has them)', langCards === ['华语', '英语', '日语', '韩语', '粤语'].sort().join('|') && await J(`!document.querySelector('#lpRoot .lp-langs')`), langCards);
  const arts = await J(`[...document.querySelectorAll('#lpRoot #lpStyleTrack .lp-style-card')].filter(b=>b.querySelector('.lp-style-tag')).map(b=>b.getAttribute('aria-label'))`);
  ok('the hot artists are cards of the row "热门精选" (tagged "歌手", mixed with the hot lists; ten of them)', arts.length === 10 && arts.includes('Zh Artist 0'), arts);

  // ------------------------------------------------ a language is a list of its songs
  await J(`document.querySelector('#lpRoot [data-lp-my="sel:en"]').click()`); await sleep(500);
  const en = await rows();
  ok('"英语": English songs only, an artist at most twice (their sound is a preview, found as a whole one when played)', en.length >= 10 && en.every(x => /^Snap En /.test(x.t)) && Math.max(...Object.values(en.reduce((m, x) => (m[x.a] = (m[x.a] || 0) + 1, m), {}))) <= 2, en.slice(0, 3));
  await J(`document.querySelector('#lpRoot [data-lp-back]').click()`); await sleep(400);
  ok('back at the page: the songs for you are every language again', (await rows()).length === 30);

  // ------------------------------------------------ the taste learns the language of a song that is liked
  const first = (await rows())[0];
  await J(`document.querySelector('#lpRoot .lp-forrows .ls-row[data-ls-row="${first.id}"] .ls-like').click()`); await sleep(200);
  const taste = await J(`LS.get('lpTaste',{})`);
  ok('a song that is liked puts its language in the taste table too', taste && taste.l && Object.keys(taste.l).length >= 1 && taste.a && Object.keys(taste.a).length >= 1, taste);

  // ------------------------------------------------ the menu: similar songs
  await J(`document.querySelector('#lpRoot .lp-forrows .ls-row[data-ls-row="${first.id}"] .ls-more').click()`); await sleep(300);
  ok('the menu of a song has "相似的歌"', await J(`!!document.querySelector('#lsMenu [data-lsm="sim"]')`));
  await J(`document.querySelector('#lsMenu [data-lsm="sim"]').click()`); await sleep(600);
  const sim = await J(`({h:(document.querySelector('#lpRoot .lp-songs-h h3')||{}).textContent, n:document.querySelectorAll('#lpRoot .lp-songs .ls-row').length, same:[...document.querySelectorAll('#lpRoot .lp-songs .ls-row')].slice(0,3).map(r=>r.querySelector('.ls-t').textContent)})`);
  ok('"相似的歌": a page of songs like it (its title says which song), with a back arrow', /相似/.test(sim.h || '') && sim.n >= 3 && !!await J(`document.querySelector('#lpRoot .lp-songs-h [data-lp-back]')`), sim);
  await J(`document.querySelector('#lpRoot [data-lp-back]').click()`); await sleep(400);

  // ------------------------------------------------ the search has what the catalogue has at once
  await J(`(()=>{ const i=document.querySelector('#q'); i.focus(); i.value='Zh Artist 3'; i.dispatchEvent(new Event('input',{bubbles:true})); })()`);
  await sleep(450);
  ok('typing two letters or more shows what the catalogue has for them at once (before the service answers), as rows', await waitFor(`document.querySelectorAll('#lpSrRes .ls-row').length>=3 && [...document.querySelectorAll('#lpSrRes .ls-row .ls-m')].every(m=>/Zh Artist 3/.test(m.textContent))`, 3000));
  await J(`document.querySelector('#lpRoot [data-lp-sback]').click()`); await sleep(400);

  // ------------------------------------------------ an artist that is searched for tells the taste
  await J(`(()=>{ const i=document.querySelector('#q'); i.focus(); i.value='测试歌手'; i.dispatchEvent(new Event('input',{bubbles:true})); })()`);
  ok('an artist that is searched for (the service knows her) counts for the taste: the artist is in the table with a weight', await waitFor(`(()=>{ const t=LS.get('lpTaste',{}); return !!(t.a && t.a['测试歌手'] && t.a['测试歌手'][0]>=1.4); })()`, 6000), await J(`JSON.stringify(LS.get('lpTaste',{}).a||{})`));
  await J(`document.querySelector('#lpRoot [data-lp-sback]').click()`); await sleep(400);

  // ------------------------------------------------ the followed artists
  await J(`localStorage.setItem('archive.lpFollow', JSON.stringify({'Zh Artist 3':{at:1}}))`);
  await J(`state.lp.snapRev++; document.querySelector('#lpRoot [data-lp-tab="chart"]').click()`); await sleep(400);
  await J(`document.querySelector('#lpRoot [data-lp-tab="rec"]').click()`); await sleep(500);
  const firstArt = await J(`[...document.querySelectorAll('#lpRoot #lpStyleTrack .lp-style-card')].filter(b=>b.querySelector('.lp-style-tag')).map(b=>b.getAttribute('aria-label'))[0]`);
  ok('an artist that is followed is the first of the artists of the row "热门精选"', firstArt === 'Zh Artist 3', firstArt);
  await J(`window.scrollTo(0,0); document.querySelector('#lpRoot #lpStyleTrack [data-lp-my="art:Zh Artist 3"]').click()`); await sleep(600);
  const fol = await J(`({title:document.querySelector('#lpRoot .lp-songs-h h3').textContent, pressed:document.querySelector('#lpRoot .lp-songs-h [data-lp-follow]').getAttribute('aria-pressed'), rows:[...document.querySelectorAll('#lpRoot .lp-dt-main .ls-row')].map(r=>({id:r.dataset.lsRow, a:r.querySelector('.ls-m').textContent}))})`);
  ok('a click on an artist opens a list of the artist\'s songs (in the catalogue), with "已关注" for the one that is followed', fol.title === 'Zh Artist 3' && fol.pressed === 'true' && fol.rows.length >= 3 && fol.rows.every(x => /Zh Artist 3/.test(x.a)), fol);
  await J(`document.querySelector('#lpRoot .lp-dt-main .ls-row .ls-main').click()`);
  ok('a click on one of them plays it', await waitFor(`pl.q[pl.i]==='tmp:ls:${fol.rows[0].id}' && plAudio.currentTime>0.05`, 8000), [await J(`pl.q[pl.i]`)]);
  await J(`document.querySelector('#plToggle') && document.querySelector('#plToggle').click()`);
  await J(`document.querySelector('#lpRoot [data-lp-back]').click()`); await sleep(400);

  // ------------------------------------------------ the preview waits 0.7 s for a whole song
  await fresh('v2=1&snap=1&rs=slow', 'zh');
  await waitFor(`Object.keys(state.lp.shards).length===5`, 8000);
  await J(`document.querySelector('#lpRoot [data-lp-my="sel:en"]').click()`); await sleep(400);
  const e0 = (await rows())[0];
  const t0 = Date.now();
  await J(`document.querySelector('#lpRoot .lp-forrows .ls-row[data-ls-row="${e0.id}"] .ls-main').click()`);
  const started = await waitFor(`pl.q[pl.i]==='tmp:ls:${e0.id}' && plAudio.currentTime>0.05 && /ep3\\.wav/.test(plAudio.currentSrc)`, 5000);
  const took = Date.now() - t0;
  ok('a song that has a preview at hand and a slow search for the whole one: the preview plays after 0.7 s (not 6 s)', started && took < 3000, took);
  ok('and the whole song, when it is found (1.5 s), takes over while the song is at its beginning', await waitFor(`/ep1\\.wav/.test(plAudio.currentSrc)`, 8000), await J(`plAudio.currentSrc`));

  // ------------------------------------------------ a service with no catalogue: nothing changes
  await fresh('v2=1&snap=0', 'zh');
  const lg2 = await log2();
  ok('no catalogue ("nosnap"): the home is asked for once, no shard is, the older pool of the charts is, and the page is the one of before (no chips, no artists)', lg2.filter(x => x === 'home').length === 1 && !lg2.some(x => x.startsWith('shard:')) && lg2.some(x => x.startsWith('pool:')) && await J(`!document.querySelector('#lpRoot .lp-langs') && !document.querySelector('#lpRoot .lp-artists')`), lg2);
  ok('...and the songs for you are there as before', (await rows()).length === 30);

  ok('no errors in the page', errs.length === 0, errs);
  console.log(`${pass} passed, ${fail} failed`);
  c.close();
})().catch(e => { console.log('CRASH', e && e.stack || e); process.exit(1); });
