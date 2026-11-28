// e2e: a book of the shelf is sent to the directory with its whole text (submission v3). The menu entry "收录到公共目录" of an EPUB opens the upload window with the book read in this browser (its chapters
// as HTML, its pictures), the pictures are made smaller, and the service gets: upload_init (rich, the number of pictures), the pictures, then the chapters with their markup, then upload_complete. A text
// that is too long is cut; the pages of a PDF are grouped by its contents. The service's answers are made up here (fetch is replaced), nothing leaves the machine.
// Ports: E2E_APP_PORT (8820), E2E_CDP_PORT (9444).
const { connect, sleep } = require('../cdp');
const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
const APP = process.env.E2E_APP_PORT || '8820', CDP = Number(process.env.E2E_CDP_PORT || 9444), BASE = `http://127.0.0.1:${APP}/`, ORIGIN = `http://127.0.0.1:${APP}`;
const FX = path.join(os.tmpdir(), 'zt_epub_fixtures'); fs.mkdirSync(FX, { recursive: true });
cp.execFileSync('python', ['-X', 'utf8', path.join(__dirname, '..', 'epub_fixture.py'), FX], { stdio: 'ignore' });
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('PASS', name); } else { fail++; console.log('FAIL', name, extra === undefined ? '' : JSON.stringify(extra).slice(0, 700)); } };

