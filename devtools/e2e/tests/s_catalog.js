// e2e: the page of discovery on the catalogue (shelf-directory docs/catalog/): tabs (hot, picks, scenes, interests) with small tags, only the kinds a category has, the page language first, search and
// addresses, subscribe / unsubscribe with the same button, the preview (a bottom sheet on a phone) with the heart, multi-select (subscribe, push for review), the way in to finding feeds yourself,
// Podcast Index as a live block, the hits under a search, the fallback without a catalogue; zh / en / a phone
const fs = require('fs');
const { connect, sleep } = require('../cdp');
const O = require('../paths').DIST + '/';
const BASE = 'http://127.0.0.1:8820/', SVC = 'http://127.0.0.1:8840';
const CATDIR = O + 'dir/catalog/';
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('PASS', name); } else { fail++; console.log('FAIL', name, extra === undefined ? '' : JSON.stringify(extra).slice(0, 600)); } };

const BLOG = 'http://127.0.0.1:8841/blog/feed.xml?r=cg-';
const row = (id, name, lang, t, i, g, h, extra) => Object.assign({ id, name, feed: BLOG + id, home: 'https://site-' + id + '.example/', lang, desc: name + ' 的简介', hub: 'awesome', t, i, g, h, d: '2026-11-09', s: [name + ' 标题一', name + ' 标题二'], v: true }, extra || {});
const ITEMS = [
  row('z1', '甲博客', 'zh', 'article', 'tech', ['ai'], 90, { hub: 'curated', ed: true }),
  row('z2', '乙博客', 'zh', 'article', 'tech', ['code'], 80, { hub: 'indi' }),
  row('z3', '丙播客', 'zh', 'podcast', 'media', ['story'], 70, { hub: 'curated', ed: true }),
  row('z4', '丁图集', 'zh', 'gallery', 'photo', ['landscape'], 60, { hub: 'curated', ed: true }),
  row('z5', '戊官方动态', 'zh', 'article', 'tech', ['code'], 5, { hub: 'indi', off: true }),
  row('z6', '己美食', 'zh', 'article', 'life', ['food'], 55, { hub: 'indi' }),
  row('e1', 'Alpha Blog', 'en', 'article', 'tech', ['ai'], 85, { desc_en: 'About Alpha' }),
  row('e2', 'Beta Blog', 'en', 'article', 'tech', ['code'], 75),
  row('e3', 'Gamma Pod', 'en', 'podcast', 'books', ['longform'], 65),
  row('e4', 'Delta Notes', 'en', 'article', 'life', ['food'], 50, { hub: 'kagi' })];
const nm = (id, zh, en) => ({ id, zh, en });
const INDEX = {
  v: 1, generated: '2026-11-10', total: ITEMS.length, off: 1, unsorted: 0,
  types: [nm('article', '文章', 'Articles'), nm('podcast', '播客', 'Podcasts'), nm('video', '视频', 'Videos'), nm('gallery', '图集', 'Galleries'), nm('chart', '榜单', 'Charts')],
  interests: [Object.assign(nm('tech', '科技数码', 'Tech'), { tags: [nm('ai', 'AI', 'AI'), nm('code', '编程开发', 'Programming')] }), Object.assign(nm('photo', '摄影图集', 'Photography'), { tags: [nm('landscape', '风景自然', 'Landscapes')] }),
    Object.assign(nm('media', '影视音乐', 'Media'), { tags: [nm('story', '故事与悬疑', 'Stories')] }), Object.assign(nm('life', '生活', 'Life'), { tags: [nm('food', '美食', 'Food')] }), Object.assign(nm('books', '读书思考', 'Books'), { tags: [nm('longform', '长文', 'Longform')] })],
  scenes: [Object.assign(nm('sleep', '睡前', 'Bedtime'), { rule: { tags: ['story'] } }), Object.assign(nm('commute', '通勤路上', 'Commute'), { rule: { types: ['podcast'] } })],
  sources: [{ id: 'curated', zh: '精品推荐', en: 'Editor’s picks' }, { id: 'awesome', name: 'awesome-rss-feeds', name_en: 'awesome-rss-feeds', home: 'https://example.org/awesome', credit: 'awesome-rss-feeds (CC0)' },
    { id: 'indi', name: '中文独立博客', name_en: 'Chinese blogs', home: 'https://example.org/indi', credit: 'indi (MIT)' }, { id: 'kagi', name: 'Kagi Small Web', name_en: 'Kagi', home: 'https://example.org/kagi', credit: 'kagi (MIT)' }]
};
const writeCat = () => { fs.mkdirSync(CATDIR, { recursive: true }); fs.writeFileSync(CATDIR + 'index.json', JSON.stringify(INDEX)); fs.writeFileSync(CATDIR + 'catalog.json', JSON.stringify({ v: 1, generated: '2026-11-10', items: ITEMS })); };
const CUR = { version: 1, updated: '2026-11-10', groups: [{ id: 'g1', zh: '中文 · 测试组', en: 'Chinese · test group', items: [
  { id: 'zA', name: '旧甲', name_en: 'Old A', zh: '旧甲的简介', en: 'About old A', home: 'http://127.0.0.1:8841/blog/', feed: 'http://127.0.0.1:8841/blog/feed.xml?r=old-a', lang: 'zh', tags: ['标签甲'], tags_en: ['tag a'], rank: 1000, starter: true },
  { id: 'zB', name: '旧乙', name_en: 'Old B', zh: '旧乙的简介', en: 'About old B', home: 'http://127.0.0.1:8842/blog/', feed: 'http://127.0.0.1:8842/blog/feed.xml?r=old-b', lang: 'zh', tags: ['标签乙'], tags_en: ['tag b'], rank: 500 }] }] };

