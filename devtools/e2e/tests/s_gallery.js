// e2e: the galleries of "what to watch" (/watch/gallery/): the page reads docs/gallery/ of the directory (a made-up copy here), style tabs, a wall of tiles with the proportions of the pictures, the viewer
// (big picture, next / previous, the page it came from, subscribe / unsubscribe with the same button, the heart), a search that maps words to styles, the way in from the discovery page (three galleries) and
// from the sidebar and the videos page; zh / en / a phone
const fs = require('fs');
const { connect, sleep } = require('../cdp');
const O = require('../paths').DIST + '/';
const BASE = 'http://127.0.0.1:8820/', GAL = O + 'dir/gallery/', FEEDS = O + 'dir/feeds/', CAT = O + 'dir/catalog/';
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('PASS', name); } else { fail++; console.log('FAIL', name, extra === undefined ? '' : JSON.stringify(extra).slice(0, 600)); } };

const PIC = 'https://127.0.0.1:9/p/';                                                 // (nothing answers there: the tiles stay coloured, which is all the test needs)
const STYLES = [
  { id: 'landscape', zh: '风景', en: 'Landscapes', group: 'nature', syn: ['风景', '风光', 'landscape'], n: 12 },
  { id: 'mountain', zh: '山川', en: 'Mountains', group: 'nature', syn: ['山', '山川', 'mountain', 'mountains'], n: 6 },
  { id: 'anime', zh: '二次元', en: 'Anime', group: 'art', syn: ['二次元', '动漫', 'anime'], n: 8 },
  { id: 'space', zh: '太空', en: 'Space', group: 'nature', syn: ['太空', '星空', 'space', 'galaxy'], n: 6 }];
