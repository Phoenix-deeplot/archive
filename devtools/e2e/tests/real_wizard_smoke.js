// REAL network: the wizard of "添加 → 订阅" against the real table (shelf-directory's docs/recipes/recipes.json) and the real RSSHub of the site, read by the demo's service (it needs the rig started
// with SHELF_DIRECTORY=<the folder of the directory>, E2E_REAL_RECIPES=1 and E2E_RSSHUB_BASE=https://adminbook.zhitree.cn/rsshub). Not part of run_all (it needs the internet and our RSSHub to be up;
// the domestic sites are sometimes slow there: a failure of one of them says so and is not a failure of the page).
// (demo app :8820, fake services :8840, headless Edge :9444; screenshots in ../shots/)
const path = require('path');
const { connect, sleep } = require('../cdp');
const BASE = 'http://127.0.0.1:8820/';
const SHOTS = path.join(__dirname, '..', 'shots');
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('PASS', name); } else { fail++; console.log('FAIL', name, extra === undefined ? '' : JSON.stringify(extra).slice(0, 500)); } };

(async () => {
  const c = await connect(9444, { newShell: true });
  c.autoDialog(true);
  const J = expr => c.js(`(()=>{ const {state,wz}=window.__zt||{}; return eval(${JSON.stringify(expr)}); })()`);
  const wait = async (cond, ms = 25000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await J(cond)) return true; await sleep(300); } return false; };
  await c.desktop(1280, 900, 1);
  await c.goto('about:blank', 200); await c.clearSite('http://127.0.0.1:8820'); await c.goto(BASE + '?lang=zh&shell=2', 0); await sleep(1500);
  await J(`localStorage.setItem('archive.intro','1'); localStorage.setItem('archive.ver', JSON.stringify('2026-10-22')); localStorage.setItem('archive.dirIntroOff','1'); localStorage.setItem('archive.guideTipOff','1')`);
  await c.goto(BASE + '?lang=zh&shell=2', 0); await sleep(2500);
  const lookup = async () => { await wait(`document.querySelector('#fsFind').textContent!=='正在查找…' && (!document.querySelector('#fsResult').hidden || !document.querySelector('#fsMsg').hidden)`, 30000); await sleep(200); };
  const click = sel => J(`document.querySelector(${JSON.stringify(sel)}).click()`);
  const typeIn = (sel, v) => J(`(()=>{ const e=document.querySelector(${JSON.stringify(sel)}); e.value=${JSON.stringify(v)}; e.dispatchEvent(new Event('input')); })()`);

  await J(`document.querySelector('#addBtn').click(); document.querySelector('[data-atab="sub"]').click()`);
  ok('the real table is read: the platforms are shown', await wait(`document.querySelectorAll('#wzBox [data-wz-site]').length>=15`), await J(`document.querySelector('#wzBox').outerHTML.slice(0,200)`));
  const names = await J(`[...document.querySelectorAll('#wzBox [data-wz-site]')].map(b=>b.textContent.trim())`);
  console.log('  platforms:', names.join(' '));
  await c.shot(path.join(SHOTS, 'wizard-real-1-platforms.png'));

  await click('[data-wz-site="github"]');
  await c.shot(path.join(SHOTS, 'wizard-real-2-github.png'));
  await click('[data-wz-go="issues"]'); await typeIn('#wzBox [data-wz-p="repo"]', 'https://github.com/DIYgod/RSSHub'); await click('[data-wz-run="issues"]'); await lookup();
  const card = await J(`document.querySelector('#fsResult').innerText.replace(/\\s+/g,' ').slice(0,200)`);
  console.log('  card:', card);
  ok('GitHub issues of a pasted repository link: the real card with real items', await J(`!document.querySelector('#fsResult').hidden && document.querySelectorAll('#fsResult li').length>=3 && /DIYgod\\/RSSHub/.test(document.querySelector('#fsResult h3').textContent)`), await J(`document.querySelector('#fsMsg').textContent`));
  await c.shot(path.join(SHOTS, 'wizard-real-3-card.png'));
  await click('#fsGo');
  ok('subscribed, and the first reading brings items', await wait(`state.cols.some(c=>c.feed && /github\\/issue\\/DIYgod\\/RSSHub/.test(c.feed.url)) && state.items.filter(x=>/github\\/issue\\/DIYgod\\/RSSHub/.test(String(x.feed))).length>=3`), await J(`state.cols.map(c=>c.feed&&c.feed.url)`));

  await J(`document.querySelectorAll('dialog[open]').forEach(d=>d.close()); document.querySelector('#addBtn').click(); document.querySelector('[data-atab="sub"]').click()`);
  await wait(`document.querySelectorAll('#wzBox [data-wz-site]').length>=15`);
  await click('[data-wz-site="v2ex"]'); await click('[data-wz-go="tab"]');
  await J(`document.querySelector('#wzBox [data-wz-p="tabid"]').value='tech'`); await click('[data-wz-run="tab"]'); await lookup();
  ok('V2EX tab "技术" (a pick): real items', await J(`!document.querySelector('#fsResult').hidden && document.querySelectorAll('#fsResult li').length>=3`), await J(`document.querySelector('#fsMsg').textContent`));

  await J(`document.querySelector('#fsResult [data-wz-results]').click()`);
  await click('[data-wz-back]'); await click('[data-wz-site="weibo"]'); await click('[data-wz-go="hot-search"]'); await lookup();
  ok('微博 热搜榜 (a hot list the directory already has)', await J(`!document.querySelector('#fsResult').hidden && document.querySelectorAll('#fsResult li').length>=3`), await J(`document.querySelector('#fsMsg').textContent`));

  await typeIn('#fsUrl', ''); await J(`document.querySelector('#fsResult [data-wz-results]') && document.querySelector('#fsResult [data-wz-results]').click()`);
  await click('[data-wz-back]'); await click('[data-wz-site="sspai"]'); await click('[data-wz-go="index"]'); await lookup();
  const sspai = await J(`!document.querySelector('#fsResult').hidden`);
  console.log(sspai ? '  sspai index: read' : '  sspai index: NOT read now (' + await J(`document.querySelector('#fsMsg').textContent`) + ') - the domestic sites are sometimes slow from the RSSHub; not a fault of the page');

  // a link pasted instead of a platform picked: the options of the link (the demo's service asks the real RSSHub for its rules; needs the rig started with SHELF_DIRECTORY at a folder that has linkoptions.py)
  await J(`document.querySelectorAll('dialog[open]').forEach(d=>d.close()); document.querySelector('#addBtn').click(); document.querySelector('[data-atab="sub"]').click()`);
  await typeIn('#fsUrl', 'https://space.bilibili.com/2267573'); await click('#fsFind'); await lookup();
  const bili = await J(`[...document.querySelectorAll('#fsResult .wz-opt')].map(r=>r.querySelector('.st-name').textContent+(r.querySelector('.st-sub')?' ['+r.querySelector('.st-sub').textContent+']':''))`);
  console.log('  bilibili options:', bili.join(' | '));
  ok('a Bilibili creator link: a list of what can be followed, some of it marked', bili.length >= 6 && bili.some(x => /需要登录|暂不支持|可能/.test(x)), bili);
  await c.shot(path.join(SHOTS, 'wizard-real-4-options.png'));
  await typeIn('#fsUrl', 'https://github.com/DIYgod'); await click('#fsFind'); await lookup();
  const gh = await J(`[...document.querySelectorAll('#fsResult .wz-opt')].map(r=>r.querySelector('.st-name').textContent)`);
  console.log('  github options:', gh.join(' | '));
  ok('a GitHub user link: a list', gh.length >= 5, gh);
  await click('#fsResult [data-opt-go="0"]'); await lookup();
  ok('choosing the first reads it (the usual card)', await J(`!document.querySelector('#fsResult').hidden && document.querySelectorAll('#fsResult li').length>=3 && !!document.querySelector('#fsResult [data-opt-back]')`), await J(`document.querySelector('#fsMsg').textContent`));
  await typeIn('#fsUrl', 'https://www.ruanyifeng.com/blog/'); await click('#fsFind'); await lookup();
  const blogMsg = await J(`document.querySelector('#fsMsg').textContent`);
  if (/连不上|timed out/.test(blogMsg)) console.log('  blog with one declared feed: its feed (a feedburner address) is not reachable from this network now (' + blogMsg + '); the list is not shown either: ' + (await J(`!document.querySelector('#fsResult [data-opt-go]')`)));
  else ok('a blog with one declared feed: no list, the usual card (as before)', await J(`!document.querySelector('#fsResult').hidden && !document.querySelector('#fsResult [data-opt-go]') && document.querySelectorAll('#fsResult li').length>=3`), blogMsg);

  console.log(`\n${pass} passed, ${fail} failed`);
  c.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('FAIL (crash)', e && e.stack || e); process.exit(2); });
