// e2e: a link pasted into "添加 → 订阅" gives a list of what can be followed there (the service's action "options"), and the reader chooses; the choice goes through the usual lookup.
// The service's answers are made up here (the page's fetch is told what "options" and "discover" answer for each link); what is checked: the list, the sorting the service did, the tags (may need a login,
// needs a login, not supported), the folding after six, the way back, a failed read, the platform's other options, one thing only (the usual lookup, as before), nothing found, an old service, subscribing.
// (demo app :8820, fake services :8840, headless Edge :9444)
const fs = require('fs');
const path = require('path');
const { connect, sleep } = require('../cdp');
const BASE = 'http://127.0.0.1:8820/';
const REC = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'fixtures', 'wizard', 'recipes.json'), 'utf8'));
const SHOTS = path.join(__dirname, '..', 'shots');
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('PASS', name); } else { fail++; console.log('FAIL', name, extra === undefined ? '' : JSON.stringify(extra).slice(0, 700)); } };

(async () => {
  const c = await connect(9444, { newShell: true });
  c.autoDialog(true);
  const J = expr => c.js(`(()=>{ const {state,wz}=window.__zt||{}; return eval(${JSON.stringify(expr)}); })()`);
  const wait = async (cond, ms = 10000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await J(cond)) return true; await sleep(200); } return false; };
  await c.goto('about:blank', 200); await c.clearSite('http://127.0.0.1:8820'); await c.goto(BASE + '?lang=zh&shell=2', 0); await sleep(1500);
  await J(`localStorage.setItem('archive.intro','1'); localStorage.setItem('archive.ver', JSON.stringify('2026-10-22')); localStorage.setItem('archive.dirIntroOff','1'); localStorage.setItem('archive.guideTipOff','1')`);
  await c.goto(BASE + '?lang=zh&shell=2', 0); await sleep(2500);
  await c.desktop(1280, 900, 1);

  await c.js(`(()=>{
    const REC=${JSON.stringify(REC)};
    const O=(zh,en,address,source,auth)=>({name:{zh,en},address,source,auth});
    const MANY=[O('用户的帖子',"A user's posts",'rsshub://ex/user/zed','recipe','none'),O('User likes','User likes','rsshub://ex/likes/zed','radar','none'),O('User followers','User followers','rsshub://ex/followers/zed','radar','none'),
      O('User starred','User starred','rsshub://ex/starred/zed','radar','maybe'),O('User broken','User broken','rsshub://ex/broken/zed','radar','none'),O('我的收藏','Mine','rsshub://ex/mine/zed','recipe','instance'),
      O('User article','User article','rsshub://ex/article/zed','radar','unsupported'),O('User coins','User coins','rsshub://ex/coin/zed','radar','none')];
    window.__op={options:[], feed:[]};
    window.__realFetch=window.fetch;
    const reply=(status,body)=>Promise.resolve({ok:status>=200&&status<300,status,json:async()=>body});
    window.fetch=(url,opt)=>{
      const u=String(url);
      if(/\\/recipes\\/recipes\\.json$/.test(u)) return reply(200,JSON.parse(JSON.stringify(REC)));
      if(u.endsWith('/api/feed')){
        let b={}; try{ b=JSON.parse(opt.body); }catch(e){}
        if(b.action==='options'){
          window.__op.options.push(b.url);
          if(/ex\\.example\\/u\\/zed/.test(b.url)) return reply(200,{ok:true,kind:'options',host:'ex.example',site:{id:'blog',name:{zh:'示例博客',en:'Sample Blog'}},options:MANY,more:0});
          if(/single/.test(b.url)) return reply(200,{ok:true,kind:'options',host:'x.example',site:null,options:[O('Posts','Posts','https://x.example/feed.xml','page','none')],more:0});
          if(/loginonly/.test(b.url)) return reply(200,{ok:true,kind:'options',host:'y.example',site:null,options:[O('Private','Private','rsshub://y/private/1','radar','instance')],more:0});
          if(/oldservice/.test(b.url)) return reply(400,{ok:false,error:'request',message:'请求格式不对'});
          return reply(200,{ok:true,kind:'none'});
        }
        window.__op.feed.push(b);
        if(b.action==='discover'){
          if(/broken/.test(b.url)) return reply(422,{ok:false,error:'rsshub_unavailable',message:'RSSHub 暂时无法读取此来源，请检查订阅地址或稍后重试。',message_en:'x'});
          return reply(200,{ok:true,kind:'feed',feed:b.url,home:'https://ex.example/',title:'读到的 '+b.url.replace(/^[a-z]+:\\/\\//,''),found:3,items:[{title:'第一篇',url:'https://ex.example/1',date:'2026-11-17'}],etag:'',modified:''});
        }
        return reply(200,{ok:true,results:[]});
      }
      return window.__realFetch(url,opt);
    };
  })()`);
  const op = () => c.js(`JSON.parse(JSON.stringify(window.__op))`);
  const openAdd = () => J(`document.querySelectorAll('dialog[open]').forEach(d=>d.close()); document.querySelector('#addBtn').click(); document.querySelector('[data-atab="sub"]').click()`);
  const paste = async v => { await J(`(()=>{ const e=document.querySelector('#fsUrl'); e.value=${JSON.stringify(v)}; e.dispatchEvent(new Event('input')); document.querySelector('#fsFind').click(); })()`); await wait(`document.querySelector('#fsFind').textContent!=='正在查找…' && (!document.querySelector('#fsResult').hidden || !document.querySelector('#fsMsg').hidden)`, 8000); await sleep(200); };
  const click = sel => J(`document.querySelector(${JSON.stringify(sel)}).click()`);
  const rows = () => J(`[...document.querySelectorAll('#fsResult .wz-opt')].map(r=>({name:r.querySelector('.st-name').textContent, tag:(r.querySelector('.st-sub')||{}).textContent||'', go:!!r.querySelector('[data-opt-go]'), want:!!r.querySelector('[data-opt-want]'), hidden: !!r.closest('details') && !r.closest('details').open}))`);
  const discovers = async () => (await op()).feed.filter(b => b.action === 'discover').map(b => b.url);

  // ------------------------------------------------ a link with many things to follow
  await openAdd(); await paste('https://ex.example/u/zed');
  ok('the service was asked about the link before anything was read', (await op()).options.join() === 'https://ex.example/u/zed' && (await discovers()).length === 0, await op());
  ok('a list is shown: the name of the platform the table knows, where the link is, and no card to subscribe yet', await J(`!document.querySelector('#fsResult').hidden && document.querySelector('#fsResult h3').textContent==='示例博客' && /ex\\.example\\/u\\/zed/.test(document.querySelector('#fsResult .fs-meta').textContent) && document.querySelector('#fsGo').hidden && document.querySelector('#wzBox').hidden`), await J(`document.querySelector('#fsResult').innerText.slice(0,200)`));
  const r1 = await rows();
  ok('the options are in the order the service gave them; the first six are open and the rest are folded', r1.length === 8 && r1[0].name === '用户的帖子' && r1.slice(0, 6).every(r => !r.hidden) && r1.slice(6).every(r => r.hidden) && /更多 2 个/.test(await J(`document.querySelector('#fsResult details summary').textContent`)), r1);
  ok('what may need a login is tried (a button, and says so); what needs a login is asked for ("希望支持授权"); what cannot be done has no button', r1[3].tag === '可能需要登录' && r1[3].go && r1[5].tag === '需要登录' && r1[5].want && !r1[5].go && r1[6].tag === '暂不支持' && !r1[6].go && !r1[6].want, [r1[3], r1[5], r1[6]]);
  ok('no sentence of explanation on it (a name, a small tag, a button)', await J(`[...document.querySelectorAll('#fsResult p')].every(p=>p.classList.contains('fs-meta') || p.querySelector('button'))`));
  await c.shot(path.join(SHOTS, 'options-1-list.png'));

  // ------------------------------------------------ choosing one
  await click('#fsResult [data-opt-go="1"]'); await wait(`!document.querySelector('#fsResult [data-opt-back]')===false`, 6000); await sleep(200);
  ok('the choice goes through the usual lookup of its address, and the usual card is shown', (await discovers()).join() === 'rsshub://ex/likes/zed' && await J(`/读到的 ex\\/likes\\/zed/.test(document.querySelector('#fsResult h3').textContent) && !document.querySelector('#fsGo').hidden`), await discovers());
  ok('…with a way back to the list', await J(`!!document.querySelector('#fsResult [data-opt-back]')`));
  await c.shot(path.join(SHOTS, 'options-2-card.png'));
  await click('#fsResult [data-opt-back]'); await sleep(150);
  ok('back shows the same list again (the service is not asked again)', (await rows()).length === 8 && (await op()).options.length === 1 && await J(`document.querySelector('#fsGo').hidden`));

  // ------------------------------------------------ one that cannot be read
  await click('#fsResult [data-opt-go="4"]'); await wait(`!document.querySelector('#fsMsg').hidden`, 6000); await sleep(200);
  ok('an option that cannot be read says so in words (not "check the address"), and the list is still there', await J(`/这个来源现在读不到（对方网站没有回应）/.test(document.querySelector('#fsMsg').textContent) && !/检查订阅地址/.test(document.querySelector('#fsMsg').textContent) && document.querySelectorAll('#fsResult .wz-opt').length===8 && document.querySelector('#fsGo').hidden`), await J(`document.querySelector('#fsMsg').textContent`));

  // ------------------------------------------------ the folded ones, and the rest of the platform
  await J(`document.querySelector('#fsResult details').open=true`);
  await click('#fsResult [data-opt-go="7"]'); await sleep(500);
  ok('a folded option can be chosen once the fold is opened', (await discovers()).slice(-1)[0] === 'rsshub://ex/coin/zed', await discovers());
  await click('#fsResult [data-opt-back]'); await sleep(150);
  ok('there is a way to all the options of the platform the table knows', await J(`/示例博客 · 全部选项/.test(document.querySelector('#fsResult [data-opt-site]').textContent)`));
  await click('#fsResult [data-opt-site]'); await sleep(300);
  ok('it opens the platform in the wizard (its options), the address box is emptied', await J(`document.querySelector('#fsUrl').value==='' && document.querySelector('#fsResult').hidden && document.querySelector('#wzBox h3') && document.querySelector('#wzBox h3').textContent==='示例博客'`), await J(`document.querySelector('#wzBox').innerHTML.slice(0,160)`));

  // ------------------------------------------------ subscribing from a choice
  await openAdd(); await paste('https://ex.example/u/zed'); await click('#fsResult [data-opt-go="2"]'); await wait(`!!document.querySelector('#fsResult [data-opt-back]')`, 6000); await sleep(200);
  await click('#fsGo');
  ok('subscribing keeps the address of the choice', await wait(`state.cols.some(c=>c.feed && c.feed.url==='rsshub://ex/followers/zed')`), await J(`state.cols.map(c=>c.feed&&c.feed.url)`));

  // ------------------------------------------------ one thing only, nothing, an old service, a login only
  await openAdd(); await J(`window.__op.feed.length=0`); await paste('https://x.example/single');
  ok('only one thing to try: no list, the usual lookup of the link that was pasted (as before)', (await discovers()).join() === 'https://x.example/single' && await J(`!document.querySelector('#fsResult').hidden && !!document.querySelector('#fsResult li') && !document.querySelector('#fsResult [data-opt-go]')`), await discovers());
  await openAdd(); await J(`window.__op.feed.length=0`); await paste('https://nothing.example/page');
  ok('nothing found: the usual lookup of the link', (await discovers()).join() === 'https://nothing.example/page');
  await openAdd(); await J(`window.__op.feed.length=0`); await paste('https://oldservice.example/');
  ok('a service without the action (it answers 400): the usual lookup of the link', (await discovers()).join() === 'https://oldservice.example/');
  await openAdd(); await J(`window.__op.feed.length=0`); await paste('https://y.example/loginonly');
  const r2 = await rows();
  ok('one thing that needs a login is still a list (so that it can be asked for), not a failed lookup', r2.length === 1 && r2[0].want && !r2[0].go && (await discovers()).length === 0, r2);
  await click('#fsResult [data-opt-want]'); await sleep(300);
  ok('"希望支持授权" asks nothing of the service and goes to the feedback (or says it is not available)', (await discovers()).length === 0 && await J(`!document.querySelector('#fsMsg').hidden || document.querySelector('#fsUrl').offsetParent===null`));

  // ------------------------------------------------ what does not ask
  await openAdd(); const before = (await op()).options.length;
  await paste('rsshub://ex/user/zed'); await paste('hello world'); await paste('https://svc.eleduck.com/api/v1/posts?category=4&sort=-published_at&page=1');
  ok('an rsshub:// address, a few words and the API address of Eleduck are not asked about', (await op()).options.length === before, (await op()).options);

  console.log(`\n${pass} passed, ${fail} failed`);
  c.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('FAIL (crash)', e && e.stack || e); process.exit(2); });
