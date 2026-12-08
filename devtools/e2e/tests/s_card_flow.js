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

async function swipeUp(c, x, y1, y2) {
  await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: y1 }] });
  for (let i = 1; i <= 6; i++) {
    await c.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: Math.round(y1 + (y2 - y1) * i / 6) }] });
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
  ok('next from gallery opens Embed Dialog cleanly with Card Flow bar', await J(`!document.querySelector('#shelfGalleryDlg')?.open && document.querySelector('#embedDlg').open && !document.querySelector('#embedFlow').hidden && document.querySelector('#embedFlowPos').textContent === '3 / 5'`));

  await J(`document.querySelector('#embedNext').click()`);
  await sleep(350);
  ok('next from video embed opens audio Card Stage without auto-playing', await J(`!document.querySelector('#embedDlg').open && !document.querySelector('#reader').hidden && !document.querySelector('#rCardStage').hidden && state.readingId === 'local:cf:aud' && plAudio.paused && !!document.querySelector('#rCardStage [data-flow-play]')`));
  await c.shot(SHOTS + '/card_flow_stage_desktop.png');

  // Open desktop All-Cards Drawer (#rFlowDrawer) by clicking #readerPos
  await J(`document.querySelector('#readerPos').click()`);
  await sleep(250);
  const drawerDesk = await J(`({open: document.querySelector('#rFlowDrawer').open, count: document.querySelectorAll('#flowDrawerList .flow-card').length, cur: document.querySelector('#flowDrawerList .flow-card[aria-current="true"]')?.dataset.flowPick})`);
  ok('desktop clicking position pill opens All-Cards Stream Drawer', drawerDesk.open && drawerDesk.count === 5 && drawerDesk.cur === 'local:cf:aud', drawerDesk);
  await J(`document.querySelector('#flowDrawerList .flow-card[data-flow-pick="local:cf:art"]').click()`);
  await sleep(350);
  ok('picking a card in Stream Drawer jumps back to that card', await J(`!document.querySelector('#rFlowDrawer').open && !document.querySelector('#reader').hidden && state.readingId === 'local:cf:art' && document.querySelector('#rCardStage').hidden`));
  await J(`document.querySelector('#readerBack').click()`);
  await sleep(300);

  // Switch to Discover and verify whole-card click on directory card
  await J(`document.querySelector('[data-space="dir"]').click()`);
  await sleep(700);
  const dirCheck = await J(`(()=>{ const c=document.querySelector('#dirReco .xcard[data-did], #grid .xcard[data-did]'); if(!c) return null; const t=c.querySelector('.sum, .xbody, .xmeta'); if(!t) return {noTarget:true}; t.click(); return {did:c.dataset.did}; })()`);
  await sleep(600);
  ok('Discover whole-card body click opens reader/embed/card stage', dirCheck && dirCheck.did && (await J(`!document.querySelector('#reader').hidden || document.querySelector('#embedDlg').open`)), dirCheck);
  await J(`if(!document.querySelector('#reader').hidden) document.querySelector('#readerBack').click(); if(document.querySelector('#embedDlg').open) document.querySelector('#embedDlg').close();`);
  await sleep(300);

  // Mobile 390x844: verify swipe-up gesture on #readerMobileNav opens #rFlowDrawer
  await c.mobile(390, 844, 2);
  await J(`document.querySelector('[data-space="mine"]').click()`);
  await sleep(350);
  await J(`document.querySelector('.card[data-id="local:cf:aud"] .card-body').click()`);
  await sleep(400);
  const mNav = await J(`(() => { const el=document.querySelector('#readerMobileNav'), r=el.getBoundingClientRect(); return {vis:el.offsetParent!==null, pos:document.querySelector('#readerMobilePos').textContent, x:Math.round(r.left+r.width/2), y:Math.round(r.top+r.height/2)}; })()`);
  ok('mobile reader shows Card Flow nav bar with position', mNav.vis && mNav.pos === '4 / 5', mNav);
  await swipeUp(c, mNav.x, mNav.y, mNav.y - 110);
  const drawerMob = await J(`({open: document.querySelector('#rFlowDrawer').open, count: document.querySelectorAll('#flowDrawerList .flow-card').length, sw: document.documentElement.scrollWidth, vw: innerWidth})`);
  ok('mobile upward swipe on nav bar opens All-Cards Stream Drawer cleanly', drawerMob.open && drawerMob.count === 5 && drawerMob.sw <= drawerMob.vw, drawerMob);
  await c.shot(SHOTS + '/card_flow_drawer_mobile.png');

  await J(`document.querySelector('#flowDrawerList .flow-card[data-flow-pick="local:cf:art"]').click()`);
  await sleep(400);
  ok('tapping card in mobile Stream Drawer switches content and closes drawer', await J(`!document.querySelector('#rFlowDrawer').open && state.readingId === 'local:cf:art' && !document.querySelector('#reader').hidden`));

  console.log(`\n${pass} passed, ${fail} failed`);
  c.close();
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('CRASH', e); process.exit(2); });
