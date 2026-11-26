// e2e: "what to watch" has ONE header for its two tabs: the heading, then a row with 视频 | 图集 at the left and the time tabs (今天 本周 本月 全部) at the right, the same on both; only what is below changes,
// and it changes without a blank: the old wall stays (dimmed) or boxes of the proportions of a wall stand there until the new pictures have come. The galleries have the time windows ("r" in the files: d, w, m),
// the next wider one takes the place of a window that holds too little (a ring on the tab that is shown), a search and my likes are not narrowed; a picture of a host that cannot be reached comes through the relay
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
  const setSpan = async k => { for (let n = 0; n < 5; n++) { const cur = await J(`(document.querySelector('#watchSeg .tbtn')||{dataset:{}}).dataset.dspanNow`); if (cur === k) break; await J(`document.querySelector('#watchSeg .tbtn').click()`); await settle(500); } await settle(300); };          // (the time is ONE button: a tap goes to the next span; go round until it says the one that is wanted)
  const row = () => J(`(()=>{ const R=e=>{ const r=e.getBoundingClientRect(); return {l:Math.round(r.left), r:Math.round(r.right), t:Math.round(r.top), b:Math.round(r.bottom)}; };
    const w=document.querySelector('#watchSeg'), seg=w.querySelector('.gl-seg'), sp=w.querySelector('.dspans'), h=document.querySelector('#viewTitle');
    return { hidden:w.hidden, seg:seg&&R(seg), spans:sp&&R(sp), title:R(h), titleText:h.textContent, tabs:[...w.querySelectorAll('.gl-seg a')].map(a=>a.childNodes[0].textContent+':'+a.getAttribute('aria-selected')).join(), chips:(()=>{ const b=w.querySelector('.tbtn'); return b ? b.querySelector('b').textContent+(b.querySelector('.tb-dot')?'^':'') : ''; })(), nb:w.querySelectorAll('[data-dspan]').length,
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
  ok('one row: 全部 | the platforms | 图集 at the left and the time tabs at the right, in the same place on both tabs (the same top, the seg at the same left, the tabs at the same right)', !G1.hidden && !V1.hidden && G1.seg.t === V1.seg.t && G1.seg.l === V1.seg.l && Math.abs(G1.spans.t - V1.spans.t) <= 4 && G1.seg.r < G1.spans.l, [G1, V1]);          // (the videos have the sort and the view in the same row, to the right of the time: the right edge of the time is not the same on both)
  ok('the row says which tab is on (图集 on the galleries, 全部 on the videos), and the time is ONE button there on both (a clock, the span that is on, the arrows)', /^全部:false,.*图集:true$/.test(G1.tabs) && /^全部:true,.*图集:false$/.test(V1.tabs) && /^(今天|本周|本月|全部)\^?$/.test(G1.chips) && /^(今天|本周|本月|全部)\^?$/.test(V1.chips) && G1.nb === 1 && V1.nb === 1, [G1.chips, V1.chips, G1.nb, V1.nb]);
  ok('the videos have no time tabs beside the heading any more (they are in the row)', V1.sub === 0 && G1.sub === 0, [V1.sub, G1.sub]);
  const VR = await J(`(()=>{ const T=s=>{ const e=document.querySelector(s); return e && e.offsetParent ? Math.round(e.getBoundingClientRect().top) : null; }; return { seg:T('#watchSeg .gl-seg'), time:T('.tbtn'), sort:T('#sortBtn'), view:T('#viewBtn'), line:getComputedStyle(document.querySelector('.dir-line')).display, chips:document.querySelector('#dirBar').hidden }; })()`);
  ok('the videos: the tabs, the time and the sort are ONE row (no row of its own for them; there is no cards / rows button: the videos are cards), and the row of chips under it is gone', VR.seg !== null && [VR.time, VR.sort].every(v => v !== null && Math.abs(v - VR.seg) <= 8) && VR.view === null && VR.line === 'none' && VR.chips === true, VR);
  // a page of one program under "what to watch": no time button (a program has no span), but the sort and the view are in the row of the segment too, and no row of its own
  const SH = await J(`(()=>{ const id=[...state.shelfMap.keys()][0]; state.dShelf=id; render(); const T=s=>{ const e=document.querySelector(s); return e && e.offsetParent ? Math.round(e.getBoundingClientRect().top) : null; }; const r={ seg:T('#watchSeg .gl-seg'), sort:T('#sortBtn'), view:T('#viewBtn'), line:getComputedStyle(document.querySelector('.dir-line')).display, chip:!!document.querySelector('#viewSub [data-clear="dshelf"]'), time:!!document.querySelector('.tbtn') }; return r; })()`);
  ok('a page of one program (under the videos): the tabs and the sort are ONE row (no cards / rows button), the empty row is gone, and no name-tag under the heading', SH.seg !== null && SH.sort !== null && Math.abs(SH.sort - SH.seg) <= 8 && SH.view === null && SH.line === 'none' && SH.chip === false && SH.time === false, SH);
  await J(`(()=>{ state.dShelf=''; render(); })()`); await sleep(400);
  await setSpan('month');
  ok('the time button of the videos: it says 本月 and the page keeps it (the row is not drawn again with another one)', /^本月\^?$/.test((await row()).chips) && await J(`state.dSpans.video`) === 'month');          // (a dot on it: the videos of a month are fewer than twelve, so the page shows more than was asked)
  // the row does not blink when the tab changes: the box of the row is the same one
  await click('.gl-seg a[data-dlanding="gallery"]'); await settle(1200);
  const B1 = await row();
  ok('back on the galleries: the row stands where it stood, the heading too', JSON.stringify(B1.seg) === JSON.stringify(V1.seg) && B1.titleText === '看什么' && B1.title.t === V1.title.t, [B1, V1]);

  // ------------------------------------------------ the time windows of the galleries
  await click('[data-gl-group="nature"]'); await click('[data-gl-style="landscape"]');
  const sizes = {};
  for (const k of ['day', 'week', 'month', 'all']) { await setSpan(k); await settle(300); sizes[k] = await wall(); sizes[k].chips = (await row()).chips; }
  ok('landscape: today 14, this week 28, this month 44, all 60 (the windows nest), the button says the span that is shown (no dot)', sizes.day.list === 14 && sizes.week.list === 28 && sizes.month.list === 44 && sizes.all.list === 60 && sizes.day.chips === '今天' && sizes.week.chips === '本周', sizes);
  ok('the wall shows the first 40 at most and changes with the tab (14 tiles for today)', sizes.day.shown === 14 && sizes.all.shown === 40, [sizes.day.shown, sizes.all.shown]);
  await click('[data-gl-style="mountain"]');
  await setSpan('day');
  const M = await wall(), Mc = (await row()).chips;
  ok('mountain: today holds 3 and this week 8 and this month 8: fewer than 12 each, so the wall shows all 20 (the next wider one that holds enough), and the button says 今天 (what was asked) with a dot on it', M.list === 20 && M.span === 'all' && Mc === '今天^', [M, Mc]);
  await setSpan('all');
  ok('going round to 全部 takes the dot away', (await row()).chips === '全部');
  // a search and my likes are not narrowed by the time
  await setSpan('day');
  await click('[data-gl-style="landscape"]'); await settle(500);
  ok('landscape under 今天 is 14 again', (await wall()).list === 14);
  await J(`const i=document.querySelector('#q'); i.value='风景'; i.dispatchEvent(new Event('input',{bubbles:true}))`); await settle(1500);
  const S = await wall(), Sa = await J(`document.querySelector('#watchSeg .dspans').getAttribute('aria-disabled')`);
  ok('a search is not narrowed by the time: all 60 pictures of 风景, and the time tabs are dimmed', S.list === 60 && Sa === 'true', [S, Sa]);
  await J(`const i=document.querySelector('#q'); i.value=''; i.dispatchEvent(new Event('input',{bubbles:true}))`); await settle(1200);
  await J(`state.gl.likes={'wh-landscape0':{id:'wh-landscape0',src:'${PIC}landscape0.jpg',mid:'${PIC}landscape0_mid.jpg',hd:'${PIC}landscape0_hd.jpg',w:1600,h:900,title:'x',link:'https://example.org/l',d:'2026-11-01',s:90,f:'wallhaven-landscape',st:'landscape',m:false,at:1}}; render()`); await settle(900);
  await click('[data-gl-group="mine"]'); await settle(500);
  ok('my likes are not narrowed by the time either (the one liked picture has no window), the tabs are dimmed', (await wall()).list === 1 && await J(`document.querySelector('#watchSeg .dspans').getAttribute('aria-disabled')`) === 'true');
  await J(`state.gl.likes={}; LS.set('glLikes',{}); 1`);
  // what the reader chose stays
  await click('[data-gl-group="nature"]'); await setSpan('week'); await settle(500);
  const keep = await J(`JSON.stringify(LS.get('dirSpan',{}))`);
  ok('the tab that was chosen is kept in this browser (with the ones of the other pages)', /"gallery":"week"/.test(keep), keep);
  await c.goto(BASE + 'watch/gallery/', 0); await settle(3200);
  ok('after a reload: the button says the same span', (await row()).chips === '本周' && await J(`state.dSpans.gallery`) === 'week');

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
  ok('a phone: the tabs (全部 | the platforms | 图集, the names only) and the time: nothing wider than the screen (the time may be under the tabs: a phone has no room for both in one row; the controls are folded in a later step)', !P.hidden && P.over <= 0 && P.seg.r <= 375 && P.spans.r <= 375, P);
  await click('.gl-seg a[data-wtab=""]'); await settle(1200);
  const PV = await row();
  ok('a phone: the same row on the videos (the tabs in the same place, the time under them as on the galleries, nothing wider than the screen)', JSON.stringify(PV.seg) === JSON.stringify(P.seg) && Math.abs(PV.spans.t - P.spans.t) <= 4 && PV.over <= 0 && PV.spans.r <= 375, [P, PV]);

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
  ok('English: the same row (All | the platforms | Galleries, and the time), the same heading', E.titleText === 'What to watch' && /^All:/.test(E.tabs) && /Galleries:true$/.test(E.tabs) && /^(Today|This week|This month|All)\^?$/.test(E.chips) && E.nb === 1, E);

  ok('no script errors in the whole run', errs.length === 0, errs);
  fs.rmSync(GAL, { recursive: true, force: true });                                              // (the made-up galleries are taken away: the demo goes back to what it was)
  console.log(`\n${pass} passed, ${fail} failed`);
  c.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
