// e2e: the galleries of "what to watch" (/watch/gallery/): the second tab beside the videos (no row of its own in the side list), the groups of styles in two rows, a wall of tiles with the proportions of the
// pictures and a heart on each, a sort (hot / newest), the viewer (how good the picture is, like, download of a standard picture, a lock on a high-definition one, the counters, next / previous, the page it came
// from, subscribe / unsubscribe with the same button), "my likes", a search that maps words to styles, the 18+ switch, three galleries on the discovery page; zh / en / a phone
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
// picture i of a style: every third one is high definition (3840 x 2160), the others are standard (1600 x 900); the dates differ, the first of a style is the oldest
const pics = (style, f, n) => Array.from({ length: n }, (_, i) => ({ id: (f.startsWith('konachan') ? 'kc' : 'wh') + '-' + style + i, src: PIC + style + i + '.jpg', mid: PIC + style + i + '_mid.jpg', hd: PIC + style + i + '_hd.jpg', w: i % 3 === 0 ? 3840 : 1600, h: i % 3 === 0 ? 2160 : 900,
  title: style + ' picture ' + i, link: 'https://example.org/' + style + '/' + i, d: '2026-11-' + String(1 + i).padStart(2, '0'), s: 100 - i, f, st: style }));
const FEEDIDS = { landscape: 'wallhaven-landscape', mountain: 'wallhaven-mountain', anime: 'konachan-anime', space: 'wallhaven-space' };
const writeGal = () => {
  fs.mkdirSync(GAL, { recursive: true }); fs.mkdirSync(FEEDS, { recursive: true }); fs.mkdirSync(CAT, { recursive: true });
  const all = [];
  STYLES.forEach(s => { const its = pics(s.id, FEEDIDS[s.id], s.n); all.push(...its); fs.writeFileSync(GAL + 'items-' + s.id + '.json', JSON.stringify({ v: 1, style: s.id, items: its })); });
  fs.writeFileSync(GAL + 'hot.json', JSON.stringify({ v: 1, items: all.slice(0, 40) }));
  fs.writeFileSync(GAL + 'index.json', JSON.stringify({ v: 1, generated: '2026-11-11', tier: 'all', total: all.length, styles: STYLES, sources: [{ id: 'wallhaven', name: 'wallhaven', home: 'https://wallhaven.cc/', n: 24 }, { id: 'konachan', name: 'Konachan', home: 'https://konachan.net/', n: 8 }] }));
  fs.mkdirSync(GAL + 'mature/', { recursive: true }); fs.mkdirSync(FEEDS + 'mature/', { recursive: true });
  const mp = pics('portrait', 'wallhaven-portrait-mature', 5);
  fs.writeFileSync(GAL + 'mature/items-portrait.json', JSON.stringify({ v: 1, style: 'portrait', items: mp })); fs.writeFileSync(GAL + 'mature/hot.json', JSON.stringify({ v: 1, items: mp }));
  fs.writeFileSync(GAL + 'mature/index.json', JSON.stringify({ v: 1, generated: '2026-11-11', tier: 'mature', total: 5, styles: [{ id: 'portrait', zh: '人像', en: 'Portraits', group: 'people', syn: ['人像', '美女', 'portrait'], n: 5 }], sources: [] }));
  STYLES.forEach(s => {                                                             // the static feed of each gallery (the page subscribes to it through the service)
    const items = pics(s.id, FEEDIDS[s.id], 6).map(p => `<item><title>${p.title}</title><link>${p.link}</link><guid isPermaLink="false">${p.id}</guid><pubDate>Mon, 09 Nov 2026 10:00:00 GMT</pubDate><description>${p.title}</description></item>`).join('');
    fs.writeFileSync(FEEDS + 'gal-' + FEEDIDS[s.id] + '.xml', `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>${s.zh}</title><link>https://wallhaven.cc/</link><description>d</description>${items}</channel></rss>`);
  });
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
    await J(`window.__posts=[]; const of=window.fetch; window.fetch=function(u,o){ if(o && o.method==='POST' && /\\/stat/.test(String(u))) window.__posts.push(String(o.body)); return of.apply(this,arguments); }; window.__opened=[]; window.open=(u)=>{ window.__opened.push(String(u)); return null; }; window.__imgs=[]; { const d=Object.getOwnPropertyDescriptor(HTMLImageElement.prototype,'src'); Object.defineProperty(HTMLImageElement.prototype,'src',{ set(v){ window.__imgs.push(String(v)); d.set.call(this,v); }, get(){ return d.get.call(this); }, configurable:true }); } 1`);          // (every picture that a script asks for is written down: the resource list of the browser keeps only 250)
  };
  const click = async sel => { await J(`document.querySelector(${JSON.stringify(sel)}).click()`); await settle(500); };
  const typeQ = async v => { await J(`const i=document.querySelector('#q'); i.value=${JSON.stringify(v)}; i.dispatchEvent(new Event('input',{bubbles:true}))`); await settle(1200); };
  const nSubs = () => J(`state.cols.filter(x=>x.feed).length`);
  const groups = () => J(`[...document.querySelectorAll('.gl-groups .cg-tab:not(.gl-refresh)')].map(x=>x.textContent)`);          // (the shuffle icon at the end of the row is not a group)
  const styles = () => J(`[...document.querySelectorAll('.gl-styles .cg-tag')].map(x=>x.textContent)`);
  const tiles = () => J(`document.querySelectorAll('.gl-tile').length`);
  const posts = async () => { await sleep(1500); return J(`window.__posts.join('|')`); };
  const SH = require('../paths').SHOTS;
  fs.writeFileSync(O + 'recommended.json', JSON.stringify({ version: 1, updated: '2026-11-11', groups: [] }));
  fs.mkdirSync(O + 'dir/p/', { recursive: true });
  fs.writeFileSync(O + 'dir/p/hd0.png', Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAFElEQVR4nGP8z8Dwn4EIwESMolGFZCsEAGPXAgNsXXeBAAAAAElFTkSuQmCC', 'base64'));
  writeGal();

  // ------------------------------------------------ the page (zh): the second tab of "what to watch"
  await fresh('zh');
  ok('the address /watch/gallery/ opens the gallery page, the heading is the one of "what to watch" (the same on both tabs), the box at the top is the box of galleries', await J(`!!document.getElementById('glRoot') && document.querySelector('#viewTitle').textContent==='看什么' && document.querySelector('#qScope').textContent==='图集' && /搜图集/.test(document.querySelector('#q').placeholder)`));
  ok('the second level of 看什么 is at the top: 全部 | the platforms | 图集, and 图集 is on (it is the last, at the right of the platforms; there is no 视频 | 图集 any more)', /^全部:false,.*图集:true$/.test(await J(`[...document.querySelectorAll('.gl-seg a')].map(a=>a.childNodes[0].textContent+':'+a.getAttribute('aria-selected')).join()`)) && !/视频/.test(await J(`document.querySelector('#watchSeg .gl-seg').textContent`)));
  ok('the side list has NO row of its own for the galleries: "看什么" is the row, and it is the one that is on', await J(`(()=>{ const rows=[...document.querySelectorAll('#cats .cat-btn')]; const w=rows.find(b=>b.dataset.dlanding==='watch'); return !rows.some(b=>b.dataset.dlanding==='gallery') && !!w && w.getAttribute('aria-current')==='true'; })()`));
  ok('two rows of chips: the groups first (hot, nature, art; the groups the index has), and no second row on "hot"', JSON.stringify(await groups()) === JSON.stringify(['热门', '自然风光', '艺术']) && (await styles()).length === 0, await groups());
  ok('hot: a wall of tiles (40 at most at once), each with the proportions of its picture and a heart, the pictures asked for without a referrer', await J(`(()=>{ const t=[...document.querySelectorAll('.gl-tile')]; return t.length===32 && t.every(x=>/^[0-9.]+$/.test(x.style.getPropertyValue('--r')) && x.querySelector('img').referrerPolicy==='no-referrer' && x.querySelector('img').loading==='lazy' && !!x.querySelector('.gl-heart')); })()`));
  const shuffleBtn = await J(`(()=>{ const b=document.querySelector('.gl-groups .gl-refresh'); return !!b && b.getAttribute('aria-label')==='换一批' && !!b.querySelector('svg'); })()`);
  const shuffled = await (async () => { const n0 = await tiles(); const before = await J(`[...document.querySelectorAll('.gl-tile img')].map(i=>i.dataset.o).join()`); await click('.gl-groups .gl-refresh'); await settle(800); const after = await J(`[...document.querySelectorAll('.gl-tile img')].map(i=>i.dataset.o).join()`); return n0 === await tiles() && [...before.split(',')].sort().join() === [...after.split(',')].sort().join() && before !== after; })();
  await fresh('zh');          // (the shuffle is a seed kept in the page: the page begins again, so that the steps below see the plain order)
  ok('a shuffle icon ends the row of groups ("换一批"); pressing it keeps the same pictures (the order changes, the wall starts again from the top)', shuffleBtn && shuffled);
  await click('[data-gl-group="nature"]');
  ok('a group: the second row has its styles (全部 and the three), the wall has the pictures of all three (24)', JSON.stringify(await styles()) === JSON.stringify(['全部', '风景', '山川', '太空']) && await tiles() === 24, [await styles(), await tiles()]);
  await click('[data-gl-style="landscape"]');
  ok('a style: only its pictures, the group stays', await tiles() === 12 && await J(`document.querySelector('.gl-groups [aria-selected="true"]').textContent`) === '自然风光' && await J(`document.querySelector('.gl-styles [aria-pressed="true"]').textContent`) === '风景');
  await click('[data-gl-group="art"]');
  ok('another group: its styles, its pictures', JSON.stringify(await styles()) === JSON.stringify(['全部', '二次元']) && await tiles() === 8);
  await click('[data-gl-group=""]');
  await c.shot(SH + '/gallery_zh.png');

  // ------------------------------------------------ the order: hot (what the sources gave, and what readers did); no button to change it
  ok('the galleries have no sort button and no time button (the hottest first is the order), and there is no line that explains the page', await J(`!document.querySelector('.gl-line') && !document.querySelector('[data-gl-sort]') && ![...document.querySelectorAll('.sort-btn,.tbtn,#viewBtn')].some(e=>e.offsetParent) && !document.querySelector('#watchSeg .tbtn') && !document.querySelector('.gl-sort') && !document.querySelector('.gl-note')`));          // (the buttons of the other pages stay in the page, hidden)
  await J(`if(state.heat) state.heat.pictures={}; render()`); await settle(900);          // (the counters of a rig that was used before have figures of their own: this check starts from none)
  await click('[data-gl-group="nature"]'); await click('[data-gl-style="landscape"]');
  const hot0 = await J(`state.gl.list.slice(0,3).map(x=>x.id).join()`);
  await J(`state.heat=state.heat||{items:{},shelves:{},sources:{}}; state.heat.pictures={'wh-landscape11':{o:40,s:0,u:0,l:9,d:0,h:400,dl:6}}; render()`); await settle(900);
  ok('what readers did lifts a picture: the one that readers looked at, liked and downloaded most comes first (the others by their own score)', hot0 === 'wh-landscape0,wh-landscape1,wh-landscape2' && await J(`state.gl.list[0].id`) === 'wh-landscape11', [hot0, await J(`state.gl.list.slice(0,3).map(x=>x.id).join()`)]);
  await J(`state.heat.pictures={}`);

  // ------------------------------------------------ the heart on a tile, "my likes"
  await click('[data-gl-group=""]');
  await click('.gl-tile .gl-heart');
  const liked = await J(`Object.keys(LS.get('glLikes',{}))`);
  ok('the heart on a tile likes the picture (kept on this device), the tile shows it, a chip "我喜欢的 1" appears', liked.length === 1 && await J(`document.querySelector('.gl-tile .gl-heart').textContent==='♥'`) && await J(`document.querySelector('[data-gl-group="mine"]').textContent`) === '♥ 我喜欢的 1', liked);
  ok('the like is counted (a picture, once): a "like" of kind pic goes to the counters', (await posts()).includes('"t":"like","k":"pic","id":"' + liked[0] + '"'));
  await click('[data-gl-group="mine"]');
  ok('"我喜欢的": the pictures this device liked, no search needed', await tiles() === 1 && await J(`state.gl.list[0].id`) === liked[0]);
  await click('.gl-tile .gl-heart');
  ok('the heart again takes it back: nothing left, the page says how to like', await tiles() === 0 && await J(`/点图上的 ♥/.test(document.querySelector('.gl-state').textContent)`) && await J(`Object.keys(LS.get('glLikes',{})).length`) === 0);
  await click('[data-gl-group=""]');

  // ------------------------------------------------ the viewer (of the gallery "风景": its pictures come in the order of their score, one after the other)
  await click('[data-gl-group="nature"]'); await click('[data-gl-style="landscape"]');
  await click('.gl-tile');
  const vw = await J(`({open:document.querySelector('#glView').open, cap:document.querySelector('#glCap').textContent, src:document.querySelector('#glImg').getAttribute('src'), prev:document.querySelector('#glPrev').hidden, next:document.querySelector('#glNext').hidden})`);
  ok('a tile opens the viewer: the picture (its medium version), what it is, the style, how good it is (size and 4K / 2K / HD / standard) and where it comes from', vw.open && /landscape picture 0/.test(vw.cap) && /风景/.test(vw.cap) && /3840×2160 4K/.test(vw.cap) && /wallhaven/.test(vw.cap) && /landscape0(_mid)?\.jpg$/.test(vw.src) && vw.prev && !vw.next, vw);
  ok('the picture is painted on a canvas: the viewer has no picture for the browser to "save as" (the loader is not shown), the tiles cannot be pointed at as pictures and cannot be dragged', await J(`(()=>{ const img=document.querySelector('#glImg'), cv=document.querySelector('#glCv'); return !!cv && cv.tagName==='CANVAS' && cv.width>0 && img.hidden && getComputedStyle(img).display==='none' && [...document.querySelectorAll('.gl-tile img')].every(i=>getComputedStyle(i).pointerEvents==='none' && i.draggable===false); })()`));
  ok('the context menu is refused on the viewer, on a high-definition picture with the reason, and on a tile', await J(`(()=>{ const mk=()=>new MouseEvent('contextmenu',{bubbles:true,cancelable:true}); const a=mk(); document.querySelector('#glCv').dispatchEvent(a); const b=mk(); document.querySelector('.gl-tile').dispatchEvent(b); return a.defaultPrevented && b.defaultPrevented; })()`) && /登录后才能下载/.test(await J(`document.querySelector('#toastMsg').textContent`)));
  ok('a high-definition picture: the button is a lock that says sign in (nothing downloads), the like is there', await J(`(()=>{ const b=document.querySelector('#glDl'); return b.dataset.hd==='1' && /下载高清（需登录）/.test(b.textContent) && b.classList.contains('locked') && !!b.querySelector('svg') && !document.querySelector('#glLike').hidden; })()`));
  await click('#glDl');
  ok('pressing it says why and does nothing else (no download counted, no page opened)', /登录后才能下载/.test(await J(`document.querySelector('#toastMsg').textContent`)) && !(await posts()).includes('"t":"dl"') && await J(`window.__opened.length`) === 0);
  const hd0 = await J(`({vis:!document.querySelector('#glHd').hidden, txt:document.querySelector('#glHd').textContent, link:!!document.querySelector('#glSrcLink'), early:window.__imgs.some(u=>u.includes('_hd.jpg'))})`);
  ok('the "看原图页" link is gone: a button "高清" is there instead, and the high-definition picture has not been asked for before it is pressed', hd0.vis && hd0.txt === '高清' && !hd0.link && !hd0.early, hd0);
  await J(`state.gl.list[state.gl.view].hd='http://127.0.0.1:8820/dir/p/hd0.png'`);          // (a high-definition picture that does load)
  await click('#glHd'); await sleep(1500);
  const hd1 = await J(`({txt:document.querySelector('#glHd').textContent, on:document.querySelector('#glHd').getAttribute('aria-pressed'), asked:window.__imgs.some(u=>u.endsWith('/dir/p/hd0.png')), loading:document.querySelector('#glCv').classList.contains('loading'), off:document.querySelector('#glHd').disabled})`);
  ok('"高清" shows the high-definition picture on the canvas: it was asked for, the button says it is on, the loading veil is gone', hd1.txt === '高清 ✓' && hd1.on === 'true' && hd1.asked && !hd1.loading && !hd1.off, hd1);
  await click('#glDl');
  ok('...and the download of it is still locked (nothing counted, no page opened)', /登录后才能下载/.test(await J(`document.querySelector('#toastMsg').textContent`)) && !(await posts()).includes('"t":"dl"') && await J(`window.__opened.length`) === 0);
  await click('#glNext');
  ok('on the next picture the button is "高清" again (the standard picture is shown first), and a high-definition picture that does not come says so and the button is back (it says 重试 then; s_galfix has the whole story)', await J(`document.querySelector('#glHd').textContent==='高清' && document.querySelector('#glHd').getAttribute('aria-pressed')==='false'`) && await (async () => { await click('#glHd'); await sleep(1500); return /高清图没加载出来/.test(await J(`document.querySelector('#toastMsg').textContent`)) && (await J(`document.querySelector('#glHd').textContent`)) === '重试' && !(await J(`document.querySelector('#glHd').disabled`)); })());
  ok('next goes to the next picture (and the first one has no "previous"); a standard picture says "标准", its button is "下载"', await J(`/landscape picture 1/.test(document.querySelector('#glCap').textContent) && /1600×900 标准/.test(document.querySelector('#glCap').textContent) && !document.querySelector('#glPrev').hidden && document.querySelector('#glDl').dataset.hd==='' && /下载/.test(document.querySelector('#glDl').textContent) && !/登录/.test(document.querySelector('#glDl').textContent)`));
  await click('#glDl'); await sleep(1500);
  ok('a standard picture can be saved: it is counted (a "dl" of kind pic), and where the host does not let another site read it the picture opens in a page of its own', (await posts()).includes('"t":"dl","k":"pic","id":"wh-landscape1"') && await J(`window.__opened.length===1 && /landscape1_mid\\.jpg$/.test(window.__opened[0])`));
  await J(`document.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight'}))`); await sleep(300);
  ok('the arrow keys move too', await J(`/landscape picture 2/.test(document.querySelector('#glCap').textContent)`));
  await click('#glLike');
  ok('the heart of the viewer likes the picture (and the page behind it shows it)', await J(`document.querySelector('#glLike').textContent==='♥' && !!LS.get('glLikes',{})['wh-landscape2']`));
  await click('#glLike');
  await J(`state.heat=state.heat||{items:{},shelves:{},sources:{}}; state.heat.pictures={'wh-landscape2':{o:12,s:0,u:0,l:8,d:0,h:40,dl:6}}; document.querySelector('#glNext').click(); document.querySelector('#glPrev').click()`); await sleep(500);
  ok('what readers did is shown from five on: views, downloads, likes', await J(`(()=>{ const s=document.querySelector('#glStats').textContent; return /12 人看过/.test(s) && /6 次下载/.test(s) && /8 个喜欢/.test(s); })()`));
  await J(`state.heat.pictures={'wh-landscape2':{o:3,l:1,dl:0,h:5}}; document.querySelector('#glNext').click(); document.querySelector('#glPrev').click()`); await sleep(400);
  ok('...and a small number is not shown', await J(`document.querySelector('#glStats').textContent===''`));
  const n0 = await nSubs();
  await click('#glSub'); await sleep(1800);
  ok('"订阅这个风格" subscribes to the static feed of the gallery; the button says so', await nSubs() === n0 + 1 && await J(`document.querySelector('#glSub').textContent`) === '✓ 已订阅这个风格' && await J(`state.cols.some(x=>x.feed && /gal-wallhaven-landscape\\.xml$/.test(x.feed.url))`));
  await click('#glSub'); await sleep(1500);
  ok('the same button again unsubscribes', await nSubs() === n0 && await J(`document.querySelector('#glSub').textContent`) === '订阅这个风格');
  await click('#glClose');
  ok('the viewer closes', await J(`!document.querySelector('#glView').open`));
  ok('the views are counted: an "open" of kind pic for every picture that was looked at', (await posts()).includes('"t":"open","k":"pic","id":"wh-landscape0"'));

  // the service (when it is the version that knows the pictures: SHELF_DIRECTORY of the rig) has counted them, and says so with the figures
  const sv = await (await fetch('http://127.0.0.1:8840/api/stat')).json().catch(() => ({}));
  if (sv && sv.pictures) ok('the counters of the service have the pictures: the one that was looked at, the one that was downloaded', !!sv.pictures['wh-landscape0'] && sv.pictures['wh-landscape0'].o >= 1 && sv.pictures['wh-landscape1'] && sv.pictures['wh-landscape1'].dl === 1, sv.pictures);
  else console.log('NOTE the service of the rig does not know the pictures yet (point SHELF_DIRECTORY at a shelf-directory that has them): the check of its figures is skipped');

  // ------------------------------------------------ search
  await typeQ('山');
  ok('a word is mapped to the styles that have it (山 → 山川), the note says how many, no chip is on, no second row', await tiles() === 6 && /“山”：6 张/.test(await J(`document.querySelector('.gl-note').textContent`)) && await J(`document.querySelectorAll('.gl-groups [aria-selected="true"]').length`) === 0 && (await styles()).length === 0);
  await typeQ('galaxy');
  ok('an English word too (galaxy → 太空)', await tiles() === 6);
  await typeQ('zzzz');
  ok('nothing found says so and offers style names', await J(`/没有找到“zzzz”的图集/.test(document.querySelector('.gl-state').textContent)`));
  await typeQ('');
  ok('with the box emptied the wall is back', await tiles() > 0);
  await click('[data-gl-group="art"]'); await click('[data-gl-style="anime"]');
  ok('a style: its pictures; after a search the search is cleared', await J(`document.querySelector('#q').value===''`) && await tiles() === 8);

  // ------------------------------------------------ the 18+ galleries: nothing is asked for before the reader switches them on, they come from files of their own, and they are switched off again
  await fresh('zh');
  ok('by default the page never asks for the 18+ files and has no 18+ chip; the way to switch them on is a quiet line at the foot', await J(`!performance.getEntriesByType('resource').some(r=>r.name.includes('/mature/')) && !document.body.classList.contains('gl-mature') && !document.querySelector('.gl-m') && document.querySelector('[data-gl-mature]').textContent==='显示成人内容（18+）'`));
  await click('[data-gl-mature]'); await settle(1200);
  ok('switched on (the age question is answered): the 18+ chip is there after the groups, the ad rail is hidden, the choice is kept', await J(`[...document.querySelectorAll('.gl-groups .cg-tab:not(.gl-refresh)')].slice(-1)[0].textContent==='18+' && document.body.classList.contains('gl-mature') && LS.get('glMature',false)===true && document.querySelector('[data-gl-mature]').textContent==='隐藏成人内容'`));
  await click('[data-gl-group="m"]'); await settle(900);
  ok('the 18+ chip: the pictures from the file of its own, its styles in the second row', await tiles() === 5 && JSON.stringify(await styles()) === JSON.stringify(['全部', '人像']), [await tiles(), await styles()]);
  await click('.gl-tile'); await settle(800);
  ok('the viewer says 18+', await J(`document.querySelector('#glCap').textContent.includes('18+')`));
  const m0 = await nSubs();
  await click('#glSub'); await sleep(1800);
  const ms = await J(`({n:state.cols.filter(x=>x.feed).length, urls:state.cols.filter(x=>x.feed).map(x=>x.feed.url), btn:document.querySelector('#glSub').textContent})`);
  ok('subscribing to an 18+ gallery subscribes to its feed below mature/ (once)', ms.n === m0 + 1 && ms.urls.some(u => u.endsWith('/feeds/mature/gal-wallhaven-portrait-mature.xml')) && ms.btn === '✓ 已订阅这个风格', [m0, ms]);
  await click('#glClose');
  await typeQ('美女');
  ok('a search finds an 18+ style while they are switched on (美女 is a word of the 18+ style 人像)', await tiles() === 5);
  await typeQ('');
  await click('[data-gl-mature]'); await settle(600);
  ok('switched off: the 18+ chip goes, the page is as before, the choice is kept off', await J(`!document.querySelector('.gl-m') && !document.body.classList.contains('gl-mature') && LS.get('glMature',false)===false && document.querySelector('[data-gl-mature]').textContent==='显示成人内容（18+）'`));
  await typeQ('美女');
  ok('...and the same search finds nothing any more', await tiles() === 0 && /没有找到/.test(await J(`document.querySelector('.gl-state').textContent`)));
  await typeQ('');

  // ------------------------------------------------ the ways in: "what to watch" has the two tabs; the discovery page has three galleries
  await fresh('zh', 'discover/');
  ok('the discovery page has a section with three galleries (a few pictures each)', await J(`document.querySelectorAll('.gl-home .gl-card').length`) === 3 && await J(`[...document.querySelectorAll('.gl-home .gl-card')].every(c=>c.querySelectorAll('img').length>=3)`));
  await click('.gl-home [data-gl-home="anime"]'); await settle(1200);
  ok('...pressing one opens the gallery at that style (its group is on, the style is pressed), the address is the gallery one', await J(`location.pathname==='/watch/gallery/' && document.querySelector('.gl-groups [aria-selected="true"]').textContent==='艺术' && document.querySelector('.gl-styles [aria-pressed="true"]').textContent==='二次元'`));
  await fresh('zh', 'watch/');
  ok('the videos show their platforms IN the row under the heading (no switch between columns and platforms, no row of chips of its own): 全部 | YouTube ... | 图集, the same row as on the galleries', await J(`(()=>{ const m=document.querySelector('#dTabsMode'); return m.offsetParent===null && state.dTabs==='plat' && document.querySelectorAll('#watchSeg .gl-seg a[data-wtab]').length>1 && document.querySelector('#dirBar').hidden && !document.querySelector('#dirReco .gl-seg'); })()`), await J(`({m:getComputedStyle(document.querySelector('#dTabsMode')).display, dTabs:state.dTabs, n:document.querySelectorAll('#watchSeg .gl-seg a[data-wtab]').length, bar:document.querySelector('#dirBar').hidden, inReco:!!document.querySelector('#dirReco .gl-seg'), seg:document.querySelector('#watchSeg').innerText})`));
  ok('"what to watch" (the videos): 全部 is on, 图集 is not, and its side-list row is the one that is on', /^全部:true,.*图集:false$/.test(await J(`[...document.querySelectorAll('.gl-seg a')].map(a=>a.childNodes[0].textContent+':'+a.getAttribute('aria-selected')).join()`)) && await J(`document.querySelector('#cats [data-dlanding="watch"]').getAttribute('aria-current')`) === 'true');
  await click('.gl-seg [data-dlanding="gallery"]'); await settle(900);
  ok('...and "图集" there goes to the galleries (the two tabs stay where they were), where the same row of the side list is still the one that is on', await J(`!!document.getElementById('glRoot') && !document.querySelector('#glRoot .gl-seg') && !!document.querySelector('#watchSeg .gl-seg') && document.querySelector('#cats [data-dlanding="watch"]').getAttribute('aria-current')==='true'`));
  await click('.gl-seg [data-wtab=""]'); await settle(900);
  ok('...and 全部 there goes back to the videos (the row stays; the videos are in it, 全部 on)', await J(`!document.getElementById('glRoot') && /^全部:true/.test([...document.querySelectorAll('.gl-seg a')].map(a=>a.childNodes[0].textContent+':'+a.getAttribute('aria-selected')).join())`));
  await click('.gl-seg [data-wtab^="plat:"]'); await settle(900);
  ok('a platform tab shows the videos of that platform only (it is on; the page is the videos)', await J(`(()=>{ const on=document.querySelector('.gl-seg a[aria-selected="true"]'); return !!on && on.dataset.wtab.startsWith('plat:') && state.dTab===on.dataset.wtab && state.dLanding==='watch'; })()`));
  await click('.gl-seg [data-dlanding="gallery"]'); await settle(900);
  await click('.gl-seg [data-wtab^="plat:"]'); await settle(1200);
  ok('from the galleries a platform tab goes to the videos of that platform (the address is the videos one)', await J(`location.pathname==='/watch/' && state.dLanding==='watch' && state.dTab.startsWith('plat:') && !document.getElementById('glRoot')`));

  // ------------------------------------------------ English
  await fresh('en');
  ok('English: the groups are English, the box says so', JSON.stringify(await groups()) === JSON.stringify(['Hot', 'Nature', 'Art']) && await J(`document.querySelector('#qScope').textContent`) === 'Galleries');
  await typeQ('mountain');
  ok('English search: mountain → Mountains', await tiles() === 6 && /“mountain”: 6/.test(await J(`document.querySelector('.gl-note').textContent`)));

  // ------------------------------------------------ a phone
  await fresh('zh', 'watch/gallery/', 390, 844, true);
  ok('a phone: two columns, no sideways scroll; the first row has the few chips that fit (not thirty styles)', await J(`getComputedStyle(document.querySelector('.gl-wall')).columnCount==='2' && document.documentElement.scrollWidth<=innerWidth+1`) && (await groups()).length === 3);
  await click('[data-gl-group="nature"]');
  ok('a group opens its styles in a second row', (await styles()).length === 4);
  await click('.gl-tile');
  ok('the viewer is the whole screen, the buttons are 44 px high, the arrows are not there (a swipe)', await J(`(()=>{ const v=document.querySelector('#glView').getBoundingClientRect(), b=document.querySelector('#glHd').getBoundingClientRect(), d=document.querySelector('#glDl').getBoundingClientRect(); return Math.round(v.width)===innerWidth && Math.round(v.height)===innerHeight && b.height>=44 && d.height>=44 && getComputedStyle(document.querySelector('#glNext')).display==='none'; })()`));
  await c.shot(SH + '/gallery_phone.png');
  await click('#glClose');

  fs.rmSync(GAL, { recursive: true, force: true }); fs.rmSync(FEEDS, { recursive: true, force: true }); fs.rmSync(CAT, { recursive: true, force: true }); fs.rmSync(O + 'dir/p/', { recursive: true, force: true }); fs.rmSync(O + 'recommended.json', { force: true });
  console.log(`\n${pass} passed, ${fail} failed`);
  await c.close();
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('ERROR', e); process.exit(2); });
