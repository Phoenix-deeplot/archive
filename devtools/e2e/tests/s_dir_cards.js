// e2e: a book card that a reader submitted and the maintainer approved (it lives on the community shelf, kind "post": a title, an author, a summary, and the hosted page of the card; no chapters, not a
// readable page) is in the public space: found by search, in the list of the type "book", in "all"; it is NOT on the page of the picked books. A book with no chapters on any other shelf is still not listed (850fe80).
const fs = require('fs');
const { connect, sleep } = require('../cdp');
const { writeDir } = require('../dir_fixture.js');
const P = require('../paths');
const BASE = 'http://127.0.0.1:8820/', SITE = 'http://127.0.0.1:8850', DIRF = P.DIST + '/dir/directory.json';
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('PASS', name); } else { fail++; console.log('FAIL', name, extra === undefined ? '' : JSON.stringify(extra).slice(0, 800)); } };

const CH = { s: '127.0.0.1:8850', p: 'Tale/', n: ['Chapter 1', 'Chapter 2', 'Chapter 3'] };
const book = (id, title, extra) => ({ id, title, summary: 'About ' + title + ': a short summary, long enough to be a summary of a book and not only a title.', url: SITE + '/a/' + id, image: '', date: '', type: 'book', lang: 'en', tags: ['小说', '在线书籍'], shelf: 'books', author: 'A. Writer', license: 'public-domain', ...extra });
const PICKED = [book('tale0001', 'The Tale', { url: SITE + '/wiki/Tale', bid: 'tale', ch: CH }), book('short001', 'Short Story', { bid: 'short', readable: true })];
const CARD = { id: 'cardbook01', title: '我是成龙', summary: '全书分为六个章节。他的童年很短暂，在戏曲学院过了十年；他十七岁闯荡电影圈，自告奋勇尝试一些高难度的危险工作。', url: SITE + '/p/r47-card/', image: '', date: '2026-10-20', type: 'book', lang: 'zh',
  tags: ['武术指导'], shelf: 'posts', author: '成龙；朱墨', toc: ['前言', '第一章 野孩子'] };
const NOCH_PICKED = book('dropbook1', 'Only A Summary', { bid: 'x' });                          // on the picked shelf, no chapters, not readable: not listed
const NOCH_FEED = { ...CARD, id: 'cardbook02', title: 'A Card On A Blog Shelf', shelf: 'blogA' };    // a book on a program's shelf, no chapters: not listed
const addBooks = () => {
  writeDir();
  const d = JSON.parse(fs.readFileSync(DIRF, 'utf8'));
  d.shelves.push({ id: 'books', name: '精选图书', description: '人工挑选的、可以免费阅读的书和刊物', home: '', kind: 'books', lang: '', license: '', tags: [], n: PICKED.length, updated: '2026-10-22', feed: '', status: 'ok', featured: true, rights: 'licensed' });
  d.shelves.find(s => s.id === 'posts').n += 1;
  d.items.push(...PICKED, CARD, NOCH_PICKED, NOCH_FEED); d.count = d.items.length;
  fs.writeFileSync(DIRF, JSON.stringify(d));
};

