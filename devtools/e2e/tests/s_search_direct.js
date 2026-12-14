// Run from the frontend root with the backend checked out beside it and Chrome on 9456.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const {execFileSync} = require('node:child_process');
const {connect, sleep} = require('../cdp');
const P = require('../paths');
const CDP_PORT = +(process.env.E2E_CDP_PORT || 9450);
const origin = 'http://127.0.0.1:8956';
const fixture = JSON.parse(execFileSync('python', ['-X','utf8','-c', `import json, sys
from pathlib import Path
sys.path.insert(0, ${JSON.stringify(P.SRC)})
from api import c
sys.path.insert(0, ${JSON.stringify(P.SHELF_DIRECTORY)})
import seo_enricher as seo
d = seo._load_local_directory()
ids = {x['id'] for x in d['items']}
sid = next(k for p in sorted((Path(${JSON.stringify(P.SHELF_DIRECTORY)}) / 'registry/article_archive').glob('*.json'))
           for k,v in json.loads(p.read_text(encoding='utf8')).items() if k not in ids and not v.get('image'))
def fetch(url):
    assert url.endswith('?id=' + sid)
    status, _, body, _ = seo.handle_seo_item({'id':[sid]}, {}, store=seo.MemorySeoStore(), directory=d)
    row = json.loads(body)
    assert status == 200 and row['archived']
    return row
status, html, _ = c.render_ssr_response(sid, cfg={'directory':'http://127.0.0.1:8956'}, fetcher=fetch)
assert status == 200
print(json.dumps(dict(sid=sid,html=html.decode(),source=fetch('?id='+sid)['url'])))`], {encoding:'utf8'}));
const events = [], reads = [];
let fail = false;
const server = http.createServer(async (req, res) => {
  if (req.url === '/article-reader.js') {
    res.setHeader('Content-Type','text/javascript');
    return res.end(fs.readFileSync(path.join(P.SRC, 'article-reader.js')));
  }
  if (req.url === '/c/' + fixture.sid || req.url.startsWith('/picks/articles/')) {
    res.setHeader('Content-Type','text/html; charset=utf-8');
    return res.end(req.url.startsWith('/c/') ? fixture.html : fs.readFileSync(path.join(P.DIST, 'picks/articles/index.html')));
  }
  if (req.method === 'POST') {
    let body = '';
    for await (const chunk of req) body += chunk;
    const payload = JSON.parse(body);
    res.setHeader('Content-Type','application/json');
    if (req.url === '/api/analytics/events') events.push(...payload.events);
    if (req.url === '/api/feed') {
      reads.push(payload);
      return res.end(JSON.stringify(fail ? {ok:false} : {ok:true,
        content:'<p>历史文章正文</p><script>window.unsafe=true</script><a onclick="bad()" href="javascript:bad()">链接</a>'}));
    }
    return res.end('{}');
  }
  res.writeHead(404).end();
});
(async () => {
  const c = await connect(CDP_PORT, {newShell:true});
  try {
    await new Promise(resolve => server.listen(8956,'127.0.0.1',resolve));
    await c.desktop();
    await c.goto(origin + '/c/' + fixture.sid);
    assert.equal(await c.js('document.querySelector("#article-content p").textContent'), '历史文章正文');
    assert.equal(await c.js('!!document.querySelector("#article-content :is(script,[onclick],[href])")'), false);
    assert.deepEqual(reads, [{action:'read',url:fixture.source}]);
    fail = true;
    await c.mobile();
    await c.goto(origin + '/picks/articles/?item=' + fixture.sid);
    assert.equal(await c.js('location.pathname'), '/c/' + fixture.sid);
    assert.equal(await c.js('document.querySelector("#reader button").hidden'), false);
    assert.equal(await c.js('document.querySelector("#reader .open").getAttribute("href")'), fixture.source);
    fail = false;
    await c.js('document.querySelector("#reader button").click()');
    await sleep(450);
    assert.equal(await c.js('document.querySelector("#article-content p").textContent'), '历史文章正文');
    assert.equal(await c.js('document.documentElement.scrollWidth <= innerWidth'), true);
    assert.equal(new Set(events.map(x=>x.request_id)).size, 2);
    assert.deepEqual(events.map(x=>x.action_detail).sort(),['reader_failed','reader_ready','reader_ready','reader_visit','reader_visit']);
    console.log('PASS /c/' + fixture.sid + ' archived SSR, desktop and mobile, retry, analytics');
    console.log('1 passed, 0 failed');
  } finally {
    server.close();
    c.close();
  }
})().then(() => process.exit(0), e => {console.error(e); process.exit(1);});
