// In-memory admin sandbox. No credentials, external requests or production writes.
const {randomUUID}=require('crypto');
const subIds=['11111111-1111-1111-1111-111111111111','22222222-2222-2222-2222-222222222222'];
const clone=x=>JSON.parse(JSON.stringify(x));
function createSimulation(){
  const calls=[],unhandled=[];
  let state;
  const now=()=>Math.floor(Date.now()/1000);
  function reset(){
    calls.length=0;unhandled.length=0;
    const programs=[['tech','技术日报','article','tech'],['finance','财经观察','article','finance'],['pod','商业播客','podcast','audio'],['books','公共书库','book','books'],['vid','科技视频频道','video','tech'],['gal','城市图集','gallery','life']]
      .map(([id,name,content_type,topic],i)=>({id:`aaaaaaaa-aaaa-aaaa-aaaa-00000000000${i}`,directory_id:id,name,kind:content_type==='book'?'book':'rss',content_type,topics:[topic],status:'fixed',public_enabled:true,recommend_enabled:true,editorial_weight:6-i,opens:80-i*13,saves:18-i*3,contents:i+3,feed_url:`https://example.com/${i}/feed`,consecutive_failures:i===1?2:0}));
    const directory={repo:'o/r',topics:[{id:'tech',zh:'科技'},{id:'finance',zh:'财经'},{id:'audio',zh:'播客'},{id:'books',zh:'读书'}],shelves:programs.map(p=>({id:p.directory_id,name:p.name,kind:p.kind,topics:p.topics,items:[]})),items:[]};
    const catalog=[['music_playlist','featured-playlists','精选歌单'],['music_playlist','style-playlists','风格歌单'],['music_chart','music-chart','热门音乐榜'],['podcast_chart','podcast-cn','中国大陆播客榜'],['podcast_program','12345','商业播客'],['book','sample-book','示例公版书'],['booklist','sample-list','入门书单'],['audiobook','sample-audio','示例有声书']].map(([type,id,name])=>({type,id,name,enabled:true,deleted:false,source:'本地模拟',group_id:type==='podcast_program'?'podcast-cn':undefined}));
    state={directory,programs,catalog,
      subscriptions:['技术订阅','金融订阅'].map((name,i)=>({id:subIds[i],slug:i?'finance-feed':'tech-feed',name,name_en:'',description:'公开订阅的最新报道',feed_url:`https://example.com/${i}/feed`,homepage_url:'https://example.com',source_type:'native',language:'zh',category:i?'business':'tech',topics:[i?'finance':'tech'],status:'active',recommend_enabled:!i,public_enabled:!i,public_collected:true,programme_recommend:false,hot:false,updated_at:'2026-12-10'})),
      hot:{columns:[{id:'news',name:'综合'},{id:'tech',name:'科技'},{id:'money',name:'财经'}],analysis_enabled:true,analysis_visible:true,
        boards:[['github','GitHub','tech',true],['zhihu','知乎热榜','news',false],['wallstreetcn','华尔街见闻','money',true],['music','音乐榜','news',false]].map(([id,name,col,today],i)=>({id,name,col,today,available:true,today_eligible:id!=='music',today_weight:i,sort_order:100+i}))},
      modules:[['featured','今日值得看'],['selected','精选文章'],['personalized','为你推荐'],['trending','热门精选'],['latest','更多文章']].map(([slug,name])=>({slug,name,enabled:true,device:'all',limit_count:12,config:{ranking:'balanced',fresh_hours:72,max_per_program:2}})),
      ads:[{slug:'infeed',name:'信息流广告',placement:'infeed',enabled:true,device:'all',after_item:6,config:{pages:[],max_per_page:0,unit:'native',style:'card',modules:['card']}},
        {slug:'sidebar',name:null,placement:'sidebar',enabled:true,device:'desktop',after_item:null,config:null},null],
      contents:[{id:'article-1',title:'开源模型的新进展',program_id:'tech',program_name:'技术日报',placement_slugs:['featured','selected'],editorial_weight:5,hidden:false}],
      sourceSubmissions:[{id:'source-1',name:'读者分享的科技周刊',name_en:'Tech Weekly',feed_url:'https://example.com/weekly/feed',homepage_url:'https://example.com/weekly',platform:'独立博客',description:'每周科技进展',language:'zh',content_type:'article',status:'pending',parse_status:'ok',sample_count:2,created_at:new Date().toISOString(),sample_items:[{title:'模型推理成本如何下降',summary:'公开样本摘要',date:'2026-12-10'},{title:'芯片产业观察',summary:'产业链公开报道'}],parse_warnings:[],review_data:{category:'tech',recommend_enabled:true,public_enabled:false},ai_status:'completed',ai_result:{risk_level:'low'}}],
      community:[['post-1','post','读者投稿：如何建立阅读习惯','uncertain'],['book-1','record','读者书籍推荐','received'],['url-1','url','读者的订阅地址','received'],['listed-1','post','已经上架的深度报道','listed'],['removed-1','book','暂时下架的原创连载','removed'],['rejected-1','post','被拒绝的重复投稿','rejected'],['sample-1','post','抽检文章样本','listed']].map(([id,kind,title,st])=>({id,kind,title,state:st,text:'这是一段供审核与发布流程验证的模拟正文，不来自真实读者。',chars:32,author:'演示读者',section:kind==='record'?'books':'articles',language:'zh',category:'tech',content_type:kind==='record'?'book':'article',created:now()-3600,sample:id==='sample-1',audit:[{at:now()-3600,actor:'system',from_state:null,to_state:st}]})),
      feedback:[{id:3,k:'bug',m:'测试反馈：移动端按钮遮挡',handled:false,ts:now(),url:'/listen',device:'mobile'},{id:2,k:'idea',m:'希望增加科技专题',handled:false,ts:now()-300},{id:1,k:'content',m:'失效内容已处理',handled:true,ts:now()-600}],
      translation:{month:'2026-12',settings:{auto_switch:true,primary:'',warn_ratio:.85,switch_ratio:.95,hard_ratio:.98},providers:[['volcengine','火山翻译',2000000,18000],['aliyun','阿里翻译',1000000,12000],['deepl','DeepL',500000,4200],['google','Google',500000,2100]].map(([provider,label,limit,used])=>({provider,label,limit,used,left:limit-used,pct:Math.round(used/limit*100),status:'ok',enabled:true})),warnings:[]},
      invites:[{id:'invite-1',code:'DEMO-READ-2026',max_activations:100,used_count:12,bonus_days:730,enabled:true,ends_at:new Date(Date.now()+86400000*90).toISOString()}],dispatches:[]};
  }
  reset();
  const good=data=>({status:200,body:{ok:true,data}});
  const direct=data=>({status:200,body:{ok:true,...data}});
  const bad=(message,status=400)=>({status,body:{ok:false,error:'simulation',message}});
  const update=(rows,key,value,fields)=>{const row=rows.find(x=>x&&x[key]===value);if(!row)throw Error('模拟条目不存在');Object.assign(row,fields);return row;};
  function recommended(){return state.subscriptions.filter(s=>s.recommend_enabled&&s.status!=='paused').map(s=>({id:s.slug,name:s.name,feed:s.feed_url,category:s.category}));}
  function dashboard(body){
    const mobile=body.device==='mobile',factor=mobile?.6:1;
    const metric=(x,i)=>({...x,impressions:Math.round((500-i*70)*factor),clicks:Math.round((100-i*12)*factor),ctr:.2-i*.02,engaged_rate:.72-i*.15,sub_rate:.16-i*.03,quick_bounce_rate:.08+i*.12,active_minutes:250-i*30,conv_rate:.16-i*.03});
    return {range:{from:'2026-11-27',to:'2026-12-10'},summary:{uv:Math.round(1000*factor),impressions:10000,clicks:1500,ctr:.15,avg_active_seconds:83,conversions:120},
      topics:[{content_topic:'tech'},{content_topic:'finance'},{content_topic:'books'}].map(metric),kinds:[{content_kind:'article'},{content_kind:'podcast'},{content_kind:'book'}].map(metric),
      quadrants:{star:1,gem:1,clickbait:1,drop:1},top_shelves:state.programs.map((p,i)=>metric({shelf_id:p.directory_id,quadrant:['star','gem','clickbait','drop'][i]},i)),
      daily:Array.from({length:14},(_,i)=>({day:`2026-12-${String(i+1).padStart(2,'0')}`,date:`2026-12-${String(i+1).padStart(2,'0')}`,clicks:50+i*7,conversions:4+i,active_minutes:100+i*8})),
      dayparts:['morning','afternoon','evening','night'].map((daypart,i)=>metric({daypart,hot_clicks:60-i*8,article_clicks:90-i*10,video_clicks:30,audio_clicks:42,book_clicks:18},i)),
      hot_platforms:state.hot.boards.filter(p=>p.today_eligible).map((p,i)=>metric({platform_id:p.id,flow_hops:35-i*4},i)),search_gaps:[{query:'科技创业',searches:18},{query:'古典音乐',searches:8}],
      modules:['featured','selected','trending','latest'].map((module_slug,i)=>({module_slug,uv:300-i*40,active_minutes:180-i*30,impressions:2400-i*300,clicks:420-i*60,engaged:180-i*30,conversions:36-i*5})),
      module_sources:state.programs.slice(0,3).map((p,i)=>({module_slug:['featured','featured','trending'][i%3],source:p.directory_id,impressions:1800-i*100,clicks:[320,105,90][i],ctr:[.22,.08,.18][i],engaged:[220,45,70][i],engaged_rate:[.68,.43,.62][i],quick_bounce_rate:[.08,.42,.12][i],conversions:[30,6,10][i],active_minutes:160-i*20,bounces:[26,44,11][i]}))};
  }
  function ops(b){
    switch(b.action){
      case 'schema_status':return good({ready:true});
      case 'hot_settings':return good(state.hot);
      case 'save_hot_settings':{
        if(b.board){const x=b.board;update(state.hot.boards,'id',x.id,{col:x.column,sort_order:+x.order,today:!!x.today,today_weight:+x.weight,...(Array.isArray(x.modules)?{modules:x.modules.slice()}:{})});}
        for(const k of ['analysis_enabled','analysis_visible'])if(k in b)state.hot[k]=!!b[k];return good(state.hot);}
      case 'subscriptions':return good(state.subscriptions);
      case 'batch_subscriptions':{
        const affected=state.subscriptions.filter(s=>b.ids.includes(s.id));
        if(!['enable','disable','sync_on','sync_off','public_on','public_off','delete','hot_on','hot_off','recommend_on','recommend_off'].includes(b.op))return bad('未知订阅操作');
        for(const s of affected){
          if(b.op==='enable'||b.op==='disable')s.status=b.op==='enable'?'active':'paused';
          if(b.op.startsWith('sync_'))s.recommend_enabled=b.op==='sync_on';
          if(b.op.startsWith('public_'))s.public_enabled=b.op==='public_on';
          if(b.op.startsWith('hot_'))s.hot=b.op==='hot_on';
          if(b.op.startsWith('recommend_'))s.programme_recommend=b.op==='recommend_on';
          const program=state.programs.find(p=>p.feed_url===s.feed_url);if(program&&b.op!=='delete')program.public_enabled=s.public_enabled&&s.status!=='paused';
        }
        if(b.op==='delete')state.subscriptions=state.subscriptions.filter(s=>!b.ids.includes(s.id));
        return good({updated:affected.length,op:b.op,uncollected:affected.filter(s=>s.public_enabled&&s.status!=='paused'&&!s.public_collected).map(s=>s.id)});}
      case 'save_subscription':{
        if(!b.name||!/^https:\/\//.test(b.feed_url||''))return bad('请填写名称及 HTTPS 订阅地址');
        const data={...b,id:b.id||randomUUID(),slug:b.slug||'demo-'+(state.subscriptions.length+1),updated_at:new Date().toISOString()};delete data.action;
        if(b.id)update(state.subscriptions,'id',b.id,data);else state.subscriptions.push(data);return good(data);}
      case 'discover_subscription':return good({feed_url:b.url.endsWith('/feed')?b.url:b.url.replace(/\/$/,'')+'/feed',homepage_url:b.url,name:'演示新订阅',description:'检测到公开 RSS 内容',language:'zh',found:3,warnings:[]});
      case 'import_subscription_pool':{
        if(!state.subscriptions.some(s=>s.slug==='imported-weekly'))state.subscriptions.push({id:randomUUID(),slug:'imported-weekly',name:'导入的推荐周刊',feed_url:'https://example.com/import/feed',source_type:'native',category:'tech',language:'zh',topics:['tech'],status:'active',recommend_enabled:true,public_enabled:false,updated_at:new Date().toISOString()});
        return good({recommended:1,registry:0,programs:0});}
      case 'catalog':return good({items:state.catalog.filter(x=>!b.type||x.type===b.type),types:[...new Set(state.catalog.map(x=>x.type))],warnings:[]});
      case 'save_catalog_item':{
        const row=state.catalog.find(x=>x.type===b.type&&x.id===b.id);if(!row)return bad('资源不存在');
        if('deleted'in b&&!['book','booklist','audiobook'].includes(b.type))return bad('此资源不支持删除');
        if('enabled'in b)row.enabled=!!b.enabled;if('deleted'in b)row.deleted=!!b.deleted;if(Array.isArray(b.modules))row.modules=b.modules.slice();if(row.deleted)row.enabled=false;
        return good(row);}
      case 'probe_program':return good({count:3,newest:'演示：一条最新的视频',});
      case 'pool_default':return good(state.poolDefault||{channels:[],weight:0,topic:''});
      case 'save_pool_default':state.poolDefault={channels:Array.isArray(b.channels)?b.channels:[],weight:+b.weight||0,topic:b.topic||''};return good(state.poolDefault);
      case 'programs':return good(state.programs);
      case 'save_program':{
        const patch={public_enabled:!!b.public_enabled,recommend_enabled:!!b.recommend_enabled,editorial_weight:+b.editorial_weight};
        if(Array.isArray(b.modules))patch.modules=b.modules.slice();
        if(Array.isArray(b.channels))patch.channels=b.channels.slice();
        return good(update(state.programs,'id',b.id,patch));}
      case 'backfill_modules':{
        let updated=0;for(const p of state.programs)if(!Array.isArray(p.modules)){p.modules=['featured','selected','personalized','trending','latest'];updated++;}
        return good({updated,modules:['featured','selected','personalized','trending','latest']});}
      case 'modules':return good(state.modules);
      case 'save_module':return good(update(state.modules,'slug',b.slug,{enabled:!!b.enabled,device:b.device,limit_count:+b.limit_count,config:b.config}));
      case 'ads':return good(state.ads);
      case 'save_ad':{
        const data={...b,after_item:+b.after_item,config:{...b.config,max_per_page:+b.config.max_per_page}};delete data.action;
        if(state.ads.some(a=>a&&a.slug===b.slug))update(state.ads,'slug',b.slug,data);else state.ads.push(data);return good(data);}
      case 'contents':return good(state.contents);
      case 'channel_overview':return good({alerts:[{shelf_id:'finance',name:'财经观察',reason:'近期快跳率偏高'}]});
      case 'source_submissions':{
        const counts={pending:0,held:0,approved:0,rejected:0};state.sourceSubmissions.forEach(s=>counts[s.status]++);
        return good({counts,items:state.sourceSubmissions.filter(s=>b.status==='all'||(b.status==='open'?['pending','held'].includes(s.status):s.status===b.status))});}
      case 'review_source_submission':{
        const row=update(state.sourceSubmissions,'id',b.id,{status:{approve:'approved',hold:'held',reject:'rejected'}[b.decision],review_data:b});
        if(b.decision==='approve'){
          if(!state.subscriptions.some(s=>s.feed_url===b.feed_url))state.subscriptions.push({...b,id:randomUUID(),slug:'reviewed-weekly',status:b.status||'trial',updated_at:new Date().toISOString()});
          return good({item:row,collect:b.public_enabled?{url:b.feed_url}:null});
        }return good({item:row});}
      default:return null;
    }
  }
  function admin(b){
    switch(b.action){
      case 'login':return b.password==='fixture-password'?direct({session:'local-fixture'}):bad('演示密码不正确',401);
      case 'gh':{
        if(b.path.includes('/dispatches')){
          state.dispatches.push(b);
          if(b.path.includes('/collect.yml/')){
            const s=state.subscriptions.find(s=>s.feed_url===b.body?.inputs?.url);
            if(s){
              s.public_collected=true;
              if(!state.programs.some(p=>p.feed_url===s.feed_url)){
                const program={id:randomUUID(),directory_id:s.slug,name:s.name,kind:'rss',content_type:'article',topics:s.topics||[],status:'fixed',public_enabled:s.public_enabled&&s.status!=='paused',recommend_enabled:true,editorial_weight:0,opens:0,saves:0,feed_url:s.feed_url};
                state.programs.push(program);state.directory.shelves.push({id:s.slug,name:s.name,kind:'rss',topics:s.topics||[],items:[]});
              }
            }
          }
          return direct({status:204,data:null});
        }
        if(b.path==='/repos/o/r')return direct({status:200,data:{default_branch:'main',permissions:{push:true}}});
        if(b.path.includes('registry/shelves.json'))return direct({status:200,data:{shelves:[]}});
        if(b.path.includes('directory.json'))return direct({status:200,data:state.directory});
        if(b.path.includes('/issues'))return direct({status:200,data:[]});return null;}
      case 'feedback_list':{
        const items=state.feedback.filter(f=>(!b.kind||b.kind==='all'||f.k===b.kind)&&(!b.state||b.state==='all'||(b.state==='done')===!!f.handled));return direct({items,total:items.length});}
      case 'feedback_mark':update(state.feedback,'id',b.id,{handled:b.handled});return direct({});
      case 'feedback_delete':state.feedback=state.feedback.filter(f=>!b.ids.includes(f.id));return direct({deleted:b.ids.length});
      case 'analytics_dashboard':return good(dashboard(b));
      case 'analytics_content_adjust':{
        const p=state.programs.find(p=>p.directory_id===b.target_id);if(!p)return bad('未找到节目');
        if(b.op==='hide')p.recommend_enabled=false;else p.editorial_weight+=b.op==='boost'?3:-3;
        return good({editorial_weight:p.editorial_weight,recommend_enabled:p.recommend_enabled});}
      case 'translate_status':return good(state.translation);
      case 'translate_save':{
        Object.assign(state.translation.settings,b);delete state.translation.settings.providers;delete state.translation.settings.action;
        b.providers.forEach(p=>{const row=update(state.translation.providers,'provider',p.provider,p);Object.assign(row,{left:row.limit-row.used,pct:Math.round(row.used/row.limit*100),status:row.enabled?'ok':'disabled'});});return good({});}
      case 'translate_test':return good({sample:'你好（本地模拟译文）'});
      case 'translate_sync_deepl':{const p=update(state.translation.providers,'provider','deepl',{used:5000});return good({synced:{used:p.used,limit:p.limit}});}
      case 'invite_list':return good({items:state.invites});
      case 'invite_create':{const row={id:randomUUID(),code:'DEMO-'+randomUUID().slice(0,8).toUpperCase(),ends_at:b.ends_at,max_activations:+b.max_activations,used_count:0,bonus_days:730,enabled:true};state.invites.push(row);return good(row);}
      case 'invite_update':return good(update(state.invites,'id',b.id,{ends_at:b.ends_at,max_activations:+b.max_activations}));
      case 'invite_rotate':return good(update(state.invites,'id',b.id,{code:'DEMO-'+randomUUID().slice(0,8).toUpperCase()}));
      default:return null;
    }
  }
  function community(b){
    const waiting=x=>['received','screening','uncertain','appealed','error'].includes(x.state);
    if(b.action==='sources_status')return direct({waiting:0,listed:1,built_at:now()});
    if(b.action==='list')return direct({items:state.community.filter(x=>b.group==='waiting'?waiting(x):b.group==='sampled'?x.sample:b.group==='rejected'?x.state.startsWith('rejected'):x.state===b.group)});
    if(b.action==='sweep_now'){const xs=state.community.filter(waiting);xs.forEach(x=>x.state='approved');return direct({model:'demo-review',reviewed:xs.length,published:0,left:0});}
    if(b.action==='get'){const item=state.community.find(x=>x.id===b.id);return item?direct({item,audit:item.audit}):bad('投稿不存在');}
    if(['decide','takedown','restore','sample_ok'].includes(b.action)){
      const item=state.community.find(x=>x.id===b.id);if(!item)return bad('投稿不存在');const from=item.state;
      if(b.action==='decide')item.state=b.decision==='approve'?'approved':'rejected';
      if(b.action==='takedown')item.state='removed';if(b.action==='restore')item.state='listed';if(b.action==='sample_ok')item.sample=false;
      item.reason=b.reason||'';item.audit.push({at:now(),actor:'demo-admin',from_state:from,to_state:item.state,note:{reason:item.reason}});return direct({item});
    }return null;
  }
  function handle(method,url,b={}){
    const u=new URL(url,'http://localhost'),p=u.pathname;
    if(!p.startsWith('/api/')&&!p.startsWith('/__simulation'))return null;
    if(method==='POST')calls.push(clone(b));
    let result;
    if(p==='/__simulation/reset'&&method==='POST'){reset();return direct({});}
    if(p==='/__simulation/state')return good(state);
    if(!p.startsWith('/api/'))return null;
    if(p==='/api/admin')result=method==='GET'?direct({service:'shelf-admin',configured:true}):admin(b);
    else if(p==='/api/ops')result=method==='GET'?good({version:2,programs:state.programs,items:[],catalog:state.catalog,subscriptions:recommended(),ads:state.ads.filter(Boolean),modules:state.modules}):ops(b);
    else if(p==='/api/community')result=community(b);
    else if(p==='/api/translate')result=direct({warnings:[]});
    else if(p==='/api/hot'){
      const module=u.searchParams.get('module');
      const boards=state.hot.boards.filter(x=>!module||!Array.isArray(x.modules)||x.modules.includes(module));
      result=direct({updated:now(),items:[{title:'测试榜单：新技术应用的最新进展',url:'https://example.com/report'}],platforms:boards});
    }
    else if(p==='/api/recommend'){
      const mod=state.modules.find(m=>m.slug===u.searchParams.get('module'));
      const rows=state.programs.filter(p=>p.content_type==='article'&&p.recommend_enabled&&p.public_enabled).sort((a,b)=>b.editorial_weight-a.editorial_weight);
      result=direct({strategy_version:'demo-v1',items:mod?.enabled===false?[]:rows.map(p=>({id:p.id,title:p.directory_id==='tech'?'算法候选文章：开源模型的新进展':'市场与产业最新观察',source:p.name,reason:'近期更新 · 节目权重 '+p.editorial_weight}))});
    }else if(p==='/api/listen'){
      const module=u.searchParams.get('module');
      const groups=[{id:'featured-playlists',name:'精选歌单',type:'music',kind:'playlist'},{id:'style-playlists',name:'风格歌单',type:'music',kind:'scene'},{id:'music-chart',name:'热门音乐榜',type:'music',kind:'chart'},{id:'podcast-cn',name:'中国大陆播客榜',type:'podcast',kind:'chart'}]
        .map(g=>{const row=state.catalog.find(x=>x.id===g.id);return {...g,modules:Array.isArray(row&&row.modules)?row.modules:undefined};});
      const visible=groups.filter(g=>{const row=state.catalog.find(x=>x.id===g.id);return (!row||row.enabled&&!row.deleted)&&(!module||!Array.isArray(g.modules)||g.modules.includes(module));});
      const group=visible.find(g=>g.id===u.searchParams.get('g'));
      result=u.searchParams.has('g')&&!group?bad('资源已下架',404):direct(u.searchParams.has('home')?{home:{at:now(),featured:visible.filter(g=>g.kind!=='chart')}}:u.searchParams.has('g')?{group:{...group,items:group.type==='podcast'?state.catalog.filter(x=>x.type==='podcast_program'&&x.enabled&&!x.deleted).map(x=>({id:'pod-'+x.id,show:x.id,name:x.name})):[{id:'track-1',name:'演示内容一'},{id:'track-2',name:'演示内容二'}]}}:{groups:visible});
    }
    if(!result){unhandled.push({method,path:p,action:b.action});result=bad('模拟接口未实现：'+p+' '+(b.action||''));}
    return clone(result);
  }
  return {handle,reset,calls,unhandled,get state(){return state;},subIds};
}
module.exports={createSimulation};
