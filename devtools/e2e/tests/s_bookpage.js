// e2e: the page of the picked books ("精选图书"): no filter bar of the directory (programs, domains, platforms), no "updated" line, no list of tags in the side; the card of a book says little
// (language, author, where it is read, chapters, where this reader is; no "站长推荐", "书籍", licence, tags); a row of genres, book lists (a line on why, the order of their maker), an author;
// closing the reader just closes it; the progress of the reader is on the card; a phone; English
const fs = require('fs');
const { connect, sleep } = require('../cdp');
const { writeDir } = require('../dir_fixture.js');
const P = require('../paths');
const BASE = 'http://127.0.0.1:8820/', SITE = 'http://127.0.0.1:8850', DIRF = P.DIST + '/dir/directory.json';
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('PASS', name); } else { fail++; console.log('FAIL', name, extra === undefined ? '' : JSON.stringify(extra).slice(0, 800)); } };

const CH = { s: '127.0.0.1:8850', p: 'Tale/', n: ['Chapter 1', 'Chapter 2', 'Chapter 3'] };
const book = (id, title, extra) => ({ id, title, summary: 'About ' + title + ': a short summary, long enough to be a summary of a book and not only a title.', url: SITE + '/a/' + id, image: '', date: '', type: 'book', lang: 'en', tags: ['小说', '在线书籍'], shelf: 'books', author: 'A. Writer', license: 'public-domain', readable: true, ...extra });          // (readable: the picked books page shows only what can be read here)
const BOOKS = [
  book('tale0001', 'The Tale', { url: SITE + '/wiki/Tale', bid: 'tale', ch: CH }),
  book('short001', 'Short Story', { bid: 'short' }),
  book('lunyu001', '论语', { lang: 'zh', tags: ['哲学', '古典'], author: '孔子弟子', bid: 'lunyu' }),
  book('rust0001', 'Learn Rust', { tags: ['技术', '编程'], author: 'R. Dev', bid: 'rust' }),
  book('sci00001', 'Science Weekly', { tags: ['杂志', '科学'], author: 'Many', bid: 'sci' }),
  book('sunzi001', '孙子兵法', { lang: 'zh', tags: ['思想', '古典', '兵法'], author: '孙武', bid: 'sunzi' }),
];
const L = (id, zh, en, books) => ({ id, name: { zh, en }, blurb: { zh: zh + '：先读这些', en: en + ': read these first' }, books: books.map(b => (typeof b === 'string' ? { id: b } : b)) });
const LISTS = [
  L('start', '入门', 'Start', [{ id: 'short001', why: { zh: '最短的一本', en: 'The shortest' } }, { id: 'lunyu001', why: { zh: '对话体', en: 'Dialogues' } }, 'tale0001']),
  L('dev', '程序员', 'Developers', ['rust0001', 'sci00001']),
  L('old', '古典', 'Old books', ['lunyu001', 'sunzi001']),
  L('fic', '小说', 'Fiction', ['tale0001', 'short001']),
  L('more', '更多', 'More', ['sci00001', 'tale0001']),
];
const addBooks = () => {
  writeDir();
  const d = JSON.parse(fs.readFileSync(DIRF, 'utf8'));
  d.shelves.push({ id: 'books', name: '精选图书', description: '人工挑选的、可以免费阅读的书和刊物', home: '', kind: 'books', lang: '', license: '', tags: [], n: BOOKS.length, updated: '2026-10-22', feed: '', status: 'ok', featured: true, rights: 'licensed' });
  d.items.push(...BOOKS); d.count = d.items.length; d.booklists = LISTS;
  fs.writeFileSync(DIRF, JSON.stringify(d));
};

