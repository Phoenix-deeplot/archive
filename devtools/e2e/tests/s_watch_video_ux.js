// E2E: Watch single-row mobile-first video UX, category filters (AI/Doc/Anime/Science/Top-Saved), and 3 Reader bugfixes.
const fs = require('fs');
const { connect, sleep } = require('../cdp');
const { DIST, SHOTS } = require('../paths');

const APP_PORT = Number(process.env.E2E_APP_PORT || 8820);
const HOT_PORT = Number(process.env.E2E_HOT_PORT || 8840);
const CDP_PORT = Number(process.env.E2E_CDP_PORT || 9444);
const BASE = `http://127.0.0.1:${APP_PORT}/`;
const SVC = `http://127.0.0.1:${HOT_PORT}`;
const GAL = DIST + '/dir/gallery/';

let pass = 0, fail = 0;
const ok = (name, cond, extra) => {
  if (cond) { pass++; console.log('PASS', name); }
  else { fail++; console.error('FAIL', name, extra === undefined ? '' : JSON.stringify(extra).slice(0, 700)); }
};

const DIR_JSON = DIST + '/dir/directory.json';
const origDirRaw = fs.existsSync(DIR_JSON) ? fs.readFileSync(DIR_JSON, 'utf8') : null;

function seedWatchDirectory() {
  fs.mkdirSync(GAL, { recursive: true });
  fs.writeFileSync(GAL + 'index.json', JSON.stringify({
    v: 1, generated: '2026-12-08', tier: 'all', total: 2,
    styles: [{ id: 'landscape', zh: '风景', en: 'Landscapes', group: 'nature', syn: ['landscape'], n: 2 }],
    sources: [{ id: 'wallhaven', name: 'wallhaven', home: 'https://wallhaven.cc/', n: 2 }]
  }));
  const baseDir = origDirRaw ? JSON.parse(origDirRaw) : {};
  const shelves = [
    { id: 'hot-bilibili-tech', kind: 'feed', name: 'B 站科技数码榜', tags: ['热榜', '视频', 'AI'], topics: ['ai', 'tech'], platform: 'bilibili', n: 2, url: 'https://api.hot/btech' },
    { id: 'hot-bilibili-doc', kind: 'feed', name: 'B 站纪录片榜', tags: ['热榜', '视频', '纪录片'], topics: ['documentary', 'culture'], platform: 'bilibili', n: 2, url: 'https://api.hot/bdoc' },
    { id: 'hot-bilibili-anime', kind: 'feed', name: 'B 站动画榜', tags: ['热榜', '视频', '动画'], topics: ['anime', 'entertainment'], platform: 'bilibili', n: 2, url: 'https://api.hot/banime' },
    { id: 'hot-bilibili-know', kind: 'feed', name: 'B 站知识科普榜', tags: ['热榜', '视频', '科普'], topics: ['science', 'education'], platform: 'bilibili', n: 2, url: 'https://api.hot/bknow' },
    { id: 'yt-twominutepapers', kind: 'feed', name: 'Two Minute Papers', tags: ['视频', 'AI'], topics: ['ai', 'tech'], platform: 'youtube', n: 2, featured: true, url: 'https://www.youtube.com/@TwoMinutePapers' },
    { id: 'yt-dw-doc', kind: 'feed', name: 'DW Documentary', tags: ['视频', '纪录片'], topics: ['documentary', 'world'], platform: 'youtube', n: 2, url: 'https://www.youtube.com/@DWDocumentary' },
    { id: 'vimeo-staffpicks', kind: 'feed', name: 'Vimeo Staff Picks', tags: ['视频', '动画'], topics: ['anime', 'design'], platform: 'vimeo', n: 2, featured: true, url: 'https://vimeo.com/channels/staffpicks' },
    { id: 'yt-veritasium', kind: 'feed', name: 'Veritasium', tags: ['视频', '科普'], topics: ['science', 'education'], platform: 'youtube', n: 2, url: 'https://www.youtube.com/@veritasium' },
    { id: 'art-shelf', kind: 'feed', name: '独立长文周刊', tags: ['技术', '阅读'], topics: ['tech'], n: 2, url: 'https://example.org/feed.xml' }
  ];
  const today = '2026-12-08';
  const items = [
    { id: 'v-ai-1', type: 'video', shelf: 'yt-twominutepapers', title: 'New AI Video World Model', url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', summary: 'Frontier AI research digest.', date: today, lang: 'en', tags: ['AI', 'Research'], topics: ['ai', 'tech'] },
    { id: 'v-ai-2', type: 'video', shelf: 'hot-bilibili-tech', title: '开源端侧大模型评测', url: 'https://www.bilibili.com/video/BV1xx411c7mD', summary: 'AI 芯片与本地部署实测。', date: today, lang: 'zh', tags: ['AI', '科技'], topics: ['ai', 'tech'] },
    { id: 'v-doc-1', type: 'video', shelf: 'hot-bilibili-doc', title: '海洋深处的未知生物 纪录片', url: 'https://www.bilibili.com/video/BV1C8nH69Ekq', summary: '海底热泉与极端生命纪录片。', date: today, lang: 'zh', tags: ['纪录片'], topics: ['documentary', 'culture'] },
    { id: 'v-doc-2', type: 'video', shelf: 'yt-dw-doc', title: 'Inside Mega Cities Documentary', url: 'https://www.youtube.com/watch?v=aqz-KE-bpKQ', summary: 'DW Documentary special on urban engineering.', date: today, lang: 'en', tags: ['Documentary'], topics: ['documentary', 'world'] },
    { id: 'v-ani-1', type: 'video', shelf: 'hot-bilibili-anime', title: '精选独立二维动画短片合集', url: 'https://www.bilibili.com/video/BV1GJ411x7h7', summary: '年度口碑动画短片推荐。', date: today, lang: 'zh', tags: ['动画'], topics: ['anime', 'entertainment'] },
    { id: 'v-ani-2', type: 'video', shelf: 'vimeo-staffpicks', title: 'Vimeo Animation Staff Pick', url: 'https://vimeo.com/76979871', summary: 'Hand-crafted stop motion animated short film.', date: today, lang: 'en', tags: ['Animation'], topics: ['anime', 'design'] },
    { id: 'v-sci-1', type: 'video', shelf: 'hot-bilibili-know', title: '为什么时空会弯曲：科普演示', url: 'https://www.bilibili.com/video/BV1ys41147yZ', summary: '直观几何解释广义相对论。', date: today, lang: 'zh', tags: ['科普', '物理'], topics: ['science', 'education'] },
    { id: 'v-sci-2', type: 'video', shelf: 'yt-veritasium', title: 'How Lasers Work Science', url: 'https://www.youtube.com/watch?v=y3jjpb_3_kA', summary: 'Deep dive into stimulated emission.', date: today, lang: 'en', tags: ['Science'], topics: ['science', 'education'] },
    { id: 'a-long-1', type: 'article', shelf: 'art-shelf', title: '长文阅读排版与交互指南', url: BASE + 'demo-article-1', summary: '移动端阅读器避免重叠与误触。', date: today, lang: 'zh', tags: ['设计'], topics: ['tech'] },
    { id: 'a-long-2', type: 'article', shelf: 'art-shelf', title: '第二篇可翻页长文', url: BASE + 'demo-article-2', summary: '上一篇下一篇流式阅读示例。', date: today, lang: 'zh', tags: ['阅读'], topics: ['tech'] }
  ];
  fs.mkdirSync(DIST + '/dir', { recursive: true });
  fs.writeFileSync(DIR_JSON, JSON.stringify({
    ...baseDir,
    spec: 1, base: BASE + 'dir/', analytics_api: SVC + '/api/analytics',
    hot_api: SVC + '/api/hot', shelves, items, topics: []
  }));
}

(async () => {
  seedWatchDirectory();
  await fetch(SVC + '/__analytics?reset=1').catch(() => {});

  const c = await connect(CDP_PORT, { newShell: true });
  c.autoDialog(true);
  const errs = [];
  c.on(m => {
    if (m.method === 'Runtime.exceptionThrown') errs.push(JSON.stringify(m.params.exceptionDetails));
  });
  await c.send('Network.enable');
  await c.send('Network.setCacheDisabled', { cacheDisabled: true });

  const J = expr => c.js(`(()=>{ const {state,LS,render,openDirReader,addCollection}=window.__zt||{}; return eval(${JSON.stringify(expr)}); })()`);

  // -------------------- 1. Desktop Watch Single-Row UX & Filtering --------------------
  await c.desktop(1280, 900, 1);
  await c.clearSite(BASE);
  await c.goto(BASE + '?lang=zh', 1000);
  await J(`localStorage.setItem('archive.intro','1'); localStorage.setItem('archive.ver', JSON.stringify('2026-10-22')); localStorage.setItem('archive.dirIntroOff','1'); localStorage.setItem('archive.guideTipOff','1')`);
  await c.goto(BASE + 'watch/', 2400);

  const dWatch = await J(`(()=>{
    const seg=document.querySelector('#watchSeg');
    const tabs=document.querySelector('#watchTabs');
    const dirBar=document.querySelector('#dirBar');
    const cats=[...document.querySelectorAll('#watchTabs .cg-tab')];
    const rs=cats.map(b=>Math.round(b.getBoundingClientRect().height));
    const tops=[...new Set(cats.map(b=>Math.round(b.getBoundingClientRect().top)))];
    return {
      hidden: seg ? seg.hidden : true,
      tabsHidden: tabs ? tabs.hidden : true,
      hasDotSeg: !!(seg && seg.querySelector('.gl-seg.dot-seg.l2-quiet')),
      dirBarHidden: dirBar ? dirBar.hidden : true,
      cats: cats.map(b=>b.dataset.wcat),
      labels: cats.map(b=>b.textContent.trim()),
      minH: Math.min(...rs),
      rowCount: tops.length,
      hasGalleryLink: !!document.querySelector('#watchSeg a[data-dlanding="gallery"]'),
      cards: document.querySelectorAll('#dirReco .xcard, #grid .xcard').length
    };
  })()`);
  ok('desktop /watch/: original dot-seg switcher + single-row #watchTabs below (>=40px), #dirBar hidden',
    !dWatch.hidden && !dWatch.tabsHidden && dWatch.hasDotSeg && dWatch.dirBarHidden && dWatch.cats.join(',') === ',tech,ai,doc,anime,science,life,film,other,saved' && dWatch.minH >= 40 && dWatch.rowCount === 1 && dWatch.hasGalleryLink && dWatch.cards >= 8,
    dWatch);

  await J(`document.querySelector('#watchTabs .cg-tab[data-wcat="ai"]').click()`); await sleep(400);
  const aiIds = await J(`[...document.querySelectorAll('#grid .xcard')].map(e=>e.dataset.did)`);
  ok('AI 与科技 tab filters to AI/Tech videos', aiIds.includes('v-ai-1') && aiIds.includes('v-ai-2') && !aiIds.includes('v-doc-1'), aiIds);

  await J(`document.querySelector('#watchTabs .cg-tab[data-wcat="doc"]').click()`); await sleep(400);
  const docIds = await J(`[...document.querySelectorAll('#grid .xcard')].map(e=>e.dataset.did)`);
  ok('纪录片 tab filters to Documentary videos', docIds.includes('v-doc-1') && docIds.includes('v-doc-2') && !docIds.includes('v-ai-1'), docIds);

  await J(`document.querySelector('#watchTabs .cg-tab[data-wcat="anime"]').click()`); await sleep(400);
  const aniIds = await J(`[...document.querySelectorAll('#grid .xcard')].map(e=>e.dataset.did)`);
  ok('动画 tab filters to Animation & Vimeo Staff Picks', aniIds.includes('v-ani-1') && aniIds.includes('v-ani-2') && !aniIds.includes('v-doc-1'), aniIds);

  await J(`document.querySelector('#watchTabs .cg-tab[data-wcat="science"]').click()`); await sleep(400);
  const sciIds = await J(`[...document.querySelectorAll('#grid .xcard')].map(e=>e.dataset.did)`);
  ok('科普人文 tab filters to Science videos', sciIds.includes('v-sci-1') && sciIds.includes('v-sci-2'), sciIds);

  await J(`state.heat = { items: { 'v-doc-1': { h: 25, l: 12 }, 'v-ani-2': { h: 5, l: 1 } }, shelves: {} }; document.querySelector('#watchTabs .cg-tab[data-wcat="saved"]').click()`); await sleep(400);
  const savedIds = await J(`[...document.querySelectorAll('#grid .xcard')].map(e=>e.dataset.did)`);
  ok('高收藏 tab surfaces highest-saved/liked item first', savedIds[0] === 'v-doc-1', savedIds);

  await J(`document.querySelector('#watchTabs .cg-tab[data-wcat=""]').click()`); await sleep(500);
  await c.shot(SHOTS + '/watch_desktop.png');

  // -------------------- 2. Mobile Watch Horizontal Strip --------------------
  await c.mobile(390, 844, 2);
  await c.goto(BASE + 'watch/', 2200);
  const mWatch = await J(`(()=>{
    const tabs=document.querySelector('#watchTabs');
    const cats=[...document.querySelectorAll('#watchTabs .cg-tab')];
    const tr=tabs.getBoundingClientRect();
    const rs=cats.map(b=>Math.round(b.getBoundingClientRect().height));
    return {
      vw: innerWidth,
      pageOverflow: document.documentElement.scrollWidth - innerWidth,
      tabsHeight: Math.round(tr.height),
      scrollable: tabs.scrollWidth > tabs.clientWidth,
      minH: Math.min(...rs),
      dirBarHidden: document.querySelector('#dirBar').hidden
    };
  })()`);
  ok('mobile 390px /watch/: zero horizontal page overflow, #watchTabs single-row swipeable >=40px',
    mWatch.pageOverflow <= 1 && mWatch.tabsHeight <= 56 && mWatch.scrollable && mWatch.minH >= 40 && mWatch.dirBarHidden,
    mWatch);
  await c.shot(SHOTS + '/watch_mobile.png');

  // -------------------- 3. Reader Bug #1, #2, #3 Verification --------------------
  // Inject two readable local articles so #frame works same-origin on both desktop and mobile
  const readerReady = await J(`(()=>{
    const cid = addCollection('阅读测试');
    state.items.unshift(
      { id: 'local:r1', path: '', category: 'notes', filename: 'r1.md', hash: '', title: '移动端阅读器测试第一篇', summary: '验证防误触专注与无重叠底部工具栏。', keywords: ['测试'], lang: 'zh', minutes: 3, date: '2026-12-08', added: 900, featured: false, hidden: false, cover: '', collection: cid, type: 'md', data: '# 第一篇标题\\n\\n' + Array.from({length: 25}, (_, i) => '第 ' + (i + 1) + ' 段长文阅读内容测试，确保在移动端可顺畅滚动并且单点文字不会误触发专注模式。').join('\\n\\n') },
      { id: 'local:r2', path: '', category: 'notes', filename: 'r2.md', hash: '', title: '移动端阅读器测试第二篇', summary: '第二篇文章用于显示上一篇/下一篇导航栏。', keywords: ['测试'], lang: 'zh', minutes: 2, date: '2026-12-07', added: 800, featured: false, hidden: false, cover: '', collection: cid, type: 'md', data: '# 第二篇标题\\n\\n第二篇正文。' }
    );
    state.space = 'mine'; state.cat = 'notes'; render();
    return true;
  })()`);
  await sleep(600);
  await J(`document.querySelector('.card[data-id="local:r1"]').click()`);
  await sleep(1000);

  // Also test on a directory card-style reader entry (so #rVote is active alongside #rBook + #readerMobileNav!)
  ok('Bug 3: #readerShare button has been removed from #readerBar',
    await J(`!document.querySelector('#readerShare') && !document.querySelector('#reader').hidden`));

  // Simulate center tap inside #frame document (coarse/mobile) -> Bug 1 check!
  await J(`(()=>{ const fd = document.querySelector('#frame').contentDocument, w = fd.defaultView; fd.body.dispatchEvent(new MouseEvent('click', { clientX: Math.round(w.innerWidth * 0.5), clientY: 260, bubbles: true })); })()`);
  await sleep(300);
  ok('Bug 1: single tap inside reading content does NOT trigger Focus Mode',
    await J(`!document.body.classList.contains('reader-focus')`));

  await J(`(()=>{
    state.heat = { items: { 'a-long-1': { h: 18, l: 9, d: 1 } }, shelves: {} };
    state.space = 'dir'; state.dLanding = 'articles';
    window.__zt.render();
    state.visible = ['tmp:a-long-1', 'tmp:a-long-2'];
    window.__zt.openDirReader('a-long-1');
  })()`);
  await sleep(1000);

  // Ensure #frame holds multi-paragraph same-origin content & rkind==='doc' with #rVote active alongside #rBook + #readerMobileNav
  await J(`(()=>{
    state.visible = ['tmp:a-long-1', 'tmp:a-long-2'];
    state.flowId = 'tmp:a-long-1';
    state.readingId = 'tmp:a-long-1';
    state.rkind = 'doc';
    const fr = document.querySelector('#frame');
    fr.hidden = false;
    document.querySelector('#rCardStage').hidden = true;
    fr.srcdoc = '<!doctype html><html><body style="font:17px/1.8 sans-serif;padding:16px">' + Array.from({length: 30}, (_, i) => '<p>阅读器第 ' + (i + 1) + ' 段正文：单点阅读内容不应进入专注模式；移动端工具栏默认收起，避免遮挡。</p>').join('') + '</body></html>';
    window.__zt.render();
  })()`);
  await sleep(700);

  const mRest = await J(`(()=>{
    const nav = document.querySelector('#readerMobileNav').getBoundingClientRect();
    const rb = document.querySelector('#rBook'), rv = document.querySelector('#rVote'), rf = document.querySelector('#readerFocus');
    return {
      navHidden: document.querySelector('#readerMobileNav').hidden,
      navH: Math.round(nav.height),
      navRight: Math.round(nav.right),
      vw: innerWidth,
      focusBtnInTopBar: !!(rf && rf.offsetParent !== null && rf.closest('.rb-right')),
      rBookVisAtRest: getComputedStyle(rb).visibility !== 'hidden' && getComputedStyle(rb).opacity !== '0',
      rVoteVisAtRest: getComputedStyle(rv).display !== 'none' && getComputedStyle(rv).visibility !== 'hidden'
    };
  })()`);
  ok('Focus button replaces Share in top bar (visible on 390px) & A+/A- + Vote stay hidden when untouched',
    !mRest.navHidden && mRest.navRight <= mRest.vw && mRest.focusBtnInTopBar && !mRest.rBookVisAtRest && !mRest.rVoteVisAtRest,
    mRest);
  await c.shot(SHOTS + '/reader_mobile_clean.png');

  // Touching screen BEFORE scrolling past 50%: A+/A- reveals, while Vote stays hidden!
  await J(`(()=>{ const d = document.querySelector('#frame').contentDocument; d.dispatchEvent(new TouchEvent('touchstart', {bubbles:true})); })()`);
  await sleep(180);
  const mTouchTop = await J(`(()=>{
    const rb = document.querySelector('#rBook'), rv = document.querySelector('#rVote');
    return {
      touchOn: document.querySelector('#reader').classList.contains('r-touch-on'),
      halfOn: document.querySelector('#reader').classList.contains('r-half-on'),
      rbVisible: getComputedStyle(rb).visibility !== 'hidden' && rb.getBoundingClientRect().height > 0,
      rvHiddenBeforeHalf: getComputedStyle(rv).display === 'none'
    };
  })()`);
  ok('Touching screen reveals A+/A- only; Like/Dislike stays hidden before scrolling >50%',
    mTouchTop.touchOn && !mTouchTop.halfOn && mTouchTop.rbVisible && mTouchTop.rvHiddenBeforeHalf,
    mTouchTop);

  // Scroll past 50% of article + touch screen -> BOTH A+/A- and Like/Dislike appear with zero overlap!
  await J(`(()=>{ const fw = document.querySelector('#frame').contentWindow, d = fw.document; fw.scrollTo(0, Math.round((d.documentElement.scrollHeight - fw.innerHeight) * 0.65)); d.dispatchEvent(new TouchEvent('touchstart', {bubbles:true})); })()`);
  await sleep(250);
  const mTouchHalf = await J(`(()=>{
    const r = document.querySelector('#reader');
    const rb = document.querySelector('#rBook').getBoundingClientRect();
    const rv = document.querySelector('#rVote').getBoundingClientRect();
    const nav = document.querySelector('#readerMobileNav').getBoundingClientRect();
    const overlap = (a, b) => !(a.right <= b.left + 1 || a.left >= b.right - 1 || a.bottom <= b.top + 1 || a.top >= b.bottom - 1);
    return {
      touchOn: r.classList.contains('r-touch-on'),
      halfOn: r.classList.contains('r-half-on'),
      rbShown: rb.width > 0 && rb.height > 0 && rb.bottom <= innerHeight,
      rvShown: rv.width > 0 && rv.height > 0 && rv.bottom <= innerHeight,
      rbVoteOverlap: overlap(rb, rv),
      toolsNavOverlap: overlap(rb, nav) || overlap(rv, nav)
    };
  })()`);
  ok('Scrolling past 50% + touching screen reveals A+/A- and Like/Dislike without overlap',
    mTouchHalf.touchOn && mTouchHalf.halfOn && mTouchHalf.rbShown && mTouchHalf.rvShown && !mTouchHalf.rbVoteOverlap && !mTouchHalf.toolsNavOverlap,
    mTouchHalf);
  await c.shot(SHOTS + '/reader_mobile_tools.png');

  // Releasing screen touch & idle (>2.4s): A+/A- and Like/Dislike hide again ("手不触摸屏幕就隐藏")!
  await J(`(()=>{ const d = document.querySelector('#frame').contentDocument; d.dispatchEvent(new TouchEvent('touchend', {bubbles:true})); })()`);
  await sleep(2500);
  const mIdle = await J(`(()=>{
    const r = document.querySelector('#reader'), rb = document.querySelector('#rBook'), rv = document.querySelector('#rVote');
    return {
      touchOn: r.classList.contains('r-touch-on'),
      rbHidden: getComputedStyle(rb).visibility === 'hidden' || getComputedStyle(rb).opacity === '0',
      rvHidden: getComputedStyle(rv).visibility === 'hidden' || getComputedStyle(rv).opacity === '0'
    };
  })()`);
  ok('When hand leaves screen (idle), A+/A- and Like/Dislike hide automatically',
    !mIdle.touchOn && mIdle.rbHidden && mIdle.rvHidden,
    mIdle);

  // Re-test Bug 1 inside active #frame
  await J(`(()=>{ const fd = document.querySelector('#frame').contentDocument, w = fd.defaultView; fd.body.dispatchEvent(new MouseEvent('click', { clientX: Math.round(w.innerWidth * 0.5), clientY: 260, bubbles: true })); })()`);
  await sleep(250);
  ok('Bug 1 (mobile doc): single tap in reading text does not enter Focus Mode',
    await J(`!document.body.classList.contains('reader-focus')`));

  // Clicking top bar #readerFocus activates fullscreen Focus Mode cleanly without music/music-pill clutter
  await J(`document.querySelector('#readerFocus').click()`);
  await sleep(300);
  const rfState = await J(`(() => ({
    on: document.body.classList.contains('reader-focus'),
    paused: typeof plAudio === 'undefined' ? true : plAudio.paused,
    barHidden: getComputedStyle(document.querySelector('.reader-bar')).display === 'none',
    audioBtnsHidden: getComputedStyle(document.querySelector('#rfToggle')).display === 'none' && getComputedStyle(document.querySelector('#rfPill [data-rf="art"]')).display === 'none',
    exitShown: document.querySelector('#rfPill [data-rf="exit"]').offsetParent !== null
  }))()`);
  await J(`document.querySelector('#rfPill [data-rf="exit"]').click()`);
  await sleep(300);
  const rfOff = await J(`!document.body.classList.contains('reader-focus')`);
  ok('Top-bar Focus Mode enters clean fullscreen without music/audio controls and exits cleanly',
    rfState.on && rfState.paused && rfState.barHidden && rfState.audioBtnsHidden && rfState.exitShown && rfOff,
    { rfState, rfOff });

  // Scroll down inside #frame -> #readerMobileNav auto-hides, #readerWakeBtn shows, tap #readerWakeBtn restores!
  await J(`(()=>{ const fw = document.querySelector('#frame').contentWindow; fw.scrollTo(0, 0); })()`);
  await sleep(100);
  await J(`(()=>{ const fw = document.querySelector('#frame').contentWindow; fw.scrollTo(0, 80); })()`);
  await sleep(100);
  await J(`(()=>{ const fw = document.querySelector('#frame').contentWindow; fw.scrollTo(0, 320); })()`);
  await sleep(350);
  const scrolledDown = await J(`({ navHide: document.body.classList.contains('m-nav-hide'), wakeShown: !document.querySelector('#readerWakeBtn').hidden })`);
  ok('Bug 2 (gesture): scrolling down hides mobile bottom bar and shows compact wake pill',
    scrolledDown.navHide && scrolledDown.wakeShown,
    scrolledDown);
  await J(`document.querySelector('#readerWakeBtn').click()`);
  await sleep(250);
  ok('Bug 2 (wake): tapping wake pill restores #readerMobileNav immediately',
    await J(`!document.body.classList.contains('m-nav-hide') && document.querySelector('#readerWakeBtn').hidden`));

  const cleanErrs = errs.filter(e => !/adsbygoogle|googlesyndication/.test(e));
  ok('No runtime JS exceptions', cleanErrs.length === 0, cleanErrs);

  console.log(`\n${pass} passed, ${fail} failed`);
  if (origDirRaw !== null) fs.writeFileSync(DIR_JSON, origDirRaw);
  process.exit(fail ? 1 : 0);
})().catch(e => {
  if (origDirRaw !== null) fs.writeFileSync(DIR_JSON, origDirRaw);
  console.error('CRASH', e);
  process.exit(2);
});