(async () => {
  const c = await connect(9444);
  c.autoDialog(true);
  await c.send('Network.enable'); await c.send('Network.setCacheDisabled', { cacheDisabled: true });
  const J = expr => c.js(`(()=>{ const {state,LS,render}=window.__zt||{}; return eval(${JSON.stringify(expr)}); })()`);
  const fresh = async (lang = 'zh') => {
    await c.goto('about:blank', 200); await c.clearSite('http://127.0.0.1:8820'); await c.goto(BASE, 1500);
    await J(`localStorage.setItem('archive.lang', JSON.stringify('${lang}')); localStorage.setItem('archive.intro','1'); localStorage.setItem('archive.ver', JSON.stringify('2026-10-22')); localStorage.setItem('archive.guideTipOff','1'); localStorage.setItem('archive.dirIntroOff','1')`);
    await c.goto(BASE, 2500);
    await J(`document.querySelector('[data-space="dir"]').click()`); await sleep(1800);
  };
  const titles = () => J(`[...document.querySelectorAll('#grid .card .card-title a')].map(a=>a.textContent)`);
  const search = async w => { await J(`(()=>{ const q=document.querySelector('#q'); q.focus(); q.value=${JSON.stringify(w)}; q.dispatchEvent(new Event('input',{bubbles:true})); })()`); await sleep(700); };
  const has = id => J(`state.dirData.items.some(i=>i.id===${JSON.stringify(id)})`);

  addBooks();
  await c.desktop(1280, 900, 1);
  await fresh();

  // ------------------------------------------------ what the page keeps of the directory
  ok('the reader\'s book card is in the directory the page uses', await has('cardbook01'));
  ok('the books that can be read (chapters, a readable page) are in it', (await has('tale0001')) && (await has('short001')));
  ok('a book with no chapters on the picked shelf is not', !(await has('dropbook1')));
  ok('a book with no chapters on a program\'s shelf is not (the rule of 11-12 stands)', !(await has('cardbook02')));

  // ------------------------------------------------ it can be found
  await search('成龙');
  let t = await titles();
  ok('search finds it by its title', t.includes('我是成龙'), t);
  const link = await J(`(()=>{ const c=[...document.querySelectorAll('#grid .card')].find(x=>x.textContent.includes('我是成龙')); if(!c) return null; const a=c.querySelector('.card-title a'); return {href:a.href, text:c.textContent.replace(/\\s+/g,' ').slice(0,200)}; })()`);
  ok('its card opens its own page (the hosted card)', link && link.href === SITE + '/p/r47-card/', link);
  ok('...and it carries the author and the summary', link && /成龙；朱墨/.test(link.text) && /戏曲学院/.test(link.text), link);
  await search('朱墨');
  ok('search finds it by its author too', (await titles()).includes('我是成龙'));
  await search('');
  await J(`state.dBrowse=true; state.dType='book'; state.dTab=''; state.dView='all'; render()`); await sleep(700);
  t = await titles();
  ok('the type "book" lists it, with the books that can be read', t.includes('我是成龙') && t.includes('The Tale') && t.includes('Short Story'), t);
  ok('...and not the two that were left out', !t.includes('Only A Summary') && !t.includes('A Card On A Blog Shelf'), t);

  // ------------------------------------------------ the page of the picked reading has the picked books, and after them the books that readers sent (marked)
  await J(`state.dType='all'; render()`); await sleep(300);
  await J(`document.querySelector('#cats [data-dlanding="books"]').click()`); await sleep(1000);
  t = await titles();
  ok('the page of the picked reading: the two picked books, then the reader\'s card (last)', t.length === 3 && t.slice(0, 2).includes('The Tale') && t.slice(0, 2).includes('Short Story') && t[2] === '我是成龙', t);
  ok('...the reader\'s card says so ("读者推荐"), and has a drawn cover and no "试读" button; the picked ones do not say it', await J(`(()=>{ const cs=[...document.querySelectorAll('#grid .xcard')], r=cs.find(c=>/我是成龙/.test(c.textContent)); return !!r && !!r.querySelector('.tag.byreader') && /读者推荐/.test(r.querySelector('.xmeta').textContent) && !!r.querySelector('.xcover.bk') && !r.querySelector('.bk-go') && cs.filter(c=>c!==r).every(c=>!c.querySelector('.tag.byreader')); })()`));
  await c.shot(P.SHOTS + '/dir_cards_picked.png');

  // ------------------------------------------------ the shelf of the community shows it, with the other post
  await J(`state.dLanding=''; state.dBrowse=true; state.dType='all'; state.dShelf='posts'; render()`); await sleep(700);
  t = await titles();
  ok('the shelf "社区投稿" lists the post and the card', t.includes('我是成龙') && t.includes('社区一篇'), t);

  // ------------------------------------------------ English
  await fresh('en');
  await J(`state.dBrowse=true; state.dType='book'; state.dTab=''; state.dView='all'; render()`); await sleep(700);
  t = await titles();
  ok('English page: the type "book" still lists the card (its language is Chinese; the language filter is "all")', t.includes('我是成龙'), t);

  console.log(`\n${pass} passed, ${fail} failed`);
  c.close();
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('ERROR', e.message); process.exit(2); });