(async () => {
  const c = await connect(CDP);
  c.autoDialog(true); await c.desktop(1280, 900, 1);
  await c.send('Network.enable'); await c.send('Network.setCacheDisabled', { cacheDisabled: true }); await c.send('DOM.enable');
  const errs = []; c.on(m => { if (m.method === 'Runtime.exceptionThrown') errs.push(JSON.stringify(m.params.exceptionDetails.exception && m.params.exceptionDetails.exception.description || m.params.exceptionDetails.text).slice(0, 200)); });
  const J = expr => c.js(`(()=>{ const {state,LS,idb,openUpload,shelfBooks,shelfBookRead,upCutHtml,upEpChapters,upPdfChapters,upImage,upFromShelf,upTextLen,communityOn,mineHTML,pubReqOf,openSubmit,publishItem}=window.__zt||{}; return eval(${JSON.stringify(expr)}); })()`);
  const waitFor = async (expr, ms = 20000) => { const t0 = Date.now(); for (;;) { const v = await J(expr); if (v || Date.now() - t0 > ms) return v; await sleep(150); } };
  const fresh = async (lang = 'zh') => {
    await c.goto('about:blank', 200); await c.clearSite(ORIGIN); await c.goto(BASE, 0); await sleep(1200);
    await J(`localStorage.setItem('archive.intro','1'); localStorage.setItem('archive.dirIntroOff','1'); localStorage.setItem('archive.guideTipOff','1'); localStorage.setItem('archive.lang', JSON.stringify('${lang}'))`);
    await c.goto(BASE, 0); await sleep(1800);
  };
  const pick = async name => {                                                                  // the file is chosen the way a person does: through the file input of the add dialog, then saved
    await J(`document.querySelector('#addBtn').click()`); await sleep(400);
    const n = await J(`state.pending.length`);
    const doc = await c.send('DOM.getDocument', { depth: 1 }), inp = await c.send('DOM.querySelector', { nodeId: doc.root.nodeId, selector: '#fileInput' });
    await c.send('DOM.setFileInputFiles', { files: [path.join(FX, name)], nodeId: inp.nodeId });
    await waitFor(`state.pending.length>${n}`, 20000);
    await J(`document.querySelector('#addSave').click()`); await sleep(1200);
  };
  const book = () => J(`(state.items.find(x=>x.type==='epub')||{}).id`);
  const API = ORIGIN + '/api/submit';
  const stub = async () => {                                                                   // the service is made up: what it was sent is kept in window.__sent
    await J(`state.dirData=state.dirData||{items:[],shelves:[]}; state.dirData.submit_api=${JSON.stringify(API)}; state.dirCfg=state.dirCfg||{}; window.__sent=[]; window.__of=window.fetch;
      window.fetch=function(u,o){ u=String(u); if(/\\/api\\/community/.test(u)){
        if(!o||!o.method||o.method==='GET') return Promise.resolve(new Response(JSON.stringify({ok:true,enabled:true}),{status:200,headers:{'Content-Type':'application/json'}}));
        const b=JSON.parse(o.body); window.__sent.push(b); const r={ok:true}; if(b.action==='upload_init'){ r.id='11111111-2222-4333-8444-555555555555'; r.token='tok'; r.state='received'; }
        return Promise.resolve(new Response(JSON.stringify(r),{status:200,headers:{'Content-Type':'application/json'}})); }
        return window.__of.apply(this,arguments); }; true`);
  };

  // ---------------------------------------------------------------- 1. what is read from an EPUB with a picture
  await fresh();
  await pick('picbook.epub');
  const id = await book();
  ok('an EPUB with a picture in every chapter is on the shelf (picbook.epub of epub_fixture.py)', !!id, id);
  const rd = await J(`(async()=>{ const it=state.items.find(x=>x.id===${JSON.stringify(id)}); const r=await shelfBookRead(it); return { n:r.chapters.length, rich:r.rich, imgs:r.imgs.length, titles:r.chapters.map(x=>x.t), hasImg:r.chapters.some(x=>/<img src="img:0"/.test(x.h)), allHtml:r.chapters.every(x=>typeof x.h==='string'), dupHead:r.chapters.some(x=>new RegExp('^\\\\s*<h[2-4][^>]*>'+x.t.replace(/[.*+?^$()|[\\]\\\\]/g,'\\\\$&')+'</h').test(x.h)) }; })()`);
  ok('the chapters come as HTML, with the picture as img:0, the names of the chapters are the ones of the contents, and the heading is not repeated at the top', rd && rd.rich && rd.allHtml && rd.n === 3 && rd.imgs === 3 && rd.hasImg && !rd.dupHead, rd);
  const sm = await J(`(async()=>{ const mk=(w,h)=>new Promise(r=>{ const cv=document.createElement('canvas'); cv.width=w; cv.height=h; const x=cv.getContext('2d'); for(let i=0;i<40;i++){ x.fillStyle='hsl('+(i*9)+',70%,50%)'; x.fillRect((i*37)%w,(i*53)%h,w/3,h/3); } cv.toBlob(r,'image/png'); });
    const big=await mk(2400,1600), small=await mk(10,10); const a=await upImage(big), b=await upImage(small); const d=await createImageBitmap(a);
    return { type:a.type, bytes:a.size, w:d.width, h:d.height, tiny:b }; })()`);
  ok('a picture is made smaller: the longest side 1280 px, WebP (or JPEG), under 380 KB; a tiny one is left out', sm.w <= 1280 && sm.h <= 1280 && sm.bytes <= 380000 && /^image\/(webp|jpeg)$/.test(sm.type) && sm.tiny === null, sm);
  const cut = await J(`(()=>{ const h=Array.from({length:3000},(_,i)=>'<p>'+'字'.repeat(100)+i+'</p>').join(''); const r=upCutHtml('长章',h); return { n:r.length, max:Math.max(...r.map(x=>upTextLen(x.h))), t:r.map(x=>x.t), sum:r.reduce((n,x)=>n+upTextLen(x.h),0), all:upTextLen(h) }; })()`);
  ok('a chapter of 300 000 characters is cut at the end of a block into parts of about 60 000 (none over 100 000), nothing lost', cut.n >= 4 && cut.max <= 100000 && cut.sum === cut.all && cut.t[0] === '长章' && /续1/.test(cut.t[1]), cut);
  const pdf = await J(`(()=>{ const pages=Array.from({length:25},(_,i)=>'<div class="pg" id="p'+(i+1)+'" data-p="'+(i+1)+'">'+(i+1)+'</div><p>第'+(i+1)+'页的文字。</p>').join('');
    const a=upPdfChapters(pages,[]), b=upPdfChapters(pages,[{t:'第一部分',l:1,p:1},{t:'第二部分',l:1,p:13},{t:'小节',l:2,p:5}]); return { a:a.map(x=>x.t), b:b.map(x=>x.t), bLen:b.map(x=>upTextLen(x.h)) }; })()`);
  ok('the pages of a PDF without a contents go ten at a time, named by the pages', pdf.a.length === 3 && pdf.a[0] === '第 1–10 页' && pdf.a[2] === '第 21–25 页', pdf);
  ok('...and with a contents, from one entry of level 1 to the next', pdf.b.length === 2 && pdf.b[0] === '第一部分' && pdf.b[1] === '第二部分' && pdf.bLen[0] > 0 && pdf.bLen[1] > 0, pdf);

  // ---------------------------------------------------------------- 2. the menu entry opens the window with the book read, and the upload goes in the order the service needs
  await stub();
  ok('the service says it takes whole books (communityOn)', await J(`communityOn()`));
  await J(`publishItem(${JSON.stringify(id)})`);
  await waitFor(`document.querySelector('#uploadDlg').open && /章/.test(document.querySelector('#upInfo').textContent)`, 20000);
  const info = await J(`({ open:document.querySelector('#uploadDlg').open, info:document.querySelector('#upInfo').textContent, name:document.querySelector('#upName').value, author:document.querySelector('#upAuthor').value, shelf:document.querySelector('#upShelf').value, opts:document.querySelector('#upShelf').options.length })`);
  ok('the menu entry of an EPUB opens the upload window (not the card window), the book chosen, the title and author filled in, the chapters and pictures counted', info.open && /识别到 \d+ 章/.test(info.info) && /图片 \d+ 张/.test(info.info) && info.name === '带图的书' && info.author === '测试作者' && info.shelf === id && info.opts >= 2, info);
  await J(`(()=>{ const s=document.querySelector('#upSummary'); if(s.value.replace(/\\s+/g,'').length<10) s.value='一本在测试里收录的书，三章文字，一张图。'; s.dispatchEvent(new Event('input',{bubbles:true})); const r=document.querySelector('#upRights'); r.checked=true; r.dispatchEvent(new Event('change',{bubbles:true})); return true; })()`);
  ok('with the rights ticked the button is on', await J(`!document.querySelector('#upGo').disabled`));
  await J(`document.querySelector('#upGo').click()`);
  await waitFor(`window.__sent.some(b=>b.action==='upload_complete')`, 30000);
  const sent = await J(`window.__sent.map(b=>({a:b.action, rich:b.rich, images:b.images, chapters:b.chapters, idx:b.index, html:typeof b.html==='string', text:typeof b.text==='string', dataLen:(b.data||'').length, imgRef:/<img src="img:\\d+"/.test(b.html||'')}))`);
  const kinds = sent.map(x => x.a);
  const init = sent[0], parts = sent.filter(x => x.a === 'upload_part'), imgs = sent.filter(x => x.a === 'upload_image');
  ok('the order is init, the pictures, the chapters, complete', init.a === 'upload_init' && kinds[kinds.length - 1] === 'upload_complete' && kinds.lastIndexOf('upload_image') < kinds.indexOf('upload_part') && imgs.length === 3 && parts.length === 3, kinds);
  ok('init says the chapters come with markup and how many pictures are sent (as many as were made smaller)', init.rich === true && init.images === imgs.length && init.chapters === parts.length, init);
  ok('the chapters go as HTML, one refers to a picture by number, the pictures are base64 and have their numbers from 0', parts.every(x => x.html && !x.text) && parts.some(x => x.imgRef) && imgs.every((x, i) => x.idx === i && x.dataLen > 100), { parts, imgs });
  ok('what was sent is kept in "sent by me" (with the id and the token of the service)', await J(`Object.keys(state.pubReq).some(k=>/^up:/.test(k))`));

  // ---------------------------------------------------------------- 3. a plain text file of the shelf is not "rich"
  await J(`document.querySelector('#uploadDlg').close()`);
  const plain = await J(`(async()=>{ const r=await shelfBookRead({type:'txt', id:'x', title:'t', source:'local', data:'第一章 开始\\n'+'这是一段文字。'.repeat(80)+'\\n第二章 继续\\n'+'这是另一段文字。'.repeat(80)}); return { rich:r.rich, n:r.chapters.length, text:r.chapters.every(x=>typeof x.text==='string'&&x.h===undefined), imgs:r.imgs.length }; })()`);
  ok('a TXT of the shelf goes as plain chapters (no markup, no pictures), as the upload of a file always did', plain && plain.rich === false && plain.n === 2 && plain.text && plain.imgs === 0, plain);
  ok('no error was thrown in the page', errs.length === 0, errs);
  await c.close && c.close();
  console.log(`${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('FAIL exception', e && e.stack || e); process.exit(1); });