(async () => {
  const c = await connect(9444);
  c.autoDialog(true);
  await c.send('Network.enable'); await c.send('Network.setCacheDisabled', { cacheDisabled: true });
  const J = expr => c.js(`(()=>{ const {state,LS,render,itemById}=window.__zt||{}; return eval(${JSON.stringify(expr)}); })()`);
  const fresh = async (lang = 'zh') => {
    await c.goto('about:blank', 200); await c.clearSite('http://127.0.0.1:8820'); await c.goto(BASE, 1500);
    await J(`localStorage.setItem('archive.lang', JSON.stringify('${lang}')); localStorage.setItem('archive.intro','1'); localStorage.setItem('archive.ver', JSON.stringify('2026-10-22')); localStorage.setItem('archive.guideTipOff','1'); localStorage.setItem('archive.dirIntroOff','1')`);
    await c.goto(BASE, 2500);
    await J(`document.querySelector('[data-space="dir"]').click()`); await sleep(1800);
  };
  const toPage = async () => { await J(`document.querySelector('#cats [data-dlanding="books"]').click()`); await sleep(900); };
  const card = title => `[...document.querySelectorAll('#grid .card')].find(c=>c.querySelector('.card-title a').textContent===${JSON.stringify(title)})`;
  const titles = () => J(`[...document.querySelectorAll('#grid .card .card-title a')].map(a=>a.textContent)`);
  const lists = () => J(`[...document.querySelectorAll('.bkp-list .bkp-name')].map(b=>b.textContent)`);
  const tabs = () => J(`[...document.querySelectorAll('#dirBar #dTabs [data-bgenre]')].map(b=>b.textContent+(b.getAttribute('aria-selected')==='true'?'*':'')).join('|')`);
  const bktabs = () => J(`[...document.querySelectorAll('#dirBar #dTabsMode [data-bktab]')].map(b=>b.textContent+(b.getAttribute('aria-pressed')==='true'?'*':'')).join('|')`);          // (the second level: 全部 | 书籍 | [有声书 |] 书单)
  const goTab = async v => { await J(`document.querySelector('#dTabsMode [data-bktab="${v}"]').click()`); await sleep(500); };
  const lf = async k => { for (let i = 0; i < 3 && (await J(`state.lf`)) !== k; i++) { await J(`document.querySelector('#lfBtn').click()`); await sleep(350); } };          // (the language of the content is ONE button: each tap the next, all -> 中 -> EN -> all)
  const head = () => J(`({title:document.querySelector('#viewTitle').textContent, sub:document.querySelector('#viewSub').textContent.trim()})`);

  addBooks();
  await c.desktop(1280, 900, 1);

  // ------------------------------------------------ what is gone
  await fresh();
  await J(`state.dPickT=new Set(['nothing-here']); state.dTabs='topic'; state.dTab=''; render()`);           // (a choice of the other pages must not reach this one)
  await toPage();
  const h0 = await head();
  ok('the page is "精选读物" and nothing under it (no explaining line, no line "updated ...")', h0.title === '精选读物' && h0.sub === '', h0);
  ok('there is no "已更新" line and no button for it, on this page and on the others', await J(`!document.querySelector('#updNote') && !document.querySelector('[data-dirrefresh]') && !/已更新/.test(document.querySelector('.view-head').textContent)`));
  ok('the row under the heading is the second level, 全部 | 书籍 | [有声书 |] 书单, 全部 on: no 栏目 / 平台 switch, no dropdown of programs; no card / list button (the books are covers)', /^全部\*\|书籍\|(有声书\|)?书单$/.test(await bktabs()) && await J(`(()=>{ return document.querySelector('#dirBar').offsetParent!==null && document.querySelector('#dTabsMode').offsetParent!==null && !document.querySelector('#dTabsMode [data-dtabs]') && !document.querySelector('#dPickBtn') && getComputedStyle(document.querySelector('#viewBtn')).display==='none' && !document.querySelector('#dTabs [data-bgenre]'); })()`), await bktabs());
  ok('no list of tags in the side (the shelf list is still there)', await J(`!/标签/.test(document.querySelector('.side-scroll').innerText) && !!document.querySelector('#dir .shelf-row')`));
  ok('a choice of programs or domains made on the other pages does not hide the books here', (await titles()).length === 6, await titles());
  const tale = await J(`(()=>{ const c=${card('The Tale')}; return {badges:!!c.querySelector('.why, .ftype, .lic, .chips, .tag, .shelf-link, .mono-sm'), all:c.textContent.replace(/\\s+/g,' '), meta:c.querySelector('.xmeta').textContent, by:(c.querySelector('.bk-by')||{}).textContent, sum:!!c.querySelector('.sum'), go:(c.querySelector('.bk-go')||{}).textContent, heart:!!c.querySelector('.heart'), bm:!!c.querySelector('[data-d="save"]'), prog:!!c.querySelector('.bk-prog')}; })()`);
  ok('the card of a book: no "站长推荐", no "书籍", no licence, no tags, no shelf name, no mark of the shelf', !tale.badges && !/站长推荐|书籍|公有领域|精选图书|#/.test(tale.all), tale);
  ok('...it says the language, the chapters and where it is read; the author is under the title; the summary stays; like, bookmark and "试读" are there', /English/.test(tale.meta) && /3 章/.test(tale.meta) && tale.by === 'A. Writer' && tale.sum && tale.go === '试读' && tale.heart && tale.bm && !tale.prog, tale);
  const hs = await J(`(()=>{ const h=${card('The Tale')}.querySelector('.cstat.heart').getBoundingClientRect(), b=${card('The Tale')}.querySelector('[data-d="save"]').getBoundingClientRect(); return {w:Math.round(h.width), h:Math.round(h.height), bw:Math.round(b.width), bh:Math.round(b.height)}; })()`);
  ok('the heart is a finger-sized button, as big as the bookmark beside it (at least 36 px)', hs.w >= 36 && hs.h >= 36 && hs.h >= hs.bh - 2, hs);
  await c.shot(P.SHOTS + '/bookpage_home.png');

  // ------------------------------------------------ the book lists
  ok('全部: the lists come first, ALL of them in one row that slides (no bar), in the order of their maker', (await lists()).join('|') === '入门|程序员|古典|小说|更多' && await J(`(()=>{ const r=document.querySelector('.bkp-lists .bkp-slide'); return !!r && getComputedStyle(r).overflowX==='auto' && getComputedStyle(r).scrollbarWidth==='none'; })()`), await lists());
  ok('...and the small "全部" in the heading of the row (a grid icon and the word, not at the end of the row) goes to the tab 书单', await J(`(()=>{ const b=document.querySelector('.bkp-lists .bkp-h .row-all'); return !!b && /全部/.test(b.textContent) && !!b.querySelector('svg') && b.dataset.bktab==='lists'; })()`));
  await J(`document.querySelector('.bkp-lists .row-all').click()`); await sleep(500);
  ok('it is the tab 书单: all five lists (with their lines), no books under them, no sort / language buttons', (await lists()).length === 5 && /书单\*$/.test(await bktabs()) && await J(`document.querySelectorAll('.bkp-full .bkp-b').length===5 && document.querySelector('#grid').children.length===0 && getComputedStyle(document.querySelector('#ctlBox')).display==='none'`), [await lists(), await bktabs()]);
  await c.shot(P.SHOTS + '/bookpage_lists.png');
  await J(`document.querySelector('.bkp-list').click()`); await sleep(700);
  const lh = await head();
  ok('a list: its name and its line are the heading, its books come in the order of the list, with the maker\'s line on each', lh.title === '入门' && lh.sub === '入门：先读这些' && (await titles()).join('|') === 'Short Story|论语|The Tale'
    && await J(`${card('Short Story')}.querySelector('.bk-why').textContent`) === '最短的一本' && await J(`!${card('The Tale')}.querySelector('.bk-why')`), [lh, await titles()]);
  ok('in a list: a way back, no lists, no genres', await J(`!!document.querySelector('.bkp-back') && !document.querySelector('.bkp-list') && !document.querySelector('#dTabs [data-bgenre]')`));
  ok('inside a list the sidebar still says where we are: 精选读物 is the current row', await J(`document.querySelector('#cats [data-dlanding="books"]').getAttribute('aria-current')==='true'`));
  await c.shot(P.SHOTS + '/bookpage_list.png');
  ok('opened from 书单 the way back says 书单', (await J(`document.querySelector('.bkp-back').textContent`)) === '‹ 书单');
  await J(`document.querySelector('.bkp-back').click()`); await sleep(500);
  ok('the way back leads to 书单, not to the books', (await lists()).length === 5 && /书单\*$/.test(await bktabs()) && (await titles()).length === 0);
  await goTab('');
  await J(`document.querySelector('.bkp-list').click()`); await sleep(600);
  ok('a list opened from 全部: the way back says 精选读物 and leads to 全部 (the lists strip and all the books)', (await J(`document.querySelector('.bkp-back').textContent`)) === '‹ 精选读物');
  await J(`document.querySelector('.bkp-back').click()`); await sleep(500);
  ok('the way back leads to 全部: all the books, the heading of the page', (await titles()).length === 6 && (await head()).title === '精选读物' && /^全部\*/.test(await bktabs()) && (await lists()).length === 5);

  await goTab('lists');
  await J(`state.q='tale'; render()`); await sleep(500);
  ok('a search typed while the lists are shown finds books: the tab turns to 书籍 and the books that match are there (the lists have nothing to search in)', /^全部\|书籍\*/.test(await bktabs()) && (await titles()).join('|') === 'The Tale', [await bktabs(), await titles()]);
  await J(`state.q=''; render()`); await sleep(300);

  // ------------------------------------------------ the genres (the tab 书籍)
  await goTab('books');
  ok('书籍: no lists above the books; a row of genres, only those that have a book, "全部" first and chosen', (await tabs()) === '全部*|小说|哲学|技术|杂志' && (await lists()).length === 0 && !(await J(`document.querySelector('.bkp-aud')`)), [await tabs(), await lists()]);
  await J(`document.querySelector('[data-bgenre="philosophy"]').click()`); await sleep(500);
  ok('a genre: its books only (a magazine about science is a magazine, a novel is a novel)', (await titles()).sort().join('|') === '孙子兵法|论语' && (await tabs()) === '全部|小说|哲学*|技术|杂志', [await titles(), await tabs()]);
  ok('...the tab is still 书籍', /^全部\|书籍\*/.test(await bktabs()));
  await J(`document.querySelector('[data-bgenre="philosophy"]').click()`); await sleep(400);
  ok('the same genre again: back to all', (await titles()).length === 6);
  await J(`document.querySelector('[data-bgenre="novel"]').click()`); await sleep(400);
  ok('novels: The Tale and Short Story', (await titles()).sort().join('|') === 'Short Story|The Tale');

  // ------------------------------------------------ an author
  await J(`${card('The Tale')}.querySelector('.bk-by .au').click()`); await sleep(500);
  ok('the name of an author on a card shows his books (the genre is let go), with a chip to take it back', (await titles()).sort().join('|') === 'Short Story|The Tale' && await J(`document.querySelector('.bkp-au .chip').textContent.includes('A. Writer')`) && (await lists()).length === 0, await titles());
  await J(`document.querySelector('.bkp-au .chip').click()`); await sleep(500);
  ok('the chip takes the author back', (await titles()).length === 6 && await J(`!document.querySelector('.bkp-au')`));

  // ------------------------------------------------ the language of the page's top bar still counts
  await lf('zh'); await sleep(200);
  ok('the language filter of the top bar still works on this page: only Chinese books, and no row of genres when there is only one', (await titles()).sort().join('|') === '孙子兵法|论语' && await J(`!document.querySelector('#dTabs [data-bgenre]')`), [await titles(), await J(`state.lf`)]);
  await lf('all'); await sleep(200);

  // ------------------------------------------------ the progress of the reader
  await J(`state.progress['bk:tale0001']={i:1, pct:40, at:Date.now(), done:[0]}; LS.set('progress',state.progress); render()`); await sleep(500);
  const pr = await J(`(()=>{ const c=${card('The Tale')}; return {meta:c.querySelector('.xmeta').textContent, p:(c.querySelector('.bk-prog')||{style:{}}).style.getPropertyValue('--p'), go:c.querySelector('.bk-go').textContent}; })()`);
  ok('a book that the reader has begun: "读到 Chapter 2 · 47%", a thin line on the cover of the same length, "继续阅读"', /读到 Chapter 2 · 47%/.test(pr.meta) && pr.p === '47%' && pr.go === '继续阅读', pr);

  // ------------------------------------------------ leaving a book: no window
  await J(`${card('The Tale')}.querySelector('.bk-go').click()`); await sleep(3000);
  const inBook = await J(`({reader:!document.querySelector('#reader').hidden, title:document.querySelector('#readerTitle').textContent})`);
  await J(`document.querySelector('#readerBack').click()`); await sleep(800);
  const out = await J(`({reader:!document.querySelector('#reader').hidden, dlg:document.querySelector('#bookDlg').open, anyDlg:!!document.querySelector('dialog[open]'), title:document.querySelector('#viewTitle').textContent, cards:document.querySelectorAll('#grid .card').length})`);
  ok('leaving the book: it just closes, no window comes up, and the page of the books is there', inBook.reader && /The Tale/.test(inBook.title) && !out.reader && !out.dlg && !out.anyDlg && out.title === '精选读物' && out.cards === 6, [inBook, out]);
  await J(`${card('The Tale')}.querySelector('.bk-go').click()`); await sleep(2500);
  await c.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }); await c.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }); await sleep(700);
  ok('Esc leaves it the same way', await J(`document.querySelector('#reader').hidden && !document.querySelector('dialog[open]')`));
  await J(`${card('The Tale')}.querySelector('.bk-go').click()`); await sleep(2500);
  await J(`window.dispatchEvent(new PopStateEvent('popstate',{state:{publicRoute:'books'}}))`); await sleep(700);          // (what the browser's back button gives the page when it leaves the reader: the state of the page below; a real back step may first take the chapter's own frame off the history)
  ok('the back button of the browser leaves it the same way: the reader closes and no window comes up', await J(`document.querySelector('#reader').hidden && !document.querySelector('dialog[open]')`));

  // ------------------------------------------------ the other pages: a picked book has no badge there either
  await J(`(()=>{ const b=document.createElement('button'); b.dataset.dtype='all'; document.body.appendChild(b); b.click(); b.remove(); })()`); await sleep(800);
  await J(`state.dShelf='books'; state.dLimit=200; render()`); await sleep(600);                      // (the books among everything: the shelf of the books chosen, as the other book tests do)
  const all = await J(`(()=>{ const c=[...document.querySelectorAll('#grid .card')].find(c=>c.querySelector('.card-title a')&&c.querySelector('.card-title a').textContent==='The Tale'); return c ? {badges:!!c.querySelector('.why, .ftype, .lic, .chips, .tag, .shelf-link, .mono-sm'), all:c.textContent.replace(/\\s+/g,' ')} : null; })()`);
  ok('in the list of everything a picked book has no "站长推荐", no "书籍", no licence either; the filter bar is there again', all && !all.badges && !/站长推荐|书籍|公有领域/.test(all.all) && await J(`document.querySelector('#dirBar').offsetParent!==null`), all);

  // ------------------------------------------------ a phone
  await c.mobile(390, 780, 3); await sleep(500);
  await fresh(); await toPage();
  const ph0 = await J(`(()=>{ const rs=[...document.querySelectorAll('.bkp-lists .bkp-slide .bkp-list')].map(b=>b.getBoundingClientRect()), tb=[...document.querySelectorAll('#dTabsMode [data-bktab]')].map(b=>Math.round(b.getBoundingClientRect().height)), ar=document.querySelector('.bkp-ar'), sl=document.querySelector('.bkp-slide'), all=[...document.querySelectorAll('.bkp-h .row-all')]; return {lists:rs.length, first:Math.round(rs[0].left), w:Math.round(rs[0].width), next:Math.round(rs[1].left), vw:innerWidth, tabH:Math.min(...tb), tabs:document.querySelectorAll('#dTabsMode [data-bktab]').length, over:document.documentElement.scrollWidth>innerWidth, all:all.length, allOk:all.every(b=>b.offsetParent!==null && b.getBoundingClientRect().right<=innerWidth), ar:!ar ? 'none' : getComputedStyle(ar).overflowX, arSlides:!ar || ar.scrollWidth>ar.clientWidth, slOverflow:sl ? getComputedStyle(sl).overflowX : 'none', slSlides:!!sl && sl.scrollWidth>sl.clientWidth, others:[...document.querySelectorAll('#dirReco *')].filter(e=>!e.closest('.bkp-ar') && !e.closest('.bkp-slide')).some(e=>{ const o=getComputedStyle(e).overflowX; return (o==='auto'||o==='scroll') && e.scrollWidth>e.clientWidth; })}; })()`);
  ok('on a phone, 全部: the second level is finger-sized (40 px) tabs in one row; the book lists and the audiobook covers are two rows that slide sideways (and only they), a list card is wider than half the screen and the next one shows; the small "全部" is in the heading of each; nothing sideways on the page', ph0.tabH >= 40 && ph0.lists === 5 && ph0.first >= 8 && ph0.w > ph0.vw / 2 && ph0.next < ph0.vw && ph0.slOverflow === 'auto' && ph0.slSlides && (ph0.ar === 'none' || (ph0.ar === 'auto' && ph0.arSlides)) && ph0.all === (ph0.ar === 'none' ? 1 : 2) && ph0.allOk && !ph0.over && !ph0.others, ph0);
  await goTab('books');
  const ph = await J(`(()=>{ const tb=[...document.querySelectorAll('#dTabs [data-bgenre]')].map(b=>Math.round(b.getBoundingClientRect().height)); return {tabH:Math.min(...tb), over:document.documentElement.scrollWidth>innerWidth, slide:getComputedStyle(document.querySelector('#dTabs')).overflowX, wrap:getComputedStyle(document.querySelector('#dTabs')).flexWrap}; })()`);
  ok('on a phone, 书籍: the genres are finger-sized (40 px) in one row that slides', ph.tabH >= 40 && !ph.over && ph.slide === 'auto' && ph.wrap === 'nowrap', ph);
  const ft = await J(`(()=>{ const cs=[...document.querySelectorAll('#grid .card')].slice(0,2); return cs.map(c=>{ const cr=c.getBoundingClientRect(), r=s=>{ const e=c.querySelector(s); return e ? e.getBoundingClientRect() : null; }, h=r('.cstat.heart'), g=r('.bk-go'), b=r('[data-d="save"]'), ic=r('.cstat.heart .icon'); const x=(a,b2)=>a.right>b2.left+1 && b2.right>a.left+1; return {inside:h.left>=cr.left-1 && b.right<=cr.right+1, apart:!x(h,g) && !x(g,b) && !x(h,b), icon:Math.round(ic.width), go:Math.round(g.width), counts:c.querySelectorAll('.cstat:not(.heart)').length && [...c.querySelectorAll('.cstat:not(.heart)')].some(e=>e.offsetParent!==null)}; }); })()`);
  ok('on a phone, the foot of a book card is the heart, "试读" and the bookmark in one row: nothing on top of anything, the heart keeps its shape, the counts of views and heat are not shown', ft.length === 2 && ft.every(f => f.inside && f.apart && f.icon === 21 && f.go >= 44 && !f.counts), ft);
  await goTab('lists');
  ok('on a phone, 书单: one list to a row, each with its line, nothing sideways', await J(`(()=>{ const rs=[...document.querySelectorAll('.bkp-list')].map(b=>b.getBoundingClientRect()); return rs.length===5 && new Set(rs.map(r=>Math.round(r.left))).size===1 && Math.max(...rs.map(r=>r.right))<=innerWidth && document.documentElement.scrollWidth<=innerWidth; })()`));
  await goTab('books');
  const hp = await J(`(()=>{ const h=${card('The Tale')}.querySelector('.cstat.heart').getBoundingClientRect(); return {w:Math.round(h.width), h:Math.round(h.height)}; })()`);
  ok('on a phone the heart is at least 44 px', hp.w >= 44 && hp.h >= 44, hp);
  await c.shot(P.SHOTS + '/bookpage_phone.png');
  await c.desktop(1280, 900, 1);

  // ------------------------------------------------ English
  await fresh('en'); await toPage();
  const he = await head();
  const tabsAll = await bktabs();
  await goTab('books');
  ok('English: the heading (nothing under it), the second level, the lists (全部), the genres (书籍)', he.title === 'Reading picks' && he.sub === '' && /^All\*\|Books\|(Audiobooks\|)?Book lists$/.test(tabsAll) && (await tabs()) === 'All*|Fiction|Philosophy|Tech|Magazines', [he, tabsAll, await tabs()]);
  await goTab('');
  ok('English: the lists of 全部', (await lists()).join('|') === 'Start|Developers|Old books|Fiction|More', await lists());
  const te = await J(`(()=>{ const c=${card('The Tale')}; return {meta:c.querySelector('.xmeta').textContent, all:c.textContent, badges:!!c.querySelector('.why, .ftype, .lic, .chips, .tag, .shelf-link, .mono-sm')}; })()`);
  ok('English: the card says "English" and "3 chapters", and has no badge and no licence', /English/.test(te.meta) && /3 chapters/.test(te.meta) && !te.badges && !/Public domain|Editor/i.test(te.all), te);
  await J(`document.querySelector('.bkp-list').click()`); await sleep(500);
  ok('English: a list has its name, its line and the way back "‹ Reading picks"', (await head()).title === 'Start' && /read these first/.test((await head()).sub) && /Reading picks/.test(await J(`document.querySelector('.bkp-back').textContent`)));

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('ERROR', e.message); process.exit(2); });