const pics = (style, f, n, base) => Array.from({ length: n }, (_, i) => ({ id: (f.startsWith('konachan') ? 'kc' : 'wh') + '-' + style + i, src: PIC + style + i + '.jpg', full: PIC + style + i + '_big.jpg', w: i % 2 ? 1600 : 900, h: i % 2 ? 900 : 1600, title: style + ' picture ' + i, link: 'https://example.org/' + style + '/' + i, d: '2026-11-0' + (1 + i % 9), s: 100 - i, f, st: style }));
const FEEDIDS = { landscape: 'wallhaven-landscape', mountain: 'wallhaven-mountain', anime: 'konachan-anime', space: 'wallhaven-space' };
const writeGal = () => {
  fs.mkdirSync(GAL, { recursive: true }); fs.mkdirSync(FEEDS, { recursive: true }); fs.mkdirSync(CAT, { recursive: true });
  const all = [];
  STYLES.forEach(s => { const its = pics(s.id, FEEDIDS[s.id], s.n); all.push(...its); fs.writeFileSync(GAL + 'items-' + s.id + '.json', JSON.stringify({ v: 1, style: s.id, items: its })); });
  fs.writeFileSync(GAL + 'hot.json', JSON.stringify({ v: 1, items: all.slice(0, 40) }));
  fs.writeFileSync(GAL + 'index.json', JSON.stringify({ v: 1, generated: '2026-11-11', tier: 'all', total: all.length, styles: STYLES, sources: [{ id: 'wallhaven', name: 'wallhaven', home: 'https://wallhaven.cc/', n: 24 }, { id: 'konachan', name: 'Konachan', home: 'https://konachan.net/', n: 8 }] }));
  STYLES.forEach(s => {                                                             // the static feed of each gallery (the page subscribes to it through the service)
    const items = pics(s.id, FEEDIDS[s.id], 6).map(p => `<item><title>${p.title}</title><link>${p.link}</link><guid isPermaLink="false">${p.id}</guid><pubDate>Mon, 09 Nov 2026 10:00:00 GMT</pubDate><description>${p.title}</description></item>`).join('');
    fs.writeFileSync(FEEDS + 'gal-' + FEEDIDS[s.id] + '.xml', `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>${s.zh}</title><link>https://wallhaven.cc/</link><description>d</description>${items}</channel></rss>`);
  });
  fs.mkdirSync(GAL + 'mature/', { recursive: true }); fs.mkdirSync(FEEDS + 'mature/', { recursive: true });
  const mp = pics('portrait', 'wallhaven-portrait-mature', 5);
  fs.writeFileSync(GAL + 'mature/items-portrait.json', JSON.stringify({ v: 1, style: 'portrait', items: mp })); fs.writeFileSync(GAL + 'mature/hot.json', JSON.stringify({ v: 1, items: mp }));
  fs.writeFileSync(GAL + 'mature/index.json', JSON.stringify({ v: 1, generated: '2026-11-11', tier: 'mature', total: 5, styles: [{ id: 'portrait', zh: '人像', en: 'Portraits', group: 'people', syn: ['人像', '美女', 'portrait'], n: 5 }], sources: [] }));
  fs.writeFileSync(FEEDS + 'mature/gal-wallhaven-portrait-mature.xml', fs.readFileSync(FEEDS + 'gal-wallhaven-landscape.xml', 'utf8'));
  const row = s => ({ id: 'gal-' + FEEDIDS[s.id], name: 'wallhaven · ' + s.zh, name_en: 'wallhaven · ' + s.en, feed: BASE + 'dir/feeds/gal-' + FEEDIDS[s.id] + '.xml', home: 'https://wallhaven.cc/', lang: 'zh', neu: true, desc: s.zh + '的热门图', desc_en: s.en, s: [], d: '2026-11-09', img: PIC + s.id + '0.jpg', t: 'gallery', i: 'photo', g: ['landscape'], hub: 'gallery', h: 20, v: true });
  fs.writeFileSync(CAT + 'index.json', JSON.stringify({ v: 1, generated: '2026-11-11', total: 4, off: 0, unsorted: 0, types: [{ id: 'gallery', zh: '图集', en: 'Galleries' }], interests: [{ id: 'photo', zh: '摄影图集', en: 'Photography', tags: [{ id: 'landscape', zh: '风景', en: 'Landscapes' }] }], scenes: [], sources: [{ id: 'gallery', name: '图集', name_en: 'Galleries' }] }));
  fs.writeFileSync(CAT + 'catalog.json', JSON.stringify({ v: 1, generated: '2026-11-11', items: STYLES.map(row) }));
};

