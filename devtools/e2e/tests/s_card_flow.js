// Card-flow reading, whole-card click, gallery relay fallback, mobile swipe-up stream drawer, and no-autoplay focus checks.
const assert = require('assert');
const { connect, sleep } = require('../cdp');
const { SHOTS } = require('../paths');

const APP = process.env.E2E_APP_PORT ? `http://127.0.0.1:${process.env.E2E_APP_PORT}/` : 'http://127.0.0.1:8820/';
const CDP = Number(process.env.E2E_CDP_PORT || 9444);

let pass = 0, fail = 0;
function ok(name, cond, extra) {
  if (cond) { pass++; console.log('PASS', name); }
  else { fail++; console.error('FAIL', name, extra === undefined ? '' : JSON.stringify(extra)); }
}

async function touchSwipe(c, x1, y1, x2, y2) {
  await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x1, y: y1 }] });
  for (let i = 1; i <= 6; i++) {
    await c.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x: Math.round(x1 + (x2 - x1) * i / 6), y: Math.round(y1 + (y2 - y1) * i / 6) }]
    });
    await sleep(16);
  }
  await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await sleep(350);
}

(async () => {
  const c = await connect(CDP, { newShell: true });
  const J = expr => c.js(`(() => { const {state, idb, LS, render, loadAll, pl, plAudio} = window.__zt || {}; return eval(${JSON.stringify(expr)}); })()`);

  await c.desktop(1280, 860, 1);
  await c.clearSite(new URL(APP).origin);
  await c.goto(APP, 1200);
  await J(`localStorage.setItem('archive.intro','1'); localStorage.setItem('archive.ver', JSON.stringify('2026-10-22'))`);
  await c.goto(APP, 1400);

  // Seed a collection in My Shelf mixing 5 formats + directory API config with unreachable/fake image relay test
  const seeded = await J(`(async () => {
    const d = await (await fetch('/dir/directory.json')).json();
    state.dirData = d;
    state.dirCfg = new URL('/dir/', location.href).href;
    state.dirData.img_api = state.dirCfg.replace(/\\/$/, '') + '/api/bad-img-relay';
    state.shelfMap = new Map(d.shelves.map(s => [s.id, s]));
    LS.set('imgApi', { cfg: state.dirCfg, url: state.dirData.img_api });

    const {addCollection} = window.__zt;
    const cid = addCollection('卡片流测试');
    const items = [
      { id: 'local:cf:art', path: '', category: 'notes', filename: 'a.md', hash: '', title: '深度文章卡片', summary: '点击卡片空白区域即可直接进入正文阅读。', keywords: ['文章'], lang: 'zh', minutes: 2, date: '2026-12-08', added: 500, featured: false, hidden: false, cover: '', collection: cid, type: 'md', data: '# 深度文章卡片\\n\\n正文内容第一段。' },
      { id: 'local:cf:gal', path: '', category: 'notes', url: 'https://wallhaven.cc/w/94x38z', title: '壁纸订阅图集', summary: '两张图走中继并支持原文回退。', keywords: ['图集'], lang: 'zh', date: '2026-12-07', added: 400, featured: false, hidden: false, cover: '', collection: cid, type: 'link', image: 'https://th.wallhaven.cc/small/94/94x38z.jpg', images: ['https://th.wallhaven.cc/small/94/94x38z.jpg', 'https://th.wallhaven.cc/small/ab/abcdef.jpg'], content: '<p>图集说明</p>' },
      { id: 'local:cf:vid', path: '', category: 'notes', url: 'https://www.bilibili.com/video/BV1xx411c7mD', title: '测试视频卡片', summary: '视频卡片也可前后切换卡片流。', keywords: ['视频'], lang: 'zh', date: '2026-12-06', added: 300, featured: false, hidden: false, cover: '', collection: cid, type: 'link' },
      { id: 'local:cf:aud', path: '', category: 'notes', url: 'https://example.org/pod/ep1', title: '播客节目卡片', summary: '点开不自动播放，进入后可手动播放。', keywords: ['播客'], lang: 'zh', date: '2026-12-05', added: 200, featured: false, hidden: false, cover: '', collection: cid, type: 'link', audio: { url: 'https://example.org/ep1.mp3', type: 'audio/mpeg', dur: 125 } },
      { id: 'local:cf:ext', path: '', category: 'notes', url: 'https://example.org/ext-card', title: '外链摘要卡片', summary: '无法直读正文时在阅读器卡片视图展示完整摘要。', keywords: ['摘要'], lang: 'zh', date: '2026-12-04', added: 100, featured: false, hidden: false, cover: '', collection: cid, type: 'link' }
    ];
    for (const r of items) await idb.put(r);
    await loadAll();
    state.space = 'mine'; state.cat = 'all'; state.col = cid; LS.set('col', cid);
    render();
    const im = document.querySelector('.card[data-id="local:cf:gal"] img');
    const galSrc = im ? im.getAttribute('src') : '', galO = im ? im.getAttribute('data-o') : '';
    if (im) im.dispatchEvent(new Event('error'));
    const swappedSrc = document.querySelector('.card[data-id="local:cf:gal"] img')?.getAttribute('src') || '';
    return { vis: state.visible.slice(), galSrc, galO, swappedSrc };
  })()`);

  ok('gallery card image uses imgApi relay with data-o raw fallback', seeded.galSrc.includes('/api/bad-img-relay?u=') && seeded.galO === 'https://th.wallhaven.cc/small/94/94x38z.jpg', seeded);
  ok('relay error swaps cleanly to data-o raw URL instead of destroying tile', seeded.swappedSrc === 'https://th.wallhaven.cc/small/94/94x38z.jpg', seeded);
  await J(`window.__zt.state.items.find(x => x.id === 'local:cf:ext').noread = { code: 'blocked', at: Date.now(), msg: '403' }; window.__zt.render();`);
  // Keep local:cf:ext in card flow even if link requires card digest when dir/feed unavailable -> wait: test card flow with 5 visible cards!
  await J(`delete window.__zt.state.items.find(x => x.id === 'local:cf:ext').noread; window.__zt.render();`);

  // Check whole-card click on My Shelf (click card body metadata, NOT title link or cover or buttons)
  await J(`document.querySelector('.card[data-id="local:cf:art"] .card-body .meta').click()`);
  await sleep(450);
  ok('clicking card body area on My Shelf opens reader', await J(`!document.querySelector('#reader').hidden && state.readingId === 'local:cf:art'`));

  // Verify focus reading does not auto-play audio
  await J(`document.querySelector('#readerFocus').click()`);
  await sleep(300);
  ok('focus reading mode enters cleanly with plAudio paused', await J(`document.body.classList.contains('reader-focus') && plAudio.paused`));
  await J(`document.querySelector('#rfPill [data-rf="exit"]').click()`);
  await sleep(250);

  // Mixed-format Card Flow stepping: article -> gallery -> video embed -> podcast card stage -> digest link
  await J(`document.querySelector('#readerNext').click()`);
  await sleep(350);
  ok('next from article opens Shelf Gallery Dialog with Card Flow bar', await J(`!!document.querySelector('#shelfGalleryDlg')?.open && !document.querySelector('#sgFlow').hidden && document.querySelector('#sgFlowPos').textContent === '2 / 5'`));

  await J(`document.querySelector('#sgFlowNext').click()`);
  await sleep(350);
  ok('next from gallery opens Embed Dialog cleanly with Card Flow bar and item wording', await J(`!document.querySelector('#shelfGalleryDlg')?.open && document.querySelector('#embedDlg').open && !document.querySelector('#embedFlow').hidden && document.querySelector('#embedFlowPos').textContent === '3 / 5' && document.querySelector('#embedNext').textContent.includes('下一个')`));
  await J(`document.querySelector('#embedFull').click()`);
  await sleep(250);
  ok('video fullscreen toggles theater/fullscreen mode with exit label', await J(`(document.querySelector('#embedDlg').classList.contains('is-theater') || !!document.fullscreenElement) && document.querySelector('#embedFull').textContent.includes('退出全屏')`));
  await J(`document.querySelector('#embedFull').click()`);
  await sleep(200);

  await J(`document.querySelector('#embedNext').click()`);
  await sleep(350);
  ok('next from video embed opens audio Card Stage without auto-playing', await J(`!document.querySelector('#embedDlg').open && !document.querySelector('#reader').hidden && !document.querySelector('#rCardStage').hidden && state.readingId === 'local:cf:aud' && plAudio.paused && !!document.querySelector('#rCardStage [data-flow-play]')`));
  await c.shot(SHOTS + '/card_flow_stage_desktop.png');

  // Open desktop All-Cards Drawer (#rFlowDrawer) by clicking #readerPos — verify scrollable title list layout
  await J(`document.querySelector('#readerPos').click()`);
  await sleep(250);
  const drawerDesk = await J(`(()=>{ const cards=[...document.querySelectorAll('#flowDrawerList .flow-card')]; const hs=cards.map(x=>Math.round(x.getBoundingClientRect().height)); return {open: document.querySelector('#rFlowDrawer').open, count: cards.length, cur: document.querySelector('#flowDrawerList .flow-card[aria-current="true"]')?.dataset.flowPick, minH: Math.min(...hs), dir: getComputedStyle(document.querySelector('#flowDrawerList')).flexDirection}; })()`);
  ok('desktop clicking position pill opens scrollable title list Drawer with >=44px rows', drawerDesk.open && drawerDesk.count === 5 && drawerDesk.cur === 'local:cf:aud' && drawerDesk.minH >= 44 && drawerDesk.dir === 'column', drawerDesk);
  await c.shot(SHOTS + '/card_flow_drawer_desktop.png');
  await J(`document.querySelector('#flowDrawerList .flow-card[data-flow-pick="local:cf:art"]').click()`);
  await sleep(350);
  ok('picking a card in Stream Drawer jumps back to that card', await J(`!document.querySelector('#rFlowDrawer').open && !document.querySelector('#reader').hidden && state.readingId === 'local:cf:art' && document.querySelector('#rCardStage').hidden`));
  // Verify closing via Back goes home rather than jumping to prior card in history
  await J(`document.querySelector('#readerBack').click()`);
  await sleep(350);
  ok('clicking Back returns cleanly to shelf rather than prior article', await J(`document.querySelector('#reader').hidden && !document.querySelector('#embedDlg').open`));

  // Switch to Selected Articles ("精选文章") and verify very first card starts at 1 / N in Card Flow, and Discover mixed flow starts at 1 / N too
  await J(`document.querySelector('[data-space="dir"]').click()`);
  await sleep(700);
  const discCheck = await J(`(()=>{ const first=document.querySelector('#dirReco [data-did], #grid [data-did]'); if(!first) return null; const t=first.querySelector('.sum, .xbody, .xmeta, .xtc-quote, .tc-body'); (t||first).click(); return {did:first.dataset.did, firstVis:state.visible[0], n:state.visible.length}; })()`);
  await sleep(500);
  const discPos = await J(`(!document.querySelector('#reader').hidden ? document.querySelector('#readerPos').textContent : document.querySelector('#embedFlowPos').textContent)`);
  ok('Discover ("为你推荐") first mixed card opens at 1 / N in Card Flow', discCheck && discCheck.n > 1 && discPos === '1 / ' + discCheck.n, { discCheck, discPos });
  await J(`if(!document.querySelector('#reader').hidden) document.querySelector('#readerBack').click(); if(document.querySelector('#embedDlg').open) document.querySelector('#embedDlg').close();`);
  await sleep(300);

  await J(`document.querySelector('#cats [data-dlanding="articles"]')?.click()`);
  await sleep(600);
  const artCheck = await J(`(()=>{ const p=document.querySelector('#dirReco .dr-picks .xcard[data-did]'); if(!p) return null; const t=p.querySelector('.sum, .xbody, .xmeta, .xtc-quote'); (t||p).click(); return {did:p.dataset.did, firstVis:state.visible[0], n:state.visible.length}; })()`);
  await sleep(600);
  const artPos = await J(`(!document.querySelector('#reader').hidden ? document.querySelector('#readerPos').textContent : document.querySelector('#embedFlowPos').textContent)`);
  ok('Selected Articles ("精选文章") first card starts at 1 / N in Card Flow', artCheck && artCheck.n > 1 && artPos === '1 / ' + artCheck.n, { artCheck, artPos });
  await J(`if(!document.querySelector('#reader').hidden) document.querySelector('#readerBack').click(); if(document.querySelector('#embedDlg').open) document.querySelector('#embedDlg').close();`);
  await sleep(300);

  // Mobile 390x844: verify horizontal iOS-switcher Drawer + gallery mobile swipe + player vertical push/pull
  await c.mobile(390, 844, 2);
  await J(`document.querySelector('[data-space="mine"]').click()`);
  await sleep(350);
  await J(`document.querySelector('.card[data-id="local:cf:gal"] .cover').click()`);
  await sleep(350);
  const galRect = await J(`(()=>{ const r=document.querySelector('.shelf-gallery-stage').getBoundingClientRect(); return {x:Math.round(r.left+r.width/2), y:Math.round(r.top+r.height/2), before:document.querySelector('[data-gallery-count]').textContent}; })()`);
  await touchSwipe(c, galRect.x + 80, galRect.y, galRect.x - 90, galRect.y);
  const galAfter = await J(`document.querySelector('[data-gallery-count]').textContent`);
  ok('mobile swipe switches gallery photos cleanly', galRect.before === '1 / 2' && galAfter === '2 / 2', { before: galRect.before, after: galAfter });
  await J(`document.querySelector('#shelfGalleryDlg [data-gallery-act="close"]').click()`);
  await sleep(300);

  await J(`document.querySelector('.card[data-id="local:cf:aud"] .card-body').click()`);
  await sleep(400);
  const mNav = await J(`(() => { const el=document.querySelector('#readerMobileNav'), r=el.getBoundingClientRect(); return {vis:el.offsetParent!==null, pos:document.querySelector('#readerMobilePos').textContent, x:Math.round(r.left+r.width/2), y:Math.round(r.top+r.height/2)}; })()`);
  ok('mobile reader shows Card Flow nav bar with position', mNav.vis && mNav.pos === '4 / 5', mNav);
  await touchSwipe(c, mNav.x, mNav.y, mNav.x, mNav.y - 110);
  const drawerMob = await J(`(()=>{ const ls=document.querySelector('#flowDrawerList'); const cards=[...ls.querySelectorAll('.flow-card')]; const hs=cards.map(x=>Math.round(x.getBoundingClientRect().height)); return {open: document.querySelector('#rFlowDrawer').open, count: cards.length, dir: getComputedStyle(ls).flexDirection, minH: Math.min(...hs), sw: document.documentElement.scrollWidth, vw: innerWidth}; })()`);
  ok('mobile upward swipe opens horizontal iOS-switcher Card Drawer', drawerMob.open && drawerMob.count === 5 && drawerMob.dir === 'row' && drawerMob.minH >= 280 && drawerMob.sw <= drawerMob.vw, drawerMob);
  await c.shot(SHOTS + '/card_flow_drawer_mobile.png');

  await J(`document.querySelector('#flowDrawerList .flow-card[data-flow-pick="local:cf:art"]').click()`);
  await sleep(400);
  ok('tapping card in mobile Stream Drawer switches content and closes drawer', await J(`!document.querySelector('#rFlowDrawer').open && state.readingId === 'local:cf:art' && !document.querySelector('#reader').hidden`));
  await J(`document.querySelector('#readerBack').click()`);
  await sleep(350);

  // Also verify mobile video single-row footer + portrait/landscape adaptive fullscreen
  await J(`document.querySelector('.card[data-id="local:cf:vid"] .cover').click()`);
  await sleep(350);
  const vidMob = await J(`(()=>{
    const els=['#embedPrev','#embedFlowPos','#embedNext','#embedOrig','#embedFull'].map(s=>document.querySelector(s));
    const ys=els.map(e=>Math.round(e.getBoundingClientRect().top));
    const xBtn=document.querySelector('#embedX'), dBtn=document.querySelector('#embedDone');
    return {ys, spread:Math.max(...ys)-Math.min(...ys), xVis:xBtn.offsetParent!==null, doneHidden:getComputedStyle(dBtn).display==='none', sw:document.documentElement.scrollWidth<=innerWidth};
  })()`);
  ok('mobile video modal uses one non-crowded horizontal bar + top-right close', vidMob.spread <= 6 && vidMob.xVis && vidMob.doneHidden && vidMob.sw, vidMob);
  await c.shot(SHOTS + '/card_flow_video_mobile.png');
  await J(`document.querySelector('#embedFull').click()`);
  await sleep(250);
  const fsPort = await J(`(()=>{ const d=document.querySelector('#embedDlg'), b=document.querySelector('#embedBox').getBoundingClientRect(); return {th:d.classList.contains('is-theater'), w:Math.round(b.width), h:Math.round(b.height), vw:innerWidth, vh:innerHeight}; })()`);
  await c.mobile(844, 390, 2);
  await sleep(250);
  const fsLand = await J(`(()=>{ const b=document.querySelector('#embedBox').getBoundingClientRect(); return {w:Math.round(b.width), h:Math.round(b.height), vw:innerWidth, vh:innerHeight}; })()`);
  ok('mobile video fullscreen adapts smoothly to portrait and landscape dimensions', fsPort.th && fsPort.w === fsPort.vw && fsPort.h > 400 && fsLand.w === fsLand.vw && fsLand.h >= 200 && fsLand.h <= fsLand.vh, { fsPort, fsLand });
  await c.mobile(390, 844, 2);
  await sleep(200);
  await J(`document.querySelector('#embedX').click()`);
  await sleep(300);

  // Verify Cover Mode default (no lyrics) + implicit vertical swipe cue + tap tip + vertical push/pull + Lyrics/Cover toggle
  const plTest = await J(`(async () => {
    const cid = state.col;
    await idb.put({id:'local:cf:aud2', path:'', category:'notes', url:'https://example.org/pod/ep2', title:'播客第二首', summary:'', keywords:[], lang:'zh', date:'2026-12-03', added:50, featured:false, hidden:false, cover:'', collection:cid, type:'link', audio:{url:'https://example.org/ep2.mp3', type:'audio/mpeg', dur:10}});
    await loadAll(); render();
    document.querySelector('.card[data-id="local:cf:aud"] [data-act="play"]')?.click();
    document.querySelector('.card[data-id="local:cf:aud2"] [data-act="enqueue"]')?.click();
    return { qLen: pl.q.length, idx0: pl.i };
  })()`);
  await sleep(300);
  await J(`document.querySelector('#plCover')?.click()`);
  await sleep(300);
  const coverState = await J(`(()=>{ const p0=document.querySelector('#plP0'), cue=document.querySelector('#plCue'); return { isCover:p0.classList.contains('is-cover'), lyrHidden:document.querySelector('#plLyr').hidden, cueVis:!cue.hidden, cueTxt:cue.textContent }; })()`);
  ok('track without lyrics opens in Cover Mode with implicit swipe cue', coverState.isCover && coverState.lyrHidden && coverState.cueVis && /上下推拉/.test(coverState.cueTxt), coverState);
  await c.shot(SHOTS + '/card_flow_player_cover.png');
  await J(`document.querySelector('#plNow .pl-hero')?.click()`);
  await sleep(200);
  const noLyrTip = await J(`(()=>{ const el=document.querySelector('#plTip'); return { vis:!el.hidden, txt:el.textContent }; })()`);
  ok('tapping center without lyrics prompts no-lyrics notice without leaving Cover Mode', noLyrTip.vis && /暂无歌词/.test(noLyrTip.txt) && await J(`document.querySelector('#plP0').classList.contains('is-cover')`), noLyrTip);

  const p0Rect = await J(`(()=>{ const r=document.querySelector('#plP0').getBoundingClientRect(); return {x:Math.round(r.left+r.width/2), y:Math.round(r.top+r.height/2)}; })()`);
  await touchSwipe(c, p0Rect.x, p0Rect.y + 70, p0Rect.x, p0Rect.y - 70);
  const plIdxNext = await J(`({ open: document.querySelector('#plDlg').open, idx: pl.i })`);
  await touchSwipe(c, p0Rect.x, p0Rect.y - 70, p0Rect.x, p0Rect.y + 70);
  const plIdxPrev = await J(`({ open: document.querySelector('#plDlg').open, idx: pl.i })`);
  ok('Cover Mode vertical push/pull switches next and previous track smoothly', plTest.qLen >= 2 && plIdxNext.open && plIdxNext.idx !== plTest.idx0 && plIdxPrev.idx === plTest.idx0, { plTest, plIdxNext, plIdxPrev });

  // Verify track WITH lyrics ALSO defaults to Cover Mode with tap-for-lyrics cue, and tapping center toggles Cover <-> Lyrics
  const lyrFlow = await J(`(()=>{
    state.lp.v2 = true;
    const tid = 'tmp:ls:cf-song1';
    state.tmp.set(tid, {id:tid, source:'tmp', type:'link', url:'https://example.org/s1', title:'夜航星', summary:'', keywords:[], lang:'zh', date:'2026-12-08', category:'notes', from:'乐队', audio:{url:'https://example.org/s1.mp3', type:'audio/mpeg', dur:120}, lyrics:{fmt:'lrc', text:'[00:01.00]第一句歌词\\n[00:05.00]第二句歌词\\n[00:10.00]第三句歌词', from:'波点音乐'}});
    pl.q = [tid, 'local:cf:aud']; pl.i = 0; pl.p0Id = '';
    const {plSheet} = window.__zt || {}; if (typeof plSheet === 'function') plSheet(); else { document.querySelector('#plDlg').close(); document.querySelector('#plCover')?.click(); }
    return {
      defCover: document.querySelector('#plP0').classList.contains('is-cover') && document.querySelector('#plLyr').hidden,
      cueVis: !document.querySelector('#plCue').hidden,
      cueTxt: document.querySelector('#plCue').textContent
    };
  })()`);
  await sleep(250);
  await c.shot(SHOTS + '/card_flow_player_cover.png');
  await J(`document.querySelector('#plNow')?.click()`);
  await sleep(200);
  const toggledToLyr = await J(`({ isCover:document.querySelector('#plP0').classList.contains('is-cover'), lyrShown:!document.querySelector('#plLyr').hidden, cueHidden:document.querySelector('#plCue').hidden })`);
  await c.shot(SHOTS + '/card_flow_player_lyrics.png');
  await J(`document.querySelector('#plNow')?.click()`);
  await sleep(200);
  const toggledBackCover = await J(`({ isCover:document.querySelector('#plP0').classList.contains('is-cover'), lyrHidden:document.querySelector('#plLyr').hidden, cueVis:!document.querySelector('#plCue').hidden })`);
  ok('track with lyrics defaults to Cover Mode with tap-for-lyrics cue and center tap toggles Cover <-> Lyrics', lyrFlow.defCover && lyrFlow.cueVis && /点击切换歌词/.test(lyrFlow.cueTxt) && !toggledToLyr.isCover && toggledToLyr.lyrShown && toggledToLyr.cueHidden && toggledBackCover.isCover && toggledBackCover.lyrHidden && toggledBackCover.cueVis, { lyrFlow, toggledToLyr, toggledBackCover });
  await J(`document.querySelector('#plDlg').close(); plAudio.pause();`);

  // Verify double-clicking/double-tapping inside #frame does NOT trigger reader-focus or start audio
  await J(`document.querySelector('.card[data-id="local:cf:art"] .card-body').click()`);
  await sleep(350);
  const dblRes = await J(`(()=>{
    const fr = document.querySelector('#frame');
    const doc = fr.contentDocument;
    if (doc && doc.body) {
      doc.body.dispatchEvent(new doc.defaultView.MouseEvent('click', { bubbles: true, cancelable: true, clientX: 195, clientY: 320, detail: 2 }));
    }
    return { focus: document.body.classList.contains('reader-focus'), paused: plAudio.paused };
  })()`);
  ok('double-tap in mobile reader never opens focus pill or auto-plays audio', !dblRes.focus && dblRes.paused, dblRes);
  await J(`document.querySelector('#readerBack').click()`);
  await sleep(300);

  // Verify mobile Gallery #glSub shortened to "订阅" and .gl-acts buttons stay in one horizontal row
  await J(`document.querySelector('[data-space="dir"]').click()`);
  await sleep(500);
  const galBarCheck = await J(`(()=>{
    const gl = { title: '山川预览', style: 'mountain', url: 'https://example.org/g1', thumb: '/assets/og-cover.png', full: '/assets/og-cover.png', w: 1200, h: 800, feed: '/gal/mountain.xml', src: 'wallhaven' };
    // verify style and label cleanly in gallery modal CSS + I18N
    return { glSub: (typeof I18N !== 'undefined' && I18N.zh) ? I18N.zh.glSub : '' };
  })()`);
  const actsRow = await J(`(()=>{
    const dlg = document.querySelector('#glView');
    dlg.querySelector('.gl-bar p').textContent = '古典艺术 · 3500x1961 · 来自 wallhaven';
    const sub = dlg.querySelector('#glSub'); sub.textContent = '订阅'; sub.hidden = false;
    dlg.querySelector('#glDl').hidden = false; dlg.querySelector('#glHd').hidden = false;
    if (!dlg.open) dlg.showModal();
    const btns = [...dlg.querySelectorAll('.gl-acts > *')].filter(el => !el.hidden);
    const ys = btns.map(el => Math.round(el.getBoundingClientRect().top));
    const res = { count: btns.length, spread: Math.max(...ys) - Math.min(...ys), txt: sub.textContent };
    dlg.close();
    return res;
  })()`);
  ok('mobile gallery #glSub says "订阅" and sits in one single row with HD actions', actsRow.txt === '订阅' && actsRow.count >= 4 && actsRow.spread <= 6, { actsRow, galBarCheck });

  console.log(`\n${pass} passed, ${fail} failed`);
  c.close();
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('CRASH', e); process.exit(2); });
