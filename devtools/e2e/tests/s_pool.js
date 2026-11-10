// e2e: the pool of subscription sources: the discovery center on the recommended page (the hottest 10 of every hub, "more" for all, a category row), a picture on every row, the hottest 5 under a search,
// the preview window, a RSSHub route resolved before it is subscribed, a name typed into add-subscription; zh / en / a phone
const fs = require('fs');
const { connect, sleep } = require('../cdp');
const O = require('../paths').DIST + '/';
const BASE = 'http://127.0.0.1:8820/';
const POOLDIR = O + 'dir/pool/';
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('PASS', name); } else { fail++; console.log('FAIL', name, extra === undefined ? '' : JSON.stringify(extra).slice(0, 600)); } };

const BLOG = 'http://127.0.0.1:8841/blog/feed.xml?r=';
const ent = (hub, i, extra) => Object.assign({ id: hub + '-' + i, hub, name: 'Alpha Photo ' + i, feed: BLOG + hub + i, home: 'http://127.0.0.1:8841/blog/', lang: 'en', cat: [i % 2 ? 'Photography' : 'Space'], tags: [], desc: 'About photo source ' + i,
  d: '2026-11-09', n: 10, sub: 1000 - i * 50, h: 100 - i, s: ['First title ' + i, 'Second title ' + i], v: true }, extra || {});
const AW = []; for (let i = 1; i <= 14; i++) AW.push(ent('awesome', i, i <= 3 ? { img: 'https://127.0.0.1:9/p' + i + '.png' } : {}));
const IN = ['独立博客一', '独立博客二', '独立博客三'].map((n, i) => ent('indi', i + 1, { name: n, lang: 'zh', cat: ['编程'], desc: n + '的简介', h: 90 - i }));
const RS = [ent('rsshub', 1, { id: 'rsshub-ok', name: 'Fake Route OK', feed: 'rsshub://fake/ok', via: 'rsshub', v: false, cat: ['other'], h: 50, d: '', n: 0, s: [], sub: 0, desc: '' }),
            ent('rsshub', 2, { id: 'rsshub-down', name: 'Fake Route Down', feed: 'rsshub://fake/down', via: 'rsshub', v: false, cat: ['other'], h: 40, d: '', n: 0, s: [], sub: 0, desc: '' })];
const hub = (id, name, name_en, zh, en, lang, items, cats) => ({ id, name, name_en, zh, en, home: 'https://example.org/' + id, license: 'CC0', credit: name + ' (CC0)', lang, count: items.length, cats });
const HUBS = [hub('awesome', 'awesome-rss-feeds', 'awesome-rss-feeds', '按主题整理的订阅源', 'Feeds by topic', 'en', AW, ['Photography', 'Space']), hub('indi', '中文独立博客', 'Chinese blogs', '独立博客', 'Independent blogs', 'zh', IN, ['编程']),
              hub('rsshub', 'RSSHub 内置路由', 'RSSHub routes', '路由', 'Routes', '', RS, ['other'])];
