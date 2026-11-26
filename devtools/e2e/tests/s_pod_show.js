// e2e: 听什么 is ONE row of three tabs, 推荐 | 榜单 | 播客 (no 音乐 | 播客 switch), and a show of the podcast tab has a page: the episodes of its feed, the newest first, ten and ten more on a tap,
// "继续收听" (the episode begun last on that show, the next newer one when it was heard to the end), the show is looked up by its name from a row of a list (found or not), and a way back.
// (demo app :8820, fake services :8840 and :8843 (a show of 25 episodes at /long.xml), with /__listen?v2=1; headless Edge)
const { connect, sleep } = require('../cdp');
const BASE = 'http://127.0.0.1:8820/', SVC = 'http://127.0.0.1:8840';
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('PASS', name); } else { fail++; console.log('FAIL', name, extra === undefined ? '' : JSON.stringify(extra).slice(0, 800)); } };

(async () => {
  const c = await connect(9444);
  c.autoDialog(true, []);
  const errs = [];
  c.on(m => { if (m.method === 'Runtime.exceptionThrown') errs.push(JSON.stringify(m.params.exceptionDetails.exception && m.params.exceptionDetails.exception.description || m.params.exceptionDetails.text).slice(0, 300)); });
  await c.send('Network.enable'); await c.send('Network.setCacheDisabled', { cacheDisabled: true });
  await c.send('Page.addScriptToEvaluateOnNewDocument', { source: "window.__ZT_APPLE='http://127.0.0.1:8840/apple';" });          // (Apple's public directory is the fake one of the rig)
  const J = expr => c.js(`(()=>{ const {state,LS,pl,plAudio,render}=window.__zt||{}; return eval(${JSON.stringify(expr)}); })()`);
  const waitFor = async (expr, ms = 9000) => { const t0 = Date.now(); for (;;) { let v = false; try { v = await J(expr); } catch (e) { /* the page is busy */ } if (v || Date.now() - t0 > ms) return v; await sleep(100); } };
  const svc = q => fetch(SVC + '/__listen?mode=ok&' + q).then(r => r.json());
  let shell2 = false;          // (the phone is tried in the new shell, the one every visitor has: the old one has no "sh-phone" and hides what the rules of the phone get wrong)
  const fresh = async (q = 'v2=1', lang = 'zh') => {
    await svc('reset=1&' + q);
    await c.goto('about:blank', 200); await c.clearSite('http://127.0.0.1:8820'); await c.goto(BASE + '?lang=' + lang, 1200);
    await J(`localStorage.setItem('archive.intro','1'); localStorage.setItem('archive.ver','"2026-10-22"'); localStorage.setItem('archive.dirIntroOff','1'); localStorage.setItem('archive.guideTipOff','1'); ${shell2 ? `localStorage.setItem('archive.shell','"2"');` : ''}`);
    await c.goto(BASE + '?lang=' + lang, 2500);
    await J(`document.querySelector('[data-space="dir"]').click()`); await sleep(1200);
    await waitFor(`document.querySelector('#cats [data-dlisten]')`, 8000);
    await J(`document.querySelector('#cats [data-dlisten]').click()`);
    await waitFor(`document.querySelector('#lpRoot .lp-tabs')`, 9000); await sleep(300);
  };
  const tabs = () => J(`[...document.querySelectorAll('#lpRoot .lp-bar .lp-tab')].map(b=>b.textContent+(b.getAttribute('aria-selected')==='true'?'*':'')).join('|')`);
  const toPodcasts = async () => { await J(`document.querySelector('#lpRoot .lp-tab[data-lp-mode="podcast"]').click()`); await waitFor(`document.querySelector('#lpRoot .lp-podside')`, 6000); await sleep(300); };
  const type = async (text, enter) => { await J(`(()=>{ const i=document.querySelector('#q'); i.focus(); i.value=${JSON.stringify(text)}; i.dispatchEvent(new Event('input',{bubbles:true})); ${enter ? "i.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));" : ''} })()`); };
  const eps = () => J(`[...document.querySelectorAll('#lpRoot .lp-show .ls-row .ls-t')].map(b=>b.textContent)`);
  await c.desktop(1280, 900, 1);

  // ------------------------------------------------ the second level of 听什么
  await fresh();
  ok('听什么 has ONE row of tabs, 推荐 | 榜单 | 播客, 推荐 on; the switch 音乐 | 播客 is gone', (await tabs()) === '推荐*|榜单|播客' && await J(`!document.querySelector('#lpRoot .lp-modes')`), await tabs());
  await J(`document.querySelector('#lpRoot .lp-tab[data-lp-tab="chart"]').click()`); await sleep(500);
  ok('榜单 is on, still the same three tabs', (await tabs()) === '推荐|榜单*|播客', await tabs());
  await toPodcasts();
  ok('播客 is on: the same row of tabs (the podcast lists under it); NO sort and NO cards / rows button; the focus button is the one of the music side, at the right end of the row; the lists have no "专注" of their own', (await tabs()) === '推荐|榜单|播客*' && await J(`!!document.querySelector('#lpRoot .lp-podside') && !document.querySelector('#lpRoot .lp-sort, #lpRoot .lp-view, #lpRoot .lp-ctl, #lpRoot [data-lp-focus]') && !!document.querySelector('#lpRoot .lp-bar .lp-aud[data-lp-focus-open]') && !document.querySelector('#lpRoot .lp-grid, #lpRoot .lp-sc')`), await tabs());
  ok('the lists are a column at the left (a strip on a phone) in groups, the episodes of the list that is on at the right: the same two panes as the music side; no chips of lists any more', await J(`(()=>{ const d=document.querySelector('#lpRoot .lp-dt'), s=d && d.querySelector('.lp-podside'), m=d && d.querySelector('.lp-dt-main'); if(!s || !m) return false; const rs=s.getBoundingClientRect(), rm=m.getBoundingClientRect(); return rs.right<=rm.left+1 && getComputedStyle(s).flexDirection==='column' && s.querySelectorAll('.lp-sg').length>=3 && s.querySelectorAll('.lp-si').length>=5 && !!s.querySelector('.lp-si[aria-current="true"]') && !document.querySelector('#lpRoot .lp-strip, #lpRoot .lp-ch') && !!m.querySelector('.ls-row'); })()`));
  const dtTop0 = await J(`Math.round(document.querySelector('#lpRoot .lp-dt').getBoundingClientRect().top)`);          // (where the two panes begin when nothing was heard yet)
  ok('the column of lists begins with "继续收听" (in its own group "我的"); nothing heard yet: no episode at the top', await J(`(()=>{ const f=document.querySelector('#lpRoot .lp-podside .lp-si'); return !!f && f.dataset.psHist!==undefined && f.querySelector('.lp-sn').textContent.trim()==='继续收听' && !document.querySelector('#lpRoot .lp-last, #lpRoot .lp-resume'); })()`));
  ok('a row of an episode has "⋯" and no link to the page of Apple', await J(`(()=>{ const r=document.querySelectorAll('#lpRoot .lp-dt-main .ls-row'); return r.length>0 && [...r].every(x=>!!x.querySelector('.ls-more') && !x.querySelector('.ls-src')); })()`));
  await J(`document.querySelector('#lpRoot .lp-bar .lp-aud').click()`); await sleep(900);
  ok('the focus button opens the focus mode (with the episodes of the list)', await J(`!!document.querySelector('dialog[open]')`));
  await J(`document.querySelector('dialog[open]') && document.querySelector('dialog[open]').close()`); await sleep(300);
  await fresh(); await toPodcasts();          // (the focus mode took the list into the bar: the rest of the test starts from a clean page)
  await J(`document.querySelector('#lpRoot .lp-tab[data-lp-tab="rec"]').click()`); await sleep(500);
  ok('a tap on 推荐 goes back to the music side', (await tabs()) === '推荐*|榜单|播客' && await J(`!document.querySelector('#lpRoot .lp-podside')`), await tabs());

  // ------------------------------------------------ a show found by search: its page
  await toPodcasts();
  await type('long', true);
  await waitFor(`document.querySelectorAll('#lpSrRes .ps-row').length===1`, 9000);
  await J(`document.querySelector('#lpSrRes .ps-row .ps-tx').click()`);
  ok('a tap on the name of a show of a search opens its page: the first ten episodes, the newest first, with the day after each', await waitFor(`document.querySelectorAll('#lpRoot .lp-show .ls-row').length===10`, 12000) && (await eps())[0] === 'Long ep 25' && (await eps())[9] === 'Long ep 16', await eps());
  ok('the head of the page: the way back, the cover, the name, "25 episodes"; "播放最新一期" and "订阅"; no name of the show repeated on a row, the day of the episode instead', await J(`(()=>{ const p=document.querySelector('#lpRoot .lp-show'); return !!p.querySelector('[data-ps-back]') && p.querySelector('.lp-show-h b').textContent==='Long Podcast' && /25/.test(p.querySelector('.lp-show-h .ps-m').textContent) && !!p.querySelector('[data-ps-latest]') && !!p.querySelector('[data-ps-sub2]') && !p.querySelector('.ls-w') && /^\\d\\d-\\d\\d$/.test(p.querySelector('.ls-row .ls-x').textContent.trim()); })()`));
  ok('"更多单集" gives ten more (twenty)', await J(`!!document.querySelector('#lpRoot [data-ps-more]')`) && (await J(`document.querySelector('#lpRoot [data-ps-more]').click(), 1`), await waitFor(`document.querySelectorAll('#lpRoot .lp-show .ls-row').length===20`, 6000)), await eps());
  await J(`document.querySelector('#lpRoot [data-ps-more]').click()`);
  ok('...and again: the last five (25) and the button is gone (the feed has no more)', await waitFor(`document.querySelectorAll('#lpRoot .lp-show .ls-row').length===25 && !document.querySelector('#lpRoot [data-ps-more]')`, 9000), await J(`document.querySelectorAll('#lpRoot .lp-show .ls-row').length`));
  await J(`document.querySelector('#lpRoot [data-ps-back]').click()`); await sleep(300);
  ok('the way back leads to the results of the search', await J(`!document.querySelector('#lpRoot .lp-show') && document.querySelectorAll('#lpSrRes .ps-row').length===1`));

  // ------------------------------------------------ carry on
  await J(`document.querySelector('#lpSrRes .ps-row .ps-tx').click()`);
  await waitFor(`document.querySelectorAll('#lpRoot .lp-show .ls-row').length===10`, 12000);
  await J(`document.querySelectorAll('#lpRoot .lp-show .ls-row .ls-main')[3].click()`);
  ok('a tap on an episode plays it (the episodes of the page are the list of the bar)', await waitFor(`pl.q.length>=7 && plAudio.currentTime>0.05 && /Long ep 22/.test((state.tmp.get(pl.q[pl.i])||{}).title||'')`, 9000), [await J(`pl.q.length`), await J(`plAudio.currentTime`)]);
  await J(`plAudio.pause()`);
  await J(`document.querySelector('#lpRoot [data-ps-back]').click()`); await sleep(300);
  await J(`document.querySelector('#lpSrRes .ps-row .ps-tx').click()`);
  await waitFor(`document.querySelectorAll('#lpRoot .lp-show .ls-row').length===10`, 12000);
  ok('back on the show: "继续：Long ep 22" is the main button (the episode begun last), "听最新" and "从头听" are the small ones', await J(`(()=>{ const b=document.querySelector('#lpRoot [data-ps-cont]'); return !!b && b.classList.contains('primary') && /Long ep 22/.test(b.textContent) && !!document.querySelector('#lpRoot [data-ps-first]') && !document.querySelector('#lpRoot [data-ps-latest].primary'); })()`), await J(`document.querySelector('#lpRoot .lp-show-acts').textContent`));
  await J(`document.querySelector('#lpRoot [data-ps-cont]').click()`);
  ok('"继续" plays that episode', await waitFor(`pl.i>=0 && /Long ep 22/.test((state.tmp.get(pl.q[pl.i])||{}).title||'') && plAudio.currentTime>0.05`, 9000), await J(`pl.i>=0 ? (state.tmp.get(pl.q[pl.i])||{}).title : ''`));
  await J(`plAudio.pause()`);
  await J(`document.querySelector('#lpRoot [data-ps-back]').click()`); await sleep(300);
  await J(`document.querySelector('#lpRoot [data-lp-sback]').click()`); await sleep(600);
  ok('a wide screen shows nothing at the top for it (the one episode at the top is the phone\'s): the two panes begin where they began before; "继续收听" in the column has a dot (there is something to carry on with)', await J(`(()=>{ const c=document.querySelector('#lpRoot .lp-last'); return (!c || getComputedStyle(c).display==='none') && !document.querySelector('#lpRoot .lp-resume') && Math.round(document.querySelector('#lpRoot .lp-dt').getBoundingClientRect().top)===${dtTop0} && !!document.querySelector('#lpRoot .lp-podside [data-ps-hist] .lp-dot'); })()`), [dtTop0, await J(`Math.round(document.querySelector('#lpRoot .lp-dt').getBoundingClientRect().top)`)]);
  await J(`document.querySelector('#lpRoot [data-ps-hist]').click()`); await sleep(500);
  ok('"继续收听" in the column opens the record at the right: "收听记录", every episode that was begun (one that was begun twice is one row); the column keeps its lists and says where we are', await J(`(()=>{ const h=document.querySelector('#lpRoot .lp-hist'); if(!h) return false; const r=[...h.querySelectorAll('.ls-row .ls-t')].map(e=>e.textContent); return h.querySelector('h3').textContent==='收听记录' && r.length===1 && /Long ep 22$/.test(r[0]) && document.querySelector('#lpRoot .lp-podside [aria-current="true"]').dataset.psHist!==undefined && document.querySelectorAll('#lpRoot .lp-podside [data-lp-g]').length>=5; })()`), await J(`[...document.querySelectorAll('#lpRoot .lp-hist .ls-row .ls-t')].map(e=>e.textContent)`));
  await J(`document.querySelector('#lpRoot .lp-hist .ls-row .ls-main').click()`);
  ok('a row of the record plays that episode', await waitFor(`plAudio.currentTime>0.05 && /Long ep 22/.test((state.tmp.get(pl.q[pl.i])||{}).title||'')`, 9000));
  await J(`plAudio.pause()`);
  await J(`(()=>{ const h=LS.get('psHist',[]), e=Object.assign({}, h[0], {id:h[0].id+'-b', title:'Long ep 25', at:Date.now()+1}); LS.set('psHist',[e].concat(h)); const m=LS.get('plProg',{}); m['tmp:ls:'+e.id]=[10,10,1]; m['tmp:ls:'+h[0].id]=[6,12,0]; LS.set('plProg',m); })()`);
  await J(`document.querySelector('#lpRoot [data-lp-g]').click()`); await sleep(400);
  await J(`document.querySelector('#lpRoot [data-ps-hist]').click()`); await sleep(500);
  ok('the record marks its episodes: the one to carry on with ("继续", a colour, "听到 50%", a thin line of how far); one heard to the end is quiet ("✓ 已听完", dimmed)', await J(`(()=>{ const r=[...document.querySelectorAll('#lpRoot .lp-hist .ls-row')]; if(r.length!==2) return false; const done=r[0], cont=r[1]; return done.classList.contains('ls-done') && /已听完/.test(done.textContent) && !done.querySelector('.ls-cont-b') && cont.classList.contains('ls-cont') && cont.classList.contains('ls-part') && /^继续/.test(cont.querySelector('.ls-t').textContent) && /听到 50%/.test(cont.textContent) && getComputedStyle(cont.querySelector('.ls-prog')).width!=='0px' && getComputedStyle(cont).boxShadow!=='none' && getComputedStyle(done.querySelector('.ls-t')).color!==getComputedStyle(cont.querySelector('.ls-t')).color; })()`), await J(`[...document.querySelectorAll('#lpRoot .lp-hist .ls-row')].map(r=>r.className+' | '+r.textContent.slice(0,60))`));
  await J(`document.querySelector('#lpRoot .lp-podside [data-lp-g]').click()`); await sleep(600);
  ok('a list of the column takes the record away: the list is at the right again', await J(`!document.querySelector('#lpRoot .lp-hist') && !!document.querySelector('#lpRoot .lp-dt-main .ls-row') && document.querySelector('#lpRoot .lp-podside [aria-current="true"]').dataset.lpG!==undefined`));
  await type('long', true); await waitFor(`document.querySelectorAll('#lpSrRes .ps-row').length===1`, 9000);
  await J(`document.querySelector('#lpSrRes .ps-row .ps-tx').click()`);
  await waitFor(`document.querySelectorAll('#lpRoot .lp-show .ls-row').length===10`, 12000);
  await J(`(()=>{ const m=LS.get('plProg',{}); m['tmp:ls:'+LS.get('psLast',{})[Object.keys(LS.get('psLast',{}))[0]].id]=[10,10,1]; LS.set('plProg',m); })()`);          // (the episode was heard to the end)
  await J(`document.querySelector('#lpRoot [data-ps-back]').click()`); await sleep(300);
  await J(`document.querySelector('#lpSrRes .ps-row .ps-tx').click()`);
  await waitFor(`document.querySelectorAll('#lpRoot .lp-show .ls-row').length===10`, 12000);
  ok('an episode that was heard to the end: "carry on" is the next one, the newer one ("Long ep 23")', await J(`(()=>{ const b=document.querySelector('#lpRoot [data-ps-cont]'); return !!b && /Long ep 23/.test(b.textContent); })()`), await J(`document.querySelector('#lpRoot .lp-show-acts').textContent`));

  // ------------------------------------------------ a show found by its name, from a row of a list
  await fresh();
  await toPodcasts();
  await J(`[...document.querySelectorAll('#lpRoot .lp-podside .lp-si')].find(b=>b.querySelector('.lp-sn').textContent.trim()==='悬疑怪谈').click()`);
  await waitFor(`document.querySelectorAll('#lpRoot .ls-row').length>=8`, 8000);
  ok('on a row of an episode the name of the show is a link, and the day of the episode is after it', await J(`(()=>{ const r=document.querySelector('#lpRoot .ls-row'); return !!r.querySelector('.ls-w[data-pod-show]') && /^· \\d\\d-\\d\\d/.test(r.querySelector('.ls-x').textContent.trim()); })()`), await J(`document.querySelector('#lpRoot .ls-row .ls-m').outerHTML`));
  await J(`document.querySelectorAll('#lpRoot .ls-row .ls-w[data-pod-show]')[0].click()`);          // (the fake search finds "Story show ...1" and "...3", not "...0": the first row is not found, the second is)
  ok('a show that is not found by its name: it says so and stays on the list (nothing opens)', await waitFor(`/没有找到/.test(document.querySelector('#toast').textContent) && !document.querySelector('#lpRoot .lp-show')`, 9000), await J(`document.querySelector('#toast').textContent`));
  await J(`document.querySelectorAll('#lpRoot .ls-row .ls-w[data-pod-show]')[1].click()`);
  ok('a show that is found by its name (the same name): its page opens with its episodes', await waitFor(`document.querySelectorAll('#lpRoot .lp-show .ls-row').length===10`, 12000));
  await J(`document.querySelector('#lpRoot .lp-tab[data-lp-tab="chart"]').click()`); await sleep(400);
  ok('a tap on another tab leaves the show page', await J(`!document.querySelector('#lpRoot .lp-show')`));

  // ------------------------------------------------ a show of Xiaoyuzhou's kind (its feed gives a 403 page): Apple's directory has the episodes; the whole list, so "from the start" is there
  await fresh(); await toPodcasts();
  await J(`[...document.querySelectorAll('#lpRoot .lp-podside .lp-si')].find(b=>b.querySelector('.lp-sn').textContent.trim()==='悬疑怪谈').click()`);
  await waitFor(`document.querySelectorAll('#lpRoot .ls-row').length>=8`, 8000);
  await J(`document.querySelectorAll('#lpRoot .ls-row .ls-w[data-pod-show]')[3].click()`);
  ok('a row whose show has Apple\'s number: the show is asked of Apple\'s directory; its feed is the blocked kind, so the episodes come from Apple\'s directory: ten, the newest first; the head says how many (12)', await waitFor(`document.querySelectorAll('#lpRoot .lp-show .ls-row').length===10`, 12000) && (await eps())[0] === 'Story ep 12' && /12/.test(await J(`document.querySelector('#lpRoot .lp-show-h .ps-m').textContent`)), [await eps(), await J(`document.querySelector('#lpRoot .lp-show-h .ps-m').textContent`)]);
  ok('the buttons: "听最新 · 第 12 期" (main), "从头听 · 第 1 期", "订阅" (it can be followed: the RSSHub of the service makes a feed of a show of Xiaoyuzhou)', await J(`[...document.querySelectorAll('#lpRoot .lp-show-acts .btn')].map(b=>b.textContent.trim()+(b.disabled?'(off)':'')).join('|')`) === '听最新 · 第 12 期|从头听 · 第 1 期|订阅', await J(`[...document.querySelectorAll('#lpRoot .lp-show-acts .btn')].map(b=>b.textContent.trim()+(b.disabled?'(off)':'')).join('|')`));
  ok('a row of an episode of the show has "⋯" and no link to another site (it is heard here)', await J(`(()=>{ const r=document.querySelectorAll('#lpRoot .lp-show .ls-row'); return r.length>0 && [...r].every(x=>!!x.querySelector('.ls-more') && !x.querySelector('.ls-src')); })()`));
  await J(`document.querySelector('#lpRoot [data-ps-sub2]').click()`); await sleep(500);
  ok('"订阅" follows it through the RSSHub address (a subscription whose address is .../rsshub/xiaoyuzhou/podcast/<the number in the address of its sound>)', await J(`/已订阅/.test(document.querySelector('#toast').textContent) && JSON.stringify(LS.get('cols', [])).includes('/rsshub/xiaoyuzhou/podcast/625635587bfca4e73e990703')`), [await J(`document.querySelector('#toast').textContent`), await J(`JSON.stringify(LS.get('cols', [])).slice(0, 300)`)]);
  await J(`document.querySelector('#lpRoot [data-ps-first]').click()`);
  ok('"从头听" plays the FIRST episode (12) and the newer ones follow it in order', await waitFor(`plAudio.currentTime>0.05 && /Story ep 1$/.test((state.tmp.get(pl.q[pl.i])||{}).title||'') && /Story ep 2$/.test((state.tmp.get(pl.q[pl.i+1])||{}).title||'')`, 9000), await J(`pl.q.slice(Math.max(0,pl.i-1), pl.i+3).map(id=>(state.tmp.get(id)||{}).title)`));
  await J(`plAudio.pause()`);
  ok('after that the main button is "继续：Story ep 1" (the first one is begun), and "从头听" stays beside it', await waitFor(`/继续：Story ep 1/.test((document.querySelector('#lpRoot [data-ps-cont]')||{textContent:''}).textContent) && !!document.querySelector('#lpRoot [data-ps-first]')`, 4000));
  await J(`document.querySelector('#lpRoot [data-ps-back]').click()`); await sleep(400);
  await J(`document.querySelectorAll('#lpRoot .lp-dt-main .ls-row .ls-more')[3].click()`);
  ok('the ⋯ of an episode: the whole show, from the start, follow, play next (no ♥, no play lists)', await waitFor(`document.querySelector('#lsMenu').open`, 4000) && await J(`[...document.querySelectorAll('#lsmBody .lsm-act')].map(b=>b.dataset.lsm).join()`) === 'show,first,subs,next', await J(`[...document.querySelectorAll('#lsmBody .lsm-act')].map(b=>b.dataset.lsm).join()`));
  await J(`document.querySelector('#lsmBody [data-lsm="first"]').click()`);
  ok('"从头听这档节目" in the menu opens the show and plays its FIRST episode (12), from a list, in one go', await waitFor(`!!document.querySelector('#lpRoot .lp-show') && plAudio.currentTime>0.05 && /Story ep 1$/.test((state.tmp.get(pl.q[pl.i])||{}).title||'')`, 14000), await J(`pl.i>=0 ? (state.tmp.get(pl.q[pl.i])||{}).title : ''`));
  await J(`plAudio.pause()`);
  await waitFor(`document.querySelectorAll('#lpRoot .lp-show .ls-row').length===10`, 12000);
  await J(`document.querySelectorAll('#lpRoot .lp-show .ls-row .ls-more')[2].click()`);
  ok('on the page of a show the ⋯ of an episode has no "whole show" (it is there already): from the start, follow, play next', await waitFor(`document.querySelector('#lsMenu').open`, 4000) && await J(`[...document.querySelectorAll('#lsmBody .lsm-act')].map(b=>b.dataset.lsm).join()`) === 'first,subs,next');
  await J(`document.querySelector('#lsMenu').close()`);
  await J(`document.querySelector('#lpRoot [data-ps-back]').click()`); await sleep(400);


  // ------------------------------------------------ a show of 300 episodes whose feed is gone: Apple gives the newest 200: no "from the start", and the page says so
  await fresh(); await toPodcasts(); await type('huge', true);
  await waitFor(`document.querySelectorAll('#lpSrRes .ps-row').length===1`, 9000);
  await J(`document.querySelector('#lpSrRes .ps-row .ps-tx').click()`);
  ok('a feed that cannot be read: the episodes are Apple\'s (the newest 200): the head says 300 and "只取到最近 200 期"; there is no "从头听" (the first episode is not there)', await waitFor(`document.querySelectorAll('#lpRoot .lp-show .ls-row').length===10`, 12000) && /300/.test(await J(`document.querySelector('#lpRoot .lp-show-h').textContent`)) && /只取到最近 200 期/.test(await J(`document.querySelector('#lpRoot .lp-show-h').textContent`)) && await J(`!document.querySelector('#lpRoot [data-ps-first]') && !!document.querySelector('#lpRoot [data-ps-latest]')`), await J(`document.querySelector('#lpRoot .lp-show-h').textContent`));
  ok('"听最新" plays the newest one', await (async () => { await J(`document.querySelector('#lpRoot [data-ps-latest]').click()`); return waitFor(`plAudio.currentTime>0.05 && /Huge ep 300$/.test((state.tmp.get(pl.q[pl.i])||{}).title||'')`, 9000); })());
  await J(`plAudio.pause()`);

  // ------------------------------------------------ a feed of 80 episodes: the page has thirty; "从头听" reads the rest first
  await fresh(); await toPodcasts(); await type('vlong', true);
  await waitFor(`document.querySelectorAll('#lpSrRes .ps-row').length===1`, 9000);
  await J(`document.querySelector('#lpSrRes .ps-row .ps-tx').click()`);
  await waitFor(`document.querySelectorAll('#lpRoot .lp-show .ls-row').length===10`, 12000);
  ok('a feed with more than the first reading: "从头听 · 第 1 期" is offered (80 is within what a feed can give)', await J(`!!document.querySelector('#lpRoot [data-ps-first]') && /80/.test(document.querySelector('#lpRoot .lp-show-h').textContent)`));
  await J(`document.querySelector('#lpRoot [data-ps-first]').click()`);
  ok('it reads the older episodes (fifty at a time) and then plays the first one: "VLong ep 1", with "VLong ep 2" after it', await waitFor(`plAudio.currentTime>0.05 && /VLong ep 1$/.test((state.tmp.get(pl.q[pl.i])||{}).title||'') && /VLong ep 2$/.test((state.tmp.get(pl.q[pl.i+1])||{}).title||'')`, 14000), await J(`pl.q.slice(Math.max(0,pl.i-1), pl.i+3).map(id=>(state.tmp.get(id)||{}).title)`));
  await J(`plAudio.pause()`);

  // ------------------------------------------------ a wide screen: two columns of episodes (the pane at the right of the column of lists is wide enough)
  await c.desktop(1920, 1000, 1); await fresh(); await toPodcasts();
  ok('a wide screen: the episodes are two columns, nothing blank at the right; a screen of 1280 has one column (the column of lists takes its place)', await J(`getComputedStyle(document.querySelector('#lpRoot .lp-dt-main .lp-podrows')).gridTemplateColumns.trim().split(/\\s+/).length`) === 2);
  await c.desktop(1280, 900, 1); await fresh(); await toPodcasts();
  ok('...at 1280 one column', await J(`getComputedStyle(document.querySelector('#lpRoot .lp-dt-main .lp-podrows')).gridTemplateColumns.trim().split(/\\s+/).length`) === 1);

  // ------------------------------------------------ a phone
  await c.mobile(390, 780, 3); await sleep(400); shell2 = true;
  await fresh(); await toPodcasts();
  await J(`LS.set('psHist',[{id:'pod:ps:p:1', title:'Phone ep', artist:'Phone Show', cover:'', dur:10, audio:'http://127.0.0.1:8843/ep1.wav', url:'', date:'2026-11-20', from:'Phone Show', show:'', at:Date.now()}])`);
  await J(`document.querySelector('#lpRoot .lp-tab[data-lp-tab="chart"]').click()`); await sleep(400); await toPodcasts();
  ok('on a phone (the new shell) the last episode IS at the top: a row of its own (44 px) under the tabs, across the page, NOT on top of the focus button or the tabs; then the lists; nothing sideways on the page', await J(`(()=>{ const c=document.querySelector('#lpRoot .lp-last'); if(!c || c.offsetParent===null) return false; const r=c.getBoundingClientRect(), tabs=document.querySelector('#lpRoot .lp-tabs').getBoundingClientRect(), aud=document.querySelector('#lpRoot .lp-aud').getBoundingClientRect(), side=document.querySelector('#lpRoot .lp-podside').getBoundingClientRect(); return document.body.classList.contains('sh-phone') && Math.round(r.height)===44 && r.top>=tabs.bottom-1 && r.top>=aud.bottom-1 && r.width>300 && side.top>=r.bottom-1 && /继续：Phone ep/.test(c.textContent) && document.documentElement.scrollWidth<=innerWidth; })()`), await J(`(()=>{ const c=document.querySelector('#lpRoot .lp-last'); if(!c) return 'no chip'; const r=c.getBoundingClientRect(), tabs=document.querySelector('#lpRoot .lp-tabs').getBoundingClientRect(), side=document.querySelector('#lpRoot .lp-podside').getBoundingClientRect(); return {disp:getComputedStyle(c).display, h:r.height, top:r.top, tabsBottom:tabs.bottom, sideTop:side.top, bottom:r.bottom, txt:c.textContent, sw:document.documentElement.scrollWidth, iw:innerWidth, body:document.body.className}; })()`));
  await J(`document.querySelector('#lpRoot .lp-last').click()`);
  ok('a tap on it plays that episode', await waitFor(`plAudio.currentTime>0.05 && /Phone ep/.test((state.tmp.get(pl.q[pl.i])||{}).title||'')`, 9000));
  await J(`plAudio.pause()`);
  ok('on a phone the lists are a strip that slides (one row of round pictures and names), under the tabs', await J(`(()=>{ const s=document.querySelector('#lpRoot .lp-podside'); return getComputedStyle(s).flexDirection==='row' && getComputedStyle(s).overflowX==='auto' && s.scrollWidth>s.clientWidth; })()`));
  const ph = await J(`(()=>{ const bar=document.querySelector('#lpRoot .lp-bar'), tabs=[...bar.querySelectorAll('.lp-tab')].map(b=>b.getBoundingClientRect()), aud=bar.querySelector('.lp-aud').getBoundingClientRect(); const x=(a,b)=>a.right>b.left+1 && b.right>a.left+1 && a.bottom>b.top+1 && b.bottom>a.top+1; return {n:tabs.length, oneRow:new Set(tabs.map(r=>Math.round(r.top))).size===1, aud:Math.abs(aud.top-tabs[0].top)<24, apart:!tabs.some(r=>x(r,aud)), over:document.documentElement.scrollWidth>innerWidth, h:Math.round(Math.min(...tabs.map(r=>r.height)))}; })()`);
  ok('on a phone: the three tabs and the focus button are one row, nothing on top of anything; nothing sideways on the page; the tabs are at least 36 px high', ph.n === 3 && ph.oneRow && ph.aud && ph.apart && !ph.over && ph.h >= 36, ph);
  await c.desktop(1280, 900, 1); shell2 = false;

  // ------------------------------------------------ English
  await fresh('v2=1', 'en');
  ok('English: the tabs are "For you | Charts | Podcasts"', /^[A-Za-z ]+\*?\|[A-Za-z ]+\|Podcasts$/.test(await tabs()), await tabs());
  ok('no errors in the page', errs.length === 0, errs);
  console.log(`${pass} passed, ${fail} failed`);
  c.close();
})().catch(e => { console.log('CRASH', e && e.stack || e); process.exit(1); });
