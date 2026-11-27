// e2e: the window that asks for a public listing. A reader does not pick sections: the service says what the thing is (the type, the category, the language) and where it will show once it is approved
// ("通过后会出现在 …": picked articles, what to watch, the picked reading, podcasts, a subscription), the type can be changed and the line follows, and a song is not taken yet (the line says what to send
// and the button stays off). The service's answer is made up here (the page is given a check result in the shape the service gives it).
const { connect, sleep } = require('../cdp');
const BASE = 'http://127.0.0.1:8820/';
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('PASS', name); } else { fail++; console.log('FAIL', name, extra === undefined ? '' : JSON.stringify(extra).slice(0, 800)); } };

const FEED = { what: 'url', kind: 'feed', kind_zh: '订阅源', kind_en: 'Feed', name: '故事FM', source: 'https://feeds.storyfm.cn/storyfm.xml', found: 20, lang: 'zh', tags: ['故事'], latest: [], warnings: [],
  content_type: 'podcast', category: 'audio', language: 'zh', topics: ['故事'], placements: ['selected', 'latest'], section: 'podcasts' };
const RECORD = { what: 'record', title: '精益生产', author: '小明', tags: ['书'], summary: '这是一本讲精益生产的书，从需求预测讲到库存策略', url: '', lang: 'zh', content_type: 'book', category: 'books', language: 'zh', topics: ['书'], placements: ['featured', 'selected'], section: 'books', pages: 0, toc: 0, warnings: [] };

