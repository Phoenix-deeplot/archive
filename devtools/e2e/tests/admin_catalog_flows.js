// e2e: catalogue lifecycle — unlist/relist music lists and charts, hide podcast programmes, unlist/soft-delete/restore books, booklists and audiobooks.
const {sleep}=require('../cdp');
module.exports=async function(c,sim,ok){
  const J=x=>c.js(x),q=JSON.stringify;
  const wait=async x=>{for(let i=0;i<60;i++){if(await J(x))return true;await sleep(70);}return false;};
  const button=async(scope,text)=>{
    const selector=`[...document.querySelectorAll(${q(scope+' button')})].find(b=>b.textContent===${q(text)}&&b.getClientRects().length&&!b.disabled)`;
    if(!await wait(`!!(${selector})`))throw Error('Missing button: '+scope+' '+text);
    await J(`${selector}.click()`);await sleep(150);
  };
  const tab=async id=>{await J(`document.querySelector('[data-admin-tab="${id}"]').click()`);await sleep(300);};
  const rowState=id=>J(`(()=>{const r=document.querySelector('[data-catalog-id="${id}"]');return r?r.children[4].textContent:'';})()`);
  c.autoDialog(true);

  await J(`document.querySelector('[data-tab="channels"]').click()`);await sleep(250);
  await J(`document.querySelector('[data-ch-tab="listen"]').click()`);await sleep(400);
  if(!await wait(`!!document.querySelector('[data-catalog-id="featured-playlists"]')`))throw Error('music catalogue did not load');
  ok('music list starts listed',(await rowState('featured-playlists'))==='已上架');
  await J(`document.querySelector('[aria-label="风格歌单 进今日值得看"]').click()`);
  ok('catalogue module membership saves',await wait(`document.querySelector('[aria-label="风格歌单 进今日值得看"]').checked`)&&sim.calls.some(x=>x.action==='save_catalog_item'&&x.id==='style-playlists'&&Array.isArray(x.modules)&&x.modules.includes('featured')));
  const byModule=await J(`Promise.all([fetch('/api/listen?module=featured').then(r=>r.json()),fetch('/api/listen?module=selected').then(r=>r.json())])`);
  ok('listen index honours module membership',byModule[0].groups.some(g=>g.id==='style-playlists')&&!byModule[1].groups.some(g=>g.id==='style-playlists'));
  await button('[data-catalog-id="featured-playlists"]','下架');
  ok('unlisting a playlist is saved',await wait(`document.querySelector('[data-catalog-id="featured-playlists"]').children[4].textContent==='已下架'`)&&
    sim.calls.some(x=>x.action==='save_catalog_item'&&x.type==='music_playlist'&&x.id==='featured-playlists'&&x.enabled===false));
  const readerHome=await J(`fetch('/api/listen?home=1').then(r=>r.json())`);
  ok('unlisted playlist leaves the reader home',!(readerHome.home.featured||[]).some(g=>g.id==='featured-playlists'),readerHome.home);
  await button('[data-catalog-id="featured-playlists"]','上架');
  ok('relisting a playlist is saved',await wait(`document.querySelector('[data-catalog-id="featured-playlists"]').children[4].textContent==='已上架'`)&&
    sim.calls.some(x=>x.action==='save_catalog_item'&&x.id==='featured-playlists'&&x.enabled===true));

  await button('[data-catalog-id="music-chart"]','下架');
  ok('music chart can be unlisted',await wait(`document.querySelector('[data-catalog-id="music-chart"]').children[4].textContent==='已下架'`));

  await J(`document.querySelector('[data-catalog-id="featured-playlists"] input[type=checkbox]').click();document.querySelector('[data-catalog-id="music-chart"] input[type=checkbox]').click()`);
  await button('#channels','批量下架');
  ok('batch unlists every selected row',await wait(`document.querySelector('[data-catalog-id="featured-playlists"]').children[4].textContent==='已下架'&&document.querySelector('[data-catalog-id="music-chart"]').children[4].textContent==='已下架'`)&&
    sim.calls.filter(x=>x.action==='save_catalog_item'&&x.enabled===false&&['featured-playlists','music-chart'].includes(x.id)).length>=2);
  await J(`document.querySelector('[data-catalog-id="featured-playlists"] input[type=checkbox]').click();document.querySelector('[data-catalog-id="music-chart"] input[type=checkbox]').click()`);
  await button('#channels','批量上架');
  ok('batch relists every selected row',await wait(`document.querySelector('[data-catalog-id="music-chart"]').children[4].textContent==='已上架'`));

  await tab('charts');
  if(!await wait(`!!document.querySelector('[data-catalog-id="podcast-cn"]')`))throw Error('podcast chart catalogue did not load');
  await button('[data-catalog-id="podcast-cn"]','下架');
  ok('podcast chart can be unlisted',await wait(`document.querySelector('[data-catalog-id="podcast-cn"]').children[4].textContent==='已下架'`));

  await tab('podcasts');
  if(!await wait(`!!document.querySelector('[data-catalog-type="podcast_program"]')`))throw Error('podcast programmes did not load');
  const pid=await J(`document.querySelector('[data-catalog-type="podcast_program"]').dataset.catalogId`);
  await J(`document.querySelector('[data-catalog-type="podcast_program"] button[role="switch"]').click()`);
  await wait(`document.querySelector('[data-catalog-type="podcast_program"]').children[4].textContent==='已下架'`);
  ok('podcast programme can be unlisted',!!(sim.state.catalog.find(x=>x.type==='podcast_program'&&x.id===pid)||{}).enabled===false);
  const group=await J(`fetch('/api/listen?g=podcast-cn').then(r=>r.json())`);
  ok('the unlisted programme is gone from the reader group',!((group.group||{}).items||[]).some(x=>x.show===pid),group);

  await J(`document.querySelector('[data-ch-tab="books"]').click()`);await sleep(400);
  await tab('book');
  if(!await wait(`!!document.querySelector('[data-catalog-id="sample-book"]')`))throw Error('book catalogue did not load');
  await button('[data-catalog-id="sample-book"]','下架');
  ok('book can be unlisted',await wait(`document.querySelector('[data-catalog-id="sample-book"]').children[4].textContent==='已下架'`));
  await button('[data-catalog-id="sample-book"]','删除');
  await wait(`document.querySelector('[data-catalog-id="sample-book"]').children[4].textContent==='已删除'`);
  ok('book soft delete is saved',!!(sim.state.catalog.find(x=>x.id==='sample-book')||{}).deleted);
  await button('[data-catalog-id="sample-book"]','恢复');
  await wait(`document.querySelector('[data-catalog-id="sample-book"]').children[4].textContent==='已下架'`);
  ok('book restore keeps it unlisted',(()=>{const x=sim.state.catalog.find(y=>y.id==='sample-book');return x.deleted===false&&x.enabled===false;})());

  await tab('booklist');
  if(!await wait(`!!document.querySelector('[data-catalog-id="sample-list"]')`))throw Error('booklist catalogue did not load');
  await button('[data-catalog-id="sample-list"]','删除');
  await wait(`document.querySelector('[data-catalog-id="sample-list"]').children[4].textContent==='已删除'`);
  ok('booklist soft delete is saved',!!(sim.state.catalog.find(x=>x.id==='sample-list')||{}).deleted);

  await tab('audiobook');
  if(!await wait(`!!document.querySelector('[data-catalog-id="sample-audio"]')`))throw Error('audiobook catalogue did not load');
  await button('[data-catalog-id="sample-audio"]','下架');
  await wait(`document.querySelector('[data-catalog-id="sample-audio"]').children[4].textContent==='已下架'`);
  ok('audiobook can be unlisted',!!(sim.state.catalog.find(x=>x.id==='sample-audio')||{}).enabled===false);

  ok('no recommendation switch is left on these resources',!await J(`document.querySelector('#channels').innerText.includes('允许推荐')`));
};
