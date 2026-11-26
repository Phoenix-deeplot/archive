// e2e: "what to watch" has ONE header for its two tabs: the heading, then ONE row: 全部 | the platforms | 图集 (names only: no numbers, no time button, no sort button, no cards / rows button), the same on both;
// only what is below it changes, and it changes without a blank: the old wall stays (dimmed) or boxes of the proportions of a wall stand there until the new pictures have come. The galleries show all of
// their pictures, the hottest first (what a reader chose before, a window or a way to sort, is not read); a search and my likes work as before. A picture of a host that cannot be reached comes through the relay
// of the service (the tile and the standard picture, never the high-definition one) and falls back to its own address when the relay does not answer.
// (demo app :8820, fake services :8840 (its /api/img is the relay, /__img says what it was asked), headless Edge)
const fs = require('fs');
const { connect, sleep } = require('../cdp');
const O = require('../paths').DIST + '/';
const BASE = 'http://127.0.0.1:8820/', GAL = O + 'dir/gallery/', SVC = 'http://127.0.0.1:8840';
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('PASS', name); } else { fail++; console.log('FAIL', name, extra === undefined ? '' : JSON.stringify(extra).slice(0, 700)); } };

const PIC = 'https://127.0.0.1:9/p/', WH = 'https://th.wallhaven.cc/lg/zz/';
// landscape: 60 pictures, 14 of today, 14 more of the week, 16 more of the month, 16 only in "all" (every window holds 12 or more); mountain: 20 pictures, 3 of today, 5 of the week (every window holds less than 12)
const rOf = (style, i) => style === 'landscape' ? (i < 14 ? 'd' : i < 28 ? 'w' : i < 44 ? 'm' : '') : (i < 3 ? 'd' : i < 8 ? 'w' : '');
const pics = (style, n, host) => Array.from({ length: n }, (_, i) => ({ id: 'wh-' + style + i, src: host + style + i + '.jpg', mid: host + style + i + '_mid.jpg', hd: host + style + i + '_hd.jpg', w: i % 3 ? 1600 : 1200, h: 900, title: style + ' picture ' + i,
  link: 'https://example.org/' + style + '/' + i, d: '2026-11-' + String(1 + i % 9).padStart(2, '0'), s: 100 - i, f: 'wallhaven-' + style, st: style, ...(rOf(style, i) ? { r: rOf(style, i) } : {}) }));
const STYLES = [{ id: 'landscape', zh: '风景', en: 'Landscapes', group: 'nature', syn: ['风景', 'landscape'], n: 60 }, { id: 'mountain', zh: '山川', en: 'Mountains', group: 'nature', syn: ['山', '山川', 'mountain'], n: 20 }];
const writeGal = (host) => {
  fs.mkdirSync(GAL, { recursive: true });
  const all = [];
  STYLES.forEach(s => { const its = pics(s.id, s.n, s.id === 'mountain' ? host : PIC); all.push(...its); fs.writeFileSync(GAL + 'items-' + s.id + '.json', JSON.stringify({ v: 1, style: s.id, items: its })); });
  fs.writeFileSync(GAL + 'hot.json', JSON.stringify({ v: 1, items: all.filter((x, i) => i % 2 === 0).slice(0, 40) }));
  fs.writeFileSync(GAL + 'index.json', JSON.stringify({ v: 1, generated: '2026-11-11', tier: 'all', total: all.length, styles: STYLES, sources: [{ id: 'wallhaven', name: 'wallhaven', home: 'https://wallhaven.cc/', n: 80 }] }));
};