(async () => {
  const c = await connect(9444);
  c.autoDialog(true);
  const J = expr => c.js(`(()=>{ const {state,openSubmit,submitSectionOf,applyMetaPayload}=window.__zt||{}; return eval(${JSON.stringify(expr)}); })()`);
  const fresh = async (lang = 'zh') => {
    await c.goto('about:blank', 200); await c.clearSite('http://127.0.0.1:8820'); await c.goto(BASE, 1500);
    await J(`localStorage.setItem('archive.lang', JSON.stringify('${lang}')); localStorage.setItem('archive.intro','1'); localStorage.setItem('archive.dirIntroOff','1'); localStorage.setItem('archive.guideTipOff','1')`);
    await c.goto(BASE, 2200);
    await J(`window.__of=window.fetch; window.fetch=function(u,o){ try{ const b=o&&o.body?JSON.parse(o.body):null; if(b&&b.kind==='check') return Promise.resolve(new Response(JSON.stringify({ok:true,status:'checked',result:window.__check}),{status:200,headers:{'Content-Type':'application/json'}})); }catch(e){} return window.__of.apply(window,arguments); }; 1`);
  };
  const check = async (tab, result, fill) => {                                                           // the window is opened, filled in and checked (the answer is the made-up one)
    await J(`window.__check=${JSON.stringify(result)}; openSubmit({tab:'${tab}'})`); await sleep(300);
    await J(fill); await sleep(200);
    await J(`document.querySelector('#submitGo').click()`); await sleep(900);
  };
  const line = () => J(`(document.querySelector('#chkSection')||{}).innerText||''`);
  const setType = async v => { await J(`(()=>{ const s=document.querySelector('#applyType'); s.value=${JSON.stringify(v)}; s.dispatchEvent(new Event('change',{bubbles:true})); })()`); await sleep(200); };
  const tick = async () => { await J(`(()=>{ const r=document.querySelector('#submitRights'); r.checked=true; r.dispatchEvent(new Event('change',{bubbles:true})); })()`); await sleep(200); };
  const close = () => J(`document.querySelector('#submitDlg').close()`);
  await c.desktop(900, 900, 1);

  // ------------------------------------------------ an address of a podcast
  await fresh();
  ok('(the test has its hooks)', await J(`typeof submitSectionOf==='function' && typeof applyMetaPayload==='function'`));
  await check('url', FEED, `(()=>{ const u=document.querySelector('#submitUrl'); u.value='https://feeds.storyfm.cn/storyfm.xml'; u.dispatchEvent(new Event('input',{bubbles:true})); })()`);
  ok('the check says where it will show: 听什么 · 播客', (await line()) === '通过后会出现在 听什么 · 播客', await line());
  ok('...and there are no sections to tick (the service gives them by the type)', await J(`!document.querySelector('#submitCheck [data-placement]') && !document.querySelector('#submitCheck .apply-placement-list')`));
  const pay = await J(`applyMetaPayload()`);
  ok('what is sent: the type, the category, the language and the tags, no sections', pay.content_type === 'podcast' && pay.category === 'audio' && pay.language === 'zh' && !('placements' in pay), pay);
  await setType('video');
  ok('another type: the line follows (an address that is a feed is a program)', (await line()) === '通过后会出现在 发现订阅（里面的文章、视频、音频各进各的版块）', await line());
  await tick();
  ok('...and it can be sent', await J(`!document.querySelector('#submitGo').disabled`));
  await setType('music');
  ok('music: the line says it is not taken yet and what to send, in the colour of a refusal, with no "will show in"', /暂时不收/.test(await line()) && !/通过后会出现在/.test(await line()) && await J(`!!document.querySelector('#chkSection .bad')`), await line());
  ok('...and the button stays off', await J(`document.querySelector('#submitGo').disabled`));
  await setType('audio');
  ok('an audio feed shows with the podcasts, and can be sent again', (await line()) === '通过后会出现在 听什么 · 播客' && await J(`!document.querySelector('#submitGo').disabled`), await line());
  await close();

  // ------------------------------------------------ a book card
  await fresh();
  await check('card', RECORD, `(()=>{ const set=(s,v)=>{ const e=document.querySelector(s); e.value=v; e.dispatchEvent(new Event('input',{bubbles:true})); }; set('#cardTitle','精益生产'); set('#cardAuthor','小明'); set('#cardSummary','这是一本讲精益生产的书，从需求预测讲到库存策略'); })()`);
  ok('a book card shows in the picked reading, among the books', (await line()) === '通过后会出现在 精选读物 · 书籍', await line());
  await close();

  // ------------------------------------------------ the rule, one by one (it is the service's too)
  const S = (what, kind, type) => J(`submitSectionOf({what:${JSON.stringify(what)}, kind:${JSON.stringify(kind)}}, ${JSON.stringify(type)})`);
  const table = [['post', '', 'article', 'articles'], ['record', '', 'book', 'books'], ['url', 'link', 'video', 'watch'], ['url', 'link', 'book', 'books'], ['url', 'link', 'article', 'articles'], ['url', 'link', 'news', 'articles'],
    ['url', 'link', 'other', 'articles'], ['url', 'feed', 'article', 'subscriptions'], ['url', 'feed', 'video', 'subscriptions'], ['url', 'feed', 'podcast', 'podcasts'], ['url', 'feed', 'audio', 'podcasts'],
    ['url', 'repo', 'article', 'subscriptions'], ['url', 'feed', 'music', 'none'], ['post', '', 'music', 'none'], ['record', '', 'music', 'none']];
  const got = []; for (const r of table) got.push(await S(r[0], r[1], r[2]));
  ok('the type decides the section: articles, videos, books, podcasts, a program; music none', got.join() === table.map(r => r[3]).join(), got);

  // ------------------------------------------------ English
  await fresh('en');
  await check('url', FEED, `(()=>{ const u=document.querySelector('#submitUrl'); u.value='https://feeds.storyfm.cn/storyfm.xml'; u.dispatchEvent(new Event('input',{bubbles:true})); })()`);
  ok('English: the line is English', (await line()) === 'After approval it shows in What to listen to · Podcasts', await line());
  await close();

  console.log(`\n${pass} passed, ${fail} failed`);
  c.close();
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('ERROR', e.message); process.exit(2); });
