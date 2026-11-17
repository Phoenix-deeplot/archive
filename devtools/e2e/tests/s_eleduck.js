// e2e: Eleduck is read by the reader's own browser (its API allows any page to read it), not by the service. The page's fetch is told what Eleduck's API answers (fixtures/eleduck/eleduck.json);
// everything else (the service for the other subscriptions) is the rig's. What is checked: finding it, subscribing, refreshing next to a service-read subscription, reading a post (cleaned), the errors.
// (demo app :8820, fake services :8840, headless Edge :9444)
const fs = require('fs');
const path = require('path');
const { connect, sleep } = require('../cdp');
const BASE = 'http://127.0.0.1:8820/', BLOG = 'http://127.0.0.1:8841';
const FIX = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'fixtures', 'eleduck', 'eleduck.json'), 'utf8'));
const API = 'https://svc.eleduck.com/api/v1/';
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('PASS', name); } else { fail++; console.log('FAIL', name, extra === undefined ? '' : JSON.stringify(extra).slice(0, 700)); } };

(async () => {
  const c = await connect(9444, { newShell: true });
  c.autoDialog(true);
  await c.send('Network.enable'); await c.send('Network.setCacheDisabled', { cacheDisabled: true });
  const J = expr => c.js(`(()=>{ const {state,idb,LS,render,refreshSubs,subscribeNow,feedItems,fetchLinkText,callFeed,feedBody,eleduckAddr,eleduckHtml}=window.__zt||{}; return eval(${JSON.stringify(expr)}); })()`);
  const wait = async (cond, ms = 12000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await J(cond)) return true; await sleep(250); } return false; };
  await fetch(BLOG + '/__reset');
  await c.desktop(1280, 900, 1);
  await c.goto('about:blank', 200); await c.clearSite('http://127.0.0.1:8820'); await c.goto(BASE + '?lang=zh&shell=2', 0); await sleep(1500);
  await J(`localStorage.setItem('archive.intro','1'); localStorage.setItem('archive.ver', JSON.stringify('2026-10-22')); localStorage.setItem('archive.dirIntroOff','1'); localStorage.setItem('archive.guideTipOff','1')`);
  await c.goto(BASE + '?lang=zh&shell=2', 0); await sleep(2500);

  // Eleduck's API is answered from the fixture; what the page asks the service ("/api/feed") is recorded; "mode" switches a failure on.
  await c.js(`(()=>{
    const FIX=${JSON.stringify(FIX)}, API=${JSON.stringify(API)};
    window.__ele={log:[], feed:[], mode:''};
    window.__realFetch=window.fetch;
    window.fetch=(url,opt)=>{
      const u=String(url);
      if(u.startsWith(API)){
        window.__ele.log.push({url:u.slice(API.length), credentials:opt&&opt.credentials, headers:Object.keys((opt&&opt.headers)||{})});
        if(window.__ele.mode==='down') return Promise.reject(new TypeError('Failed to fetch'));
        const p=u.slice(API.length); let status=200, body=null, m;
        if(p==='categories') body=FIX.categories;
        else if((m=/^posts\\?category=(\\d*)&sort=-published_at&page=(\\d+)$/.exec(p))) body=FIX.posts[(m[1]||'all')+':'+m[2]] || {posts:[],pager:{next_page:null}};
        else if((m=/^posts\\/([A-Za-z0-9_-]+)$/.exec(p))) { body=FIX.details[m[1]]; if(!body) status=404; }
        else status=404;
        return Promise.resolve({ok:status===200, status, json:async()=>body});
      }
      if(u.endsWith('/api/feed')){
        try{ window.__ele.feed.push(JSON.parse(opt.body)); }catch(e){}
        if(window.__ele.mode==='servicedown') return Promise.resolve({ok:false,status:500,json:async()=>null});
      }
      return window.__realFetch(url,opt);
    };
  })()`);
  const ele = () => c.js(`JSON.parse(JSON.stringify(window.__ele))`);
  const openAdd = () => J(`document.querySelectorAll('dialog[open]').forEach(d=>d.close()); document.querySelector('#addBtn').click(); document.querySelector('[data-atab="sub"]').click()`);
  const find = async url => { await J(`(()=>{ const e=document.querySelector('#fsUrl'); e.value=${JSON.stringify(url)}; e.dispatchEvent(new Event('input')); document.querySelector('#fsFind').click(); })()`); await wait(`document.querySelector('#fsFind').textContent!=='查找中…' && (!document.querySelector('#fsResult').hidden || !document.querySelector('#fsMsg').hidden)`, 8000); await sleep(150); };
  const FEED4 = API + 'posts?category=4&sort=-published_at&page=1';

  // ------------------------------------------------ finding it
  await openAdd(); await find('rsshub://eleduck/posts/4');
  const card = await J(`document.querySelector('#fsResult').textContent`);
  ok('rsshub://eleduck/posts/4 is found: the card names the category and lists the newest posts', /电鸭社区 · 访谈故事/.test(card) && card.includes('一个独立开发者的第三年') && card.includes('从大厂到远程'), card);
  ok('…there is a button to subscribe, but none for sending it to the public review (the service could not read it)', await J(`!document.querySelector('#fsGo').hidden && document.querySelector('#fsPublicSubmit').hidden && !/公开/.test(document.querySelector('#fsResult').textContent)`));
  let e = await ele();
  ok('…it was found without the service: nothing was sent to /api/feed', e.feed.length === 0, e.feed);
  ok('…the browser asked Eleduck plainly: the categories and the newest page, no credentials, no header but Accept', e.log.length === 2 && e.log[0].url === 'categories' && /^posts\?category=4&sort=-published_at&page=1$/.test(e.log[1].url) && e.log.every(x => x.credentials === 'omit' && x.headers.join() === 'Accept'), e.log);

  await find('rsshub://eleduck/posts/999');
  ok('a category that does not exist says so, and offers nothing to subscribe to', await J(`/没有这个分类/.test(document.querySelector('#fsMsg').textContent) && document.querySelector('#fsGo').hidden`), await J(`document.querySelector('#fsMsg').textContent`));
  await J(`window.__ele.log.length=0`);
  await find('rsshub://eleduck/posts');
  ok('without a category it is all of Eleduck: the name has no category, and the categories were not asked for', await J(`document.querySelector('#fsResult h3').textContent`) === '电鸭社区' && !(await ele()).log.some(x => x.url === 'categories'), [await J(`document.querySelector('#fsResult h3').textContent`), (await ele()).log]);
  await J(`window.__ele.mode='down'`); await find('rsshub://eleduck/posts/4');
  ok('with Eleduck unreachable the card is not shown and the reason is', await J(`document.querySelector('#fsResult').hidden && document.querySelector('#fsMsg').textContent.length>8`), await J(`document.querySelector('#fsMsg').textContent`));
  await J(`window.__ele.mode=''`);

  // ------------------------------------------------ subscribing
  await find('rsshub://eleduck/posts/4');
  await J(`window.__ele.log.length=0; window.__ele.feed.length=0; document.querySelector('#fsGo').click()`);
  ok('subscribing keeps the address the page recognises again (Eleduck\'s API address of that category)', await wait(`state.cols.some(c=>c.feed && c.feed.url===${JSON.stringify(FEED4)})`));
  ok('the first reading gives all five posts (two pages: a new subscription asks for 200)', await wait(`feedItems(state.cols.find(x=>x.feed&&x.feed.url===${JSON.stringify(FEED4)})).length===5`), await J(`state.items.filter(x=>x.feed===${JSON.stringify(FEED4)}).length`));
  const items = await J(`state.items.filter(x=>x.feed===${JSON.stringify(FEED4)}).sort((a,b)=>String(b.date).localeCompare(String(a.date))).map(x=>({url:x.url,title:x.title,date:x.date,kw:x.keywords,unread:!!x.unread,summary:x.summary,from:x.from}))`);
  ok('each post is a link to its page on eleduck.com, with date, category and tags, and it is not "new" (the first reading)',
    items.length === 5 && items[0].url === 'https://eleduck.com/posts/aB1cD2' && items[0].date === '2026-11-16' && items[0].kw.includes('访谈故事') && items[0].kw.includes('独立开发') && items.every(x => !x.unread) && items[0].from === 'eleduck.com', items[0]);
  e = await ele();
  ok('…none of it went through the service', e.feed.length === 0, e.feed);
  ok('a post without a summary still has its title, and the day is the one of Eleduck (+08:00)', items.find(x => x.url.endsWith('iJ5kL6')) && items.find(x => x.url.endsWith('iJ5kL6')).date === '2026-11-14', items.map(x => x.date));
  await openAdd(); await find('rsshub://eleduck/posts/4');
  ok('the same address again is refused as a duplicate', await J(`document.querySelector('#fsGo').disabled`));
  await J(`document.querySelectorAll('dialog[open]').forEach(d=>d.close())`);

  // ------------------------------------------------ a refresh next to a subscription the service reads
  const BLOGFEED = BLOG + '/blog/feed.xml';
  await J(`subscribeNow('Blog', ${JSON.stringify(BLOGFEED)}, ${JSON.stringify(BLOG + '/blog/')})`);
  ok('a subscription of an ordinary feed is read by the service as before', await wait(`state.cols.some(c=>c.feed&&c.feed.url===${JSON.stringify(BLOGFEED)}) && feedItems(state.cols.find(x=>x.feed&&x.feed.url===${JSON.stringify(BLOGFEED)})).length>0`));
  await J(`window.__ele.log.length=0; window.__ele.feed.length=0`);
  await J(`refreshSubs({force:true,manual:true})`); await sleep(2500);
  e = await ele();
  const asked = e.feed.filter(b => b.action === 'update').flatMap(b => b.feeds.map(f => f.url));
  ok('a refresh of both: the service is asked for the blog only, Eleduck is read by the browser (one page)', asked.length === 1 && asked[0] === BLOGFEED && e.log.length === 1 && e.log[0].url === 'posts?category=4&sort=-published_at&page=1', { asked, log: e.log });
  ok('…both are marked as read fresh, without an error', await J(`state.cols.filter(x=>x.feed).every(x=>!x.feed.error && x.feed.checked>0)`), await J(`state.cols.filter(x=>x.feed).map(x=>x.feed.error)`));
  await J(`window.__ele.mode='servicedown'; window.__ele.log.length=0`);
  await J(`state.cols.filter(x=>x.feed).forEach(x=>{ x.feed.checked=0; x.feed.tried=0; })`);
  await J(`refreshSubs({force:true})`); await sleep(2500);
  ok('when the service fails, Eleduck is still refreshed and only the other subscription has the error', await J(`(()=>{ const el=state.cols.find(x=>x.feed&&x.feed.url===${JSON.stringify(FEED4)}), bl=state.cols.find(x=>x.feed&&x.feed.url===${JSON.stringify(BLOGFEED)}); return !el.feed.error && el.feed.checked>0 && !!bl.feed.error; })()`), await J(`state.cols.filter(x=>x.feed).map(x=>x.feed.error)`));
  await J(`window.__ele.mode=''`);
  await J(`document.querySelector('#colManage').click()`); await sleep(600);
  ok('in the window of the collections the row of Eleduck has no "send for public review", the other has', await J(`(()=>{ const rows=[...document.querySelectorAll('#colList .col-item.is-feed')]; const el=rows.find(r=>r.textContent.includes('eleduck.com')), bl=rows.find(r=>!r.textContent.includes('eleduck.com')); return !!el && !el.querySelector('[data-source-submit]') && !!bl && !!bl.querySelector('[data-source-submit]'); })()`));
  await J(`document.querySelectorAll('dialog[open]').forEach(d=>d.close())`);

  // ------------------------------------------------ reading a post
  const it = items[0];
  const d = await J(`callFeed({action:'read', url:${JSON.stringify(it.url)}})`);
  ok('a post is read in the browser: title, language, the address, and no more than the text', d.ok === true && d.kind === 'article' && d.title === '一个独立开发者的第三年' && d.lang === 'zh' && d.url === it.url, d);
  const html = d.content || '';
  ok('…nothing that runs: no script, frame, event attribute, style attribute, unknown tag; the text of the unknown tag stays', !/<script|<iframe|<custom-tag|onerror|onclick|style=/i.test(html) && html.includes('自定义标签里的字') && html.includes('第一段'), html);
  const okTag = (/<a [^>]*href="https:\/\/example\.com\/ok"[^>]*>/.exec(html) || [''])[0];
  ok('…links: a javascript: link loses its address, an https link keeps it and opens elsewhere', !/javascript:/i.test(html) && /<a>坏链接<\/a>/.test(html) && okTag.includes('target="_blank"') && okTag.includes('rel="noopener noreferrer nofollow"'), html);
  ok('…pictures: an https one stays (lazy, no referrer), an http one goes', /<img [^>]*src="https:\/\/img\.example\.cn\/a\.png"/.test(html) && /referrerpolicy="no-referrer"/.test(html) && !/insecure\.example/.test(html), html);
  ok('…the first heading, which is the title, is not repeated; a table keeps its cell span', !/<h1/.test(html) && /colspan="2"/.test(html), html);
  ok('…and nothing ran in the page', await J(`typeof window.__pwn==='undefined'`));
  const body = await J(`feedBody({id:'x',url:${JSON.stringify(it.url)},title:'t',content:${JSON.stringify(html)}})`);
  ok('the reader shows it (the reader\'s own cleaning follows), with the link to the original', /第一段/.test(body) && /href="https:\/\/eleduck\.com\/posts\/aB1cD2"/.test(body) && !/<script/i.test(body), body.slice(0, 300));
  ok('a post that is gone, one that needs a subscription and an empty one say why (the reasons the page knows)',
    (await J(`callFeed({action:'read',url:'https://eleduck.com/posts/gone001'})`)).reason === 'gone'
    && (await J(`callFeed({action:'read',url:'https://eleduck.com/posts/pAy001'})`)).reason === 'paywall'
    && (await J(`callFeed({action:'read',url:'https://eleduck.com/posts/emp001'})`)).reason === 'empty');
  const stored = await J(`fetchLinkText(state.items.find(x=>x.url===${JSON.stringify(it.url)}))`);
  ok('the page\'s own way of reading a saved link (fetchLinkText) gets the same text, without asking the service', stored.ok === true && stored.content.includes('第一段') && !(await ele()).feed.some(b => b.action === 'read' && /eleduck\.com/.test(String(b.url))), (await ele()).feed);

  // ------------------------------------------------ which addresses are Eleduck's
  const A = u => J(`eleduckAddr(${JSON.stringify(u)})`);
  ok('addresses: the route, the same route on a RSSHub, our own API address; not other routes, not another site, not a bad category',
    (await A('rsshub://eleduck/posts')).cid === '' && (await A('rsshub://eleduck/posts/4')).cid === '4' && (await A('https://adminbook.zhitree.cn/rsshub/eleduck/posts/33')).cid === '33' && (await A(FEED4)).cid === '4'
    && (await A('rsshub://eleduck/jobs')) === null && (await A('rsshub://eleduck/posts/abc')) === null && (await A('https://example.com/eleduck/posts/4')) === null && (await A('https://svc.eleduck.com/api/v1/posts?category=x')) === null
    && (await A('rsshub://v2ex/tab/jobs')) === null);
  ok('no error is left on the subscriptions of the demo that had no reason for one (Eleduck\'s)', await J(`!state.cols.find(x=>x.feed&&x.feed.url===${JSON.stringify(FEED4)}).feed.error`));
  console.log(`\n${pass} passed, ${fail} failed`);
  c.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('FAIL (crash)', e && e.stack || e); process.exit(2); });
