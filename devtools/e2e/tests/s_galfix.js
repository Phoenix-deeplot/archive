// e2e: three things of the galleries that a reader found.
//  1. 视频 | 图集 changes the page INSIDE the page: nothing is loaded again (a mark in the page is still there, the page was never drawn as the "discover" home on the way), the heading and the row do not move
//     in any frame, back and forward go between the two, and a click with a key is left to the browser (a page of its own).
//  2. The "高清" button: the seconds are counted on it while the original comes; when it does not come (an error, or nothing for `glHdWait` seconds) the button says 重试 and a toast says why, a second miss makes
//     it "去原站看" (the page of the picture at its source), a picture that came once is kept (pressed again it costs no request), moving to another picture leaves no button stuck.
//  3. The standard picture of a wallhaven picture is its original made smaller by the relay (?w=1280), the original itself is never asked for through the relay; when the relay cannot shrink (a 501) the thumbnail
//     through the relay comes, then its own address; Konachan's sample is not shrunk; the download saves the standard picture.
// (demo app :8820, fake services :8840: /api/img is the relay, /hd/<mode>.png a source of high-definition pictures, headless Edge)
const fs = require('fs');
const { connect, sleep } = require('../cdp');
const O = require('../paths').DIST + '/';
const BASE = 'http://127.0.0.1:8820/', GAL = O + 'dir/gallery/', SVC = 'http://127.0.0.1:8840';
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('PASS', name); } else { fail++; console.log('FAIL', name, extra === undefined ? '' : JSON.stringify(extra).slice(0, 700)); } };

const HD = 'https://hd.example.test/';                                                          // (a made-up source: the requests to it are answered by the test itself, see Fetch.requestPaused below)
const PNG1 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
const WH = (code) => ({ src: 'https://th.wallhaven.cc/lg/zz/' + code + '.jpg', mid: 'https://th.wallhaven.cc/lg/zz/' + code + '.jpg', hd: 'https://w.wallhaven.cc/full/zz/wallhaven-' + code + '.jpg' });
const MD5 = '09d247edf506efacca7ead758bf307b2';
const KC = { src: 'https://konachan.net/sample/' + MD5 + '/Konachan.com%20-%20220877%20sample%20a.jpg', mid: 'https://konachan.net/sample/' + MD5 + '/Konachan.com%20-%20220877%20sample%20a.jpg', hd: 'https://konachan.net/jpeg/' + MD5 + '/Konachan.com%20-%20220877%20a.jpg' };
// 0 ok  1 slow  2 fail  3 hang  (their high-definition pictures are at the fake source; the thumbnails are the same small picture)
const SPECS = [
  { code: 'okaaaa', hd: HD + 'hd-ok.png', mid: HD + 't-0.png', w: 3000, h: 2000 },
  { code: 'slowaa', hd: HD + 'hd-slow.png', mid: HD + 't-1.png', w: 3000, h: 2000 },
  { code: 'failaa', hd: HD + 'hd-fail.png', mid: HD + 't-2.png', w: 3000, h: 2000 },
  { code: 'hangaa', hd: HD + 'hd-hang.png', mid: HD + 't-3.png', w: 3000, h: 2000 },
  { code: 'whsmal', ...WH('whsmal'), w: 1600, h: 900 },
  { code: 'whbigg', ...WH('whbigg'), w: 3840, h: 2160 },
  { code: 'kcpict', ...KC, w: 2000, h: 1200 },
];
const items = SPECS.map((s, i) => ({ id: (s.code === 'kcpict' ? 'kc-' : 'wh-') + s.code, src: s.src || s.mid, mid: s.mid, hd: s.hd, w: s.w, h: s.h, title: 'picture ' + i, link: 'https://example.org/p/' + i, d: '2026-11-1' + (i % 9), s: 90 - i, f: 'wallhaven-landscape', st: 'landscape' }));
const writeGal = () => {
  fs.mkdirSync(GAL, { recursive: true });
  fs.writeFileSync(GAL + 'items-landscape.json', JSON.stringify({ v: 1, style: 'landscape', items }));
  fs.writeFileSync(GAL + 'hot.json', JSON.stringify({ v: 1, items }));
  fs.writeFileSync(GAL + 'index.json', JSON.stringify({ v: 1, generated: '2026-11-12', tier: 'all', total: items.length, styles: [{ id: 'landscape', zh: '风景', en: 'Landscapes', group: 'nature', syn: ['风景', 'landscape'], n: items.length }], sources: [{ id: 'wallhaven', name: 'wallhaven', home: 'https://wallhaven.cc/', n: items.length }] }));
};

