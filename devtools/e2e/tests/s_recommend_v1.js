const {connect,sleep}=require('../cdp');
const {writeDir,SVC}=require('../dir_fixture');
const fs=require('fs'); const P=require('../paths');
let pass=0,fail=0;
const ok=(label,value)=>{ console.log((value?'PASS ':'FAIL ')+label); value?pass++:fail++; };
(async()=>{
  writeDir();
  const path=P.DIST+'/dir/directory.json', directory=JSON.parse(fs.readFileSync(path,'utf8'));
  directory.submit_api=SVC+'/api/submit'; fs.writeFileSync(path,JSON.stringify(directory));
  directory.items.forEach(it=>{ it.date=new Date().toISOString().slice(0,10); });
  fs.writeFileSync(path,JSON.stringify(directory));
  await fetch('http://127.0.0.1:'+(process.env.E2E_HOT_PORT||8946)+'/__analytics?reset=1',{method:'POST'});
  const c=await connect(Number(process.env.E2E_CDP_PORT||9456));
  await c.send('Page.addScriptToEvaluateOnNewDocument',{source:"try{localStorage.clear();localStorage.setItem('archive.intro','1');localStorage.setItem('archive.space',JSON.stringify('dir'));localStorage.setItem('archive.dirIntroOff','1')}catch(e){}"});
  await c.goto('http://127.0.0.1:'+(process.env.E2E_APP_PORT||8926)+'/',0);
  for(let i=0;i<45;i++){
    if(await c.js("window.__zt?.state?.dirData&&window.__zt?.recServer?.version==='featured-v1-demo'")) break;
    await sleep(200);
  }
  ok('recommendation response used',await c.js("window.__zt?.recServer?.version==='featured-v1-demo'&&window.__zt?.recServer?.ids.length>0"));
  ok('homepage has recommended cards',await c.js("document.querySelectorAll('#dirReco .card[data-did]').length>0"));
  await sleep(1300);
  const events=await (await fetch('http://127.0.0.1:'+(process.env.E2E_HOT_PORT||8946)+'/__analytics_events')).json();
  const allowed=new Set(JSON.parse(await c.js("JSON.stringify([...document.querySelectorAll('#dirReco .dr-today .card[data-did]')].map(card=>'dir:'+card.dataset.did))")));
  const recEvents=events.filter(e=>e.strategy_version==='featured-v1-demo');
  ok('visible impression recorded',recEvents.some(e=>e.event_name==='impression'));
  ok('only served featured cards attributed',recEvents.length>0&&recEvents.every(e=>allowed.has(e.content_key)));
  console.log(pass+' passed, '+fail+' failed'); c.close(); setTimeout(()=>process.exit(fail?1:0),100);
})().catch(e=>{console.error('CRASH',e);process.exit(1)});
