// e2e: the public space has no page title (用户 11-24: "右侧页面取消标题", every page of the public space): the <h1> of the page stays in the page for a reader of the screen and for search engines, but it is not seen,
// and it takes no room: what is under the strip comes up. My own shelf keeps its title. (demo app :8820, fake services :8840, headless Edge; the page in the new shell, a desktop of 1280 px, a tablet of 820 px)
const { connect, sleep } = require('../cdp');
const BASE = 'http://127.0.0.1:8820/';
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('PASS', name); } else { fail++; console.log('FAIL', name, extra === undefined ? '' : JSON.stringify(extra).slice(0, 700)); } };

(async () => {
  const c = await connect(9444, { newShell: true });
  const settle = await require('../settle')(c);
  c.autoDialog(true, []);
  const errs = [];
  c.on(m => { if (m.method === 'Runtime.exceptionThrown') errs.push(JSON.stringify(m.params.exceptionDetails.exception && m.params.exceptionDetails.exception.description || m.params.exceptionDetails.text).slice(0, 300)); });
  await c.send('Network.enable'); await c.send('Network.setCacheDisabled', { cacheDisabled: true });
  const J = expr => c.js(`(()=>{ const {state,LS,render}=window.__zt||{}; return eval(${JSON.stringify(expr)}); })()`);
  const fresh = async (lang = 'zh') => {
    await c.goto('about:blank', 200); await c.clearSite('http://127.0.0.1:8820'); await c.goto(BASE + '?lang=' + lang + '&shell=2', 0); await settle(1500);
    await J(`localStorage.setItem('archive.intro','1'); localStorage.setItem('archive.ver','"2026-10-22"'); localStorage.setItem('archive.dirIntroOff','1'); localStorage.setItem('archive.guideTipOff','1')`);
    await c.goto(BASE, 0); await settle(2800);
    await J(`document.querySelector('[data-space="dir"]').click()`); await settle(1500);
  };
  const go = async name => { await J(`[...document.querySelectorAll('#cats .cat-btn')].find(b=>b.textContent.trim().replace(/\\d+$/,'')===${JSON.stringify(name)}).click()`); await settle(1500); await J(`window.scrollTo(0,0)`); await sleep(200); };
  // the title as the page has it: its text, how big it is, where it is, the height of the head, the gap between the strip and the first thing that has height
  const look = () => J(`(()=>{
    const h = document.querySelector('#viewTitle'), r = h.getBoundingClientRect(), cs = getComputedStyle(h);
    const vis = e => !!e && e.offsetParent !== null && e.getBoundingClientRect().height > 0;
    const top = document.querySelector('header.top').getBoundingClientRect();
    const main = document.querySelector('.main');
    const head = document.querySelector('.view-head');
    const first = [...main.children].filter(vis).filter(e => !e.matches('header.top') && e !== head && !head.contains(e)).find(e => e.getBoundingClientRect().height > 8);
    const seen = [...head.querySelectorAll('h1,h2,h3')].filter(e => { const b = e.getBoundingClientRect(); return b.width > 2 && b.height > 2 && getComputedStyle(e).visibility !== 'hidden'; }).map(e => e.textContent.trim());
    return {text: h.textContent.trim(), w: Math.round(r.width), h: Math.round(r.height), pos: cs.position, headH: Math.round(head.getBoundingClientRect().height), headShown: vis(head), seen,
            gap: first ? Math.round(first.getBoundingClientRect().top - top.bottom) : -1, sub: document.querySelector('#viewSub').textContent.trim()};
  })()`);

  for (const [w, label] of [[1280, 'desktop'], [820, 'tablet']]) {
    await c.desktop(w, 900, 1);
    await fresh();
    const names = await J(`[...document.querySelectorAll('#cats .cat-btn')].map(b=>b.textContent.trim().replace(/\\d+$/,'')).filter(Boolean)`);
    ok(label + ': the public space has its sections', names.length >= 5, names);
    for (const name of names) {
      await go(name);
      const r = await look();
      ok(label + ' · ' + name + ': the <h1> is in the page (' + JSON.stringify(r.text) + ') but is not seen: no size, nothing shows', !!r.text && r.pos === 'absolute' && r.w <= 1 && r.h <= 1 && r.seen.length === 0, r);
      const words = await J(`document.querySelector('.main').innerText`);
      ok(label + ' · ' + name + ': no line that explains the page (how many songs, where they come from, what is kept where)', !/来源[:：]|\d+\s*首\s*来源|只记在这个浏览器|不离开你的设备|Source[s]?:/i.test(words), words.slice(0, 300));
      ok(label + ' · ' + name + ': it takes no room: the head is small when it has nothing else, and the page comes up under the strip', (r.sub ? true : (!r.headShown || r.headH <= 56)) && r.gap >= 0 && r.gap <= 110, r);
    }
  }

  // my own shelf keeps its title
  await c.desktop(1280, 900, 1);
  await fresh();
  await J(`document.querySelector('[data-space="mine"]').click()`); await settle(1500);
  const mine = await look();
  ok('my shelf keeps its title: it is seen, with a size', !!mine.text && mine.pos !== 'absolute' && mine.h > 10 && mine.seen.length >= 1, mine);

  ok('no errors in the page', errs.length === 0, errs);
  console.log(`${pass} passed, ${fail} failed`);
  c.close();
})().catch(e => { console.log('CRASH', e && e.stack || e); process.exit(1); });