(async () => {
  const c = await connect(9444, { newShell: true });
  const settle = await require('../settle')(c);
  c.autoDialog(true);
  const errs = [];
  c.on(m => { if (m.method === 'Runtime.exceptionThrown') errs.push(JSON.stringify(m.params.exceptionDetails.exception && m.params.exceptionDetails.exception.description || m.params.exceptionDetails.text).slice(0, 300)); });
  await c.send('Network.enable'); await c.send('Network.setCacheDisabled', { cacheDisabled: true });
  const J = expr => c.js(`(()=>{ const {state,idb,LS,render}=window.__zt||{}; return eval(${JSON.stringify(expr)}); })()`);
  const fresh = async (path = 'watch/gallery/', w = 1280, h = 900, phone = false, lang = 'zh') => {
    if (phone) await c.mobile(w, h, 2); else await c.desktop(w, h, 1);
    await c.goto('about:blank', 200); await c.clearSite('http://127.0.0.1:8820'); await c.goto(BASE + '?lang=' + lang + '&shell=2', 0); await settle(1500);
    await J(`localStorage.setItem('archive.intro','1'); localStorage.setItem('archive.ver', JSON.stringify('2026-10-22')); localStorage.setItem('archive.dirIntroOff','1'); localStorage.setItem('archive.guideTipOff','1')`);
    await c.goto(BASE + path, 0); await settle(3200);
  };
  const click = async sel => { await J(`document.querySelector(${JSON.stringify(sel)}).click()`); await settle(700); };
  const row = () => J(`(()=>{ const R=e=>{ const r=e.getBoundingClientRect(); return {l:Math.round(r.left), r:Math.round(r.right), t:Math.round(r.top), b:Math.round(r.bottom)}; };
    const w=document.querySelector('#watchSeg'), seg=w.querySelector('.gl-seg'), h=document.querySelector('#viewTitle'), vis=s=>[...document.querySelectorAll(s)].some(e=>e.offsetParent);
    return { hidden:w.hidden, seg:seg&&R(seg), title:R(h), titleText:h.textContent, tabs:[...w.querySelectorAll('.gl-seg a')].map(a=>a.childNodes[0].textContent+':'+a.getAttribute('aria-selected')).join(), tabsText:seg ? seg.innerText.replace(/\\s+/g,' ').trim() : '', n:w.querySelectorAll('.gl-seg a .n').length,
      ctl:{ time:vis('.tbtn,[data-dspan]'), sort:vis('#sortBtn,.sort-btn,[data-gl-sort]'), view:vis('#viewBtn'), lang:vis('#langFilter'), box:vis('#ctlBox'), right:!!w.querySelector('.ws-r') },
      sub:document.querySelector('#viewSub').querySelectorAll('.dspans').length, over:document.documentElement.scrollWidth-document.documentElement.clientWidth }; })()`);
  const wall = () => J(`({ list: state.gl.list.length, shown: document.querySelectorAll('.gl-wall .gl-tile:not(.sk)').length, busy: !!document.querySelector('.gl-wall.is-busy'), sk: !!document.querySelector('.gl-wall.is-sk'), none: !!document.querySelector('.gl-state'), span: state.gl.spanNow })`);
  const img = () => fetch(SVC + '/__img').then(r => r.json());
  const imgReset = (mode = 'ok') => fetch(SVC + '/__img?reset=1&mode=' + mode).then(r => r.json());

  try { const DJ = O + 'dir/directory.json', d = JSON.parse(fs.readFileSync(DJ, 'utf8')); if (d.img_api !== undefined) { delete d.img_api; fs.writeFileSync(DJ, JSON.stringify(d)); } } catch (e) { /* no demo directory yet */ }          // (gallery_preview.py switches the relay off in the demo; this test needs it as the demo has it: the relay of the fake service)
  writeGal(PIC); await imgReset();

  // ------------------------------------------------ the same header on both tabs
  await fresh('watch/gallery/');
  const G1 = await row();
  await click('.gl-seg a[data-wtab=""]'); await settle(1200);
  const V1 = await row();
  ok('one heading: 看什么 on both tabs, in the same place', G1.titleText === '看什么' && V1.titleText === '看什么' && G1.title.t === V1.title.t && G1.title.l === V1.title.l, [G1.title, V1.title]);
  ok('one row: 全部 | the platforms | 图集, in the same place on both tabs (the same top and the same left)', !G1.hidden && !V1.hidden && G1.seg.t === V1.seg.t && G1.seg.l === V1.seg.l, [G1, V1]);
  ok('the row says which tab is on (图集 on the galleries, 全部 on the videos)', /^全部:false,.*图集:true$/.test(G1.tabs) && /^全部:true,.*图集:false$/.test(V1.tabs), [G1.tabs, V1.tabs]);
  ok('the tabs are names only: no number in them (no "全部 20", no count of the galleries)', G1.n === 0 && V1.n === 0 && !/\d/.test(G1.tabsText) && !/\d/.test(V1.tabsText), [G1.tabsText, V1.tabsText, G1.n]);
  ok('no time button, no sort button, no cards / rows button, no language box, nothing at the right of the tabs: on the videos and on the galleries', JSON.stringify(G1.ctl) === JSON.stringify({ time: false, sort: false, view: false, lang: false, box: false, right: false }) && JSON.stringify(V1.ctl) === JSON.stringify(G1.ctl) && V1.sub === 0 && G1.sub === 0, [G1.ctl, V1.ctl]);
  const VR = await J(`(()=>{ const T=s=>{ const e=document.querySelector(s); return e && e.offsetParent ? Math.round(e.getBoundingClientRect().top) : null; }; return { seg:T('#watchSeg .gl-seg'), chips:document.querySelector('#dirBar').hidden, cards:document.querySelectorAll('#grid .dcard, #grid .card').length }; })()`);
  ok('the videos: the row of the tabs is all there is above them (the row of chips under it is gone)', VR.seg !== null && VR.chips === true, VR);
  // a page of one program under "what to watch": the same row, no controls, no name-tag under the heading
  const SH = await J(`(()=>{ const id=[...state.shelfMap.keys()][0]; state.dShelf=id; render(); const T=s=>{ const e=document.querySelector(s); return e && e.offsetParent ? Math.round(e.getBoundingClientRect().top) : null; }; const r={ seg:T('#watchSeg .gl-seg'), sort:T('#sortBtn'), view:T('#viewBtn'), chip:!!document.querySelector('#viewSub [data-clear="dshelf"]'), time:!!document.querySelector('.tbtn') }; return r; })()`);
  ok('a page of one program (under the videos): the tabs only (no sort, no cards / rows button, no time), and no name-tag under the heading', SH.seg !== null && SH.sort === null && SH.view === null && SH.chip === false && SH.time === false, SH);
  await J(`(()=>{ state.dShelf=''; render(); })()`); await sleep(400);
  // the row does not blink when the tab changes: the box of the row is the same one
  await click('.gl-seg a[data-dlanding="gallery"]'); await settle(1200);
  const B1 = await row();
  ok('back on the galleries: the row stands where it stood, the heading too', JSON.stringify(B1.seg) === JSON.stringify(V1.seg) && B1.titleText === '看什么' && B1.title.t === V1.title.t, [B1, V1]);

  // ------------------------------------------------ the galleries show all of their pictures (no time window)
  await click('[data-gl-group="nature"]'); await click('[data-gl-style="landscape"]');
  const W1 = await wall();
  ok('landscape: all 60 pictures are in the list (no window of a day or a week narrows it), the wall shows the first 40, and the hottest is first', W1.list === 60 && W1.shown === 40 && await J(`state.gl.list[0].id`) === 'wh-landscape0', W1);
  await click('[data-gl-style="mountain"]');
  ok('mountain: its 20 pictures', (await wall()).list === 20);
  await click('[data-gl-style="landscape"]'); await settle(500);
  await J(`const i=document.querySelector('#q'); i.value='风景'; i.dispatchEvent(new Event('input',{bubbles:true}))`); await settle(1500);
  const S = await wall();
  ok('a search: all 60 pictures of 风景, and still no time or sort button', S.list === 60 && JSON.stringify((await row()).ctl) === JSON.stringify({ time: false, sort: false, view: false, lang: false, box: false, right: false }), S);
  await J(`const i=document.querySelector('#q'); i.value=''; i.dispatchEvent(new Event('input',{bubbles:true}))`); await settle(1200);
  await J(`state.gl.likes={'wh-landscape0':{id:'wh-landscape0',src:'${PIC}landscape0.jpg',mid:'${PIC}landscape0_mid.jpg',hd:'${PIC}landscape0_hd.jpg',w:1600,h:900,title:'x',link:'https://example.org/l',d:'2026-11-01',s:90,f:'wallhaven-landscape',st:'landscape',m:false,at:1}}; render()`); await settle(900);
  await click('[data-gl-group="mine"]'); await settle(500);
  ok('my likes: the one liked picture', (await wall()).list === 1);
  await J(`state.gl.likes={}; LS.set('glLikes',{}); 1`);
  // what a reader chose before (a window of a day, the newest first) is not read: the page has no button to change it back
  await J(`LS.set('dirSpan',{gallery:'day',video:'day'}); LS.set('glSort','new'); 1`);
  await c.goto(BASE + 'watch/gallery/', 0); await settle(3200);
  await click('[data-gl-group="nature"]'); await click('[data-gl-style="landscape"]');
  ok('after a reload with an old choice stored (today only, newest first): still all 60, the hottest first', (await wall()).list === 60 && await J(`state.gl.list[0].id`) === 'wh-landscape0');
  await J(`LS.set('dirSpan',{}); LS.set('glSort','hot'); 1`);

  // ------------------------------------------------ no blank while the pictures of another style come
  await click('[data-gl-group="nature"]');
  await J(`window.__of=window.fetch; window.fetch=function(u){ const a=arguments; if(/items-/.test(String(u))) return new Promise(r=>setTimeout(()=>r(window.__of.apply(window,a)),900)); return window.__of.apply(window,a); }; state.gl.files.clear(); 1`);
  await J(`document.querySelector('[data-gl-style="mountain"]').click()`); await sleep(250);
  const mid = await wall();
  ok('while the new pictures are on their way the old wall stays (dimmed): no "nothing found" line, no empty page', mid.busy && mid.shown > 0 && !mid.none, mid);
  await sleep(1500);                                                                                // (a timer, not a request: settle() would not wait for it)
  const done = await wall();
  ok('and then the new wall is there (not dimmed)', !done.busy && done.shown > 0 && done.list > 0, done);
  await J(`state.gl.group='m'; state.gl.group=''; state.gl.list=[]; state.gl.files.clear(); document.querySelector('[data-gl-style="landscape"]') && 0; 1`);
  await J(`document.querySelector('[data-gl-group="nature"]').click()`); await sleep(250);
  const sk = await wall();
  ok('with nothing to show yet there are boxes of the proportions of a wall (and no "nothing found" line)', (sk.sk || sk.busy) && !sk.none, sk);
  await sleep(1500);
  await J(`window.fetch=window.__of; 1`);

  // ------------------------------------------------ a phone: the row is one row
  await fresh('watch/gallery/', 375, 812, true);
  const P = await row();
  ok('a phone: the tabs (全部 | the platforms | 图集, the names only) are one row, nothing wider than the screen, no control beside them', !P.hidden && P.over <= 0 && P.seg.r <= 375 && P.n === 0 && !/\d/.test(P.tabsText) && P.ctl.time === false && P.ctl.sort === false && P.ctl.view === false, P);
  await click('.gl-seg a[data-wtab=""]'); await settle(1200);
  const PV = await row();
  ok('a phone: the same row on the videos (the tabs in the same place, nothing wider than the screen)', JSON.stringify(PV.seg) === JSON.stringify(P.seg) && PV.over <= 0 && PV.ctl.time === false && PV.ctl.sort === false, [P, PV]);

  // ------------------------------------------------ the relay of the thumbnails
  writeGal(WH); await imgReset();
  await fresh('watch/gallery/', 1280, 900, false);
  await click('[data-gl-group="nature"]'); await click('[data-gl-style="mountain"]'); await settle(1500);
  const rel = await J(`(()=>{ const im=[...document.querySelectorAll('.gl-tile img')]; return { n: im.length, viaRelay: im.filter(i=>i.src.startsWith('http://127.0.0.1:8840/api/img?u=')).length, kept: im.filter(i=>i.dataset.o && i.dataset.o.startsWith('https://th.wallhaven.cc/')).length, ok: im.filter(i=>i.classList.contains('ok')).length }; })()`);
  ok('the tiles of a host that cannot be reached come through the relay of the service (the address of the picture is its parameter)', rel.n > 0 && rel.viaRelay === rel.n && rel.kept === rel.n, rel);
  ok('the pictures came (the relay answered) and fade in', rel.ok === rel.n, rel);
  const log = (await img()).log;
  ok('the relay was asked for the tiles only: addresses of the listed host, none of the high-definition ones', log.length >= rel.n && log.every(u => u.startsWith('https://th.wallhaven.cc/') && !/_hd\./.test(u)), log.slice(0, 3));
  await click('.gl-tile'); await settle(1200);
  const viewer = (await img()).log;
  ok('the viewer asks the relay for the standard picture, and for the high definition nothing before "高清" is pressed', viewer.some(u => /_mid\./.test(u)) && !viewer.some(u => /_hd\./.test(u)), viewer.slice(-4));
  await J(`document.querySelector('#glClose').click()`); await sleep(200);
  // the relay does not answer: the picture's own address
  writeGal(WH.replace('/zz/', '/yy/')); await imgReset('fail');                                    // (other addresses and a fresh page: a picture that the browser already holds in memory is not asked for again)
  await fresh('watch/gallery/', 1280, 900, false);
  await click('[data-gl-group="nature"]');
  await J(`document.querySelector('[data-gl-style="mountain"]').click()`);
  let back;
  for (let k = 0; k < 14; k++) { await sleep(500); back = await J(`(()=>{ const im=[...document.querySelectorAll('.gl-tile img')].filter(i=>i.getBoundingClientRect().top<innerHeight); return { n: im.length, own: im.filter(i=>i.src.startsWith('https://th.wallhaven.cc/') && i.dataset.t==='1').length, sample: im.slice(0,2).map(i=>i.src.slice(0,70)+'|'+i.dataset.t) }; })()`); if (back.n > 0 && back.own === back.n) break; }
  ok('when the relay does not answer, each tile (that is in view: the others are not asked for yet) asks for the picture at its own address (once)', back.n > 0 && back.own === back.n, back);
  await imgReset('ok');

  // ------------------------------------------------ English
  writeGal(PIC);
  await fresh('watch/gallery/', 1280, 900, false, 'en');
  const E = await row();
  ok('English: the same row (All | the platforms | Galleries), the same heading', E.titleText === 'What to watch' && /^All:/.test(E.tabs) && /Galleries:true$/.test(E.tabs) && E.ctl.time === false && E.ctl.sort === false, E);

  ok('no script errors in the whole run', errs.length === 0, errs);
  fs.rmSync(GAL, { recursive: true, force: true });                                              // (the made-up galleries are taken away: the demo goes back to what it was)
  console.log(`\n${pass} passed, ${fail} failed`);
  c.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