(async () => {
  const c = await connect(9444);
  const settle = await require('../settle')(c);
  c.autoDialog(true);
  await c.send('Network.enable'); await c.send('Network.setCacheDisabled', { cacheDisabled: true });
  const J = expr => c.js(`(()=>{ const {state,idb,LS,render}=window.__zt||{}; return eval(${JSON.stringify(expr)}); })()`);
  const fresh = async (lang, path = 'watch/gallery/', w = 1280, h = 900, phone = false) => {
    if (phone) await c.mobile(w, h, 2); else await c.desktop(w, h, 1);
    await c.goto('about:blank', 200); await c.clearSite('http://127.0.0.1:8820'); await c.goto(BASE, 0); await settle(1500);
    await J(`localStorage.setItem('archive.lang', JSON.stringify('${lang}')); localStorage.setItem('archive.intro','1'); localStorage.setItem('archive.ver', JSON.stringify('2026-10-22')); localStorage.setItem('archive.dirIntroOff','1'); localStorage.setItem('archive.guideTipOff','1')`);
    await c.goto(BASE + path, 0); await settle(3200);
  };
  const click = async sel => { await J(`document.querySelector(${JSON.stringify(sel)}).click()`); await settle(500); };
  const typeQ = async v => { await J(`const i=document.querySelector('#q'); i.value=${JSON.stringify(v)}; i.dispatchEvent(new Event('input',{bubbles:true}))`); await settle(1200); };
  const nSubs = () => J(`state.cols.filter(x=>x.feed).length`);
  const tabs = () => J(`[...document.querySelectorAll('.gl-styles .cg-tab')].map(x=>x.textContent)`);
  const SH = require('../paths').SHOTS;
  fs.writeFileSync(O + 'recommended.json', JSON.stringify({ version: 1, updated: '2026-11-11', groups: [] }));
  writeGal();

  // ------------------------------------------------ the page (zh)
  await fresh('zh');
  ok('the address /watch/gallery/ opens the gallery page, the title says so, the box at the top is the box of galleries', await J(`!!document.getElementById('glRoot') && document.querySelector('#viewTitle').textContent==='图集' && document.querySelector('#qScope').textContent==='图集' && /搜图集/.test(document.querySelector('#q').placeholder)`));
  ok('"视频 | 图集" is at the top, the gallery side is on', await J(`[...document.querySelectorAll('.gl-seg a')].map(a=>a.textContent+':'+a.getAttribute('aria-selected')).join()`) === '视频:false,图集:true');
  ok('the tabs: hot, then the styles of the index (the ones that have pictures)', JSON.stringify(await tabs()) === JSON.stringify(['热门', '风景', '山川', '二次元', '太空']), await tabs());
  ok('hot: a wall of tiles (40 at most at once), each with the proportions of its picture, the pictures asked for without a referrer', await J(`(()=>{ const t=[...document.querySelectorAll('.gl-tile')]; return t.length===32 && t.every(x=>/^[0-9.]+$/.test(x.style.getPropertyValue('--r')) && x.querySelector('img').referrerPolicy==='no-referrer' && x.querySelector('img').loading==='lazy'); })()`));
  ok('a style: only its pictures', await (async () => { await click('[data-gl-style="landscape"]'); return (await J(`document.querySelectorAll('.gl-tile').length`)) === 12 && (await J(`document.querySelector('.gl-styles [aria-selected="true"]').textContent`)) === '风景'; })());
  ok('the sidebar has the row "图集" (with the number of pictures) under the videos, and it is the one that is on', await J(`(()=>{ const r=[...document.querySelectorAll('#cats .cat-btn')].find(b=>b.dataset.dlanding==='gallery'); return !!r && r.getAttribute('aria-current')==='true' && /32/.test(r.textContent) && document.querySelector('#cats [data-dlanding="watch"]').getAttribute('aria-current')!=='true'; })()`));
  await c.shot(SH + '/gallery_zh.png');

  // ------------------------------------------------ the viewer
  await click('.gl-tile');
  const vw = await J(`({open:document.querySelector('#glView').open, cap:document.querySelector('#glCap').textContent, link:document.querySelector('#glSrcLink').href, src:document.querySelector('#glImg').getAttribute('src'), prev:document.querySelector('#glPrev').hidden, next:document.querySelector('#glNext').hidden})`);
  ok('a tile opens the viewer: the big picture (when it does not load, the tile’s own picture stays), what it is, the style and the source, the way back to its page', vw.open && /landscape picture 0/.test(vw.cap) && /风景/.test(vw.cap) && /wallhaven/.test(vw.cap) && vw.link === 'https://example.org/landscape/0' && /landscape0(_big)?\.jpg$/.test(vw.src) && vw.prev && !vw.next, vw);
  await click('#glNext');
  ok('next goes to the next picture (and the first one has no "previous")', await J(`/landscape picture 1/.test(document.querySelector('#glCap').textContent) && !document.querySelector('#glPrev').hidden`));
  await J(`document.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight'}))`); await sleep(300);
  ok('the arrow keys move too', await J(`/landscape picture 2/.test(document.querySelector('#glCap').textContent)`));
  const n0 = await nSubs();
  await click('#glSub'); await sleep(1800);
  ok('"订阅这个风格" subscribes to the static feed of the gallery; the button says so', await nSubs() === n0 + 1 && await J(`document.querySelector('#glSub').textContent`) === '✓ 已订阅这个风格' && await J(`state.cols.some(x=>x.feed && /gal-wallhaven-landscape\\.xml$/.test(x.feed.url))`));
  await click('#glSub'); await sleep(1500);
  ok('the same button again unsubscribes', await nSubs() === n0 && await J(`document.querySelector('#glSub').textContent`) === '订阅这个风格');
  await click('#glLike');
  ok('the heart is a toggle that is kept here', await J(`document.querySelector('#glLike').textContent==='♥' && !!LS.get('cgLikes',{})['gal-wallhaven-landscape']`));
  await click('#glLike');
  await click('#glClose');
  ok('the viewer closes', await J(`!document.querySelector('#glView').open`));

  // ------------------------------------------------ search
  await typeQ('山');
  ok('a word is mapped to the styles that have it (山 → 山川), the note says how many, no tab is on', await J(`document.querySelectorAll('.gl-tile').length`) === 6 && /“山”：6 张/.test(await J(`document.querySelector('.gl-note').textContent`)) && await J(`document.querySelectorAll('.gl-styles [aria-selected="true"]').length`) === 0);
  await typeQ('galaxy');
  ok('an English word too (galaxy → 太空)', await J(`document.querySelectorAll('.gl-tile').length`) === 6);
  await typeQ('zzzz');
  ok('nothing found says so and offers style names', await J(`/没有找到“zzzz”的图集/.test(document.querySelector('.gl-state').textContent)`));
  await typeQ('');
  ok('with the box emptied the wall is back', await J(`document.querySelectorAll('.gl-tile').length`) > 0);
  await click('[data-gl-style="anime"]');
  ok('a style after a search: the search is cleared', await J(`document.querySelector('#q').value===''`) && (await J(`document.querySelectorAll('.gl-tile').length`)) === 8);

  // ------------------------------------------------ the 18+ galleries: nothing is asked for before the reader switches them on, they come from files of their own, and they are switched off again
  await fresh('zh');
  ok('by default the page never asks for the 18+ files and has no 18+ tab; the way to switch them on is a quiet line at the foot', await J(`!performance.getEntriesByType('resource').some(r=>r.name.includes('/mature/')) && !document.body.classList.contains('gl-mature') && !document.querySelector('.gl-m') && document.querySelector('[data-gl-mature]').textContent==='显示成人内容（18+）'`));
  await click('[data-gl-mature]'); await settle(1200);
  ok('switched on (the age question is answered): the 18+ tabs are there after the others, the ad rail is hidden, the choice is kept', await J(`[...document.querySelectorAll('.gl-styles .cg-tab')].slice(-2).map(x=>x.textContent).join()==='18+,人像 18+' && document.body.classList.contains('gl-mature') && LS.get('glMature',false)===true && document.querySelector('[data-gl-mature]').textContent==='隐藏成人内容'`));
  await click('[data-gl-style="m:portrait"]'); await settle(900);
  ok('an 18+ style: its pictures from the file of its own', await J(`document.querySelectorAll('.gl-tile').length`) === 5);
  await click('.gl-tile'); await settle(800);
  ok('the viewer says 18+', await J(`document.querySelector('#glCap').textContent.includes('18+')`));
  const m0 = await nSubs();
  await click('#glSub'); await sleep(1800);
  const ms = await J(`({n:state.cols.filter(x=>x.feed).length, urls:state.cols.filter(x=>x.feed).map(x=>x.feed.url), btn:document.querySelector('#glSub').textContent, view:state.gl.view, f:(state.gl.list[state.gl.view]||{}).f, m:(state.gl.list[state.gl.view]||{}).m})`);
  ok('subscribing to an 18+ gallery subscribes to its feed below mature/ (once)', ms.n === m0 + 1 && ms.urls.some(u => u.endsWith('/feeds/mature/gal-wallhaven-portrait-mature.xml')) && ms.btn === '✓ 已订阅这个风格', [m0, ms]);
  await click('#glClose');
  await typeQ('美女');
  ok('a search finds an 18+ style while they are switched on (美女 is a word of the 18+ style 人像)', await J(`document.querySelectorAll('.gl-tile').length`) === 5);
  await typeQ('');
  await click('[data-gl-mature]'); await settle(600);
  ok('switched off: the 18+ tabs go, the page is as before, the choice is kept off', await J(`!document.querySelector('.gl-m') && !document.body.classList.contains('gl-mature') && LS.get('glMature',false)===false && document.querySelector('[data-gl-mature]').textContent==='显示成人内容（18+）'`));
  await typeQ('美女');
  ok('...and the same search finds nothing any more', await J(`document.querySelectorAll('.gl-tile').length`) === 0 && /没有找到/.test(await J(`document.querySelector('.gl-state').textContent`)));
  await typeQ('');

  // ------------------------------------------------ the ways in
  await fresh('zh', 'discover/');
  ok('the discovery page has a section with three galleries (a few pictures each), pressing one opens the gallery at its style', await J(`document.querySelectorAll('.gl-home .gl-card').length`) === 3 && await J(`[...document.querySelectorAll('.gl-home .gl-card')].every(c=>c.querySelectorAll('img').length>=3)`));
  await click('.gl-home [data-gl-home="anime"]'); await settle(1200);
  ok('...at that style, and the address is the gallery one', await J(`location.pathname==='/watch/gallery/' && document.querySelector('.gl-styles [aria-selected="true"]').textContent==='二次元'`));
  await fresh('zh', 'watch/');
  ok('the page of the videos has the same "视频 | 图集" at its top, the videos side is on', await J(`[...document.querySelectorAll('.gl-seg a')].map(a=>a.textContent+':'+a.getAttribute('aria-selected')).join()`) === '视频:true,图集:false');
  await click('.gl-seg [data-dlanding="gallery"]'); await settle(900);
  ok('...and "图集" there goes to the galleries', await J(`!!document.getElementById('glRoot')`));

  // ------------------------------------------------ English
  await fresh('en');
  ok('English: the names of the styles are English, the box says Galleries', JSON.stringify(await tabs()) === JSON.stringify(['Hot', 'Landscapes', 'Mountains', 'Anime', 'Space']) && await J(`document.querySelector('#qScope').textContent`) === 'Galleries');
  await typeQ('mountain');
  ok('English search: mountain → Mountains', await J(`document.querySelectorAll('.gl-tile').length`) === 6 && /“mountain”: 6/.test(await J(`document.querySelector('.gl-note').textContent`)));

  // ------------------------------------------------ a phone
  await fresh('zh', 'watch/gallery/', 390, 844, true);
  ok('a phone: two columns, no sideways scroll, the style tabs scroll sideways', await J(`getComputedStyle(document.querySelector('.gl-wall')).columnCount==='2' && document.documentElement.scrollWidth<=innerWidth+1 && document.querySelector('.gl-styles').scrollWidth>=document.querySelector('.gl-styles').clientWidth`));
  await click('.gl-tile');
  ok('the viewer is the whole screen, the buttons are 44 px high, the arrows are not there (a swipe)', await J(`(()=>{ const v=document.querySelector('#glView').getBoundingClientRect(), b=document.querySelector('#glSrcLink').getBoundingClientRect(); return Math.round(v.width)===innerWidth && Math.round(v.height)===innerHeight && b.height>=44 && getComputedStyle(document.querySelector('#glNext')).display==='none'; })()`));
  await c.shot(SH + '/gallery_phone.png');
  await click('#glClose');

  fs.rmSync(GAL, { recursive: true, force: true }); fs.rmSync(FEEDS, { recursive: true, force: true }); fs.rmSync(CAT, { recursive: true, force: true }); fs.rmSync(O + 'recommended.json', { force: true });
  console.log(`\n${pass} passed, ${fail} failed`);
  await c.close();
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('ERROR', e); process.exit(2); });
