// e2e: the controls of the public space on a phone and on a computer.
//  - the time is ONE button on every platform (a clock, the word 时间 on a wide screen, the span that is on, the arrows; a tap goes to the next one, the bubble says what it is and what a tap gives);
//  - the strip of a phone has no numbers, the desktop list keeps them; no tag is added by a chosen platform / language / type (the chosen chip is lit, a tap on it again lets it go);
//  - on a phone the segment and the buttons are one row, the page's first card is high up on the screen;
//  - 音乐 | 播客 is the same pill as every segment, 推荐 | 榜单 are chips under it;
//  - a button that turns or has no word on it: a finger held on it for 0.4 s shows its name and the tap that follows does nothing; a mouse over it shows the same bubble;
//  - a phone: a swipe across the page changes the segment.
// (demo app :8820, fake services :8840, headless Edge)
const { connect, sleep } = require('../cdp');
const BASE = 'http://127.0.0.1:8820/';
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('PASS', name); } else { fail++; console.log('FAIL', name, extra === undefined ? '' : JSON.stringify(extra).slice(0, 700)); } };

(async () => {
  const c = await connect(9444, { newShell: true });
  const settle = await require('../settle')(c);
  c.autoDialog(true);
  const errs = [];
  c.on(m => { if (m.method === 'Runtime.exceptionThrown') errs.push(JSON.stringify(m.params.exceptionDetails.exception && m.params.exceptionDetails.exception.description || m.params.exceptionDetails.text).slice(0, 300)); });
  await c.send('Network.enable'); await c.send('Network.setCacheDisabled', { cacheDisabled: true });
  const J = expr => c.js(`(()=>{ const {state,idb,LS,render}=window.__zt||{}; return eval(${JSON.stringify(expr)}); })()`);
  const fresh = async (path, phone) => {
    if (phone) await c.mobile(390, 844, 2); else await c.desktop(1280, 900, 1);
    await c.goto('about:blank', 200); await c.clearSite('http://127.0.0.1:8820'); await c.goto(BASE + '?lang=zh&shell=2', 0); await settle(1500);
    await J(`localStorage.setItem('archive.intro','1'); localStorage.setItem('archive.ver', JSON.stringify('2026-10-22')); localStorage.setItem('archive.dirIntroOff','1'); localStorage.setItem('archive.guideTipOff','1')`);
    await c.goto(BASE + path, 0); await settle(3000);
  };
  const click = async (sel, ms = 600) => { await J(`document.querySelector(${JSON.stringify(sel)}).click()`); await sleep(ms); };
  const R = sel => J(`(()=>{ const e=document.querySelector(${JSON.stringify(sel)}); if(!e) return null; const r=e.getBoundingClientRect(); return {t:Math.round(r.top),b:Math.round(r.bottom),l:Math.round(r.left),r:Math.round(r.right),w:Math.round(r.width),h:Math.round(r.height)}; })()`);
  const tb = () => J(`(()=>{ const b=document.querySelector('.tbtn'); return b ? { n:document.querySelectorAll('[data-dspan]').length, text:b.innerText.replace(/\\s+/g,' ').trim(), tip:b.getAttribute('aria-label')||'', word:getComputedStyle(b.querySelector('.tb-w')).display!=='none', next:b.dataset.dspan, dot:!!b.querySelector('.tb-dot') } : null; })()`);
  const touch = async (type, x, y) => c.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });

  // ================================================ a phone: 精选文章
  await fresh('picks/articles/', true);
  ok('phone: the strip has no numbers (精选文章 35, 看什么 2 and 全部 37 are gone)', (await J(`[...document.querySelectorAll('#stripIn .cat-btn .n')].filter(e=>getComputedStyle(e).display!=='none').length`)) === 0);
  let b = await tb();
  ok('phone: the time is ONE button (no four buttons), with the span that is on, and its bubble says what it is and what a tap gives', b && b.n === 1 && /^(今天|本周|本月|全部)/.test(b.text) && /时间：.+点一下切换到/.test(b.tip) && b.word === false, b);
  const lighter = await J(`({ arrows:getComputedStyle(document.querySelector('.tbtn .tb-cy')).display, lfW:Math.round(document.querySelector('#lfBtn').getBoundingClientRect().width), lfText:getComputedStyle(document.querySelector('#lfBtn span')).display })`);
  ok('phone: the row is lighter: the time button has no arrows, and the language is a globe alone (40 px) until a language is chosen', lighter.arrows === 'none' && lighter.lfText === 'none' && lighter.lfW <= 44, lighter);
  const t0 = await R('.tbtn'), sort0 = await R('#sortBtn'), view0 = await R('#viewBtn'), seg0 = await R('#dTabsMode');
  ok('phone: the segment 栏目 | 平台 and the buttons (time, sort, language, view) are ONE row', t0 && sort0 && view0 && seg0 && Math.abs(t0.t - seg0.t) <= 8 && Math.abs(sort0.t - seg0.t) <= 8 && Math.abs(view0.t - seg0.t) <= 8 && view0.r <= 390, [seg0, t0, sort0, view0]);
  const card = await R('#grid .card, .dir-reco .card, .dcards .card');
  ok('phone: the first card starts high on the screen (the controls are four rows at most)', !!card && card.t < 560, card);
  const was = b.text; await click('.tbtn', 900);
  const b2 = await tb();
  ok('phone: a tap goes to the next span, the label and the bubble change, and one line says the new state', b2 && b2.text !== was && b2.next !== b.next && /时间：/.test(await J(`document.querySelector('#toastMsg').textContent`)), [b, b2]);
  const order = ['今天', '本周', '本月', '全部'];
  let seen = [(b2.text.match(/今天|本周|本月|全部/) || [''])[0]];
  for (let k = 0; k < 3; k++) { await click('.tbtn', 700); seen.push(((await tb()).text.match(/今天|本周|本月|全部/) || [''])[0]); }
  ok('phone: four taps go round the four spans and come back', new Set(seen.slice(0, 4)).size === 4 && seen[3] !== seen[0] && order.includes(seen[0]), seen);

  // chips: no tag is added, a tap on the chip that is on lets it go
  await click('#dTabsMode [data-dtabs="plat"]', 700);
  const chips = await J(`[...document.querySelectorAll('#dTabs [data-dtab]')].map(x=>x.dataset.dtab)`);
  await click(`#dTabs [data-dtab="${chips[1]}"]`, 700);
  ok('a platform is chosen: its chip is lit, and NO tag is added (nothing with a ✕ in the line under the heading)', (await J(`state.dTab`)) === chips[1] && (await J(`document.querySelectorAll('#viewSub [data-clear]').length`)) === 0 && (await J(`document.querySelector('#dTabs [data-dtab="${chips[1]}"]').getAttribute('aria-selected')`)) === 'true', await J(`state.dTab`));
  await click('#lfBtn', 700);
  ok('the content language is chosen: the button says so, and no tag is added', (await J(`state.lf`)) !== 'all' && (await J(`document.querySelectorAll('#viewSub [data-clear]').length`)) === 0 && /中|EN/.test(await J(`document.querySelector('#lfBtn').innerText`)), await J(`state.lf`));
  await click(`#dTabs [data-dtab="${chips[1]}"]`, 700);
  ok('the chip that is on, tapped again, lets go: back to 全部', (await J(`state.dTab`)) === '', await J(`state.dTab`));
  await click('#lfBtn', 500); await click('#lfBtn', 500);

  // ================================================ a phone: 今日听什么
  await fresh('listen/', true);
  const modes = await J(`(()=>{ const m=document.querySelector('.lp-tabs'); if(!m) return null; const hs=[...m.querySelectorAll('.lp-tab')].map(b=>Math.round(b.getBoundingClientRect().height)), tops=new Set([...m.querySelectorAll('.lp-tab')].map(b=>Math.round(b.getBoundingClientRect().top))); return { n:m.querySelectorAll('.lp-tab').length, h:Math.min(...hs), oneRow:tops.size===1, seg:!!document.querySelector('.lp-modes') }; })()`);
  ok('phone: 推荐 | 榜单 | 播客 are ONE row of three tabs, each at least 36 px high; there is no 音乐 | 播客 switch above them', modes && modes.n === 3 && modes.oneRow && modes.h >= 36 && !modes.seg, modes);
  // a swipe across the page changes the tab
  const selTab = () => J(`document.querySelector('.lp-tabs [aria-selected="true"]').textContent.trim()`);
  const sel0 = await selTab();
  const barY = () => J(`Math.round((()=>{ const r=document.querySelector('.lp-bar').getBoundingClientRect(); return r.top+r.height/2; })())`);          // (the swipes begin on the row of the tabs: a swipe that begins on a song of "for you" likes it or says no, it does not change the tab)
  let y = await barY();
  await touch('touchStart', 330, y); await touch('touchMove', 200, y + 4); await touch('touchMove', 60, y + 8); await touch('touchEnd'); await sleep(900);
  const sel1 = await selTab();
  ok('phone: a swipe to the left over the page goes to the next tab (推荐 → 榜单)', sel0 === '推荐' && sel1 === '榜单', [sel0, sel1]);
  y = await barY();
  await touch('touchStart', 330, y); await touch('touchMove', 200, y + 4); await touch('touchMove', 60, y + 8); await touch('touchEnd'); await sleep(900);
  ok('…and once more to 播客 (the podcast side is the third tab)', (await selTab()) === '播客', await selTab());
  y = await barY();
  await touch('touchStart', 60, y); await touch('touchMove', 200, y + 4); await touch('touchMove', 330, y + 8); await touch('touchEnd'); await sleep(900);
  ok('…and to the right goes back (播客 → 榜单)', (await selTab()) === '榜单', await selTab());
  ok('a swipe that begins on a song of "for you" does not change the tab (it is the like / "not this one" of that song)', await (async () => { await J(`document.querySelector('.lp-tab[data-lp-tab="rec"]').click()`); await sleep(700); const r = await J(`(()=>{ const e=document.querySelector('.lp-forrows .ls-row'); if(!e) return null; const b=e.getBoundingClientRect(); return [Math.round(b.top+b.height/2)]; })()`); if (!r) return true; await touch('touchStart', 330, r[0]); await touch('touchMove', 200, r[0] + 3); await touch('touchMove', 60, r[0] + 6); await touch('touchEnd'); await sleep(700); return (await selTab()) === '推荐'; })());

  // ================================================ a phone: the name of a button
  await fresh('picks/articles/', true);
  const sortTip = await J(`document.querySelector('#sortBtn').getAttribute('title')`), sortKey = await J(`state.dsort`);
  await J(`(()=>{ const e=document.querySelector('#sortBtn'); e.dispatchEvent(new PointerEvent('pointerdown',{pointerType:'touch',bubbles:true,cancelable:true})); })()`); await sleep(650);
  const bub = await J(`(()=>{ const t=document.querySelector('.tipb'); return t ? t.textContent : null; })()`);
  ok('a finger held on the sort button for 0.4 s: a bubble with its name appears', !!bub && bub === sortTip && /排序|Sort/i.test(bub), [bub, sortTip]);
  await J(`(()=>{ const e=document.querySelector('#sortBtn'); e.dispatchEvent(new PointerEvent('pointerup',{pointerType:'touch',bubbles:true,cancelable:true})); e.click(); })()`); await sleep(400);
  ok('…and the tap that follows the hold does nothing (the sort is what it was)', (await J(`state.dsort`)) === sortKey, [sortKey, await J(`state.dsort`)]);
  await sleep(2000);
  ok('…the bubble goes away by itself', (await J(`!!document.querySelector('.tipb')`)) === false);
  await J(`(()=>{ const e=document.querySelector('#sortBtn'); e.dispatchEvent(new PointerEvent('pointerdown',{pointerType:'touch',bubbles:true,cancelable:true})); e.dispatchEvent(new PointerEvent('pointerup',{pointerType:'touch',bubbles:true,cancelable:true})); e.click(); })()`); await sleep(600);
  ok('a quick tap is a tap: the sort goes to the next way, and a line says which', (await J(`state.dsort`)) !== sortKey && /排序|Sort/i.test(await J(`document.querySelector('#toastMsg').textContent`)), [sortKey, await J(`state.dsort`)]);

  // ================================================ a computer
  await fresh('picks/articles/', false);
  b = await tb();
  ok('desktop: the time is ONE button too, and on a wide screen it says the word 时间 (a clock, 时间 · 本周, the arrows)', b && b.n === 1 && b.word === true && /^时间 · (今天|本周|本月|全部)/.test(b.text) && /时间：.+点一下切换到/.test(b.tip), b);
  const dwas = b.text; await click('.tbtn', 900);
  ok('desktop: a tap goes to the next span', (await tb()).text !== dwas);
  ok('desktop: the numbers of the list on the left stay (the strip of a phone is the only one without them)', (await J(`[...document.querySelectorAll('#cats .cat-btn .n')].filter(e=>getComputedStyle(e).display!=='none').length`)) > 0);
  await click('#dTabsMode [data-dtabs="plat"]', 700);
  const dchips = await J(`[...document.querySelectorAll('#dTabs [data-dtab]')].map(x=>x.dataset.dtab)`);
  // a page of one program: no sentence of introduction and no name-tag (the name is the heading); the visit link stays, and a tap on a section of the top bar leaves the page
  const intro = await J(`(()=>{ const id=[...state.shelfMap.keys()][0]; if(!id) return null; const sh=state.shelfMap.get(id); sh.description='一段简介的文字，不该出现在页面上'; state.dShelf=id; render(); const sub=document.querySelector('#viewSub'); const r={ has:sub.textContent.includes('一段简介'), chip:!!sub.querySelector('[data-clear="dshelf"]'), anyChip:sub.querySelectorAll('.chip').length, link:!!sub.querySelector('a'), title:document.querySelector('#viewTitle').textContent, name:sh.name }; return r; })()`);
  ok('a page of one program has no sentence of introduction, no name-tag, no link to the site, and the name of the program is not the heading', intro && intro.has === false && intro.chip === false && intro.anyChip === 0 && intro.link === false && intro.title !== intro.name && intro.title.length > 0, intro);
  await click('#cats [data-dlanding="articles"]', 600);
  ok('a tap on a section of the bar leaves the page of one program', (await J(`state.dShelf`)) === '', await J(`state.dShelf`));
  await J(`(()=>{ state.dShelf=''; render(); })()`);
  await click(`#dTabs [data-dtab="${dchips[1]}"]`, 700); await click('#lfBtn', 700);
  ok('desktop: a platform and a language are chosen, and still no tag is added under the heading', (await J(`state.dTab`)) === dchips[1] && (await J(`state.lf`)) !== 'all' && (await J(`document.querySelectorAll('#viewSub [data-clear]').length`)) === 0);
  await J(`(()=>{ const e=document.querySelector('#viewBtn'); e.dispatchEvent(new PointerEvent('pointerover',{pointerType:'mouse',bubbles:true})); })()`); await sleep(800);
  const hb = await J(`(()=>{ const t=document.querySelector('.tipb'); return t ? t.textContent : null; })()`);
  ok('desktop: a mouse over a button without a word shows its name in a bubble (and the browser\'s own tooltip is not there as well: the title is off while it shows)', !!hb && (await J(`document.querySelector('#viewBtn').hasAttribute('title')`)) === false, hb);
  await J(`(()=>{ const e=document.querySelector('#viewBtn'); e.dispatchEvent(new PointerEvent('pointerout',{pointerType:'mouse',bubbles:true,relatedTarget:document.body})); })()`); await sleep(300);
  ok('desktop: …and it goes when the mouse goes, the title is back', (await J(`!!document.querySelector('.tipb')`)) === false && (await J(`document.querySelector('#viewBtn').hasAttribute('title')`)) === true);
  const dseg = await J(`(()=>{ const m=document.querySelector('#dTabsMode'); const b=m.querySelector('button'); return { radius:parseFloat(getComputedStyle(m).borderTopLeftRadius), h:Math.round(b.getBoundingClientRect().height) }; })()`);
  ok('desktop: the segment 栏目 | 平台 is the same pill as the others', dseg.radius >= 18 && dseg.h >= 38, dseg);

  // the side list folded: its language switch (自动 | 中, the one of the whole site) stands in the bar, 30 px after the last section; the buttons 订阅 / 收录 stay at the far end
  await J(`localStorage.setItem('archive.sideOff', JSON.stringify(1))`);
  await c.goto(BASE + 'picks/articles/?lang=zh', 0); await settle(3000);
  const gap = await J(`(()=>{ const tabs=[...document.querySelectorAll('#topTabs .cat-btn')].filter(e=>e.offsetParent); const sg=document.querySelector('header.top > .seg'); const tb=document.querySelector('.toolbar'); if(!tabs.length || !sg || !sg.offsetParent) return null; const r=sg.getBoundingClientRect(); return { gap:Math.round(r.left - tabs[tabs.length-1].getBoundingClientRect().right), inBar:!!sg.querySelector('#langBtn') && !!sg.querySelector('[data-lang="auto"]'), toolbarRight:Math.round(tb.getBoundingClientRect().right), win:innerWidth, toolbarLeft:Math.round(tb.getBoundingClientRect().left), segRight:Math.round(r.right) }; })()`);
  ok('desktop, the side list folded: the language switch of the left list (自动 | 中) is in the bar, 30 px after the last section (看什么 / 全部)', gap && gap.inBar && Math.abs(gap.gap - 30) <= 6, gap);
  ok('…and the buttons 订阅 / 收录 stay at the far end, after it', gap && gap.toolbarLeft > gap.segRight && gap.toolbarRight > gap.win - 80, gap);
  await J(`document.querySelector('header.top > .seg #langBtn').click()`); await sleep(500);
  const swapped = await J(`({ lang:state.lang, btn:document.querySelector('header.top > .seg #langBtn').textContent, tab:document.querySelector('#topTabs .cat-btn[data-dlanding="watch"] span:last-child, #topTabs .cat-btn[data-dlanding="watch"]').textContent.trim() })`);
  ok('a tap on 中 in the bar changes the language of the whole site (EN), and the switch says so', swapped.lang === 'en' && swapped.btn === 'EN' && !/看什么/.test(swapped.tab), swapped);
  await J(`document.querySelector('header.top > .seg #langBtn').click()`); await sleep(400);
  const th = await J(`(()=>{ const t=document.querySelector('#themeTop'), sg=document.querySelector('header.top > .seg'), tb=document.querySelector('.toolbar'); if(!t || !t.offsetParent || !sg) return null; const r=t.getBoundingClientRect(); return { l:Math.round(r.left), r:Math.round(r.right), segR:Math.round(sg.getBoundingClientRect().right), tbL:Math.round(tb.getBoundingClientRect().left), h:Math.round(r.height), tip:t.title, before:state.theme }; })()`);
  ok('desktop, the side list folded: the theme switch is in the bar too, after the language switch and before the buttons 订阅 / 收录, with a tip that says the theme', th && th.l >= th.segR && th.r <= th.tbL && th.h >= 28 && /主题|theme/i.test(th.tip), th);
  await J(`document.querySelector('#themeTop').click()`); await sleep(400);
  ok('a tap on it changes the theme of the whole site', th && (await J(`state.theme`)) !== th.before, [th && th.before, await J(`state.theme`)]);
  await J(`document.querySelector('#themeTop').click()`); await sleep(300); await J(`document.querySelector('#themeTop').click()`); await sleep(300);
  await J(`document.querySelector('#sideToggle').click()`); await sleep(500);
  ok('the side list shown again: the language switch is back in it, and no longer in the bar', await J(`!document.querySelector('header.top > .seg') && !!document.querySelector('.side .foot-row .seg #langBtn')`));
  ok('…and the theme switch of the bar is gone (the button of the list has it)', await J(`getComputedStyle(document.querySelector('#themeTop')).display === 'none'`));
  await J(`localStorage.setItem('archive.sideOff', JSON.stringify(0))`);

  ok('no script error in the whole run', errs.length === 0, errs);
  console.log(`\n${pass} passed, ${fail} failed`);
  c.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('FAIL (crash)', e && e.stack || e); process.exit(2); });
