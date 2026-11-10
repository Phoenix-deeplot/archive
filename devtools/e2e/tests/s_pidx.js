// e2e: Podcast Index on the recommended page (the real handler of shelf-directory on a made-up index): there only when the service has a key; the hottest 10, "more" with the categories, a search, zh / en
// (needs the rig started with SHELF_DIRECTORY pointing at a shelf-directory that has podcastindex.py)
const fs = require('fs');
const { connect, sleep } = require('../cdp');
const O = require('../paths').DIST + '/';
const BASE = 'http://127.0.0.1:8820/', SVC = 'http://127.0.0.1:8840';
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('PASS', name); } else { fail++; console.log('FAIL', name, extra === undefined ? '' : JSON.stringify(extra).slice(0, 600)); } };
const CUR = { version: 1, updated: '2026-11-10', groups: [{ id: 'g1', zh: '中文 · 测试组', en: 'Chinese · test group', items: [
  { id: 'zA', name: '甲博客', name_en: 'Blog A', zh: '甲的简介', en: 'About A', home: 'http://127.0.0.1:8841/blog/', feed: 'http://127.0.0.1:8841/blog/feed.xml?r=cur-a', lang: 'zh', tags: ['标签甲'], tags_en: ['tag a'], rank: 1000 }] }] };

(async () => {
  const c = await connect(9444);
  const settle = await require('../settle')(c);
  c.autoDialog(true);
  await c.send('Network.enable'); await c.send('Network.setCacheDisabled', { cacheDisabled: true });
  const J = expr => c.js(`(()=>{ const {state,idb,LS,render}=window.__zt||{}; return eval(${JSON.stringify(expr)}); })()`);
  const pidx = async q => (await fetch(SVC + '/__pidx?' + q)).json();
  const fresh = async (lang, w = 1280, h = 900, phone = false) => {
    if (phone) await c.mobile(w, h, 2); else await c.desktop(w, h, 1);
    await c.goto('about:blank', 200); await c.clearSite('http://127.0.0.1:8820'); await c.goto(BASE, 0); await settle(1500);
    await J(`localStorage.setItem('archive.lang', JSON.stringify('${lang}')); localStorage.setItem('archive.intro','1'); localStorage.setItem('archive.ver', JSON.stringify('2026-10-22'))`);
    await c.goto(BASE, 0); await settle(2800);
  };
  const openReco = async () => { await J(`document.querySelector('[data-cat="reco"]').click()`); await settle(900); };
  const names = () => J(`[...document.querySelectorAll('#rc-pool-podcastindex .rc-row')].map(r=>r.querySelector('.rc-name').firstElementChild.textContent.trim())`);
  const SH = require('../paths').SHOTS;
  fs.writeFileSync(O + 'recommended.json', JSON.stringify(CUR));
  try { fs.rmSync(O + 'dir/pool', { recursive: true, force: true }); } catch (e) { }

  // ------------------------------------------------ the service has no key: no block
  await pidx('on=0&reset=1');
  await fresh('zh'); await openReco();
  ok('without a key there is no "播客索引" on the page', await J(`!document.querySelector('#rc-pool-podcastindex')`) && await J(`document.querySelectorAll('#recoPane .rc-group').length`) === 1);

  // ------------------------------------------------ with a key: the hottest 10
  await pidx('on=1&reset=1');
  await fresh('zh'); await openReco();
  const top = await names();
  ok('the block is there with the 10 hottest shows, the index\'s order', top.length === 10 && top[0] === 'Top Show 1' && top[9] === 'Top Show 10', top);
  ok('it says what it is and where the list comes from', await J(`document.querySelector('#rc-pool-podcastindex .rc-head h2').textContent`) === '播客索引' && await J(`(()=>{ const a=document.querySelector('#rc-pool-podcastindex .rc-hub a'); return a && a.href==='https://podcastindex.org/' && /Podcast Index/.test(a.textContent); })()`));
  ok('each show has the listen button and the preview, no "push for review"; the page asks for Chinese shows', await J(`document.querySelectorAll('#rc-pool-podcastindex [data-rplay]').length===10 && document.querySelectorAll('#rc-pool-podcastindex [data-rprev]').length===10 && !document.querySelector('#rc-pool-podcastindex [data-rpush]')`) && (await pidx('')).calls.some(u => /podcasts\/trending/.test(u) && /lang=zh/.test(u) && /max=10/.test(u)));
  ok('the key is in no address the page or the service uses', !(await pidx('')).calls.some(u => /fake-key|fake-secret/.test(u)));
  await c.shot(SH + '/pidx_reco.png');

  // ------------------------------------------------ "more": the categories and the hottest 30
  await J(`document.querySelector('[data-rmore="pool-podcastindex"]').click()`); await settle(1500);
  ok('"更多" shows 30 shows', (await names()).length === 30);
  const chips = await J(`[...document.querySelectorAll('#rc-pool-podcastindex .rc-cats button')].map(b=>b.textContent)`);
  ok('a row of categories from the index: all, News, Technology, Arts', JSON.stringify(chips) === JSON.stringify(['全部', 'News', 'Technology', 'Arts']), chips);
  await J(`document.querySelector('#rc-pool-podcastindex [data-rcat="pool-podcastindex|Technology"]').click()`); await settle(1500);
  const tech = await names();
  ok('a category shows the hottest of that category (asked from the index)', tech.length === 30 && tech[0] === 'Technology Show 1', tech.slice(0, 3));
  await J(`document.querySelector('#rc-pool-podcastindex [data-rcat="pool-podcastindex|"]').click()`); await settle(500);
  ok('"全部" is back to the hottest', (await names())[0] === 'Top Show 1');
  await J(`document.querySelector('[data-rmore="pool-podcastindex"]').click()`); await settle(500);
  ok('"收起" goes back to 10', (await names()).length === 10);

  // ------------------------------------------------ a search: the hottest 5 of the index
  await J(`const i=document.querySelector('#q'); i.value='jazz piano'; i.dispatchEvent(new Event('input',{bubbles:true}))`); await settle(1800);
  const found = await names();
  ok('a search shows the first 5 the index gives for the words', found.length === 5 && found[0] === 'jazz piano Result 1', found);
  ok('the groups that do not have the words are not shown', await J(`document.querySelectorAll('#recoPane .rc-group').length`) === 1);
  await J(`const i=document.querySelector('#q'); i.value=''; i.dispatchEvent(new Event('input',{bubbles:true}))`); await settle(600);
  ok('clearing the search brings the 10 back', (await names()).length === 10);

  // ------------------------------------------------ English asks for English shows
  await pidx('reset=1');
  await fresh('en'); await openReco();
  ok('English: the name of the block, the buttons, the request asks for English', await J(`document.querySelector('#rc-pool-podcastindex .rc-head h2').textContent`) === 'Podcast Index' && await J(`document.querySelector('#rc-pool-podcastindex [data-rmore]').textContent`) === 'More ›' && (await pidx('')).calls.some(u => /podcasts\/trending/.test(u) && /lang=en/.test(u)));

  // ------------------------------------------------ a phone
  await fresh('zh', 390, 844, true); await openReco();
  ok('phone: nothing sticks out', await J(`document.documentElement.scrollWidth<=window.innerWidth+1`) && await J(`!!document.querySelector('#rc-pool-podcastindex')`));
  await pidx('on=0&reset=1');
  await c.desktop(1280, 900, 1);
  console.log(`\n${pass} passed, ${fail} failed`);
  c.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
