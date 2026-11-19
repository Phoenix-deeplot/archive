// e2e: the subscription wizard ("添加 → 订阅": platforms, then the options of one, then the usual lookup card). The table (recipes/recipes.json) and the service's answers are made up here
// (fixtures/wizard/recipes.json; the page's fetch is told what each address answers); Eleduck is the browser-read one (fixtures/eleduck). What is checked: the platforms, the options, the forms
// (a pasted link, a pick, a number), what an address can and cannot be, a failed read, the options that need a login, finding a platform by name, subscribing, and the page without a table.
// (demo app :8820, fake services :8840, headless Edge :9444)
const fs = require('fs');
const path = require('path');
const { connect, sleep } = require('../cdp');
const BASE = 'http://127.0.0.1:8820/';
const REC = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'fixtures', 'wizard', 'recipes.json'), 'utf8'));
const ELE = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'fixtures', 'eleduck', 'eleduck.json'), 'utf8'));
const API = 'https://svc.eleduck.com/api/v1/';
const SHOTS = path.join(__dirname, '..', 'shots');
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('PASS', name); } else { fail++; console.log('FAIL', name, extra === undefined ? '' : JSON.stringify(extra).slice(0, 700)); } };

(async () => {
  const c = await connect(9444, { newShell: true });
  c.autoDialog(true);
  await c.send('Network.enable'); await c.send('Network.setCacheDisabled', { cacheDisabled: true });
  const J = expr => c.js(`(()=>{ const {state,idb,LS,render,subscribeNow,feedItems,wz,wzClean,wzValue,wzPick,wzAddress}=window.__zt||{}; return eval(${JSON.stringify(expr)}); })()`);
  const wait = async (cond, ms = 10000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await J(cond)) return true; await sleep(200); } return false; };
  const boot = async mode => {
    await c.goto('about:blank', 200); await c.clearSite('http://127.0.0.1:8820'); await c.goto(BASE + '?lang=zh&shell=2', 0); await sleep(1500);
    await J(`localStorage.setItem('archive.intro','1'); localStorage.setItem('archive.ver', JSON.stringify('2026-10-22')); localStorage.setItem('archive.dirIntroOff','1'); localStorage.setItem('archive.guideTipOff','1')`);
    await c.goto(BASE + '?lang=zh&shell=2', 0); await sleep(2500);
    // the table and the service's answers are made up: "mode" switches the failure of the table on; what the page asks of the service ("/api/feed") and of Eleduck is recorded
    await c.js(`(()=>{
      const REC=${JSON.stringify(REC)}, ELE=${JSON.stringify(ELE)}, API=${JSON.stringify(API)};
      window.__wz={table:[], feed:[], eleduck:[], mode:${JSON.stringify(mode || '')}};
      window.__realFetch=window.fetch;
      const reply=(status,body)=>Promise.resolve({ok:status>=200&&status<300,status,json:async()=>body});
      window.fetch=(url,opt)=>{
        const u=String(url);
        if(/\\/recipes\\/recipes\\.json$/.test(u)){ window.__wz.table.push(u); return window.__wz.mode==='notable' ? reply(404,null) : reply(200,JSON.parse(JSON.stringify(REC))); }
        if(u.startsWith(API)){
          const p=u.slice(API.length); window.__wz.eleduck.push(p); let m;
          if(p==='categories') return reply(200,ELE.categories);
          if((m=/^posts\\?category=(\\d*)&sort=-published_at&page=(\\d+)$/.exec(p))) return reply(200,ELE.posts[(m[1]||'all')+':'+m[2]]||{posts:[],pager:{next_page:null}});
          return reply(404,null);
        }
        if(u.endsWith('/api/feed')){
          let b={}; try{ b=JSON.parse(opt.body); }catch(e){}
          window.__wz.feed.push(b);
          if(b.action==='discover'){
            if(/pageonly/.test(b.url)) return reply(200,{ok:true,kind:'link',url:b.url,title:'只是一个页面',summary:'',readable:false,reason:'needs_js',reason_message:'这个页面要靠脚本才能显示出来，这里读不了',reason_message_en:'This page is drawn by scripts, so it cannot be read here'});
            if(/broken/.test(b.url)) return reply(422,{ok:false,error:'unreachable',message:'这个来源现在读不到',message_en:'Cannot read this source now'});
            if(/^(rsshub|https):\\/\\//.test(b.url)) return reply(200,{ok:true,kind:'feed',feed:b.url,home:'https://blog.example/',title:'读到的 '+b.url.replace(/^[a-z]+:\\/\\//,''),found:3,items:[{title:'第一篇',url:'https://blog.example/1',date:'2026-11-17'},{title:'第二篇',url:'https://blog.example/2',date:'2026-11-16'}],etag:'',modified:''});
            return reply(422,{ok:false,error:'feed_missing',message:'没找到订阅源',message_en:'No feed found'});
          }
          return reply(200,{ok:true,results:[]});
        }
        return window.__realFetch(url,opt);
      };
    })()`);
  };
  const wz_ = () => c.js(`JSON.parse(JSON.stringify(window.__wz))`);
  const openAdd = () => J(`document.querySelectorAll('dialog[open]').forEach(d=>d.close()); document.querySelector('#addBtn').click(); document.querySelector('[data-atab="sub"]').click()`);
  const box = sel => J(`document.querySelector('#wzBox ${sel}').click()`);
  const settled = () => wait(`document.querySelector('#fsFind').textContent!=='正在查找…' && (!document.querySelector('#fsResult').hidden || !document.querySelector('#fsMsg').hidden)`, 8000);
  const feedCalls = async () => (await wz_()).feed.filter(b => b.action === 'discover');
  const lastUrl = async () => { const f = await feedCalls(); return f.length ? f[f.length - 1].url : null; };
  const typeIn = (sel, v) => J(`(()=>{ const e=document.querySelector(${JSON.stringify(sel)}); e.value=${JSON.stringify(v)}; e.dispatchEvent(new Event('input')); })()`);
  const rows = () => J(`[...document.querySelectorAll('#wzBox .wz-opt')].map(r=>({id:r.dataset.wzOpt, name:r.querySelector('.st-name').textContent, sub:(r.querySelector('.st-sub')||{}).textContent||'', go:!!r.querySelector('[data-wz-go]'), want:!!r.querySelector('[data-wz-want]')}))`);

  await boot();
  await c.desktop(1280, 900, 1);

  // ------------------------------------------------ the platforms
  await openAdd();
  ok('the platforms are shown under the address box once the table has come', await wait(`!document.querySelector('#wzBox').hidden && document.querySelectorAll('#wzBox [data-wz-site]').length>0`), await J(`document.querySelector('#wzBox').outerHTML.slice(0,300)`));
  const sites = await J(`[...document.querySelectorAll('#wzBox [data-wz-site]')].map(b=>b.textContent.trim())`);
  ok('Chinese platforms come first (in the order of the table), English ones after them', JSON.stringify(sites) === JSON.stringify(['示例博客', '电鸭社区', '只能登录的站', 'News Desk']), sites);
  ok('the table was asked for once, from beside the catalogue', (await wz_()).table.length === 1 && /\/recipes\/recipes\.json$/.test((await wz_()).table[0]), (await wz_()).table);
  ok('no sentence of explanation is on the platforms: buttons only', await J(`document.querySelectorAll('#wzBox p').length===0 && document.querySelectorAll('#wzBox button').length===4`));
  await c.shot(path.join(SHOTS, 'wizard-1-platforms.png'));
  await typeIn('#fsUrl', 'https://example.com/');
  ok('typing an address takes the platforms away; clearing the box brings them back', await J(`document.querySelector('#wzBox').hidden`) && (await typeIn('#fsUrl', ''), await J(`!document.querySelector('#wzBox').hidden`)));

  // ------------------------------------------------ the options of a platform
  await box('[data-wz-site="blog"]');
  const r1 = await rows();
  ok('a platform shows its options; the one that needs a login says so and asks for the existing "希望支持授权" instead of a lookup',
    r1.length === 7 && r1[0].name === '首页' && r1[0].go && r1.find(x => x.id === 'mine').sub === '需要登录' && r1.find(x => x.id === 'mine').want && !r1.find(x => x.id === 'mine').go, r1);
  ok('an option says what kind of content it brings (the type the table gives), and one that needs a login says that; an unknown type says nothing', r1[0].sub === '文章' && r1[1].sub === '', [r1[0], r1[1]]);
  ok('…and a way back to the platforms', await J(`!!document.querySelector('#wzBox [data-wz-back]')`));
  ok('the starters ("试试这些") are out of the way while a platform is open', await J(`document.querySelector('#fsStarter').hidden`));
  await c.shot(path.join(SHOTS, 'wizard-2-options.png'));
  await box('[data-wz-back]');
  ok('"返回" shows the platforms again', await J(`document.querySelectorAll('#wzBox [data-wz-site]').length===4`));
  await box('[data-wz-site="walled"]');
  const r2 = await rows();
  ok('a platform whose options all need a login has nothing to look up', r2.length === 1 && !r2[0].go && r2[0].want && r2[0].sub === '需要登录', r2);
  await box('[data-wz-back]'); await box('[data-wz-site="blog"]');

  // ------------------------------------------------ an option with nothing to fill in
  await box('[data-wz-go="plain"]'); await settled();
  await c.shot(path.join(SHOTS, 'wizard-4-card.png'));
  ok('it goes through the usual lookup: the service was asked about the address of the option', (await lastUrl()) === 'rsshub://blog/index', await feedCalls());
  ok('the usual card is shown (name, recent items, 订阅) and the options are put away', await J(`!document.querySelector('#fsResult').hidden && /读到的 blog\\/index/.test(document.querySelector('#fsResult h3').textContent) && !document.querySelector('#fsGo').hidden && document.querySelector('#wzBox').hidden`));
  ok('…with a way back to the options of that platform', await J(`/返回 · 示例博客/.test(document.querySelector('#fsResult [data-wz-results]').textContent)`));
  await J(`document.querySelector('#fsResult [data-wz-results]').click()`);
  ok('"返回" leaves the card and shows the options of the platform again, not the platforms', await J(`document.querySelector('#fsResult').hidden && document.querySelector('#fsGo').hidden && document.querySelectorAll('#wzBox .wz-opt').length===7`));

  // ------------------------------------------------ an option with a pasted link
  const before = (await feedCalls()).length;
  await box('[data-wz-go="author"]');
  ok('an option with something to fill in opens a small form first (nothing is looked up yet)', await J(`document.querySelectorAll('#wzBox [data-wz-form] input').length===1 && document.querySelector('#wzBox [data-wz-form] input').placeholder==='作者主页链接'`) && (await feedCalls()).length === before);
  await box('[data-wz-run="author"]');
  await c.shot(path.join(SHOTS, 'wizard-3-form.png'));
  ok('with nothing in it, it says what is needed and does not look anything up', await J(`/这里要填：作者主页链接/.test(document.querySelector('#wzBox .wz-bad').textContent) && !document.querySelector('#wzBox .wz-bad').hidden`) && (await feedCalls()).length === before);
  await typeIn('#wzBox [data-wz-p="id"]', 'https://blog.example/u/zed?x=1');
  await box('[data-wz-run="author"]'); await settled();
  ok('a pasted link is read for the value (zed): the address is made from the option', (await lastUrl()) === 'rsshub://blog/author/zed', await feedCalls());
  await J(`document.querySelector('#fsResult [data-wz-results]').click()`);
  ok('going back finds the form still open, with what was typed', await J(`document.querySelector('#wzBox [data-wz-p="id"]').value==='https://blog.example/u/zed?x=1'`));
  for (const bad of ['../x', 'zed/../x', 'ZED', 'a?b=1', 'http://evil.example/', 'zed zed', 'https://myblog.example/u/zed']) {         // (the last one: a host that merely ends like the platform's, 500px.com is not x.com)
    await typeIn('#wzBox [data-wz-p="id"]', bad); await box('[data-wz-run="author"]'); await sleep(120);
    ok('"' + bad + '" is not made into an address', (await feedCalls()).length === before + 1 && await J(`!document.querySelector('#wzBox .wz-bad').hidden`), await feedCalls());
  }
  const callsNow = (await feedCalls()).length;
  await typeIn('#wzBox [data-wz-p="id"]', '看这个作者：https://blog.example/u/zed 写得很好'); await box('[data-wz-run="author"]'); await settled();
  ok('a whole shared message with a link inside it is read for the value too', (await feedCalls()).length === callsNow + 1 && (await lastUrl()) === 'rsshub://blog/author/zed', await feedCalls());
  await J(`document.querySelector('#fsResult [data-wz-results]').click()`);
  await J(`document.querySelector('#wzBox .wz-opt[data-wz-opt="author"] .st-info').click()`);
  ok('pressing the name of an open option puts the form away', await J(`document.querySelectorAll('#wzBox [data-wz-form]').length===0`));

  // ------------------------------------------------ a pick, a repository (two parts), a native feed
  await box('[data-wz-go="kind"]');
  ok('a fixed choice is a list to pick from', await J(`[...document.querySelectorAll('#wzBox [data-wz-form] select option')].map(o=>o.textContent).join()`) === '甲,乙');
  await J(`document.querySelector('#wzBox [data-wz-p="k"]').value='b'`); await box('[data-wz-run="kind"]'); await settled();
  ok('the pick (乙 = b) is in the address', (await lastUrl()) === 'rsshub://blog/kind/b', await feedCalls());
  await J(`document.querySelector('#fsResult [data-wz-results]').click()`);
  await box('[data-wz-go="repo"]'); await typeIn('#wzBox [data-wz-p="repo"]', 'https://github.com/DIYgod/RSSHub.git'); await box('[data-wz-run="repo"]'); await settled();
  ok('a repository link gives "owner/repo", kept as two parts of the route', (await lastUrl()) === 'rsshub://blog/repo/DIYgod/RSSHub', await feedCalls());
  await J(`document.querySelector('#fsResult [data-wz-results]').click()`);
  const n2 = (await feedCalls()).length;
  await typeIn('#wzBox [data-wz-p="repo"]', '../x'); await box('[data-wz-run="repo"]'); await sleep(150);
  ok('"../x" passes the pattern of a repository, but its parts are checked: no address, a message, no lookup', (await feedCalls()).length === n2 && await J(`!document.querySelector('#fsMsg').hidden`), await J(`document.querySelector('#fsMsg').textContent`));
  await J(`document.querySelector('#wzBox .wz-opt[data-wz-opt="repo"] .st-info').click()`);
  await box('[data-wz-go="feedtpl"]'); await typeIn('#wzBox [data-wz-p="id"]', 'a b'); await box('[data-wz-run="feedtpl"]'); await settled();
  ok('a feed address takes the value percent-encoded', (await lastUrl()) === 'https://blog.example/feeds/a%20b.atom', await feedCalls());
  await J(`document.querySelector('#fsResult [data-wz-results]').click()`);

  // ------------------------------------------------ one that cannot be read
  await box('[data-wz-go="broken"]'); await settled();
  ok('a read that fails says so in words for an option (not "check the address", the reader typed none), and offers nothing to subscribe to or to save as a link', await J(`/这个来源现在读不到（对方网站没有回应），稍后再试，或换一个/.test(document.querySelector('#fsMsg').textContent) && !/检查订阅地址/.test(document.querySelector('#fsMsg').textContent) && document.querySelector('#fsResult').hidden && document.querySelector('#fsGo').hidden`), await J(`document.querySelector('#fsMsg').textContent`));
  ok('…and the options are still there', await J(`document.querySelectorAll('#wzBox .wz-opt').length===7 && !document.querySelector('#wzBox').hidden`));
  await box('[data-wz-go="author"]'); await typeIn('#wzBox [data-wz-p="id"]', 'https://blog.example/u/broken'); await box('[data-wz-run="author"]'); await settled(); await sleep(200);
  ok('what was typed is still in the form after a failed read', await J(`document.querySelector('#wzBox [data-wz-p="id"]').value==='https://blog.example/u/broken'`), await J(`document.querySelector('#wzBox').innerHTML.slice(0,400)`));

  // ------------------------------------------------ an option that needs a login
  await J(`window.__wz.feed.length=0`);
  await box('[data-wz-want="mine"]'); await sleep(300);
  ok('"希望支持授权" asks nothing of the service and goes to the existing feedback (or says it is not available)', (await wz_()).feed.length === 0 && await J(`!document.querySelector('#fsMsg').hidden || document.querySelector('#fsUrl').offsetParent===null`));
  await openAdd();

  // ------------------------------------------------ a platform by its name
  await J(`window.__wz.feed.length=0`);
  for (const [typed, name] of [['示例博客', '示例博客'], ['BLOG', '示例博客'], ['sample blog', '示例博客'], ['电鸭', '电鸭社区']]) {
    await openAdd(); await typeIn('#fsUrl', typed); await J(`document.querySelector('#fsFind').click()`); await sleep(250);
    ok('the name "' + typed + '" opens the options of ' + name + ', and the box is empty again', await J(`document.querySelector('#wzBox h3') && document.querySelector('#wzBox h3').textContent===${JSON.stringify(name)} && document.querySelector('#fsUrl').value===''`), await J(`document.querySelector('#wzBox').innerHTML.slice(0,200)`));
  }
  ok('…and the service was not asked', (await wz_()).feed.length === 0, (await wz_()).feed);
  await openAdd(); await typeIn('#fsUrl', 'nothing at all'); await J(`document.querySelector('#fsFind').click()`); await settled();
  ok('what is not the name of a platform is looked up as before', (await lastUrl()) === 'nothing at all', await feedCalls());

  // ------------------------------------------------ subscribing, and the same again
  await openAdd(); await box('[data-wz-site="blog"]'); await box('[data-wz-go="plain"]'); await settled();
  await J(`document.querySelector('#fsGo').click()`);
  ok('subscribing keeps the address the lookup gave, named after what was read', await wait(`state.cols.some(c=>c.feed && c.feed.url==='rsshub://blog/index' && /读到的/.test(c.name))`), await J(`state.cols.map(c=>c.feed&&c.feed.url)`));
  await openAdd(); await box('[data-wz-site="blog"]'); await box('[data-wz-go="plain"]'); await settled();
  ok('the same option again is refused as a duplicate', await J(`document.querySelector('#fsGo').disabled && /已经订阅|已订阅|已在/.test(document.querySelector('#fsResult').textContent)`), await J(`document.querySelector('#fsResult').textContent.slice(0,200)`));

  // ------------------------------------------------ the one the browser reads itself
  await openAdd(); await box('[data-wz-site="eleduck"]'); await box('[data-wz-go="category"]');
  await J(`window.__wz.feed.length=0`);
  await box('[data-wz-run="category"]'); await settled();
  ok('Eleduck\'s option goes through the same lookup and is read by the page itself (nothing for the service)', await J(`/电鸭社区 · 访谈故事/.test(document.querySelector('#fsResult h3').textContent)`) && (await wz_()).feed.length === 0 && (await wz_()).eleduck.length > 0, [await J(`document.querySelector('#fsMsg').textContent`), (await wz_()).feed]);

  // ------------------------------------------------ the checks on what comes over the network, and on addresses
  const cleaned = await J(`wzClean([{id:'x',name:{zh:'站'},lang:'zh',recipes:[{id:'bad1',name:{zh:'a'},address:'javascript:alert(1)'},{id:'bad2',name:{zh:'b'},address:'http://insecure.example/'},{id:'bad3',name:{zh:'c'},template:'rsshub://a/{id}'},{id:'ok1',name:{zh:'d'},address:'rsshub://a/b'},{id:'ok2',name:{zh:'e'},address:'https://a.example/feed'},{id:'login',name:{zh:'f'},auth:'instance'}]},{id:'empty',name:{zh:'空'},recipes:[]},'junk',null])`);
  ok('what the table brings is checked: only rsshub:// and https:// addresses, a template needs its parameters, an empty platform is dropped', cleaned.length === 1 && cleaned[0].recipes.map(r => r.id).join() === 'ok1,ok2,login' && cleaned[0].recipes[2].login === true, cleaned);
  const author = await J(`wz.sites.find(s=>s.id==='blog').recipes.find(r=>r.id==='author')`), feedtpl = await J(`wz.sites.find(s=>s.id==='blog').recipes.find(r=>r.id==='feedtpl')`);
  const adr = (r, v) => J(`wzAddress(wz.sites.find(s=>s.id==='blog').recipes.find(r=>r.id===${JSON.stringify(r)}), ${JSON.stringify(v)})`);
  ok('an address is made from good values only', (await adr('author', { id: 'zed' })) === 'rsshub://blog/author/zed' && (await adr('author', { id: '../x' })) === null && (await adr('author', { id: '' })) === null && (await adr('author', {})) === null && (await adr('feedtpl', { id: 'a b' })) === 'https://blog.example/feeds/a%20b.atom' && (await adr('repo', { repo: 'a/b' })) === 'rsshub://blog/repo/a/b' && (await adr('repo', { repo: './b' })) === null && (await adr('plain', {})) === 'rsshub://blog/index');
  ok('a pick may be given by its name', (await J(`wzValue(wz.sites.find(s=>s.id==='blog').recipes.find(r=>r.id==='kind').params[0],'乙')`)) === 'b' && (await J(`wzValue(wz.sites.find(s=>s.id==='blog').recipes.find(r=>r.id==='kind').params[0],'c')`)) === null);

  // ------------------------------------------------ the page without a table
  await boot('notable'); await openAdd(); await sleep(1500);
  ok('without the table there is no wizard, and not a word about it', await J(`document.querySelector('#wzBox').hidden && document.querySelector('#wzBox').textContent===''`), await J(`document.querySelector('#wzBox').outerHTML.slice(0,200)`));
  await J(`window.__wz.feed.length=0`); await typeIn('#fsUrl', 'https://blog.example/feed.xml'); await J(`document.querySelector('#fsFind').click()`); await settled();
  ok('the address box works as it always did', await J(`!document.querySelector('#fsResult').hidden`) && (await lastUrl()) === 'https://blog.example/feed.xml');
  await J(`window.__wz.feed.length=0`); await typeIn('#fsUrl', '看看这个博客 https://blog.example/feed.xml 很不错）'); await J(`document.querySelector('#fsFind').click()`); await settled();
  ok('a whole shared message in the address box: the address in it is used, and put into the box', (await lastUrl()) === 'https://blog.example/feed.xml' && await J(`document.querySelector('#fsUrl').value==='https://blog.example/feed.xml'`), await feedCalls());
  await J(`window.__wz.feed.length=0`); await typeIn('#fsUrl', '【某站】 https://blog.example/p/1。点击链接观看'); await J(`document.querySelector('#fsFind').click()`); await settled();
  ok('the address in a shared message ends where the address ends (a Chinese full stop and the words after it are not part of it)', (await lastUrl()) === 'https://blog.example/p/1', await feedCalls());
  await J(`window.__wz.feed.length=0`); await typeIn('#fsUrl', 'https://www.example.org/pageonly/ep1'); await J(`document.querySelector('#fsFind').click()`); await settled();
  const pageOnly = await J(`({note:[...document.querySelectorAll('#fsResult .fs-note')].map(e=>e.textContent).join('|'), go:document.querySelector('#fsGo').textContent, goHidden:document.querySelector('#fsGo').hidden})`);
  ok('an address that is only a page (no feed, nothing the table knows): it says in words that subscribing is not supported, and offers to save it as a link', /暂不支持订阅/.test(pageOnly.note) && /存成链接/.test(pageOnly.go) && !pageOnly.goHidden, pageOnly);

  console.log(`\n${pass} passed, ${fail} failed`);
  c.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('FAIL (crash)', e && e.stack || e); process.exit(2); });