(async () => {
  const c = await connect(9444);
  const settle = await require('../settle')(c);
  c.autoDialog(true);
  await c.send('Network.enable'); await c.send('Network.setCacheDisabled', { cacheDisabled: true });
  const J = expr => c.js(`(()=>{ const {state,idb,LS,render,addCollection}=window.__zt||{}; return eval(${JSON.stringify(expr)}); })()`);
  const fresh = async (lang, w = 1280, h = 900, phone = false) => {
    if (phone) await c.mobile(w, h, 2); else await c.desktop(w, h, 1);
    await c.goto('about:blank', 200); await c.clearSite('http://127.0.0.1:8820'); await c.goto(BASE, 0); await settle(1500);
    await J(`localStorage.setItem('archive.lang', JSON.stringify('${lang}')); localStorage.setItem('archive.intro','1'); localStorage.setItem('archive.ver', JSON.stringify('2026-10-22'))`);
    await c.goto(BASE, 0); await settle(2800);
  };
  const openReco = async () => { await J(`document.querySelector('[data-cat="reco"]').click()`); await settle(1500); };
  const names = () => J(`[...document.querySelectorAll('.cg > .cg-grid .cg-card .cg-name')].map(n=>n.firstChild.textContent.trim())`);
  const click = async sel => { await J(`document.querySelector(${JSON.stringify(sel)}).click()`); await settle(400); };
  const typeQ = async v => { await J(`const i=document.querySelector('#q'); i.value=${JSON.stringify(v)}; i.dispatchEvent(new Event('input',{bubbles:true}))`); await settle(900); };
  const nSubs = () => J(`state.cols.filter(x=>x.feed).length`);
  const reset = () => fetch(SVC + '/__submit_reset', { method: 'POST' });
  const submits = async () => (await fetch(SVC + '/__submits')).json();
  const pidx = async q => (await fetch(SVC + '/__pidx?' + q)).json();
  const SH = require('../paths').SHOTS;

  fs.writeFileSync(O + 'recommended.json', JSON.stringify(CUR)); writeCat();
  await pidx('on=0&reset=1'); await reset();

  // ------------------------------------------------ the way in, the tabs (zh): no filters, no group labels, the kinds a category has
  await fresh('zh'); await openReco();
  ok('the left list says 发现订阅 with the number of sources that are not subscribed to (the catalogue, not the officials)', await J(`document.querySelector('[data-cat="reco"] span:nth-child(2)').textContent`) === '发现订阅' && await J(`document.querySelector('[data-cat="reco"] .n').textContent`) === '9');
  const tabs = await J(`[...document.querySelectorAll('.cg-tab')].map(x=>x.textContent)`);
  ok('tabs: hot, picks, the scenes, the interests (no sort, no list switch, no filter button, no labels)', JSON.stringify(tabs) === JSON.stringify(['热门', '精品', '睡前', '通勤路上', '科技数码', '摄影图集', '影视音乐', '生活', '读书思考']) && await J(`!document.querySelector('.cg-lab,[data-cg-filters],[data-cg-src],[data-cg-lang]') && ['#sort','#viewBtn','#lfBtn','#stTools'].every(s=>{ const e=document.querySelector(s); return !e || !e.offsetParent || getComputedStyle(e).display==='none'; })`), tabs);
  const hot = await names();
  ok('hot: the page language first (the officials are not here), then a line, then the other language (inside a language the order follows the heat, which the tests share: the sets are compared)', JSON.stringify(hot.slice(0, 5).sort()) === JSON.stringify(['甲博客', '乙博客', '丙播客', '丁图集', '己美食'].sort()) && JSON.stringify(hot.slice(5).sort()) === JSON.stringify(['Alpha Blog', 'Beta Blog', 'Gamma Pod', 'Delta Notes'].sort()) && await J(`document.querySelector('.cg-div').textContent`) === '其他语言的订阅' && await J(`[...document.querySelector('.cg > .cg-grid').children].findIndex(x=>x.classList.contains('cg-div'))`) === 5, hot);
  ok('the kinds of this category are offered (all, article, podcast, gallery; there is no video)', await J(`[...document.querySelectorAll('.cg-form')].map(x=>x.textContent).join()`) === '全部,文章,播客,图集');
  ok('a card has the name, the language · kind · when, the one line and the two latest titles; the picks are marked', await J(`(()=>{ const a=document.querySelector('[data-rid="z1"]'); return /中文.*文章.*(今天|昨天|天前)更新/.test(a.querySelector('.cg-meta').textContent) && a.querySelector('.cg-desc').textContent==='甲博客 的简介' && a.querySelectorAll('.cg-news li').length===2 && !!a.querySelector('.cg-badge'); })()`));
  ok('the way in to finding feeds yourself is a bar right under the tabs', await J(`(()=>{ const k=[...document.querySelector('.cg').children].map(x=>x.className.split(' ')[0]); return k.indexOf('cg-guide')===1 && k.indexOf('cg-bar')===2; })()`));
  await click('[data-cg-form="podcast"]');
  ok('a kind: only those', JSON.stringify(await names()) === JSON.stringify(['丙播客', 'Gamma Pod']));
  await click('[data-cg-form=""]');
  await click('[data-cg-tab="pick"]');
  ok('picks: the editor\'s own, only', JSON.stringify((await names()).sort()) === JSON.stringify(['甲博客', '丙播客', '丁图集'].sort()));
  await click('[data-cg-tab="tech"]');
  ok('an interest: its small tags (and the officials as one more), the officials are not in "all"', await J(`[...document.querySelectorAll('.cg-tag')].map(x=>x.textContent).join()`) === '全部,AI,编程开发,官方动态' && JSON.stringify((await names()).sort()) === JSON.stringify(['甲博客', '乙博客', 'Alpha Blog', 'Beta Blog'].sort()));
  ok('a category with one kind only has no row of kinds', await J(`document.querySelectorAll('.cg-form').length`) === 0);
  await click('[data-cg-tag="code"]');
  ok('a small tag: its sources', JSON.stringify(await names()) === JSON.stringify(['乙博客', 'Beta Blog']));
  await click('[data-cg-tag="_off"]');
  ok('"官方动态": only the officials', JSON.stringify(await names()) === JSON.stringify(['戊官方动态']));
  await click('[data-cg-tab="sleep"]');
  ok('a scene: by its rule (the tag 故事与悬疑)', JSON.stringify(await names()) === JSON.stringify(['丙播客']));
  await click('[data-cg-tab="commute"]');
  ok('another scene: by kind (podcasts)', JSON.stringify(await names()) === JSON.stringify(['丙播客', 'Gamma Pod']));
  await click('[data-cg-tab="hot"]');

  // ------------------------------------------------ search, an address, nothing found
  await typeQ('blog');
  ok('a search looks through every category; the note says how many', JSON.stringify((await names()).sort()) === JSON.stringify(['Alpha Blog', 'Beta Blog']) && /“blog”找到 2 个/.test(await J(`document.querySelector('.cg-note').textContent`)) && await J(`document.querySelectorAll('.cg-tab[aria-selected="true"]').length`) === 0, await names());
  await typeQ('摄影');
  ok('the name of an interest finds its sources', JSON.stringify(await names()) === JSON.stringify(['丁图集']), await names());
  await typeQ('https://example.com/feed.xml');
  ok('an address is not a keyword: a card offers to look it up the usual way', await J(`!!document.querySelector('.cg-addr') && document.querySelectorAll('.cg > .cg-grid .cg-card').length===9`));
  await click('[data-cg-look]');
  ok('"查找订阅" opens 添加 → 订阅 with the address in it', await J(`document.querySelector('#addDlg').open && document.querySelector('#fsUrl').value==='https://example.com/feed.xml'`));
  await J(`document.querySelector('#addDlg').close()`);
  await typeQ('zzzzqq');
  ok('nothing found says so', await J(`!!document.querySelector('.rc-empty') && document.querySelectorAll('.cg-card').length===0`));
  await typeQ('');

  // ------------------------------------------------ subscribe, and the same button again to unsubscribe
  const n0 = await nSubs();
  await click('[data-cg-sub="z1"]'); await settle(1200);
  ok('a press subscribes; the button says 已订阅', await nSubs() === n0 + 1 && await J(`document.querySelector('[data-cg-sub="z1"]').textContent.trim()`) === '✓ 已订阅' && await J(`document.querySelector('[data-cg-sub="z1"]').getAttribute('aria-pressed')`) === 'true');
  await click('[data-cg-sub="z1"]'); await settle(900);
  ok('the same button again unsubscribes (asked first)', await nSubs() === n0 && await J(`document.querySelector('[data-cg-sub="z1"]').textContent.trim()`) === '订阅');

  // ------------------------------------------------ the preview, the heart
  await click('[data-cg-prev="z2"]'); await settle(1200);
  ok('"预览" opens the window: the name, the one line, what was kept, the subscribe button', await J(`document.querySelector('#rcPrev').open && document.querySelector('#rcPrevTitle').textContent==='乙博客' && document.querySelectorAll('#rcPrevList li').length>=2 && document.querySelector('#rcPrevSub').textContent==='订阅这个源'`));
  ok('the heart is there (the counters are), it is a toggle that is kept here', await J(`!document.querySelector('#rcPrevLike').hidden && document.querySelector('#rcPrevLike').textContent==='♡'`));
  await click('#rcPrevLike');
  ok('a press fills it and keeps the source as liked', await J(`document.querySelector('#rcPrevLike').textContent==='♥' && !!LS.get('cgLikes',{}).z2`));
  await click('#rcPrevLike');
  ok('the next press takes it back', await J(`document.querySelector('#rcPrevLike').textContent==='♡' && !LS.get('cgLikes',{}).z2`));
  await click('#rcPrevSub'); await settle(1000);
  ok('the button in the window subscribes (the window closes)', await nSubs() === n0 + 1 && await J(`!document.querySelector('#rcPrev').open && document.querySelector('[data-cg-sub="z2"]').textContent.trim()==='✓ 已订阅'`));
  await click('[data-cg-prev="z2"]'); await settle(900);
  ok('for a source that is subscribed the window offers to unsubscribe', await J(`document.querySelector('#rcPrevSub').textContent`) === '取消订阅');
  await click('#rcPrevSub'); await settle(900);
  ok('and does', await nSubs() === n0);

  // ------------------------------------------------ multi-select: subscribe, push for review
  await click('[data-cg-multi]');
  ok('multi-select: the cards get a circle instead of the button; the bar is not there before something is chosen', await J(`!!document.querySelector('.cg-chk') && !document.querySelector('[data-cg-sub]') && document.querySelector('#rcAct').hidden`));
  await click('[data-rid="z2"]'); await click('[data-rid="e2"]'); await click('[data-rid="z6"]');
  ok('a press on a card chooses it; the bar says how many and offers both buttons', await J(`!document.querySelector('#rcAct').hidden && document.querySelector('#rcSum').textContent==='已选 3 个' && document.querySelector('#rcSubGo').textContent==='订阅所选（3）' && document.querySelector('#rcPushGo').textContent==='推送审核（3）'`));
  ok('push for review is off until the declaration is ticked', await J(`document.querySelector('#rcPushGo').disabled`));
  await click('#rcRights');
  ok('with the declaration it is on', await J(`!document.querySelector('#rcPushGo').disabled`));
  await reset(); await click('#rcPushGo'); await sleep(2500);
  const sent = await submits();
  ok('three requests, each the feed address and rights', sent.length === 3 && sent.every(s => s.kind === 'url' && s.rights === true && /127\.0\.0\.1:8841/.test(s.url)), sent);
  await click('[data-rid="z2"]'); await click('[data-rid="e2"]');
  await click('#rcSubGo'); await settle(1500);
  ok('"订阅所选" subscribes to the chosen at once and the bar goes', await nSubs() === n0 + 2 && await J(`document.querySelector('#rcAct').hidden`));
  await click('[data-cg-multi]');

  // ------------------------------------------------ the way in to finding feeds yourself
  await click('.cg-guide');
  ok('the window lists the six places, with a note on pasting', await J(`document.querySelector('#cgGuide').open && document.querySelectorAll('#cgGuideList li').length===6 && [...document.querySelectorAll('#cgGuideList a')].every(a=>/^https:\\/\\//.test(a.href)) && /rsshub:\\/\\//.test(document.querySelector('#cgGuideHow').textContent)`));
  await click('#cgGuidePaste');
  ok('"去粘贴" closes it and puts the cursor in the search box', await J(`!document.querySelector('#cgGuide').open && document.activeElement===document.querySelector('#q')`));
  ok('the credits of the hubs are at the foot', await J(`/awesome-rss-feeds \\(CC0\\)/.test(document.querySelector('.cg-credit').textContent) && /indi \\(MIT\\)/.test(document.querySelector('.cg-credit').textContent)`));
  await c.shot(SH + '/catalog_zh.png');

  // ------------------------------------------------ the hits under a search in my shelf
  await J(`document.querySelector('[data-cat="all"]').click()`); await settle(500);
  await typeQ('Blog'); await settle(900);
  ok('a search on the shelf shows the best sources of the catalogue under it', await J(`!document.querySelector('#poolHits').hidden && document.querySelectorAll('#poolHits .cg-card').length>=2`));
  await typeQ('');

  // ------------------------------------------------ english: the other language is the first
  await fresh('en'); await openReco();
  const en = await names();
  ok('in English the English sources come first (what readers did in the week moves a source up: the counters are shared by the tests), the line says so', JSON.stringify(en.slice(0, 4).sort()) === JSON.stringify(['Alpha Blog', 'Beta Blog', 'Delta Notes', 'Gamma Pod']) && await J(`document.querySelector('.cg-div').textContent`) === 'In other languages' && await J(`document.querySelector('.cg-tab').textContent`) === 'Hot', en);

  // ------------------------------------------------ Podcast Index (the live block): only with a key, under the podcasts
  await pidx('on=1&reset=1');
  await fresh('zh'); await openReco();
  ok('the live block is not on the first page', await J(`!document.querySelector('.cg-live')`));
  await click('[data-cg-form="podcast"]'); await settle(600);
  const live = await J(`[...document.querySelectorAll('.cg-live .cg-card .cg-name')].map(n=>n.firstChild.textContent.trim())`);
  ok('under 播客 there are the 10 hottest shows of the index', live.length === 10 && live[0] === 'Top Show 1', live);
  await click('[data-cg-pmore]'); await settle(900);
  ok('"更多分类" gives the categories', await J(`document.querySelectorAll('.cg-live .cg-tag').length>2`));
  await typeQ('quantum'); await settle(900);
  ok('a search adds the best five of the index', await J(`!!document.querySelector('.cg-live') && document.querySelectorAll('.cg-live .cg-card').length>=1 && document.querySelectorAll('.cg-live .cg-card').length<=5`));
  await pidx('on=0&reset=1');

  // ------------------------------------------------ a phone: no sideways scroll, a row for a source, the preview is a sheet from the bottom
  await fresh('zh', 390, 844, true); await openReco();
  ok('a phone: the page does not scroll sideways; a source is one compact row; no card shows the titles', await J(`document.documentElement.scrollWidth<=innerWidth+1 && document.querySelector('.cg-card').getBoundingClientRect().height<110 && getComputedStyle(document.querySelector('.cg-news')).display==='none'`));
  ok('the way in is a bar under the tabs, the filters are not there', await J(`!!document.querySelector('.cg-guide') && !document.querySelector('[data-cg-filters]')`));
  await click('[data-cg-prev="z1"]'); await settle(1000);
  ok('the preview is a sheet at the bottom of the screen, the main button full width', await J(`(()=>{ const r=document.querySelector('#rcPrev').getBoundingClientRect(), b=document.querySelector('#rcPrevSub').getBoundingClientRect(); return Math.abs(r.bottom-innerHeight)<2 && r.width>=innerWidth-2 && b.width>r.width*0.8; })()`));
  await c.shot(SH + '/catalog_phone.png');
  await click('#rcPrevClose');

  // ------------------------------------------------ without a catalogue: the owner's list is the page (kinds only), the sources of the first run are still there
  fs.rmSync(CATDIR, { recursive: true, force: true });
  await fresh('zh'); await openReco();
  const fb = await names();
  ok('no catalogue: the owner\'s list is shown, with the tabs hot and picks only', JSON.stringify(fb) === JSON.stringify(['旧甲', '旧乙']) && await J(`[...document.querySelectorAll('.cg-tab')].map(x=>x.textContent).join()`) === '热门,精品');
  ok('and its starter sources are still known to the first run', await J(`state.reco[0].items.some(r=>r.starter)`));
  fs.rmSync(O + 'recommended.json', { force: true });
  console.log(`\n${pass} passed, ${fail} failed`);
  await c.close();
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('ERROR', e); process.exit(2); });