const writePool = () => {
  fs.mkdirSync(POOLDIR, { recursive: true });
  const by = { awesome: AW, indi: IN, rsshub: RS };
  fs.writeFileSync(POOLDIR + 'index.json', JSON.stringify({ v: 1, generated: '2026-11-10', hubs: HUBS.map(h => Object.assign({}, h, { top: by[h.id].slice().sort((a, b) => b.h - a.h).slice(0, 10) })) }));
  fs.writeFileSync(POOLDIR + 'pool.json', JSON.stringify({ v: 1, generated: '2026-11-10', hubs: HUBS, items: [].concat(AW, IN, RS) }));
};
const CUR = { version: 1, updated: '2026-11-10', groups: [{ id: 'g1', zh: '中文 · 测试组', en: 'Chinese · test group', items: [
  { id: 'zA', name: '甲博客', name_en: 'Blog A', zh: '甲的简介', en: 'About A', home: 'http://127.0.0.1:8841/blog/', feed: 'http://127.0.0.1:8841/blog/feed.xml?r=cur-a', lang: 'zh', tags: ['标签甲'], tags_en: ['tag a'], rank: 1000 },
  { id: 'zB', name: '乙博客', name_en: 'Blog B', zh: '乙的简介', en: 'About B', home: 'http://127.0.0.1:8842/blog/', feed: 'http://127.0.0.1:8842/blog/feed.xml?r=cur-b', lang: 'zh', tags: ['标签乙'], tags_en: ['tag b'], rank: 500, img: 'https://127.0.0.1:9/b.png' }] }] };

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
  const openReco = async () => { await J(`document.querySelector('[data-cat="reco"]').click()`); await settle(900); };
  const rowsOf = gid => J(`[...document.querySelectorAll('#rc-${gid} .rc-row')].map(r=>r.querySelector('.rc-name').firstElementChild.textContent.trim())`);          // (the names only: the badge after a name is another element)
  const typeQ = async v => { await J(`const i=document.querySelector('#q'); i.value=${JSON.stringify(v)}; i.dispatchEvent(new Event('input',{bubbles:true}))`); await settle(900); };
  const nSubs = () => J(`state.cols.filter(x=>x.feed).length`);
  const SH = require('../paths').SHOTS;

  fs.writeFileSync(O + 'recommended.json', JSON.stringify(CUR)); writePool();

  // ------------------------------------------------ the page of recommendations (zh): the hubs first, the hottest 10 of each
  await fresh('zh');
  await openReco();
  const gids = await J(`[...document.querySelectorAll('#recoPane .rc-group')].map(g=>g.id)`);
  ok('the three hubs come first, the curated group after them', JSON.stringify(gids) === JSON.stringify(['rc-pool-awesome', 'rc-pool-indi', 'rc-pool-rsshub', 'rc-g1']), gids);
  ok('a heading says what the hubs are', await J(`document.querySelector('#recoPane .rc-sec h2').textContent`) === '订阅发现中心');
  const aw = await rowsOf('pool-awesome');
  ok('a hub shows its hottest 10 (of 14), the hottest first', aw.length === 10 && /^Alpha Photo 1\b/.test(aw[0]) && /^Alpha Photo 2\b/.test(aw[1]), aw);
  ok('the hub says how many it keeps and where the list comes from', await J(`document.querySelector('#rc-pool-awesome .rc-head .n').textContent`) === '14' && await J(`(()=>{ const a=document.querySelector('#rc-pool-awesome .rc-hub a'); return a && a.href==='https://example.org/awesome' && /awesome-rss-feeds \\(CC0\\)/.test(a.textContent); })()`));
  ok('every row has a picture or a coloured tile', await J(`[...document.querySelectorAll('#recoPane .rc-row')].every(r=>r.querySelector('.rc-img'))`));
  ok('a picture that does not load becomes the tile with the first letter', await J(`(()=>{ const r=document.querySelector('#rc-pool-awesome .rc-row .rc-img'); return r && r.tagName==='SPAN' && r.classList.contains('rc-ph') && r.textContent==='A'; })()`));
  ok('a row of recommended.json can carry a picture too (and falls back the same way)', await J(`(()=>{ const r=document.querySelector('[data-rid="zB"] .rc-img'); return r && r.classList.contains('rc-ph') && r.textContent==='乙'; })()`));
  ok('a row says when it was updated and how many follow it; a RSSHub row says RSSHub', await J(`(()=>{ const m=document.querySelector('[data-rid="awesome-1"] .rc-meta').textContent; const r=document.querySelector('[data-rid="rsshub-ok"] .rc-meta').textContent; return /11-09 更新/.test(m) && /950 人订阅/.test(m) && /RSSHub/.test(r); })()`));
  ok('the count on the left list is the curated sources only', await J(`document.querySelector('[data-cat="reco"] .n').textContent`) === '2');
  ok('no row of a hub offers "push for review" (only the preview and the subscribe tick)', await J(`!document.querySelector('#rc-pool-awesome [data-rpush]') && document.querySelectorAll('#rc-pool-awesome [data-rprev]').length===10 && document.querySelectorAll('#rc-pool-awesome [data-rsub]').length===10`));
  await c.shot(SH + '/pool_reco_zh.png');

  // ------------------------------------------------ "more": all of it, a category row
  await J(`document.querySelector('[data-rmore="pool-awesome"]').click()`); await settle(1200);
  ok('"更多" shows all 14 and the button turns into "收起"', (await rowsOf('pool-awesome')).length === 14 && await J(`document.querySelector('[data-rmore="pool-awesome"]').textContent`) === '收起 ‹');
  ok('a row of categories: all, Photography, Space', JSON.stringify(await J(`[...document.querySelectorAll('#rc-pool-awesome .rc-cats button')].map(b=>b.textContent)`)) === JSON.stringify(['全部', 'Photography', 'Space']));
  await J(`document.querySelector('#rc-pool-awesome [data-rcat="pool-awesome|Space"]').click()`); await settle(500);
  const sp = await rowsOf('pool-awesome');
  ok('a category keeps only its sources (7 of 14)', sp.length === 7 && await J(`[...document.querySelectorAll('#rc-pool-awesome .rc-row')].every(r=>/#Space/.test(r.querySelector('.rc-meta').textContent))`), sp);
  await J(`document.querySelector('#rc-pool-awesome [data-rcat="pool-awesome|"]').click()`); await settle(400);
  ok('"全部" shows them all again', (await rowsOf('pool-awesome')).length === 14);
  await J(`document.querySelector('[data-rmore="pool-awesome"]').click()`); await settle(500);
  ok('"收起" goes back to the hottest 10', (await rowsOf('pool-awesome')).length === 10 && await J(`!document.querySelector('#rc-pool-awesome .rc-cats')`));

  // ------------------------------------------------ a search on that page: the hottest 5 of each hub
  await typeQ('photo');
  const sr = await rowsOf('pool-awesome');
  ok('a search shows the hottest 5 of a hub that has the words (14 have them)', sr.length === 5 && /^Alpha Photo 1\b/.test(sr[0]) && /^Alpha Photo 5\b/.test(sr[4]), sr);
  ok('a hub that does not have the words is not shown', await J(`!document.querySelector('#rc-pool-indi')`));
  await typeQ('');

  // ------------------------------------------------ the preview window
  await J(`document.querySelector('[data-rprev="awesome-1"]').click()`); await settle(2500);
  ok('the preview opens with the name and the description', await J(`(()=>{ const d=document.querySelector('#rcPrev'); return d.open && document.querySelector('#rcPrevTitle').textContent==='Alpha Photo 1' && /About photo source 1/.test(document.querySelector('#rcPrevDesc').textContent); })()`));
  const items = await J(`[...document.querySelectorAll('#rcPrevList .rcp-it')].map(i=>i.querySelector('.rcp-t').textContent)`);
  ok('the latest items of the feed are listed (up to 5), the "when it was listed" note is gone', items.length >= 1 && items.length <= 5 && await J(`document.querySelector('#rcPrevNote').hidden`) && !items.includes('First title 1'), items);
  await c.shot(SH + '/pool_preview.png');
  const before = await nSubs();
  await J(`document.querySelector('#rcPrevSub').click()`); await settle(2500);
  ok('"订阅这个源" closes the window and subscribes', await J(`!document.querySelector('#rcPrev').open`) && await nSubs() === before + 1);
  await J(`document.querySelector('[data-rprev="awesome-1"]').click()`); await settle(600);
  ok('an already subscribed source says so in the preview', await J(`document.querySelector('#rcPrevSub').disabled && document.querySelector('#rcPrevSub').textContent==='已订阅'`));
  await J(`document.querySelector('#rcPrevClose').click()`); await sleep(300);
  await J(`document.querySelector('[data-rprev="zA"]').click()`); await settle(2500);
  ok('a row of recommended.json (no titles kept from a listing) opens a preview with the latest items too', await J(`document.querySelector('#rcPrev').open && document.querySelector('#rcPrevTitle').textContent==='甲博客' && document.querySelectorAll('#rcPrevList .rcp-it').length>=1 && document.querySelector('#rcPrevNote').hidden`));
  await J(`document.querySelector('#rcPrevClose').click()`); await sleep(300);
  await J(`document.querySelector('[data-rprev="rsshub-down"]').click()`); await settle(2500);
  ok('a source that cannot be read: the preview says why and keeps what is known', await J(`/没有配置 RSSHub|没能读到/.test(document.querySelector('#rcPrevNote').textContent)`));
  await J(`document.querySelector('#rcPrevClose').click()`); await sleep(300);

  // ------------------------------------------------ a RSSHub route is resolved first; the one that cannot be is reported
  const b2 = await nSubs();
  await J(`document.querySelector('[data-rsub="rsshub-ok"]').click(); document.querySelector('[data-rsub="rsshub-down"]').click()`); await sleep(200);
  await J(`document.querySelector('#rcSubGo').click()`); await settle(2500);
  ok('the route that resolves is subscribed with the address the service gave', await nSubs() === b2 + 1 && await J(`state.cols.some(x=>x.feed && x.feed.url==='http://127.0.0.1:8841/blog/feed.xml?r=rsshub')`));
  ok('the one that does not is named with the service\'s reason', await J(`(()=>{ const m=document.querySelector('#rcMsg'); return !m.hidden && /1 个没能订阅/.test(m.textContent) && /Fake Route Down/.test(m.textContent) && /没有配置 RSSHub/.test(m.textContent); })()`));

  // ------------------------------------------------ the hottest 5 under a search, in "my shelf"
  await J(`document.querySelector('[data-cat="all"]').click()`); await settle(600);
  await typeQ('photo');
  const hits = await J(`[...document.querySelectorAll('#poolHits .rc-row')].map(r=>r.querySelector('.rc-name').firstElementChild.textContent.trim())`);
  ok('under a search the pool shows its hottest 5 sources that have the words', await J(`!document.querySelector('#poolHits').hidden`) && hits.length === 5 && /^Alpha Photo 1\b/.test(hits[0]), hits);
  ok('the hit that is subscribed already says so; the others offer "订阅"', await J(`(()=>{ const r=document.querySelectorAll('#poolHits .rc-row'); return r[0].querySelector('.rc-pick.done') && !r[1].querySelector('.rc-pick.done') && r[1].querySelector('[data-ph-sub]'); })()`));
  const b3 = await nSubs();
  await J(`document.querySelector('#poolHits [data-ph-sub]').click()`); await settle(2500);
  ok('"订阅" under a hit subscribes it', await nSubs() === b3 + 1);
  await typeQ('x');
  ok('one letter is not a search for sources', await J(`document.querySelector('#poolHits').hidden`));
  await typeQ('zzzzqq');
  ok('nothing found: the block is not there', await J(`document.querySelector('#poolHits').hidden`));
  await typeQ('photo');
  await J(`document.querySelector('[data-ph-more]').click()`); await settle(900);
  ok('"更多" opens the page of recommendations with the search kept', await J(`state.cat==='reco' && document.querySelector('#q').value==='photo' && !document.querySelector('#recoPane').hidden && document.querySelector('#poolHits').hidden`));
  await typeQ('');

  // ------------------------------------------------ a name typed into 添加 → 订阅
  await J(`document.querySelector('[data-cat="all"]').click()`); await settle(400);
  await J(`document.querySelector('#addBtn').click()`); await sleep(400); await J(`document.querySelector('[data-atab="sub"]').click()`); await sleep(300);
  await J(`const i=document.querySelector('#fsUrl'); i.value='alpha photo'; i.dispatchEvent(new Event('input',{bubbles:true})); document.querySelector('#fsFind').click()`); await settle(1500);
  const fp = await J(`[...document.querySelectorAll('#fsPool .rc-row')].map(r=>r.querySelector('.rc-name').firstElementChild.textContent.trim())`);
  ok('a name finds the hottest 5 sources of the pool, with a button to look at each', await J(`!document.querySelector('#fsPool').hidden`) && fp.length === 5 && /^Alpha Photo 1\b/.test(fp[0]) && await J(`document.querySelectorAll('#fsPool [data-fp]').length`) === 5, fp);
  await J(`document.querySelector('#fsPool [data-fp]').click()`); await settle(3500);
  ok('pressing one looks it up the usual way (the result card, the subscribe button)', await J(`document.querySelector('#fsUrl').value.indexOf('127.0.0.1:8841/blog/feed.xml?r=awesome1')>0 && document.querySelector('#fsPool').hidden && !document.querySelector('#fsResult').hidden`));
  await J(`const i=document.querySelector('#fsUrl'); i.value='example.org/feed'; i.dispatchEvent(new Event('input',{bubbles:true})); document.querySelector('#fsFind').click()`); await settle(1500);
  ok('an address is not searched for in the pool', await J(`document.querySelector('#fsPool').hidden`));
  await J(`document.querySelector('#addBtn').closest('dialog') && 0`);
  await J(`(document.querySelector('dialog[open]')||{close(){}}).close()`); await sleep(300);

  // ------------------------------------------------ English
  await fresh('en');
  await openReco();
  ok('English: the heading, the buttons', await J(`document.querySelector('#recoPane .rc-sec h2').textContent`) === 'Discovery hubs' && await J(`document.querySelector('[data-rmore="pool-awesome"]').textContent`) === 'More ›' && await J(`document.querySelector('[data-rprev]').textContent`) === 'Preview');
  ok('English: the update and the followers', await J(`/updated 11-09/.test(document.querySelector('[data-rid="awesome-1"] .rc-meta').textContent) && /950 subscribers/.test(document.querySelector('[data-rid="awesome-1"] .rc-meta').textContent)`));
  await c.shot(SH + '/pool_reco_en.png');

  // ------------------------------------------------ a phone
  await fresh('zh', 390, 844, true);
  await openReco();
  ok('phone: the hubs are there and the page does not scroll sideways', await J(`document.querySelectorAll('#recoPane .rc-group').length>=4 && document.documentElement.scrollWidth<=window.innerWidth+1`));
  await J(`document.querySelector('[data-rmore="pool-awesome"]').click()`); await settle(900);
  ok('phone: the category row wraps and nothing sticks out', await J(`document.documentElement.scrollWidth<=window.innerWidth+1 && [...document.querySelectorAll('#rc-pool-awesome .rc-cats button')].every(b=>b.getBoundingClientRect().right<=window.innerWidth)`));
  await J(`document.querySelector('[data-rprev="awesome-2"]').click()`); await settle(2500);
  ok('phone: the preview fits the screen', await J(`(()=>{ const r=document.querySelector('#rcPrev .dlg').getBoundingClientRect(); return document.querySelector('#rcPrev').open && r.left>=0 && r.right<=window.innerWidth+1; })()`));
  await c.shot(SH + '/pool_preview_phone.png');
  await J(`document.querySelector('#rcPrevClose').click()`); await sleep(300);

  // ------------------------------------------------ no pool files: the page is what it was
  fs.renameSync(POOLDIR + 'index.json', POOLDIR + 'index.off');
  await fresh('zh');
  await openReco();
  ok('without the pool the page of recommendations has only its own groups', await J(`document.querySelectorAll('#recoPane .rc-group').length===1 && !document.querySelector('[data-rmore]') && !document.querySelector('#recoPane .rc-sec')`));
  await J(`document.querySelector('[data-cat="all"]').click()`); await settle(400);
  await typeQ('photo');
  ok('without the pool a search shows no source block', await J(`document.querySelector('#poolHits').hidden`));
  fs.rmSync(POOLDIR, { recursive: true, force: true });                  // (the pool files are this test's own: the tests after it must not find a pool in the demo site)
  await c.desktop(1280, 900, 1);
  console.log(`\n${pass} passed, ${fail} failed`);
  c.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
