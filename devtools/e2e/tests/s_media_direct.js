// E2E: /c/{id} gallery lightbox, audio inline playback + series, video inline player + series, micro-interactions.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { execFileSync } = require('node:child_process');
const { connect, sleep } = require('../cdp');
const P = require('../paths');

const CDP_PORT = +(process.env.E2E_CDP_PORT || 9444);
const WEB_PORT = +(process.env.E2E_MEDIA_PORT || 8867);
const ORIGIN = `http://127.0.0.1:${WEB_PORT}`;

const pages = JSON.parse(execFileSync('python', ['-X', 'utf8', '-c', `import json, sys
sys.path.insert(0, ${JSON.stringify(P.SRC)})
import seo_directory as sd
gal = sd.render_item_page(
    {'id':'gal901','type':'gallery','title':'建筑光影九图','url':'https://img.example/g901','summary':'极简建筑摄影','gallery_images':['https://img.example/1.jpg','https://img.example/2.jpg','https://img.example/3.jpg']},
    ${JSON.stringify(ORIGIN)}, '知树阅读',
    enriched={'series':[{'id':'gal902','title':'城市夜色合集','href':'/c/gal902','date':'2026-12-15'}]},
    directory_api=${JSON.stringify(ORIGIN)}
)
aud = sd.render_item_page(
    {'id':'aud901','type':'audio','title':'AI 工程化对谈','url':'https://pod.example/ep1','summary':'播客单集','audio':{'url':'${ORIGIN}/sample.mp3','dur':60}},
    ${JSON.stringify(ORIGIN)}, '知树阅读',
    shelf={'id':'pod-a','name':'知树播客'},
    enriched={'series':[{'id':'aud902','title':'第二期：Agent 落地','href':'/c/aud902','date':'2026-12-14'}]},
    directory_api=${JSON.stringify(ORIGIN)}
)
vid = sd.render_item_page(
    {'id':'vid901','type':'video','title':'Attention 可视化','url':'https://www.bilibili.com/video/BV1xx411c7mD','summary':'科普视频','bvid':'BV1xx411c7mD'},
    ${JSON.stringify(ORIGIN)}, '知树阅读',
    shelf={'id':'vid-a','name':'科普频道'},
    enriched={'series':[{'id':'vid902','title':'下一期：KV Cache 详解','href':'/c/vid902','date':'2026-12-14'}]},
    directory_api=${JSON.stringify(ORIGIN)}
)
print(json.dumps({'gal':gal,'aud':aud,'vid':vid}))`], { encoding: 'utf8' }));

let likes = 2;
const comments = [{ id: 1, author: '早鸟读者', text: '干货很足', created_at: '2026-12-15' }];

const server = http.createServer(async (req, res) => {
  const u = req.url.split('?')[0];
  if (u === '/media-direct.js') {
    res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
    return res.end(fs.readFileSync(path.join(P.SRC, 'media-direct.js')));
  }
  if (u === '/c/gal901' || u === '/c/aud901' || u === '/c/vid901') {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    return res.end(pages[u.slice(3, 6)]);
  }
  if (u === '/api/seo/interact') {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    if (req.method === 'GET') return res.end(JSON.stringify({ ok: true, id: 'aud901', likes, comments }));
    let raw = '';
    for await (const ch of req) raw += ch;
    const b = JSON.parse(raw || '{}');
    if (b.action === 'like') { likes += 1; return res.end(JSON.stringify({ ok: true, id: b.id, likes })); }
    if (b.action === 'comment') {
      const c = { id: comments.length + 1, author: b.author || '读者', text: b.text, created_at: '2026-12-16' };
      comments.unshift(c);
      return res.end(JSON.stringify({ ok: true, id: b.id, comment: c, likes, comments }));
    }
  }
  res.writeHead(404).end();
});

(async () => {
  const c = await connect(CDP_PORT, { newShell: true });
  try {
    await new Promise(resolve => server.listen(WEB_PORT, '127.0.0.1', resolve));
    await c.desktop();

    // 1. Gallery lightbox + prev/next + series
    await c.goto(ORIGIN + '/c/gal901');
    await c.js('document.querySelector(".gal img").click()');
    assert.equal(await c.js('document.getElementById("md-lightbox").hidden'), false);
    assert.equal(await c.js('document.querySelector("#md-lightbox .lb-info").textContent'), '1 / 3');
    await c.js('document.querySelector("#md-lightbox .lb-next").click()');
    assert.equal(await c.js('document.querySelector("#md-lightbox .lb-info").textContent'), '2 / 3');
    await c.js('document.querySelector("#md-lightbox .lb-close").click()');
    assert.equal(await c.js('document.getElementById("md-lightbox").hidden'), true);
    assert.match(await c.js('document.querySelector(".series-list").textContent'), /城市夜色合集/);

    // 2. Audio native player + series + micro-interactions
    await c.goto(ORIGIN + '/c/aud901');
    await sleep(150);
    assert.ok(await c.js('!!document.getElementById("md-audio")'));
    assert.match(await c.js('document.querySelector(".series-list").textContent'), /Agent 落地/);
    assert.equal(await c.js('document.querySelector(".md-like-count").textContent'), '2');
    await c.js('document.querySelector(".md-like-btn").click()');
    await sleep(150);
    assert.equal(await c.js('document.querySelector(".md-like-count").textContent'), '3');
    await c.js('document.querySelector(".md-comment-form [name=author]").value = "测试同学"');
    await c.js('document.querySelector(".md-comment-form [name=text]").value = "这期播客很实用"');
    await c.js('document.querySelector(".md-comment-form button").click()');
    await sleep(150);
    assert.match(await c.js('document.querySelector(".md-comments").textContent'), /这期播客很实用/);

    // 3. Video click-to-load iframe + series on mobile
    await c.mobile();
    await c.goto(ORIGIN + '/c/vid901');
    await c.js('document.querySelector(".md-play-video").click()');
    assert.match(await c.js('document.querySelector(".md-video-frame").src'), /BV1xx411c7mD/);
    assert.match(await c.js('document.querySelector(".series-list").textContent'), /KV Cache 详解/);
    assert.equal(await c.js('document.documentElement.scrollWidth <= innerWidth'), true);

    console.log('1 passed, 0 failed');
  } finally {
    server.close();
    c.close();
  }
})().then(() => process.exit(0), e => { console.error(e); process.exit(1); });
