// e2e: the side list is folded (a computer): the sections of the public space are SIX pills in the top bar (no "all", no dots, no counts), they switch the page, the page stands in the middle (no blank at
// the right), nothing changes when the side list is open, in my shelf, or on a phone; the same elements are moved (nothing is made twice).
// (demo app :8820, fake services :8840, headless Edge)
const { connect, sleep } = require('../cdp');
const { writeDir } = require('../dir_fixture.js');
const BASE = 'http://127.0.0.1:8820/', SVC = 'http://127.0.0.1:8840';
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('PASS', name); } else { fail++; console.log('FAIL', name, extra === undefined ? '' : JSON.stringify(extra).slice(0, 900)); } };
const get = p => fetch(SVC + p).then(r => r.json());

(async () => {
  const c = await connect(9444, { newShell: true });
  const settle = await require('../settle')(c);
  c.autoDialog(true, []);
  const errs = [];
  c.on(m => { if (m.method === 'Runtime.exceptionThrown') errs.push(JSON.stringify(m.params.exceptionDetails.exception && m.params.exceptionDetails.exception.description || m.params.exceptionDetails.text).slice(0, 300)); });
  await c.send('Network.enable'); await c.send('Network.setCacheDisabled', { cacheDisabled: true });
  const J = expr => c.js(`(()=>{ const {state,LS,render}=window.__zt||{}; return eval(${JSON.stringify(expr)}); })()`);
  const fresh = async (fold, lang = 'zh') => {
    await c.goto('about:blank', 200); await c.clearSite('http://127.0.0.1:8820'); await c.goto(BASE + '?lang=' + lang + '&shell=2', 0); await settle(1500);
    await J(`localStorage.setItem('archive.intro','1'); localStorage.setItem('archive.ver','"2026-10-22"'); localStorage.setItem('archive.dirIntroOff','1'); localStorage.setItem('archive.guideTipOff','1'); localStorage.setItem('archive.sideOff', ${fold ? "'1'" : "'0'"})`);
    await c.goto(BASE, 0); await settle(2800);
    await J(`document.querySelector('[data-space="dir"]').click()`); await settle(1500);
  };
  const look = () => J(`(()=>{
    const vis = e => !!e && e.offsetParent !== null && e.getBoundingClientRect().height > 0 && getComputedStyle(e).visibility !== 'hidden';
    const R = e => { const r = e.getBoundingClientRect(); return { l: Math.round(r.left), r: Math.round(r.right), t: Math.round(r.top), b: Math.round(r.bottom), w: Math.round(r.width), h: Math.round(r.height) }; };
    const cats = document.querySelector('#cats'), tt = document.querySelector('#topTabs'), top = document.querySelector('header.top'), main = document.querySelector('.main'), search = document.querySelector('.search');
    const btns = [...cats.querySelectorAll('.cat-btn')], shown = btns.filter(vis);
    const bar = R(top), tools = document.querySelector('.toolbar');
    const mainCs = getComputedStyle(main);
    const blocks = [...main.querySelectorAll('.dir-reco, .grid, .dir-bar, .view-head, .continue, #dirBar, #dirReco')].filter(vis).map(e => R(e));
    const wide = [...main.querySelectorAll('*')].filter(vis).filter(e => e.getBoundingClientRect().right > main.getBoundingClientRect().right - parseFloat(mainCs.paddingRight) + 1 && !e.closest('.q-hist, #qHist, [role=dialog], dialog, svg, .ad-rail, .fab-lbl, #noteFab') && getComputedStyle(e).position !== 'fixed').slice(0, 4).map(e => e.tagName + '#' + e.id + '.' + String(e.className).slice(0, 20));
    return { parent: cats.parentElement.id || cats.parentElement.className, ttShown: vis(tt), shown: shown.map(b => b.innerText.trim()), hrefs: shown.map(b => b.getAttribute('href') || b.dataset.dtype || ''), cur: shown.filter(b => b.getAttribute('aria-current') === 'true').map(b => b.innerText.trim()),
      dots: shown.filter(b => b.querySelector('.dot') && vis(b.querySelector('.dot'))).length, counts: shown.filter(b => b.querySelector('.n') && vis(b.querySelector('.n'))).length, typeRows: btns.filter(b => b.dataset.dtype && vis(b)).length,
      bar, search: R(search), seg: (s => s && vis(s) ? R(s) : null)(document.querySelector('header.top > .seg')), toolbar: tools && vis(tools) ? R(tools) : null, tabs: tt && vis(tt) ? R(tt) : null, strip: tt && vis(tt) ? { sw: cats.scrollWidth, cw: cats.clientWidth } : null,
      winW: document.documentElement.clientWidth, over: document.documentElement.scrollWidth - document.documentElement.clientWidth, mainPad: { l: parseFloat(mainCs.paddingLeft), r: parseFloat(mainCs.paddingRight) }, blocks, wide,
      sideShown: vis(document.querySelector('.side')), foldOn: document.body.classList.contains('side-off'), inDir: document.body.classList.contains('in-dir'),
      page: { hot: document.body.classList.contains('dir-hot'), listen: document.body.classList.contains('dir-listen'), disc: document.body.classList.contains('dir-discover'), watch: document.body.classList.contains('dir-watch'), books: document.body.classList.contains('dir-books') } };
  })()`);
  const click = async name => { await J(`[...document.querySelectorAll('#topTabs .cat-btn')].find(b=>b.innerText.trim()===${JSON.stringify(name)}).click()`); await settle(1500); await J(`window.scrollTo(0,0)`); await sleep(200); };

  writeDir(); await get('/__listen?mode=ok&reset=1');

  // ================= a computer of 1440, the side list folded, the public space
  await c.desktop(1440, 900, 1);
  await fresh(true);
  const A = await look();
  ok('folded, public space: the sections are in the top bar (#cats lives in #topTabs, the side list is hidden)', A.foldOn && A.inDir && A.parent === 'topTabs' && A.ttShown && !A.sideShown, A);
  ok('exactly the six sections, in order: 发现, 热榜, 今日听什么, 精选图书, 精选文章, 看什么 (no "全部", no other type)', A.shown.join() === '发现,热榜,今日听什么,精选图书,精选文章,看什么' && A.typeRows === 0, A.shown);
  ok('no dots, no counts; the first one is on (发现)', A.dots === 0 && A.counts === 0 && A.cur.join() === '发现', A);
  ok('the bar holds: the pills sit between the search and the tools, on one line, nothing is wider than the screen', A.search.r <= A.tabs.l + 1 && (!A.toolbar || A.tabs.r <= A.toolbar.l + 1) && A.tabs.h <= 48 && A.bar.h <= 74 && A.over <= 0 && A.strip.sw <= A.strip.cw + 1, A);
  ok('the search keeps room to write in (at least 150 px)', A.search.w >= 150, A.search);
  const padL = A.mainPad.l, padR = A.mainPad.r;
  ok('the page stands in the middle: left and right space of the page are the same (the content is at most 1280 px)', Math.abs(padL - padR) <= 1 && A.blocks.every(b => b.l >= padL - 1 && b.r <= A.winW - padR + 1), { padL, padR, blocks: A.blocks, winW: A.winW });
  ok('nothing reaches over the right edge of the content', A.wide.length === 0, A.wide);

  // ---- each pill switches the page
  await click('热榜'); const H = await look();
  ok('热榜: the hot page opens, its pill is on, the pills are still there', H.page.hot && H.cur.join() === '热榜' && H.parent === 'topTabs' && H.shown.length === 6, H);
  await click('今日听什么'); const Ls = await look();
  ok('今日听什么: the listening page opens, its pill is on', Ls.page.listen && Ls.cur.join() === '今日听什么' && Ls.shown.length === 6, Ls);
  await click('精选图书'); const B = await look();
  ok('精选图书: the books page opens, its pill is on', B.page.books && B.cur.join() === '精选图书', B);
  await click('精选文章'); const Ar = await look();
  ok('精选文章: the articles page opens, its pill is on', Ar.cur.join() === '精选文章' && !Ar.page.hot && !Ar.page.listen && !Ar.page.disc && !Ar.page.books, Ar);
  await click('看什么'); const W = await look();
  ok('看什么: the watch page opens, its pill is on', W.page.watch && W.cur.join() === '看什么', W);
  await click('发现'); const D = await look();
  ok('发现: the front page opens again', D.page.disc && D.cur.join() === '发现', D);

  // ---- keys: the pills are real links / buttons (reachable by Tab, they say which is on)
  const kb = await J(`(()=>{ const bs=[...document.querySelectorAll('#topTabs .cat-btn')].filter(b=>b.offsetParent!==null); return { tags: bs.map(b=>b.tagName), tab: bs.every(b=>b.tabIndex>=0), nav: document.querySelector('#cats').getAttribute('aria-label') }; })()`);
  ok('the pills can be reached with the keyboard and the group is named', kb.tab && kb.tags.length === 6 && !!kb.nav, kb);

  // ---- the page stays in the middle on a wide screen and the bar fits on a narrow one
  await c.desktop(1920, 1000, 1); await settle(900);
  const WIDE = await look();
  ok('1920 wide: the page is in the middle (equal space left and right), the pills are in the bar, nothing over the edge', WIDE.parent === 'topTabs' && Math.abs(WIDE.mainPad.l - WIDE.mainPad.r) <= 1 && WIDE.mainPad.l > 200 && WIDE.over <= 0 && WIDE.wide.length === 0, WIDE);
  await c.desktop(1000, 800, 1); await settle(900);
  const NAR = await look();
  ok('1000 wide: the pills, the language switch and the tools fit in the bar (no wrapped bar, nothing over another), the search is not under 150 px, the strip slides if it must', NAR.parent === 'topTabs' && NAR.bar.h <= 74 && NAR.search.w >= 150 && NAR.over <= 0 && NAR.search.r <= NAR.tabs.l + 1 && NAR.seg && NAR.tabs.r <= NAR.seg.l + 1 && (!NAR.toolbar || NAR.seg.r <= NAR.toolbar.l + 1), NAR);
  await c.desktop(1440, 900, 1); await settle(700);

  // ---- open the side list: everything is where it was
  await J(`document.querySelector('#sideToggle').click()`); await settle(900);
  const O = await look();
  ok('side list open: #cats is back in the side list with all its rows (including "全部"), the top bar has no pills, the page is not re-centred', O.parent === 'side-scroll' && !O.ttShown && O.sideShown && !O.foldOn && O.typeRows >= 1 && O.shown.some(x => x.startsWith('全部')) && O.mainPad.l < 60, O);
  // ---- fold again: they come back to the bar; fold + my shelf: no pills
  await J(`document.querySelector('#sideToggle').click()`); await settle(900);
  const F2 = await look();
  ok('fold again: the pills are in the bar again', F2.parent === 'topTabs' && F2.ttShown && F2.shown.length === 6, F2);
  await J(`document.querySelector('[data-space="mine"]').click()`); await settle(1200);
  const M = await J(`(()=>{ const tt=document.querySelector('#topTabs'); return { parent: document.querySelector('#cats').parentElement.id || document.querySelector('#cats').parentElement.className, tt: tt.offsetParent!==null, folded: document.body.classList.contains('side-off') }; })()`);
  ok('folded in my shelf: no pills in the bar (the shelf categories stay in the hidden side list), as before', M.folded && !M.tt && M.parent === 'side-scroll', M);
  await J(`document.querySelector('[data-space="dir"]').click()`); await settle(1500);          // (the space switch lives in the side list, which is hidden: the page's own switch is called)
  const BACK = await look();
  ok('shelf -> public space with the side list folded: the pills come back to the bar', BACK.foldOn && BACK.inDir && BACK.parent === 'topTabs' && BACK.shown.length === 6, BACK);

  // ---- a phone: the strip as before; a computer folded -> a phone -> a computer again
  await c.mobile(390, 844, 2); await settle(1200);
  const P = await J(`(()=>{ const bs=[...document.querySelectorAll('#cats .cat-btn')]; return { parent: document.querySelector('#cats').parentElement.id, tt: document.querySelector('#topTabs').offsetParent!==null, n: bs.filter(b=>b.offsetParent!==null).length, types: bs.filter(b=>b.dataset.dtype && b.offsetParent!==null).length, over: document.documentElement.scrollWidth - document.documentElement.clientWidth, padL: parseFloat(getComputedStyle(document.querySelector('.main')).paddingLeft) }; })()`);
  ok('a phone: #cats is in the strip (stripIn), all its rows are there as before, the top bar has no pills, nothing is wider than the screen', P.parent === 'stripIn' && !P.tt && P.n >= 7 && P.types >= 1 && P.over <= 0 && P.padL <= 24, P);
  await c.desktop(1440, 900, 1); await settle(1200);
  const Q = await look();
  ok('back to a computer (folded): the pills are in the bar again', Q.parent === 'topTabs' && Q.shown.length === 6 && Q.ttShown, Q);

  // ---- English
  await c.desktop(1440, 900, 1);
  await fresh(true, 'en');
  const E = await look();
  ok('English: six pills in the bar, one line, nothing over the edge', E.parent === 'topTabs' && E.shown.length === 6 && E.bar.h <= 74 && E.over <= 0 && E.strip.sw <= E.strip.cw + 1 && E.search.w >= 150, E);

  await c.desktop(985, 800, 1); await settle(900);
  const EN2 = await look();
  ok('English at 985 (the narrowest computer): the bar is one line, nothing is wider than the screen (the pills slide if they must)', EN2.parent === 'topTabs' && EN2.bar.h <= 74 && EN2.over <= 0 && EN2.search.w >= 150 && EN2.search.r <= EN2.tabs.l + 1, EN2);

  ok('no script errors in the whole run', errs.length === 0, errs);
  console.log(`\n${pass} passed, ${fail} failed`);
  c.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
