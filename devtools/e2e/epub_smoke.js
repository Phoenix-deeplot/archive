// Real books through the real page (not part of run_all: the books are the user's own).
//   $env:E2E_EPUBS = 'C:\books\a.epub|C:\books\b.epub'; node devtools/e2e/epub_smoke.js [result.json]
// For every file: chosen in the add dialog (the page's own flow), saved, opened in the reader. What is written (and printed, one line a book) is what the experiment measures:
// whether it opened, how long the conversion took, the chapters, the characters, the size of the page, the entries of the contents, the cover, how long the reader took to show it.
// Ports as the other tests: E2E_APP_PORT (8820), E2E_CDP_PORT (9444).
const { connect, sleep } = require('./cdp');
const fs = require('fs');
const APP = process.env.E2E_APP_PORT || '8820', CDP = Number(process.env.E2E_CDP_PORT || 9444), BASE = `http://127.0.0.1:${APP}/`;
const files = String(process.env.E2E_EPUBS || '').split('|').map(s => s.trim()).filter(Boolean);
if (!files.length) { console.log('set E2E_EPUBS to the paths of the books, separated by |'); process.exit(2); }

(async () => {
  const c = await connect(CDP);
  c.autoDialog(true); await c.desktop(1280, 900, 1);
  await c.send('Network.enable'); await c.send('Network.setCacheDisabled', { cacheDisabled: true });
  await c.send('DOM.enable');
  const J = expr => c.js(`(()=>{ const {state,idb,LS,loadAll,openReader,epConvert}=window.__zt||{}; return eval(${JSON.stringify(expr)}); })()`);
  const waitFor = async (expr, ms) => { const t0 = Date.now(); for (;;) { const v = await J(expr); if (v || Date.now() - t0 > ms) return v; await sleep(150); } };
  const results = [];
  for (const file of files) {
    const r = { file: require('path').basename(file), mb: +(fs.statSync(file).size / 1048576).toFixed(1) };
    try {
      await c.goto('about:blank', 200); await c.clearSite('http://127.0.0.1:' + APP); await c.goto(BASE, 0); await sleep(1500);
      await J(`localStorage.setItem('archive.intro','1'); localStorage.setItem('archive.dirIntroOff','1'); localStorage.setItem('archive.guideTipOff','1')`);
      await c.goto(BASE, 0); await sleep(1800);
      await J(`document.querySelector('#addBtn').click()`); await sleep(500);
      const doc = await c.send('DOM.getDocument', { depth: 1 }); const inp = await c.send('DOM.querySelector', { nodeId: doc.root.nodeId, selector: '#fileInput' });
      const t0 = Date.now();
      await c.send('DOM.setFileInputFiles', { files: [file], nodeId: inp.nodeId });
      const got = await waitFor(`state.pending.length>0 || (document.querySelector('#addMsg') && !document.querySelector('#addMsg').hidden && /跳过|skipped/.test(document.querySelector('#addMsg').textContent) && !/正在|Turning|Converting/.test(document.querySelector('#addMsg').textContent))`, 120000);
      r.convertMs = Date.now() - t0;
      const p = await J(`state.pending.length ? (()=>{ const p=state.pending[0], e=p.ep; return {title:p.title, author:e.author, lang:e.lang, minutes:e.minutes, summaryLen:(p.summary||'').length, keywords:p.keywords, chapters:e.chapters, chars:e.chars, bodyKB:Math.round(new Blob([e.body]).size/1024), toc:e.toc.length, emptyUnits:e.units.filter(u=>!u).length, cover:e.cover?Math.round(e.cover.length/1024):0}; })() : null`);
      if (!p) { r.opened = false; r.message = await J(`document.querySelector('#addMsg').textContent`); results.push(r); console.log(JSON.stringify(r)); continue; }
      Object.assign(r, { opened: true }, p);
      await J(`document.querySelector('#addSave').click()`); await waitFor(`state.items.some(x=>x.type==='epub')`, 30000);
      const id = await J(`(state.items.find(x=>x.type==='epub')||{}).id||''`);
      const t1 = Date.now();
      await J(`openReader(${JSON.stringify(id)})`);
      r.reader = await waitFor(`(()=>{ const f=document.querySelector('#frame'); try{ const d=f.contentDocument; return d && d.readyState==='complete' && d.querySelectorAll('section[data-ch]').length>0 ? {sections:d.querySelectorAll('section[data-ch]').length, headings:d.querySelectorAll('h2,h3,h4').length, links:d.querySelectorAll('a[href^="#"]').length, text:d.body.textContent.length, paged:d.documentElement.classList.contains('paged'), pages:window.__zt.PGD.pages, info:document.querySelector('#rbInfo').textContent} : null; }catch(e){ return null; } })()`, 60000);
      r.readerMs = Date.now() - t1;
      r.tocPanel = await J(`state.toc.length`);
      // the longest chapter: how long it takes to open, and how many pages it is (the columns of a long chapter are the heavy part)
      const big = await J(`(()=>{ const x=state.items.find(y=>y.type==='epub'), u=x.ftext.map(s=>String(s).length); const i=u.indexOf(Math.max(...u)); return {c:i+1, chars:u[i], n:u.length}; })()`);
      const t2 = Date.now();
      await J(`window.__zt.epGo(state.items.find(y=>y.type==='epub'), ${big.c})`);
      const bg = await waitFor(`(()=>{ const e=window.__zt.epReading(); const f=document.querySelector('#frame'); try{ return e && e.c===${big.c} && f.contentDocument.readyState==='complete' && !!f.contentDocument.getElementById('p${big.c}') && f.contentDocument.documentElement.classList.contains('paged') ? {pages:window.__zt.PGD.pages} : null; }catch(x){ return null; } })()`, 60000);
      r.biggest = { chapter: big.c, of: big.n, chars: big.chars, ms: Date.now() - t2, pages: bg && bg.pages };
    } catch (e) { r.error = String(e && e.message || e).slice(0, 200); }
    results.push(r); console.log(JSON.stringify(r));
  }
  if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify(results, null, 1), 'utf8');
  c.close(); process.exit(0);
})().catch(e => { console.log('crash', e && e.stack || e); process.exit(2); });