(async () => {
  const c = await connect(9444, { newShell: true });
  const settle = await require('../settle')(c);
  c.autoDialog(true);
  const errs = [];
  c.on(m => { if (m.method === 'Runtime.exceptionThrown') errs.push(JSON.stringify(m.params.exceptionDetails.exception && m.params.exceptionDetails.exception.description || m.params.exceptionDetails.text).slice(0, 300)); });
  await c.send('Network.enable'); await c.send('Network.setCacheDisabled', { cacheDisabled: true });
  const J = expr => c.js(`(()=>{ const {state,idb,LS,render}=window.__zt||{}; return eval(${JSON.stringify(expr)}); })()`);
  const fresh = async (path = 'watch/gallery/', wait = '') => {
    await c.desktop(1280, 900, 1);
    await c.goto('about:blank', 200); await c.clearSite('http://127.0.0.1:8820'); await c.goto(BASE + '?lang=zh&shell=2', 0); await settle(1500);
    await J(`localStorage.setItem('archive.intro','1'); localStorage.setItem('archive.ver', JSON.stringify('2026-10-22')); localStorage.setItem('archive.dirIntroOff','1'); localStorage.setItem('archive.guideTipOff','1'); ${wait}`);
    await c.goto(BASE + path, 0); await settle(3200);
  };
  const click = async (sel, ms = 700) => { await J(`document.querySelector(${JSON.stringify(sel)}).click()`); await settle(ms); };
  const relay = () => fetch(SVC + '/__img').then(r => r.json());
  const relayReset = (mode = 'ok') => fetch(SVC + '/__img?reset=1&mode=' + mode).then(r => r.json());
  const calls = [];                                                                                // (what was asked of the made-up source)
  c.on(m => {
    if (m.method !== 'Fetch.requestPaused') return;
    const u = new URL(m.params.request.url), id = m.params.requestId, kind = u.pathname.slice(1).replace(/\.png$/, '');
    calls.push(u.pathname);
    if (kind === 'hd-fail') c.send('Fetch.failRequest', { requestId: id, errorReason: 'ConnectionFailed' }).catch(() => {});
    else if (kind !== 'hd-hang') setTimeout(() => c.send('Fetch.fulfillRequest', { requestId: id, responseCode: 200, responseHeaders: [{ name: 'Content-Type', value: 'image/png' }, { name: 'Access-Control-Allow-Origin', value: '*' }], body: PNG1 }).catch(() => {}), kind === 'hd-slow' ? 2500 : 0);          // (hd-hang is never answered)
  });
  await c.send('Fetch.enable', { patterns: [{ urlPattern: 'https://hd.example.test/*' }] });
  const hdLog = (reset) => { if (reset) calls.length = 0; return Promise.resolve({ log: calls.filter(p => p.startsWith('/hd-')) }); };
  const hd = () => J(`(()=>{ const b=document.querySelector('#glHd'); return { text:b.textContent, off:b.disabled, on:b.dataset.on||'', fails:b.dataset.fails||'', hidden:b.hidden, loading:document.querySelector('#glCv').classList.contains('loading'), toast:document.querySelector('#toast').classList.contains('show') ? document.querySelector('#toastMsg').textContent : '' }; })()`);
  const open = async i => {                                                                   // (the picture i of the fixture: the wall may hold them in another order)
    await J(`(()=>{ const d=document.querySelector('#glView'); if(d.open) d.close(); })()`);
    const k = await J(`state.gl.list.findIndex(x=>x.id===${JSON.stringify(items[i].id)})`);
    if (k < 0) throw new Error('the picture ' + items[i].id + ' is not on the wall');
    await click(`[data-gl-open="${k}"]`, 500);
  };

  try { const DJ = O + 'dir/directory.json', d = JSON.parse(fs.readFileSync(DJ, 'utf8')); if (d.img_api !== undefined) { delete d.img_api; fs.writeFileSync(DJ, JSON.stringify(d)); } } catch (e) { /* no demo directory yet */ }          // (the relay as the demo has it: the fake service)
  writeGal(); await relayReset(); await hdLog(true);

  // ------------------------------------------------ 1. the switch happens inside the page
  await fresh('watch/');
  await J(`window.__mark='same-page'; window.__origin=performance.timeOrigin; window.__ctl=null; window.__samples=[]; window.__seen=false;
    new MutationObserver(()=>{ if(document.body.classList.contains('dir-discover')) window.__seen=true; }).observe(document.body,{attributes:true,attributeFilter:['class']});
    const tick=()=>{ const h=document.querySelector('#viewTitle').getBoundingClientRect(), s=document.querySelector('#watchSeg').getBoundingClientRect(); window.__samples.push([Math.round(h.top),Math.round(h.left),Math.round(s.top),Math.round(s.left),document.querySelector('#viewTitle').textContent,document.querySelector('#watchSeg').hidden]); window.__raf=requestAnimationFrame(tick); }; tick(); true`);
  const histBefore = await J(`history.length`);
  await click('.gl-seg a[data-dlanding="gallery"]', 1500);
  const s1 = await J(`({ mark:window.__mark, same:window.__origin===performance.timeOrigin, path:location.pathname, hist:history.length, seen:window.__seen, gallery:state.dLanding, body:document.body.classList.contains('dir-gallery'), tiles:document.querySelectorAll('.gl-wall .gl-tile').length })`);
  ok('全部 → 图集: the page is not loaded again (the mark is still there, the same document), the address is the gallery one, one more entry in the history', s1.mark === 'same-page' && s1.same && s1.path === '/watch/gallery/' && s1.hist === Math.min(50, histBefore + 1), [s1, histBefore]);          // (a browser keeps 50 entries of history: this tab has been through many pages of the tests before this one)
  ok('the page shows the gallery, and it was never drawn as the "discover" home on the way', s1.gallery === 'gallery' && s1.body && s1.tiles > 0 && !s1.seen, s1);
  await click('.gl-seg a[data-wtab=""]', 1500);
  const s2 = await J(`({ mark:window.__mark, same:window.__origin===performance.timeOrigin, path:location.pathname, seen:window.__seen, landing:state.dLanding })`);
  ok('图集 → 全部 the same way (and no "discover" in between either)', s2.mark === 'same-page' && s2.same && s2.path === '/watch/' && s2.landing === 'watch' && !s2.seen, s2);
  await J(`history.back()`); await settle(1200);
  const s3 = await J(`({ mark:window.__mark, same:window.__origin===performance.timeOrigin, path:location.pathname, landing:state.dLanding, tab:document.querySelector('.gl-seg a[aria-selected="true"]')?.childNodes[0].textContent })`);
  ok('back goes to the galleries and forward to the videos, inside the same page', s3.mark === 'same-page' && s3.same && s3.path === '/watch/gallery/' && s3.landing === 'gallery' && s3.tab === '图集', s3);
  await J(`history.forward()`); await settle(1200);
  const s4 = await J(`({ same:window.__origin===performance.timeOrigin, path:location.pathname, tab:document.querySelector('.gl-seg a[aria-selected="true"]')?.childNodes[0].textContent })`);
  ok('forward: the videos', s4.same && s4.path === '/watch/' && s4.tab === '全部', s4);
  const samples = await J(`cancelAnimationFrame(window.__raf), window.__samples`);
  const tops = new Set(samples.map(a => a[0] + ',' + a[1] + ',' + a[2] + ',' + a[3])), titles = new Set(samples.map(a => a[4])), hiddenSeen = samples.filter(a => a[5]).length;
  ok('in none of the ' + samples.length + ' frames of the whole switching did the heading or the row move (one place for each) or the row go away', tops.size === 1 && titles.size === 1 && [...titles][0] === '看什么' && hiddenSeen === 0, { places: [...tops], titles: [...titles], hiddenSeen, n: samples.length });
  const key = await J(`(()=>{ let d=null; const f=e=>{ d=e.defaultPrevented; e.preventDefault(); }; document.addEventListener('click',f); const a=document.querySelector('.gl-seg a[data-dlanding="gallery"]'); a.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true,ctrlKey:true})); document.removeEventListener('click',f); return { prevented:d, landing:state.dLanding }; })()`);
  ok('a click with Ctrl is left to the browser (not stopped by the page, the page stays where it is)', key.prevented === false && key.landing === 'watch', key);

  // ------------------------------------------------ 2. the high-definition button
  await fresh('watch/gallery/', `localStorage.setItem('archive.glHdWait','3')`);
  await hdLog(true);
  await open(0);
  let b = await hd();
  ok('before the press: the button says 高清, nothing was asked of the source', b.text === '高清' && !b.off && !b.hidden && (await hdLog()).log.length === 0, b);
  await J(`document.querySelector('#glHd').click()`); await sleep(900);
  b = await hd();
  ok('picture 0 (comes at once): the button says 高清 ✓ and the canvas is not waiting', b.on === '1' && b.text === '高清 ✓' && !b.loading && !b.off, b);
  const n0 = (await hdLog()).log.length;
  await open(0); await J(`document.querySelector('#glHd').click()`); await sleep(500);
  b = await hd();
  ok('the same picture again: it is shown at once and nothing more is asked of the source', b.on === '1' && (await hdLog()).log.length === n0, [b, n0]);
  const counting = async () => { for (let k = 0; k < 12; k++) { const x = await hd(); if (/^加载中… \d+ s$/.test(x.text)) return x; await sleep(250); } return hd(); };          // (the first tick of the count is a second after the press: wait for it instead of looking at a fixed moment)
  await open(1); await J(`document.querySelector('#glHd').click()`); await sleep(500);
  b = await counting();
  ok('picture 1 (takes 2.5 s): while it comes the button is off and counts the seconds', b.off && /^加载中… \d+ s$/.test(b.text) && b.loading, b);
  await sleep(2600); b = await hd();
  ok('… and then it is there', b.on === '1' && b.text === '高清 ✓' && !b.loading, b);
  await open(2);
  await J(`document.querySelector('#glHd').click()`); await sleep(900);
  b = await hd();
  ok('picture 2 (the source says no): the button is back and says 重试, a toast says why, the canvas is not waiting', !b.off && b.text === '重试' && b.fails === '1' && !b.loading && /读不出|没加载出来/.test(b.toast), b);
  await J(`document.querySelector('#glHd').click()`); await sleep(900);
  b = await hd();
  ok('a second miss: the button says 去原站看', !b.off && b.text === '去原站看' && b.fails === '2', b);
  await J(`window.__opened=[]; window.open=(u,t,f)=>{ window.__opened.push([u,t,f]); return null; }`); const n2 = (await hdLog()).log.length;
  await J(`document.querySelector('#glHd').click()`); await sleep(300);
  const op = await J(`window.__opened`);
  ok('pressed again it opens the page of the picture at its source in a page of its own, and asks nothing', op.length === 1 && op[0][0] === 'https://example.org/p/2' && /noopener/.test(op[0][2]) && (await hdLog()).log.length === n2, op);
  await open(3);
  await J(`document.querySelector('#glHd').click()`); await sleep(500);
  b = await counting();
  ok('picture 3 (nothing comes): after a second or two the seconds are counted', b.off && /^加载中… [123] s$/.test(b.text) && b.loading, b);
  await sleep(3200); b = await hd();
  ok('… and when the waiting time (3 s here, 90 s by default) is over the button says 重试 again, the canvas is not waiting', !b.off && b.text === '重试' && b.fails === '1' && !b.loading, b);
  await J(`document.querySelector('#glHd').click()`); await sleep(600);
  await J(`document.querySelector('#glNext').click()`); await sleep(700);
  b = await hd();
  ok('moving to another picture while one is coming: the next one has its own button, ready (高清, no count, nothing stuck)', !b.off && b.text === '高清' && b.fails === '' && b.on === '', b);
  await sleep(3500);
  b = await hd();
  ok('… and the one that gave up after the move does not touch it', !b.off && b.text === '高清' && b.fails === '', b);

  // ------------------------------------------------ 3. the standard picture is the original made smaller by the relay
  await fresh('watch/gallery/'); await relayReset('ok');
  await open(5);                                                                      // wallhaven, 3840 x 2160
  await sleep(900);
  let r = (await relay()).log;
  const full = 'https://w.wallhaven.cc/full/zz/wallhaven-whbigg.jpg';
  const std = () => J(`document.querySelector('#glImg').src`);                       // (the thumbnails are in the memory of the page already, so they do not show in the log of the relay: what the big picture is now tells)
  ok('the viewer asks the relay for the original made 1280 wide (?w=1280) and paints that', r.includes(full + '|w=1280') && (await std()) === SVC + '/api/img?u=' + encodeURIComponent(full) + '&w=1280', [r, await std()]);
  ok('the original itself is never asked of the relay without a width (it would be refused)', !r.includes(full), r);
  await J(`document.querySelector('#glHd').click()`); await sleep(600);
  r = (await relay()).log;
  ok('"高清" does not go through the relay: no new request there', !r.includes(full) && r.filter(u => u.startsWith(full)).length === 1, r);
  await relayReset('nosize'); await open(4);
  await sleep(1200); r = (await relay()).log;
  const thumb = 'https://th.wallhaven.cc/lg/zz/whsmal.jpg';
  ok('when the relay cannot shrink (501) the thumbnail through the relay follows (it is what the big picture is then)', r.includes('https://w.wallhaven.cc/full/zz/wallhaven-whsmal.jpg|w=1280') && (await std()) === SVC + '/api/img?u=' + encodeURIComponent(thumb), [r, await std()]);
  await relayReset('fail'); await open(5); await sleep(1500);
  const f = await J(`(()=>{ const c=document.querySelector('#glCv'); return { loading:c.classList.contains('loading'), open:document.querySelector('#glView').open }; })()`);
  ok('when the relay does not answer at all the viewer does not hang waiting (the picture\'s own address was tried, nothing there in the test)', !f.loading && f.open, f);
  await relayReset('ok'); await open(6); await sleep(900);
  r = (await relay()).log;
  ok('Konachan: its sample is the standard picture (through the relay as a thumbnail, never shrunk)', (await std()) === SVC + '/api/img?u=' + encodeURIComponent(KC.mid) && !r.some(u => u.includes('|w=')), [r, await std()]);
  await relayReset('ok'); await open(4); await sleep(600); await relayReset('ok');
  await J(`window.__dl=0; const real=URL.createObjectURL; URL.createObjectURL=b=>{ window.__dl++; return real.call(URL,b); }; true`);
  await click('#glDl', 900);
  r = (await relay()).log;
  const dl = await J(`window.__dl`);
  ok('the download of a standard picture (long side under 1920) saves the standard picture the viewer shows (?w=1280)', r.includes('https://w.wallhaven.cc/full/zz/wallhaven-whsmal.jpg|w=1280') && dl === 1, [r, dl]);
  await open(5); await relayReset('ok');
  await click('#glDl', 500);
  ok('a high-definition picture (3840 long): the download is still locked, nothing is asked', (await relay()).log.length === 0, (await relay()).log);

  // ------------------------------------------------ 4. the new groups (in their order, wherever the table has them), and the museum's pictures
  const IID = 'f8fd76e9-c396-5678-36ed-6a348c904d27', ART = w => 'https://www.artic.edu/iiif/2/' + IID + '/full/' + w + ',/0/default.jpg';
  const aitem = { id: 'ai-100', src: ART(400), mid: ART(843), hd: ART(1686), w: 4000, h: 3000, title: 'Caillebotte · Paris Street', link: 'https://www.artic.edu/artworks/100', d: '', s: 99, f: 'artic-impressionism', st: 'impressionism' };
  const S4 = [['landscape', '风景', 'Landscapes', 'nature'], ['city', '城市', 'City', 'city'], ['street', '街拍', 'Street', 'photo'], ['minimal', '极简', 'Minimal', 'design'], ['art', '艺术', 'Art', 'art'], ['impressionism', '印象派', 'Impressionism', 'paint'],
    ['conceptart', '概念设定', 'Concept art', 'concept'], ['pixel', '像素风', 'Pixel art', 'games'], ['portrait', '人像', 'Portraits', 'people']];                         // ("street" stands before "minimal" in the table: its group must still come after "city")
  fs.writeFileSync(GAL + 'index.json', JSON.stringify({ v: 1, generated: '2026-11-12', tier: 'all', total: 1, styles: S4.map(([id, zh, en, group]) => ({ id, zh, en, group, syn: [zh], n: id === 'impressionism' ? 1 : 30 })),
    sources: [{ id: 'artic', name: '芝加哥艺术博物馆', home: 'https://www.artic.edu/', n: 1 }] }));
  fs.writeFileSync(GAL + 'items-impressionism.json', JSON.stringify({ v: 1, style: 'impressionism', items: [aitem] })); fs.writeFileSync(GAL + 'hot.json', JSON.stringify({ v: 1, items: [aitem] }));
  await fresh('watch/gallery/'); await relayReset('ok');
  const gs = await J(`[...document.querySelectorAll('.gl-groups .cg-tab')].map(x=>x.textContent)`);
  ok('the groups come in the order of the page (自然风光, 城市生活, 摄影, 设计, 艺术, 绘画风格, 概念设计, 游戏, 人物) whatever the order of the table', JSON.stringify(gs.slice(1)) === JSON.stringify(['自然风光', '城市生活', '摄影', '设计', '艺术', '绘画风格', '概念设计', '游戏', '人物']), gs);
  const k4 = await J(`state.gl.list.findIndex(x=>x.id==='ai-100')`);
  await click(`[data-gl-open="${k4}"]`, 600);
  const cap = await J(`document.querySelector('#glCap').textContent`);
  ok('the viewer names the museum as the source of the picture', /芝加哥艺术博物馆/.test(cap), cap);
  await J(`document.querySelector('#glHd').click()`); await sleep(900);
  r = (await relay()).log;
  b = await hd();
  ok('the museum\'s 1686-pixel picture (its "高清") is asked for through the relay first (no width: it is not an original), and it is shown', r.includes(ART(1686)) && b.on === '1', [r, b]);
  ok('the standard picture of the museum comes through the relay too (the host is only denied to mainland China)', (await J(`document.querySelector('#glImg').src`)) === SVC + '/api/img?u=' + encodeURIComponent(ART(843)), await J(`document.querySelector('#glImg').src`));

  ok('no error in the page', errs.length === 0, errs);
  fs.rmSync(GAL, { recursive: true, force: true });                                              // (the made-up galleries are taken away: the demo goes back to what it was)
  console.log(`\n${pass} passed, ${fail} failed`);
  c.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('FAIL (crash)', e && e.stack || e); process.exit(2); });
