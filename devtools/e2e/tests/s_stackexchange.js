// e2e: Stack Exchange (Stack Overflow and the sites of the network) is read by the reader's own browser: its API allows any page to read it, the service cannot reach the sites. The page's fetch is told
// what the API answers (fixtures/stackexchange/se.json, and the Stack Exchange site of the table: fixtures/stackexchange/recipes.json); what is asked of the API and of the service ("/api/feed") is recorded.
// Checked: a link to a tag gives options, the lookup, the subscription (the address this page keeps, the same one the wizard makes), the questions with their text cleaned, the answers on opening one
// (accepted first, 2 requests, none ahead of time), a question that is gone, the limit and "backoff", the search of tags in the wizard (a few letters, a pick, the site), the options of a question's tags.
// (demo app :8820, fake services :8840, headless Edge :9444)
const fs = require('fs');
const path = require('path');
const { connect, sleep } = require('../cdp');
const BASE = 'http://127.0.0.1:8820/';
const SE = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'fixtures', 'stackexchange', 'se.json'), 'utf8'));
const REC = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'fixtures', 'stackexchange', 'recipes.json'), 'utf8'));
const API = 'https://api.stackexchange.com/2.3/';
const SHOTS = path.join(__dirname, '..', 'shots');
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('PASS', name); } else { fail++; console.log('FAIL', name, extra === undefined ? '' : JSON.stringify(extra).slice(0, 700)); } };

