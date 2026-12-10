// Exercise the same UI a human uses, then re-read persisted sandbox state.
const {sleep}=require('../cdp');
module.exports=async function(c,sim,ok){
  const J=x=>c.js(x),q=JSON.stringify;
  const wait=async x=>{for(let i=0;i<50;i++){if(await J(x))return true;await sleep(70);}return false;};
  const click=async(selector)=>{await J(`document.querySelector(${q(selector)}).click()`);await sleep(90);};
  const button=async(scope,text)=>{
    const selector=`[...document.querySelectorAll(${q(scope+' button')})].find(b=>b.textContent===${q(text)}&&b.getClientRects().length)`;
    if(!await wait(`!!(${selector})`))throw Error('Missing button: '+scope+' '+text);
    await J(`${selector}.click()`);await sleep(100);
  };
  const top=id=>click(`[data-tab="${id}"]`);
  const channel=id=>click(`[data-ch-tab="${id}"]`);
  const tab=(scope,id)=>click(`${scope} [data-admin-tab="${id}"]`);
  const set=async(selector,value,event='change')=>{
    if(!await wait(`!!document.querySelector(${q(selector)})`))throw Error('Missing field: '+selector);
    await J(`(()=>{const x=document.querySelector(${q(selector)});x.value=${q(value)};x.dispatchEvent(new Event(${q(event)}));})()`);
    await sleep(70);
  };
  const text=scope=>J(`document.querySelector(${q(scope)}).innerText`);
  c.autoDialog(true);

  await top('channels');await wait(`!!document.querySelector('[data-board-id="zhihu"]')`);
  await channel('hot');await tab('#channels','boards');
  await button('[data-board-id="zhihu"]','添加到精选');
  ok('platform row adds a board to featured',sim.state.hot.boards.find(b=>b.id==='zhihu').today===true);
  await button('[data-board-id="zhihu"]','移除精选');
  ok('platform row removes a board from featured',sim.state.hot.boards.find(b=>b.id==='zhihu').today===false);
  await set('[aria-label="知乎热榜 分类"]','money');await set('[aria-label="知乎热榜 顺序"]','20');
  await button('[data-board-id="zhihu"]','保存');
  await top('ads');await top('channels');await wait(`!!document.querySelector('[data-board-id="zhihu"]')`);
  ok('hot category and ordering survive reopening',await J(`document.querySelector('[aria-label="知乎热榜 分类"]').value==='money'&&document.querySelector('[aria-label="知乎热榜 顺序"]').value==='20'`));

  await top('subscriptions');await wait(`!!document.querySelector('[data-sub-id] [role=switch]')`);
  const sub=sim.subIds[0],row=`[data-sub-id="${sub}"]`;
  await click(`${row} [aria-label="技术订阅 启用"]`);
  await wait(`document.querySelector('${row} [aria-label="技术订阅 启用"]').getAttribute('aria-checked')==='false'`);
  ok('pause retains independent recommend and public switches',sim.state.subscriptions[0].status==='paused'&&sim.state.subscriptions[0].recommend_enabled&&sim.state.subscriptions[0].public_enabled);
  await click(`${row} [aria-label="技术订阅 启用"]`);
  await wait(`document.querySelector('${row} [aria-label="技术订阅 启用"]').getAttribute('aria-checked')==='true'`);
  ok('resume restores program public visibility',sim.state.programs[0].public_enabled);
  await click(`${row} [aria-label="技术订阅 推荐给读者"]`);
  await wait(`document.querySelector('${row} [aria-label="技术订阅 推荐给读者"]').getAttribute('aria-checked')==='false'`);
  ok('recommend slider persists without changing public preference',!sim.state.subscriptions[0].recommend_enabled&&sim.state.subscriptions[0].public_enabled);
  await click(`${row} [aria-label="技术订阅 公共空间"]`);
  await wait(`document.querySelector('${row} [aria-label="技术订阅 公共空间"]').getAttribute('aria-checked')==='false'`);
  ok('public slider updates program visibility',!sim.state.subscriptions[0].public_enabled&&!sim.state.programs[0].public_enabled);
  await click(`${row} [aria-label="技术订阅 公共空间"]`);await sleep(150);
  await click(`${row} [aria-label="技术订阅 推荐给读者"]`);await sleep(150);
  await tab('#subscriptions','add');
  await set('#subscriptions input[placeholder="https://…/feed.xml"]','https://example.com/new','input');
  await button('#subscriptions','检测 / 自动填入');
  ok('subscription detection populates fields',await J(`document.querySelector('#subscriptions input[placeholder="例如：GitHub Blog"]').value==='演示新订阅'`));
  await button('#subscriptions','添加');await wait(`document.querySelector('#subscriptions').textContent.includes('演示新订阅')`);
  const added=sim.state.subscriptions.find(s=>s.name==='演示新订阅');
  ok('new subscription is saved into the pool',!!added);
  await click(`[data-sub-id="${added.id}"] [role=switch][aria-label$="公共空间"]`);
  await wait(`document.querySelector('#status').textContent.includes('已更新')`);
  ok('new public source dispatches collection and becomes a programme',added.public_collected&&sim.state.programs.some(p=>p.feed_url===added.feed_url)&&sim.state.dispatches.some(d=>d.path.includes('collect.yml')));
  await button(`[data-sub-id="${added.id}"]`,'编辑');
  await set(`[data-sub-id="${added.id}"] + .sub-detail input[placeholder="例如：GitHub Blog"]`,'演示新订阅已编辑','input');
  await button(`[data-sub-id="${added.id}"] + .sub-detail`,'保存');
  ok('subscription editor saves changes',await wait(`document.querySelector('#subscriptions').innerText.includes('演示新订阅已编辑')`));
  await button(`[data-sub-id="${added.id}"]`,'删除');
  ok('row delete removes only its own subscription',await wait(`!document.querySelector('[data-sub-id="${added.id}"]')`)&&sim.state.subscriptions.length===2);
  await tab('#subscriptions','sync');await button('#subscriptions','检查推荐订阅同步');
  ok('sync checks the reader-visible recommended catalogue',await wait(`document.querySelector('#subscriptions').textContent.includes('读者端已可获取 2 个')`));
  ok('operations-library sync was removed',!(await text('#subscriptions')).includes('运营库'));
  await button('#subscriptions','导入现有推荐订阅');await tab('#subscriptions','pool');
  ok('catalog import updates the subscription pool',await wait(`document.querySelector('#subscriptions').textContent.includes('导入的推荐周刊')`));

  await top('ads');await wait(`document.querySelectorAll('#ads article').length===2`);
  ok('nullable ad rows and names render without null or undefined',await J(`!/(null|undefined)/.test(document.querySelector('#ads').innerText)&&document.querySelectorAll('#ads article').length===2`));
  await J(`(()=>{const a=document.querySelector('[data-ad-slug=infeed]');a.querySelector('input[type=number]').value='8';const f=[...a.querySelectorAll('.ops-grid>div')].find(x=>x.firstElementChild.textContent.startsWith('信息流模块'));f.querySelector('input[value=gallery]').checked=true;})()`);
  await button('[data-ad-slug=infeed]','保存广告位');
  await top('subscriptions');await top('ads');await wait(`!!document.querySelector('[data-ad-slug=infeed]')`);
  ok('ad interval and selected card modules survive reopening',sim.state.ads[0].after_item===8&&sim.state.ads[0].config.modules.includes('gallery')&&await J(`document.querySelector('[data-ad-slug=infeed] input[type=number]').value==='8'`));
  await J(`(()=>{const d=document.querySelector('#ads>details');d.open=true;d.querySelectorAll('input')[0].value='demo-ad';d.querySelectorAll('input')[1].value='演示广告位';})()`);
  await button('#ads','新增广告位');
  ok('new ad placement can be created',await wait(`!!document.querySelector('[data-ad-slug=demo-ad]')`));

  await top('channels');await channel('articles');await wait(`!!document.querySelector('#channels [data-admin-tab=selected]')`);
  await J(`(()=>{const a=[...document.querySelectorAll('#channels article')].find(a=>a.getClientRects().length);a.querySelector('input[type=number]').value='9';})()`);
  await button('#channels','保存栏目');
  ok('featured-article module saves its limit',sim.state.modules.find(m=>m.slug==='selected').limit_count===9);
  await tab('#channels','more');await button('#channels','保存栏目');
  ok('more-articles module is configured independently',sim.calls.some(x=>x.action==='save_module'&&x.slug==='latest'));
  await tab('#channels','sources');
  await J(`(()=>{const d=[...document.querySelectorAll('#channels details')].find(x=>x.getClientRects().length);d.open=true;d.querySelector('input[type=number]').value='12';})()`);
  await button('#channels','保存展示设置');
  ok('RSS programme weight saves',sim.state.programs.some(p=>p.content_type==='article'&&p.editorial_weight===12));
  await channel('recommend');await tab('#channels','preview');await button('#channels','查询候选');
  ok('recommendation candidates expose saved source weights',await wait(`document.querySelector('#channels').textContent.includes('节目权重 12')`));
  await tab('#channels','rules');await button('#channels','保存栏目');
  ok('recommendation ranking rules save',sim.calls.some(x=>x.action==='save_module'&&x.slug==='featured'));
  await tab('#channels','placed');await button('#channels','查看投放条目');
  ok('manual placements have inspectable data',await wait(`document.querySelector('#channels').innerText.includes('开源模型的新进展')`));

  await channel('listen');await tab('#channels','music');await button('#channels','读取可用歌单与榜单');
  ok('music groups contain featured and genre playlists',await wait(`document.querySelector('#channels').innerText.includes('精选歌单')&&document.querySelector('#channels').innerText.includes('风格歌单')`));
  await button('#channels','测试读取');ok('music group probe returns items',await wait(`document.querySelector('#channels').innerText.includes('2 条')`));
  await button('#channels','检查音乐主页');ok('music home can be checked',await wait(`document.querySelector('#channels').innerText.includes('音乐主页可读取')`));
  await tab('#channels','charts');await button('#channels','读取可用榜单');
  ok('podcast chart includes mainland China',await wait(`document.querySelector('#channels').innerText.includes('中国大陆播客榜')`));
  await button('#channels','测试读取');ok('podcast chart probe returns items',await wait(`document.querySelector('#channels').innerText.includes('2 条')`));
  await tab('#channels','podcasts');await J(`document.querySelector('#channels details').open=true`);
  // Only the visible podcast programme should receive this save.
  await J(`[...document.querySelectorAll('#channels details')].filter(d=>d.getClientRects().length).forEach(d=>d.open=true)`);
  await button('#channels','保存展示设置');ok('podcast programme controls save',sim.calls.some(x=>x.action==='save_program'&&x.id===sim.state.programs.find(p=>p.directory_id==='pod').id));
  await channel('books');await J(`[...document.querySelectorAll('#channels details')].filter(d=>d.getClientRects().length).forEach(d=>d.open=true)`);
  await button('#channels','保存展示设置');ok('book programme controls save',sim.calls.some(x=>x.action==='save_program'&&x.id===sim.state.programs.find(p=>p.directory_id==='books').id));

  await top('ugc');await tab('#ugc','content');await wait(`!!document.querySelector('#community article')`);
  ok('legacy application entry is gone',!(await text('#ugc')).includes('旧版申请')&&!await J(`!!document.querySelector('#ugcLegacy')`));
  await button('#community','全文和记录');ok('submission details include audit history',await wait(`document.querySelector('#community').innerText.includes('system')`));
  await button('#community','通过');await sleep(750);
  await button('#community','已通过');ok('approval moves submission into approved group',await wait(`document.querySelector('#community').innerText.includes('读者投稿：如何建立阅读习惯')`));
  await button('#community','下架');await sleep(750);await button('#community','已下架');
  ok('takedown moves submission into removed group',await wait(`document.querySelector('#community').innerText.includes('读者投稿：如何建立阅读习惯')`));
  await button('#community','恢复');await sleep(750);await button('#community','已上架');
  ok('restore puts submission back into listed group',await wait(`document.querySelector('#community').innerText.includes('读者投稿：如何建立阅读习惯')`));
  await tab('#ugc','feeds');await wait(`!!document.querySelector('.source-review-card')`);
  await button('#ugcSources','暂缓');ok('reader source review supports hold',await wait(`!document.querySelector('.source-review-card button:disabled')`)&&sim.state.sourceSubmissions[0].status==='held');
  await button('#ugcSources','通过并保存');
  ok('source approval adds a subscription to the pool',await wait(`document.querySelector('#status').textContent.includes('已通过')`)&&sim.state.subscriptions.some(s=>s.feed_url==='https://example.com/weekly/feed'));
  await top('subscriptions');await tab('#subscriptions','pool');ok('approved reader subscription is visible in pool',await wait(`document.querySelector('#subscriptions').innerText.includes('读者分享的科技周刊')`));

  await top('analytics');await wait(`!!document.querySelector('#analytics svg')`);
  ok('analytics includes meaningful charts and source metrics',await J(`document.querySelectorAll('#analytics svg').length>=3&&document.querySelector('#analytics').innerText.includes('tech')`));
  const prev=new Map(sim.state.programs.map(p=>[p.directory_id,p.editorial_weight]));await button('#analytics','提权+3');
  const target=sim.calls.findLast(x=>x.action==='analytics_content_adjust').target_id;
  ok('analytics governance changes programme recommendation weight',sim.state.programs.find(p=>p.directory_id===target).editorial_weight===prev.get(target)+3);
  await click('#analytics [data-an-tab=topics]');ok('topic and daypart analytics have data',(await text('#analytics')).includes('早间'));
  await click('#analytics [data-an-tab=hot_gaps]');ok('search gaps have actionable examples',(await text('#analytics')).includes('科技创业'));

  await top('feedback');await wait(`!!document.querySelector('[aria-label="反馈分类"]')`);
  await set('[aria-label="反馈分类"]','idea');await set('[aria-label="处理状态"]','open');
  ok('feedback type filter selects the right item',await wait(`document.querySelector('#feedback').innerText.includes('希望增加科技专题')`));
  await button('#feedback','标为已处理');await set('[aria-label="处理状态"]','done');
  ok('feedback can be handled and reopened',await wait(`document.querySelector('#feedback').innerText.includes('重新打开')`));
  await button('#feedback','重新打开');await set('[aria-label="处理状态"]','open');await wait(`!!document.querySelector('#feedback article')`);
  await button('#feedback','删除');ok('feedback deletion persists',!sim.state.feedback.some(x=>x.k==='idea'));

  await top('settings');await tab('#settings','translation');await wait(`document.querySelectorAll('#translate section').length===5`);
  await button('#translate','测试 Key 连通性');ok('translation provider probe has a simulated response',await wait(`document.querySelector('#translate').innerText.includes('本地模拟译文')`));
  await button('#translate','同步 DeepL 真实用量');ok('provider usage sync changes stored quota usage',sim.state.translation.providers.find(x=>x.provider==='deepl').used===5000);
  await button('#translate','保存全部翻译设置');ok('translation settings persist',await wait(`document.querySelector('#translate').innerText.includes('已保存')`));
  await tab('#settings','invites');await wait(`document.querySelector('#invites').innerText.includes('DEMO')||!!document.querySelector('#invites input[readonly]')`);
  await button('#invites','生成激活码');ok('invite creation persists',sim.state.invites.length===2);
  await button('#invites','保存有效期与数量');ok('invite limits can be updated',sim.calls.some(x=>x.action==='invite_update'));
  const oldCode=sim.state.invites[0].code;await button('#invites','重置激活码');ok('invite rotation replaces old code',sim.state.invites[0].code!==oldCode);

  for(const id of ['ugc','subscriptions','channels','analytics','ads','feedback','settings']){
    await top(id);await sleep(100);
    ok(id+' renders without literal null/undefined',!/(^|\s)(null|undefined)(\s|$)/.test(await text('#'+id)));
  }
  ok('all exercised simulation endpoints implemented',sim.unhandled.length===0,sim.unhandled);
};
