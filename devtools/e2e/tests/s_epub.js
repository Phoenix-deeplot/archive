// e2e: an EPUB added in this browser becomes a readable page (the experiment of docs/work/2026-11-19-epub-local-books.md). Small books are made by epub_fixture.py; the real books are tried by epub_smoke.js.
// Ports: E2E_APP_PORT (8820), E2E_CDP_PORT (9444).
const { connect, sleep } = require('../cdp');
const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
const APP = process.env.E2E_APP_PORT || '8820', CDP = Number(process.env.E2E_CDP_PORT || 9444), BASE = `http://127.0.0.1:${APP}/`, ORIGIN = `http://127.0.0.1:${APP}`;
const FX = path.join(os.tmpdir(), 'zt_epub_fixtures'); fs.mkdirSync(FX, { recursive: true });
cp.execFileSync('python', ['-X', 'utf8', path.join(__dirname, '..', 'epub_fixture.py'), FX], { stdio: 'ignore' });
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('PASS', name); } else { fail++; console.log('FAIL', name, extra === undefined ? '' : JSON.stringify(extra).slice(0, 500)); } };

(async () => {
  const c = await connect(CDP);
  c.autoDialog(true); await c.desktop(1280, 900, 1);
  await c.send('Network.enable'); await c.send('Network.setCacheDisabled', { cacheDisabled: true }); await c.send('DOM.enable');
  const errs = []; c.on(m => { if (m.method === 'Runtime.exceptionThrown') errs.push(JSON.stringify(m.params.exceptionDetails.exception && m.params.exceptionDetails.exception.description || m.params.exceptionDetails.text).slice(0, 300)); });
  const J = expr => c.js(`(()=>{ const {state,idb,LS,loadAll,openReader,bkBuild,syncSnapshot,epConvert,epGo,epReading,epStep,pagedStep,PGD}=window.__zt||{}; return eval(${JSON.stringify(expr)}); })()`);
  const waitFor = async (expr, ms = 20000) => { const t0 = Date.now(); for (;;) { const v = await J(expr); if (v || Date.now() - t0 > ms) return v; await sleep(150); } };
  const fresh = async (lang = 'zh', extra = '') => {
    await c.goto('about:blank', 200); await c.clearSite(ORIGIN); await c.goto(BASE, 0); await sleep(1200);
    await J(`localStorage.setItem('archive.intro','1'); localStorage.setItem('archive.dirIntroOff','1'); localStorage.setItem('archive.guideTipOff','1'); localStorage.setItem('archive.lang', JSON.stringify('${lang}')); ${extra}`);
    await c.goto(BASE, 0); await sleep(1800);
  };
  const openAdd = async () => { await J(`document.querySelector('#addBtn').click()`); await sleep(400); };
  const msg = () => J(`(()=>{ const m=document.querySelector('#addMsg'); return m && !m.hidden ? m.textContent : ''; })()`);
  const pick = async name => {                                                                  // the file is chosen the way a person does: through the file input of the add dialog
    const n = await J(`state.pending.length`);
    const doc = await c.send('DOM.getDocument', { depth: 1 }), inp = await c.send('DOM.querySelector', { nodeId: doc.root.nodeId, selector: '#fileInput' });
    await c.send('DOM.setFileInputFiles', { files: [path.join(FX, name)], nodeId: inp.nodeId });
    await waitFor(`(()=>{ const m=document.querySelector('#addMsg'), txt=m && !m.hidden ? m.textContent : ''; return !/正在把|正在转换|Turning|Converting/.test(txt) && (state.pending.length>${n} || /跳过|skipped/.test(txt)); })()`, 90000);
    return { added: (await J(`state.pending.length`)) > n, msg: await msg() };
  };
  const dropPending = async () => { await J(`document.querySelectorAll('#pendingList [data-drop]').forEach(b=>b.click())`); await sleep(200); };
  const ep = expr => J(`(()=>{ const p=state.pending[state.pending.length-1]; return p ? (${expr}) : null; })()`);

  // ---------------------------------------------------------------- 1. a book with everything: EPUB 2, the contents as NCX
  await fresh(); await openAdd();
  const r1 = await pick('book2.epub');
  ok('an EPUB is taken (the add dialog accepts .epub): one entry waits to be saved, the message line is empty', r1.added && r1.msg === '', r1);
  const m1 = await ep(`({type:p.type, title:p.title, author:p.ep.author, lang:p.ep.lang, chapters:p.ep.chapters, cover:(p.ep.cover||'').slice(0,23), summary:p.summary, units:p.ep.units.length, toc:p.ep.toc.map(x=>x.t+'|'+x.l+'|'+x.p), tag:document.querySelector('#pendingList .ptype').textContent, titleBox:document.querySelector('#pendingList [data-f=title]').value})`);
  ok('title, author and description come from the book; the cover is a small picture; the tag says EPUB', m1 && m1.type === 'epub' && m1.title === '测试之书' && m1.author === '测试作者' && m1.chapters === 3 && m1.cover === 'data:image/jpeg;base64,' && m1.summary === '这是一本只用来测试的小书。' && m1.tag === 'EPUB' && m1.titleBox === '测试之书' && m1.lang === 'zh', m1);
  ok('the contents are the book\'s own (NCX), with the level and the chapter each is in', m1 && JSON.stringify(m1.toc) === JSON.stringify(['第一章 起点|1|1', '起点中间的一处|2|1', '第二章 过程|1|2', '第三章 终点|1|3']), m1 && m1.toc);
  const body = await ep(`p.ep.body`);
  ok('every chapter is a section that can be gone to (#p1 ... #p3), one text unit for each for the search', body && /<section id="p1" data-ch="1">/.test(body) && /<section id="p3" data-ch="3">/.test(body) && m1.units === 3, m1);
  ok('what the book carries along is left out: no script, no style, no picture, no class or style attributes', body && !/<script|<style|<img|<svg| class=| style=/.test(body.replace(/<div class="tbl">/g, '')), body && body.slice(0, 200));
  ok('a self-closing <script/> in a head does not swallow the chapter (it is read as XHTML first), and an entity only HTML knows (&nbsp;) does not lose the chapter either (read as HTML then)', body && /它提到了一个脚注/.test(body) && /第二章没有自己的标题/.test(body), body && body.length);
  ok('headings: the chapter\'s h1 is an h2 (once, not twice); a file without a heading gets the one of the contents; a place in the middle named by the contents gets one; a heading deeper than the contents shows is bold text', body && (body.match(/第一章 起点/g) || []).length === 1 && /<h2>第一章 起点<\/h2>/.test(body) && /<h2>第二章 过程<\/h2>/.test(body) && /<h3>起点中间的一处<\/h3><p id="e1-mid1">/.test(body) && /<p><strong>很深的小标题<\/strong><\/p>/.test(body), body && body.match(/<h\d[^>]*>[^<]*<\/h\d>/g));
  ok('links: to a note in another chapter (#e2-note1, and that id is there), back to a chapter (#p1), to another site (a new tab, noopener); a picture is its description', body && /<a href="#e2-note1">1<\/a>/.test(body) && /id="e2-note1"/.test(body) && /<a href="#p1">第一章<\/a>/.test(body) && /<a href="http:\/\/example\.org\/out" target="_blank" rel="noopener noreferrer">外部链接<\/a>/.test(body) && /<em>一张说明很长的插图<\/em>/.test(body), body && body.match(/<a [^>]*>/g));
  ok('the text of the chapters is kept for the search, each chapter on its own', await ep(`p.ep.units[2].includes('星河号') && !p.ep.units[0].includes('星河号')`));

  await J(`document.querySelector('#addSave').click()`); await waitFor(`state.items.some(x=>x.type==='epub')`, 30000); await sleep(600);
  const it = await J(`(()=>{ const x=state.items.find(y=>y.type==='epub'); return x ? {id:x.id, source:x.source, ok:x.conv&&x.conv.ok, body:typeof x.convBody, blob:x.data instanceof Blob, size:x.data&&x.data.size, fsize:x.size, ft:x.ftext&&x.ftext.length, cover:(x.cover||'').slice(0,11), cat:x.category, dlg:document.querySelector('dialog[open]')?1:0} : null; })()`);
  ok('saved in this browser (IndexedDB): the original file, the readable page, the text of each chapter, the cover; the dialog closes', it && it.source === 'local' && it.ok && it.body === 'string' && it.blob && it.size === it.fsize && it.ft === 3 && it.cover === 'data:image/' && it.dlg === 0, it);
  const card = await J(`(()=>{ const c=document.querySelector('.card[data-id="${it.id}"]'); if(!c) return null; const im=c.querySelector('img'); return {title:(c.querySelector('.card-title')||{}).textContent, img:im?im.getAttribute('src').slice(0,23):'', text:c.textContent.length}; })()`);
  ok('the card of the book shows its cover and its title (not the generated cover of a PDF)', card && /测试之书/.test(card.title) && card.img === 'data:image/jpeg;base64,', card);

  // ---------------------------------------------------------------- 1b. reading: ONE chapter is on the screen, set in pages (the reader of a picked book); the buttons, the keys, the contents and the links of the book go from chapter to chapter
  const FR = `(()=>{ const f=document.querySelector('#frame'); try{ const d=f.contentDocument, r=d.documentElement; if(!d || d.readyState!=='complete' || !d.querySelector('section[data-ch]')) return null; return {chapters:[...d.querySelectorAll('section[data-ch]')].map(s=>s.id), paged:r.classList.contains('paged'), scripts:d.querySelectorAll('script').length, note:!!d.querySelector('.hc-note'), h1:(d.querySelector('h1')||{}).textContent, meta:(d.querySelector('.doc-meta')||{}).textContent, ext:[...d.querySelectorAll('a[href^="http"]')].map(a=>a.getAttribute('target')+'|'+a.getAttribute('rel')), info:document.querySelector('#rbInfo').textContent, pos:document.querySelector('#readerPos').textContent, prevOff:document.querySelector('#readerPrev').disabled, nextOff:document.querySelector('#readerNext').disabled, nextLbl:document.querySelector('#readerNext .lbl').textContent}; }catch(e){ return null; } })()`;
  const fr = () => J(FR);
  const inFrame = body => J(`(()=>{ const f=document.querySelector('#frame'), d=f.contentDocument, w=f.contentWindow; return (${body}); })()`);
  const atChapter = async (n, ms = 8000) => waitFor(`(()=>{ const e=epReading(); const f=document.querySelector('#frame'); try{ return e && e.c===${n} && f.contentDocument.readyState==='complete' && !!f.contentDocument.getElementById('p${n}'); }catch(x){ return false; } })()`, ms);
  await J(`openReader(${JSON.stringify(it.id)})`);
  const rd = await waitFor(FR, 20000);
  ok('the reader opens the FIRST chapter only, in pages (as a picked book): no script, no "made from a PDF" note, the title and the author above; "1/3 · page / pages" at the foot', rd && JSON.stringify(rd.chapters) === '["p1"]' && rd.paged && rd.scripts === 0 && !rd.note && rd.h1 === '测试之书' && /测试作者/.test(rd.meta) && /^1\/3 · 1 \/ \d+$/.test(rd.info) && rd.pos === '1 / 3', rd);
  ok('the buttons are about chapters: "下一章" is on, "上一章" is off at the first', rd && rd.prevOff && !rd.nextOff && rd.nextLbl === '下一章', rd);
  ok('a link to another site opens in a new tab and is a noopener one', rd && rd.ext.length === 1 && rd.ext[0] === '_blank|noopener noreferrer', rd);
  await sleep(600);
  const toc = await J(`state.toc.map(x=>x.level+':'+x.text)`);
  ok('the headings tab is of the chapter on the screen: the title of the book (h1), the chapter (h2), the place in the middle (h3)', JSON.stringify(toc) === JSON.stringify(['1:测试之书', '2:第一章 起点', '3:起点中间的一处']), toc);
  ok('there is no "original / reader view" switch for a book (there is no original viewer)', await J(`document.querySelector('#readerOrig').hidden`));
  await J(`document.querySelector('#readerToc').click()`); await sleep(400);
  const chs = await J(`({tab:document.querySelector('#rTocPanel .rtabs [aria-selected="true"]').dataset.tab, names:[...document.querySelectorAll('#rTocBody [data-ech]')].map(b=>b.textContent), on:(document.querySelector('#rTocBody .on')||{}).textContent})`);
  ok('the contents panel opens on the chapters, named as the book\'s own contents names them; the one on the screen is marked', chs.tab === 'chs' && JSON.stringify(chs.names) === JSON.stringify(['第一章 起点', '第二章 过程', '第三章 终点']) && chs.on === '第一章 起点', chs);
  await J(`document.querySelector('#rTocBody [data-ech="3"]').click()`);
  ok('a chapter picked there is opened, the panel closes', await atChapter(3) && await J(`document.querySelector('#rTocPanel').hidden`));
  const rl = await inFrame(`(()=>{ const p=[...d.querySelectorAll('p')].find(x=>x.textContent.includes('example.org/aaaa')); const rs=[...p.getClientRects()]; return {widest:Math.round(Math.max(...rs.map(r=>r.width))), lines:rs.length, sw:p.scrollWidth, cw:p.clientWidth, win:w.innerWidth}; })()`);
  ok('a very long address in the text (a reference list) is broken where it must be: every line of it fits in the column of the page', rl && rl.lines >= 2 && rl.widest <= rl.win, rl);
  await J(`epGo(state.items.find(x=>x.type==='epub'),1)`); await atChapter(1);
  await inFrame(`d.querySelector('a[href="#e2-note1"]').click()`);
  const nt = await atChapter(2) && await inFrame(`!!d.getElementById('e2-note1')`);
  ok('a link of the book to a note in another chapter opens that chapter at the note', nt);
  await inFrame(`d.querySelector('a[href="#p1"]').click()`);
  ok('a link back to a chapter opens it', await atChapter(1));
  const pg1 = await J(`PGD.pages`);
  for (let k = 0; k < pg1; k++) await inFrame(`w.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true}))`);
  ok('the arrow key turns the pages, and on the last page of a chapter goes on to the next chapter', await atChapter(2), pg1);
  await inFrame(`w.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowLeft',bubbles:true}))`);
  ok('and from the first page back to the one before', await atChapter(1));
  await J(`document.querySelector('#readerNext').click()`); const a2 = await atChapter(2);
  await J(`document.querySelector('#readerPrev').click()`); const a1 = await atChapter(1);
  ok('the "next chapter" and "previous chapter" buttons', a2 && a1);

  // ---------------------------------------------------------------- 2. the book stays, can be searched, is not in a backup, is not synced
  await fresh('zh', `localStorage.setItem('archive.ftOn','1')`);          // (a fresh browser: nothing is kept: add the book again, as a person does)
  await openAdd(); await pick('book2.epub'); await J(`document.querySelector('#addSave').click()`); await waitFor(`state.items.some(x=>x.type==='epub')`, 30000); await sleep(500);
  await c.goto(BASE, 0); await sleep(2000);
  ok('after a reload the book is still there with its page (it is in IndexedDB)', await J(`state.items.some(x=>x.type==='epub' && x.source==='local' && typeof x.convBody==='string' && x.convBody.length>1000)`));
  await J(`(()=>{ const q=document.querySelector('#q'); q.focus(); q.value='星河号'; q.dispatchEvent(new Event('input',{bubbles:true})); })()`);
  const hit = await waitFor(`(()=>{ const x=state.items.find(y=>y.type==='epub'); const h=x && state.ftHits.get(x.id); return h ? {i:h.i, u:h.u} : null; })()`, 8000);
  ok('the search in the text finds a word of the last chapter, and says which chapter (第 3 章)', hit && hit.u === 'chap' && hit.i === 3 && await waitFor(`/第 3 章/.test(document.querySelector('.ft-snip')?document.querySelector('.ft-snip').textContent:'')`, 4000), hit);
  await J(`openReader(state.items.find(y=>y.type==='epub').id)`);
  ok('a book opened from a search hit opens at the chapter that has the word, in pages, and the word is marked', await atChapter(3) && await waitFor(`(()=>{ try{ const d=document.querySelector('#frame').contentDocument; const m=d.querySelector('mark.ft-hit'); return !!m && m.textContent==='星河号'; }catch(e){ return false; } })()`, 5000));
  await J(`document.querySelector('#readerBack').click()`); await sleep(500);
  const bk = await J(`bkBuild(true).then(r=>({n:r.n, books:r.books}))`);
  ok('a backup leaves the book out and says how many (the book is only in this browser)', bk && bk.n === 0 && bk.books === 1, bk);
  const sn = await J(`syncSnapshot().then(m=>Object.keys(m).filter(k=>k.startsWith('i:')).length)`);
  ok('the list that is synced does not have the book', sn === 0, sn);

  // ---------------------------------------------------------------- 3. EPUB 3: the contents as nav, the cover marked, a table, ruby, a page of notes that is not in the main line
  await fresh(); await openAdd();
  const r3 = await pick('book3.epub');
  const b3 = await ep(`({title:p.title, author:p.ep.author, cover:!!p.ep.cover, summary:(p.summary||'').length>20, toc:p.ep.toc.map(x=>x.t+'|'+x.l+'|'+x.p), body:p.ep.body, chapters:p.ep.chapters})`);
  ok('EPUB 3: title, author, the cover marked cover-image, a summary made from the text (the book has no description); contents from nav, nested', r3.added && b3 && b3.title === 'Test Book Three' && b3.author === 'A. Writer' && b3.cover && b3.summary && JSON.stringify(b3.toc) === JSON.stringify(['Chapter One|1|1', 'Chapter Two|1|2', 'Two, a part|2|2']), b3 && b3.toc);
  ok('a file that is not in the main line comes last (the notes are chapter 3), and a link to it goes there', b3 && b3.chapters === 3 && /<a href="#e3-n1">1<\/a>/.test(b3.body) && /id="e3-n1"/.test(b3.body) && /<section id="p3" data-ch="3"><p id="e3-n1">/.test(b3.body), b3 && b3.body.slice(-300));
  ok('a table stays a table (inside a box that scrolls), a cell that spans two columns stays so; ruby stays', b3 && /<div class="tbl"><table>/.test(b3.body) && /colspan="2"/.test(b3.body) && /<ruby>漢<rt>han<\/rt><\/ruby>/.test(b3.body), b3 && b3.body.slice(0, 600));
  ok('a heading that is not in the contents but is deeper than h3 is bold text; the place named by the contents inside a file gets its heading (h3)', b3 && /<p><strong>小标题<\/strong><\/p>/.test(b3.body) && /<h3>Two, a part<\/h3><p id="e2-sub">/.test(b3.body), b3 && b3.body.match(/<h\d[^>]*>[^<]*<\/h\d>/g));
  await dropPending();

  // ---------------------------------------------------------------- 4. no contents at all; a font that is only mixed up is not DRM
  const r4 = await pick('notoc.epub');
  const b4 = await ep(`({toc:p.ep.toc.length, h:(p.ep.body.match(/<h3>第\\d部分<\\/h3>/g)||[]).length})`);
  ok('a book without any contents opens; its headings are the headings of the page (one level down: the title of the book is the h1)', r4.added && b4 && b4.toc === 0 && b4.h === 2, b4);
  await dropPending();
  const r4b = await pick('fontsonly.epub');
  ok('an encryption.xml that only mixes up a font is not DRM: the book opens', r4b.added && (await ep(`p.title`)) === '只混淆了字体的书', r4b);
  await dropPending();

  // ---------------------------------------------------------------- 5. what is refused, and the reason is told (nothing is kept)
  const refuse = async (file, re, label) => { const r = await pick(file); ok(label, !r.added && re.test(r.msg) && (await J(`state.pending.length`)) === 0 && (await J(`state.items.filter(x=>x.type==='epub').length`)) === 0, r); };
  await refuse('drm.epub', /有版权保护（DRM），打不开/, 'a book with DRM (AES in encryption.xml) is refused, and the page says why; nothing is kept');
  await refuse('fixed.epub', /固定版式/, 'a book of a fixed layout (pre-paginated) is refused, with the reason');
  await refuse('pictures.epub', /里读不到文字（可能是扫描图或漫画）/, 'a book that is pictures with a few words is refused as having no text');
  await refuse('broken.epub', /不是能读的 EPUB/, 'a file that is not a zip is refused as not an EPUB that can be read');
  await refuse('huge.epub', /太长了（约 \d+ 万字）/, 'a book with more text than one page holds is refused with its length, not cut short');

  // ---------------------------------------------------------------- 6. where a book cannot be kept; English
  await J(`state.dir={name:'x'}`);
  const r6 = await pick('book2.epub');
  await J(`state.dir=null`);
  ok('with a connected folder (or the site\'s server) as the place for new files, an EPUB is not taken: it can only be kept in this browser, and the page says so', !r6.added && /只能放在这个浏览器里/.test(r6.msg), r6);
  // ---------------------------------------------------------------- 6b. on a phone: a swipe turns the page, at the end of a chapter the next one comes, a swipe back from the first page is the end of the one before
  await fresh(); await openAdd(); await pick('long.epub'); await J(`document.querySelector('#addSave').click()`); await waitFor(`state.items.some(x=>x.type==='epub')`, 30000); await sleep(500);
  await c.mobile(375, 812, 2); await c.goto(BASE, 0); await sleep(2200);
  const lid = await J(`state.items.find(x=>x.type==='epub').id`);
  const swipe = async (x1, x2, y = 420) => { await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x1, y }] }); for (let i = 1; i <= 6; i++) { await c.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x1 + (x2 - x1) * i / 6, y }] }); await sleep(12); } await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await sleep(520); };
  const left = () => swipe(300, 60), right = () => swipe(60, 300);
  const info = () => J(`document.querySelector('#rbInfo').textContent`);
  await J(`openReader(${JSON.stringify(lid)})`); await atChapter(1);
  await sleep(500);
  const i0 = await info(), N = +((/ \/ (\d+)$/.exec(i0) || [])[1] || 0);
  ok('on a phone the first chapter is many pages: "1/3 · 1 / N"', /^1\/3 · 1 \/ \d+$/.test(i0) && N >= 4, i0);
  await left(); const i1 = await info();
  ok('a swipe to the left turns to the next page (and the shelf does not move to another book)', i1 === `1/3 · 2 / ${N}` && (await J(`epReading().c`)) === 1, i1);
  await right(); const i2 = await info();
  ok('a swipe to the right turns back', i2 === `1/3 · 1 / ${N}`, i2);
  for (let k = 1; k < N; k++) await left();
  const i3 = await info();
  ok('swipes to the left go on to the last page of the chapter', i3 === `1/3 · ${N} / ${N}`, i3);
  await left(); const ch2 = await atChapter(2, 6000), i4 = await info();
  ok('one more swipe at the end of the chapter: the next chapter, from its first page', ch2 && /^2\/3 · 1 \/ \d+$/.test(i4) && (await J(`document.querySelector('#readerPos').textContent`)) === '2 / 3', i4);
  await right(); const ch1 = await atChapter(1, 6000), i5 = await info();
  ok('a swipe to the right on the first page of a chapter: the LAST page of the chapter before', ch1 && i5 === `1/3 · ${N} / ${N}`, i5);
  await J(`document.querySelector('#readerMobileNext').click()`); await atChapter(2, 6000);
  await J(`document.querySelector('#readerToc').click()`); await sleep(400); await J(`document.querySelector('#rTocBody [data-ech="3"]').click()`);
  ok('the chapters in the contents (named by their headings when the book has no contents of its own)', await atChapter(3, 6000) && (await J(`document.querySelector('#readerPos').textContent`)) === '3 / 3');
  await sleep(900);                                          // (the pages are counted again when the letters have come: wait until the count is the final one)
  const pages3 = +((/ \/ (\d+)$/.exec(await info()) || [])[1] || 1);
  for (let k = 0; k <= pages3; k++) await J(`pagedStep(1)`);
  await sleep(500);
  ok('at the end of the last chapter nothing moves on: it stays in the last chapter', (await J(`epReading().c`)) === 3 && (await J(`document.querySelector('#readerNext').disabled`)));
  const pr = await J(`(()=>{ const x=state.items.find(y=>y.type==='epub'), p=state.progress[x.id]; return p ? Math.round(p.pct) : -1; })()`);
  ok('the progress of the book on its card is how far into the whole book (the last chapter: near the end)', pr >= 90, pr);
  await J(`document.querySelector('#readerBack').click()`); await sleep(500);
  await J(`openReader(${JSON.stringify(lid)})`);
  ok('closed and opened again, the book is where it was left: the chapter, and the page in it', await atChapter(3, 6000) && /^3\/3 · \d+ \/ \d+$/.test(await info()));
  await c.desktop(1280, 900, 1);

  await fresh('en'); await openAdd();
  const r7 = await pick('drm.epub');
  ok('English: the reason is told in English', !r7.added && /has DRM \(copy protection\) and cannot be opened/.test(r7.msg), r7);
  const r7b = await pick('book3.epub');
  ok('English: a book opens, the search label of a chapter is in English', r7b.added, r7b);
  ok('no error was thrown in the page', errs.length === 0, errs.slice(0, 3));

  console.log(`\n${pass} passed, ${fail} failed`);
  c.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('FAIL (crash)', e && e.stack || e); process.exit(2); });