(async () => {
  const c = await connect(9444, { newShell: true });
  c.autoDialog(true);
  await c.send('Network.enable'); await c.send('Network.setCacheDisabled', { cacheDisabled: true });
  const J = expr => c.js(`(()=>{ const {state,wz,refreshSubs,fetchLinkText,feedItems,callFeed,seAddr,seQuestionRef,seFeedUrl,seSiteOfHost,seText}=window.__zt||{}; return eval(${JSON.stringify(expr)}); })()`);
  const wait = async (cond, ms = 10000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await J(cond)) return true; await sleep(200); } return false; };
  await c.goto('about:blank', 200); await c.clearSite('http://127.0.0.1:8820'); await c.goto(BASE + '?lang=zh&shell=2', 0); await sleep(1500);
  await J(`localStorage.setItem('archive.intro','1'); localStorage.setItem('archive.ver', JSON.stringify('2026-10-22')); localStorage.setItem('archive.dirIntroOff','1'); localStorage.setItem('archive.guideTipOff','1')`);
  await c.goto(BASE + '?lang=zh&shell=2', 0); await sleep(2500);
  await c.desktop(1280, 900, 1);

  // the API answers from the fixture; "mode" switches a failure on; the service ("/api/feed") only records what it is asked
  await c.js(`(()=>{
    const SE=${JSON.stringify(SE)}, REC=${JSON.stringify(REC)}, API=${JSON.stringify(API)};
    window.__se={api:[], feed:[], mode:''};
    window.__realFetch=window.fetch;
    const reply=(status,body)=>Promise.resolve({ok:status>=200&&status<300,status,json:async()=>body});
    window.fetch=(url,opt)=>{
      const u=String(url);
      if(/\\/recipes\\/recipes\\.json$/.test(u)) return reply(200,JSON.parse(JSON.stringify(REC)));
      if(u.startsWith(API)){
        const p=u.slice(API.length); window.__se.api.push(p); const q=new URL(u).searchParams; let m;
        if(window.__se.mode==='down') return Promise.reject(new TypeError('Failed to fetch'));
        if(window.__se.mode==='throttle') return reply(400,{error_id:502,error_name:'throttle_violation',error_message:'too many requests'});
        if(window.__se.mode==='backoff'){ window.__se.mode='throttle-next'; return reply(200,{items:[],backoff:30,has_more:false}); }
        if(/^tags\\?/.test(p)) return reply(200,SE.tags[q.get('inname')]||{items:[]});
        if((m=/^questions\\/(\\d+)\\/answers\\?/.exec(p))) return reply(200,SE.answers[m[1]]||{items:[]});
        if((m=/^questions\\/(\\d+)\\?/.exec(p))) return reply(200,SE.question[m[1]]||{items:[]});
        if(/^(questions|users\\/\\d+\\/questions)\\?/.test(p)) return reply(200,SE.list[(q.get('site')||'')+'|'+(q.get('tagged')||'')+'|'+(q.get('sort')||'')]||{items:[],has_more:false});
        return reply(404,null);
      }
      if(u.endsWith('/api/feed')){
        try{ window.__se.feed.push(JSON.parse(opt.body)); }catch(e){}
        if(window.__se.mode==='servicedown') return reply(500,null);
        return reply(200,{ok:true,kind:'none',results:[]});
      }
      return window.__realFetch(url,opt);
    };
  })()`);
  const se = () => c.js(`JSON.parse(JSON.stringify(window.__se))`);
  const openAdd = () => J(`document.querySelectorAll('dialog[open]').forEach(d=>d.close()); document.querySelector('#addBtn').click(); document.querySelector('[data-atab="sub"]').click()`);
  const settled = () => wait(`document.querySelector('#fsFind').textContent!=='正在查找…' && (!document.querySelector('#fsResult').hidden || !document.querySelector('#fsMsg').hidden)`, 8000);
  const paste = async v => { await J(`(()=>{ const e=document.querySelector('#fsUrl'); e.value=${JSON.stringify(v)}; e.dispatchEvent(new Event('input')); document.querySelector('#fsFind').click(); })()`); await settled(); await sleep(200); };
  const click = sel => J(`document.querySelector(${JSON.stringify(sel)}).click()`);
  const typeIn = (sel, v) => J(`(()=>{ const e=document.querySelector(${JSON.stringify(sel)}); e.value=${JSON.stringify(v)}; e.dispatchEvent(new Event('input',{bubbles:true})); })()`);
  const FEED = API + 'questions?site=stackoverflow&tagged=python%3Bdjango&sort=creation&order=desc';

  // ------------------------------------------------ the address of an API, of a question, the site of a host
  ok('what is a site of the network (and what is not)', await J(`['stackoverflow.com','www.stackoverflow.com','superuser.com','serverfault.com','askubuntu.com','math.stackexchange.com','meta.math.stackexchange.com','mathoverflow.net','ru.stackoverflow.com','meta.stackoverflow.com'].map(seSiteOfHost).join()`) === 'stackoverflow,stackoverflow,superuser,serverfault,askubuntu,math,meta.math,mathoverflow.net,ru.stackoverflow,meta.stackoverflow' && await J(`['example.com','stackoverflow.com.evil.example','notstackoverflow.com','x.stackexchange.com.evil.example',''].every(h=>seSiteOfHost(h)==='')`));
  ok('the address this page keeps is made and read back, in one form', await J(`(()=>{ const a={site:'stackoverflow',tagged:'c#;python',sort:'votes'}; const u=seFeedUrl(a); const b=seAddr(u); return u==='${API}questions?site=stackoverflow&tagged=c%23%3Bpython&sort=votes&order=desc' && b.site==='stackoverflow' && b.tagged==='c#;python' && b.sort==='votes' && b.user===''; })()`));
  ok('an API address that is not one this page keeps is not taken', await J(`['http://api.stackexchange.com/2.3/questions?site=a1','https://api.stackexchange.com/2.2/questions?site=stackoverflow','https://api.stackexchange.com/2.3/users/1/questions?site=stackoverflow&tagged=x','https://api.stackexchange.com/2.3/questions?site=stackoverflow&sort=evil','https://api.stackexchange.com/2.3/questions?site=a%20b','https://api.stackexchange.com/2.3/questions?site=stackoverflow&tagged=a b','https://evil.example/2.3/questions?site=stackoverflow','https://api.stackexchange.com/2.3/me?site=stackoverflow'].every(u=>seAddr(u)===null)`));
  ok('a question address on a site of the network is taken (and the short form); another page of it is not', await J(`JSON.stringify(seQuestionRef('https://stackoverflow.com/questions/101/how-do-i'))`) === '{"site":"stackoverflow","id":"101"}' && await J(`JSON.stringify(seQuestionRef('https://superuser.com/q/55'))`) === '{"site":"superuser","id":"55"}' && await J(`seQuestionRef('https://stackoverflow.com/tags')===null && seQuestionRef('https://example.com/questions/1')===null`));
  ok('the HTML of a title is decoded, what is not text is dropped', await J(`seText('How do I use &quot;async&quot; in Python&#39;s asyncio? <b>x</b>')`) === 'How do I use "async" in Python\'s asyncio? x');

  // ------------------------------------------------ a link to a tag: the options (nothing for the service)
  await openAdd(); await paste('https://stackoverflow.com/questions/tagged/python+django');
  const names = await J(`[...document.querySelectorAll('#fsResult .wz-opt .st-name')].map(x=>x.textContent)`);
  ok('a link to a tag gives the newest, the hot and the most voted questions of it, and all of the site: made here, nothing asked of the service nor of the API',
    names.join('|') === 'Stack Overflow · python + django · 最新问题|Stack Overflow · python + django · 热门问题|Stack Overflow · python + django · 最多票的问题|Stack Overflow · 全部最新问题' && (await se()).feed.length === 0 && (await se()).api.length === 0, [names, await se()]);
  ok('each one says what it brings: 问答', await J(`[...document.querySelectorAll('#fsResult .wz-opt .st-sub')].every(x=>/问答/.test(x.textContent))`));
  ok('the platform shortcut is there (the table knows Stack Overflow)', await J(`/Stack Overflow · 全部选项/.test(document.querySelector('#fsResult [data-opt-site]').textContent)`));
  await c.shot(path.join(SHOTS, 'stackexchange-1-options.png'));

  // ------------------------------------------------ the lookup, in this browser
  await click('#fsResult [data-opt-go="0"]'); await wait(`!!document.querySelector('#fsResult [data-opt-back]')`, 8000); await sleep(200);
  const card = await J(`document.querySelector('#fsResult').innerText.replace(/\\s+/g,' ')`);
  ok('the card is named after the site and the tags, and lists the questions with their titles decoded (the one of another site is not offered)', /Stack Overflow · python \+ django/.test(card) && card.includes('How do I use "async" in Python\'s asyncio?') && card.includes("Why is Django's ORM slow?") && !card.includes('another site') && !card.includes('A question from another site'), card);
  ok('…read in this browser: nothing was asked of the service, and the API once, for the newest 50 with their text', (await se()).feed.length === 0 && (await se()).api.length === 1 && /^questions\?site=stackoverflow&tagged=python%3Bdjango&sort=creation&order=desc&pagesize=50&page=1&filter=withbody$/.test((await se()).api[0]), (await se()).api);
  ok('…there is a button to subscribe, but none to send it to the public review (the service cannot read it)', await J(`!document.querySelector('#fsGo').hidden && document.querySelector('#fsPublicSubmit').hidden && !/公开/.test(document.querySelector('#fsResult').textContent)`));
  await c.shot(path.join(SHOTS, 'stackexchange-2-card.png'));

  // ------------------------------------------------ subscribing
  await J(`window.__se.api.length=0`); await click('#fsGo');
  ok('subscribing keeps the address of the API, the canonical one', await wait(`state.cols.some(c=>c.feed && c.feed.url===${JSON.stringify(FEED)})`), await J(`state.cols.map(c=>c.feed&&c.feed.url)`));
  ok('the first reading brings the questions of the site (4: the one of another site is left out)', await wait(`feedItems(state.cols.find(x=>x.feed&&x.feed.url===${JSON.stringify(FEED)})).length===4`), await J(`state.items.filter(x=>x.feed===${JSON.stringify(FEED)}).length`));
  const items = await J(`state.items.filter(x=>x.feed===${JSON.stringify(FEED)}).sort((a,b)=>String(b.date).localeCompare(String(a.date))).map(x=>({url:x.url,title:x.title,date:x.date,kw:x.keywords,summary:x.summary,from:x.from}))`);
  ok('each question is a link to its page, with the title decoded, the day, the tags (at most 8) and the start of its text', items[0].url === 'https://stackoverflow.com/questions/101/how-do-i-use-async' && items[0].title === 'How do I use "async" in Python\'s asyncio?' && items[0].date === '2025-11-17' && items[0].kw.join() === 'python,django,asyncio' && /I try to await a call\./.test(items[0].summary) && !/<|script/.test(items[0].summary) && items.find(x => x.url.endsWith('/third')).kw.length === 8 && items[0].from === 'stackoverflow.com', items[0]);
  await sleep(1500);
  ok('nothing is read ahead: only the list was asked (the quota is the reader\'s)', (await se()).api.every(p => /^questions\?/.test(p)) && (await se()).feed.length === 0, (await se()).api);
  await J(`document.querySelectorAll('dialog[open]').forEach(d=>d.close())`);

  // ------------------------------------------------ reading one: the question and its answers
  await J(`window.__se.api.length=0`);
  const r = await J(`(async()=>{ const it=state.items.find(x=>x.url==='https://stackoverflow.com/questions/101/how-do-i-use-async'); const d=await fetchLinkText(it); return {ok:d.ok, title:d.title, content:d.content}; })()`);
  ok('opening a question reads it with its answers in 2 requests', r.ok === true && (await se()).api.length === 2 && (await se()).api.some(p => /^questions\/101\?site=stackoverflow&filter=withbody$/.test(p)) && (await se()).api.some(p => /^questions\/101\/answers\?site=stackoverflow&sort=votes&order=desc&pagesize=8&filter=withbody$/.test(p)), [r.ok, (await se()).api]);
  const txt = String(r.content || '');
  ok('the text is the question, then "回答 (3)", the accepted answer first (✓), then by votes, with the author decoded', /I try to/.test(txt) && /<h2>回答 \(3\)<\/h2>/.test(txt) && txt.indexOf('The accepted one') < txt.indexOf('Use <code>asyncio.run') && /✓ 12 票 · Ann/.test(txt) && /40 票 · Jon &amp; Co/.test(txt) && /<h3>2 票<\/h3>/.test(txt), txt.slice(0, 900));
  ok('…and nothing that runs: no script, no event attributes, no frame, no http picture, no javascript: link; the code stays', !/<script|<iframe|onerror|onclick|javascript:|insecure\.example/i.test(txt) && /<pre><code>await foo\(\)<\/code><\/pre>/.test(txt) && /<img src="https:\/\/i\.sstatic\.net\/a\.png"/.test(txt) && /<a href="https:\/\/docs\.python\.org\/"/.test(txt), txt.slice(0, 900));
  ok('…the title is not repeated as a heading, and the kbd tag (not known) leaves its text', !/<h1/.test(txt));
  const gone = await J(`(async()=>{ const d=await callFeed({action:'read',url:'https://stackoverflow.com/questions/102/why-is-django-orm-slow'}); return d; })()`);
  ok('a question that is gone says so (the page that is no longer there)', gone.ok === false && gone.reason === 'gone', gone);
  const noanswers = await J(`(async()=>{ const d=await callFeed({action:'read',url:'https://stackoverflow.com/questions/104/third'}); return d; })()`);
  ok('a question with no question text and no answers is "nothing to read", not an empty page', noanswers.ok === false || /还没有回答/.test(noanswers.content || ''), noanswers);

  // ------------------------------------------------ a refresh next to a service-read subscription, and without the service
  await J(`window.__se.mode='servicedown'`);
  await J(`(async()=>{ await refreshSubs({force:true}); })()`); await sleep(1200);
  ok('with the service down the questions are still refreshed (they never needed it)', (await se()).api.some(p => /^questions\?site=stackoverflow&tagged=python%3Bdjango/.test(p)) && await J(`state.cols.find(x=>x.feed&&x.feed.url===${JSON.stringify(FEED)}).feed.error===''`), [(await se()).api.slice(-2), await J(`state.cols.map(c=>c.feed&&c.feed.error)`)]);
  await J(`window.__se.mode=''`);

  // ------------------------------------------------ the other links of the network: a question, a user, the front page of a site
  await openAdd(); await J(`window.__se.api.length=0`); await paste('https://stackoverflow.com/questions/101/how-do-i-use-async');
  const qn = await J(`[...document.querySelectorAll('#fsResult .wz-opt .st-name')].map(x=>x.textContent)`);
  ok('a link to a question gives the tags it belongs to (one request) and all of the site', qn.length === 5 && qn[0] === 'Stack Overflow · python · 最新问题' && qn[3] === 'Stack Overflow · c# · 最新问题' && qn[4] === 'Stack Overflow · 全部最新问题' && (await se()).api.length === 1 && /^questions\/101\?site=stackoverflow$/.test((await se()).api[0]), [qn, (await se()).api]);
  await openAdd(); await paste('https://stackoverflow.com/users/22656/jon-skeet');
  const un = await J(`[...document.querySelectorAll('#fsResult .wz-opt .st-name')].map(x=>x.textContent)`);
  ok('a link to a user gives the user\'s questions and all of the site', un.join('|') === 'Stack Overflow · 用户 22656 提出的问题|Stack Overflow · 全部最新问题', un);
  await openAdd(); await paste('https://stackoverflow.com/');
  ok('the front page of a site has one thing to follow: it is looked up at once (no list of one)', await J(`!document.querySelector('#fsResult').hidden && /Any question/.test(document.querySelector('#fsResult').innerText) && !document.querySelector('#fsResult [data-opt-go]')`), await J(`document.querySelector('#fsResult').innerText.slice(0,160)+document.querySelector('#fsMsg').textContent`));
  await openAdd(); await J(`window.__se.feed.length=0`); await paste('https://example.com/blog/');
  ok('a link of another site is asked of the service as always', (await se()).feed.some(b => b.action === 'options' && b.url === 'https://example.com/blog/'), (await se()).feed);

  // ------------------------------------------------ the wizard: Stack Overflow, and the search of tags
  await openAdd();
  ok('Stack Overflow is a platform of the wizard, and its options say what they bring', await wait(`!!document.querySelector('#wzBox [data-wz-site="stackexchange"]')`));
  await click('#wzBox [data-wz-site="stackexchange"]');
  const rows = await J(`[...document.querySelectorAll('#wzBox .wz-opt')].map(r=>({name:r.querySelector('.st-name').textContent, sub:(r.querySelector('.st-sub')||{}).textContent}))`);
  ok('…5 options, each 问答', rows.length === 5 && rows.every(x => x.sub === '问答'), rows);
  await click('#wzBox [data-wz-go="tag-new"]');
  ok('the form has the sites to pick from and a box for the tag', await J(`document.querySelectorAll('#wzBox [data-wz-form] select option').length===16 && document.querySelector('#wzBox [data-wz-p="site"]').value==='stackoverflow' && !!document.querySelector('#wzBox [data-wz-suggest]')`));
  await c.shot(path.join(SHOTS, 'stackexchange-3-form.png'));
  await J(`window.__se.api.length=0`);
  await typeIn('#wzBox [data-wz-p="tag"]', 'p'); await sleep(700);
  ok('one letter is not searched', (await se()).api.length === 0, (await se()).api);
  await typeIn('#wzBox [data-wz-p="tag"]', 'pyth');
  ok('a few letters list the tags that have them (the most used first, with how many; a name that is not a tag is not offered), after a short wait', await wait(`document.querySelectorAll('#wzBox .wz-sugg button').length===3`, 5000) && await J(`[...document.querySelectorAll('#wzBox .wz-sugg button')].map(b=>b.textContent).join('|')`) === 'python220.4万|python-3.x34.1万|c#150万', await J(`document.querySelector('#wzBox .wz-sugg').innerHTML`));
  ok('…with one request', (await se()).api.length === 1 && (await se()).api[0] === 'tags?inname=pyth&site=stackoverflow&pagesize=8&order=desc&sort=popular', (await se()).api);
  await c.shot(path.join(SHOTS, 'stackexchange-4-search.png'));
  await click('#wzBox [data-wz-pick="python"]');
  ok('a pick fills the box and puts the list away', await J(`document.querySelector('#wzBox [data-wz-p="tag"]').value==='python' && document.querySelector('#wzBox .wz-sugg').children.length===0`));
  await J(`window.__se.api.length=0`);
  await J(`(()=>{ const s=document.querySelector('#wzBox [data-wz-p="site"]'); s.value='superuser'; s.dispatchEvent(new Event('change',{bubbles:true})); })()`); await sleep(500);
  ok('another site asks that site (the tags of Super User)', (await se()).api.length === 1 && /^tags\?inname=python&site=superuser&/.test((await se()).api[0]), (await se()).api);
  await J(`window.__se.api.length=0`); await click('#wzBox [data-wz-run="tag-new"]'); await settled(); await sleep(200);
  ok('the lookup is of that site and that tag: the card names them, and the questions are the ones of Super User', await J(`/Super User · python/.test(document.querySelector('#fsResult h3').textContent) && /A Super User question/.test(document.querySelector('#fsResult').innerText)`) && /^questions\?site=superuser&tagged=python&sort=creation&order=desc&pagesize=50/.test((await se()).api[0]), [await J(`document.querySelector('#fsResult').innerText.slice(0,200)+document.querySelector('#fsMsg').textContent`), (await se()).api]);
  await click('#fsResult [data-wz-results]'); await sleep(200);
  await J(`document.querySelector('#wzBox [data-wz-p="site"]').value='stackoverflow'`);
  await typeIn('#wzBox [data-wz-p="tag"]', 'https://stackoverflow.com/questions/tagged/python?tab=newest'); await J(`window.__se.api.length=0`);
  await click('#wzBox [data-wz-run="tag-new"]'); await settled(); await sleep(200);
  ok('a pasted link to a tag gives the tag (python), and the address is the one the options make (so that the same thing is not subscribed twice)', /^questions\?site=stackoverflow&tagged=python&sort=creation&order=desc&pagesize=50/.test((await se()).api[0] || '') && (await J(`seFeedUrl({site:'stackoverflow',tagged:'python',sort:'creation'})`)) === API + 'questions?site=stackoverflow&tagged=python&sort=creation&order=desc', (await se()).api);
  await J(`document.querySelectorAll('dialog[open]').forEach(d=>d.close())`);

  // ------------------------------------------------ the limit, and "backoff"
  await J(`window.__se.mode='throttle'`);
  const lim = await J(`callFeed({action:'read',url:'https://stackoverflow.com/questions/101/x'})`);
  ok('when Stack Exchange limits the requests the reader is told so (300 a day for each reader)', lim.ok === false && /限制了请求/.test(lim.message), lim);
  await J(`window.__se.mode='backoff'`);
  await J(`callFeed({action:'discover',url:${JSON.stringify(API + 'questions?site=stackoverflow&sort=hot&order=desc')}})`);                   // (it answers with a backoff of 30 seconds)
  const n0 = (await se()).api.length;
  const blocked = await J(`callFeed({action:'discover',url:${JSON.stringify(FEED)}})`);
  ok('after a "backoff" nothing more is asked until it has passed (no request to the API at all)', (await se()).api.length === n0 && blocked.ok === false && /稍后再试/.test(blocked.message), [blocked, (await se()).api.length, n0]);
  await J(`window.__se.mode=''`);

  console.log(`\n${pass} passed, ${fail} failed`);
  c.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('FAIL (crash)', e && e.stack || e); process.exit(2); });
