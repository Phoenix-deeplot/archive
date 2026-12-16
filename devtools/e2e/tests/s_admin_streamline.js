// e2e: Admin console 7-tab streamline, 6 channel sub-tabs, read-only module badges, pool preconditions, weekly suggestions.
const fs = require('fs');
const path = require('path');
const http = require('http');
const { connect, sleep } = require('../cdp');
const P = require('../paths');
const API_PORT = +(process.env.E2E_FAKEGH_PORT || 8863), WEB_PORT = +(process.env.E2E_ADMIN_PORT || 8864);
const CDP_PORT = +(process.env.E2E_CDP_PORT || 9444);
const DOCS = path.join(P.SHELF_DIRECTORY, 'docs');
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('PASS', name); } else { fail++; console.log('FAIL', name, extra === undefined ? '' : JSON.stringify(extra).slice(0, 600)); } };

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8' };

const startWeb = () => new Promise(resolve => {
  const srv = http.createServer((req, res) => {
    const p = req.url.split('?')[0];
    const json = obj => { res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.end(JSON.stringify(obj)); };
    if (p === '/api/submit') return json({ ok: true, repo: 'o/r', directory: '' });
    if (p === '/api/translate') return json({ ok: true, warnings: [], providers_usage: [] });
    if (p === '/api/community') return json({ ok: true, items: [] });
    if (p === '/api/admin') {
      if (req.method === 'GET') return json({ ok: true, service: 'shelf-admin', configured: true, repo: 'o/r' });
      let raw = ''; req.on('data', c => raw += c);
      return req.on('end', () => {
        let b = {}; try { b = JSON.parse(raw || '{}'); } catch (e) {}
        if (b.action === 'login') return json({ ok: true, session: 'mock-sess' });
        if (b.action === 'gh') {
          const gp = String(b.path || '');
          if (gp === '/repos/o/r') return json({ status: 200, ok: true, data: { default_branch: 'main', permissions: { push: true } } });
          if (gp.includes('/contents/')) return json({ status: 200, ok: true, data: { content: Buffer.from(JSON.stringify({ shelves: [] })).toString('base64') } });
          return json({ status: 200, ok: true, data: [] });
        }
        return json({ ok: true, data: { range: { from: '2026-12-01', to: '2026-12-14' }, summary: { uv: 100, sessions: 120, avg_active_seconds: 45, impressions: 300, clicks: 120, ctr: 0.4, engaged_consumes: 60, active_minutes: 200, conversions: 20, flow_hops: 10, flow_sessions: 30, ret_users: 25, quadrant_counts: { star: 1, gem: 0, clickbait: 0, drop: 0 } }, daily: [], modules: [], top_shelves: [], module_sources: [], hot_platforms: [], search_gaps: [], dayparts: [], channels: [], topics: [] } });
      });
    }
    if (p === '/api/ops') {
      let raw = ''; req.on('data', c => raw += c);
      return req.on('end', () => {
        let b = {}; try { b = JSON.parse(raw || '{}'); } catch (e) {}
        if (b.action === 'schema_status') return json({ ok: true, data: { ready: true, missing: {} } });
        if (b.action === 'subscriptions') return json({ ok: true, data: [
          { id: '11111111-1111-1111-1111-111111111111', name: '未采集源', feed_url: 'https://new.example/rss', category: 'tech', status: 'trial', public_enabled: false, recommend_enabled: false, public_collected: false, programme_recommend: false, hot: false }
        ] });
        if (b.action === 'programs') return json({ ok: true, data: [
          { id: 'p-1', directory_id: 'yt-demo', name: 'Demo Video', kind: 'video', content_type: 'video', platform: 'youtube', status: 'fixed', public_enabled: true, recommend_enabled: true, editorial_weight: 2, item_count: 15, modules: ['featured', 'latest'], topic: 'tech' },
          { id: 'p-2', directory_id: 'aeon', name: 'Aeon', kind: 'rss', content_type: 'article', platform: 'rss', status: 'fixed', public_enabled: true, recommend_enabled: true, editorial_weight: 3, item_count: 20, modules: ['selected', 'latest'] }
        ] });
        if (b.action === 'modules') return json({ ok: true, data: [{ slug: 'featured', name: '今日值得看', enabled: true, device: 'all', limit_count: 3, config: {} }] });
        if (b.action === 'weekly_suggestions') return json({ ok: true, data: { suggestions: [{ shelf_id: 'aeon', quadrant: 'star', op: 'boost', module_slug: '', label: '明星源 → 权重 +3', actionable: true, cooled_down: false, impressions: 300, clicks: 40, engaged_rate: 0.7, quick_bounce_rate: 0.05 }], insufficient: [{ shelf_id: 'small', impressions: 20, clicks: 2 }], history: [] } });
        return json({ ok: true, data: {} });
      });
    }
    const rel = p === '/' ? 'admin/index.html' : (p.endsWith('/') ? p.slice(1) + 'index.html' : p.replace(/^\//, ''));
    const fp = path.join(DOCS, rel);
    if (p === '/directory.json') return json({ repo: 'o/r', shelves: [], items: [] });
    if (!fp.startsWith(DOCS) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { res.writeHead(404); return res.end(); }
    res.setHeader('Content-Type', MIME[path.extname(fp)] || 'application/octet-stream');
    fs.createReadStream(fp).pipe(res);
  });
  srv.listen(WEB_PORT, '127.0.0.1', () => resolve(srv));
});

(async () => {
  const web = await startWeb();
  const c = await connect(CDP_PORT);
  try {
    const J = expr => c.js(expr);
    await c.goto(`http://127.0.0.1:${WEB_PORT}/admin/`, 1500);
    for (let i = 0; i < 25; i++) { if (await J(`!!document.querySelector('#pw')`)) break; await sleep(200); }
    await J(`(()=>{ document.querySelector('#pw').value='test-pw-12345'; document.querySelector('#pwForm').requestSubmit(); })()`);
    for (let i = 0; i < 25; i++) { if (await J(`!document.querySelector('#app').hidden`)) break; await sleep(200); }

    // 1. Clean top-level tabs including distribution
    const tabs = await J(`[...document.querySelectorAll('#app > .tabs [data-tab]')].map(b=>b.dataset.tab)`);
    ok('clean top-level tabs rendered', JSON.stringify(tabs) === JSON.stringify(['ugc', 'subscriptions', 'channels', 'analytics', 'ads', 'feedback', 'distribution', 'settings']), tabs);

    // 2. Subscriptions precondition: uncollected source disables recommend/hot switches & offers 立即采集
    await J(`document.querySelector('[data-tab="subscriptions"]').click()`); await sleep(500);
    const subCheck = await J(`(()=>{ const row=document.querySelector('tr[data-sub-id="11111111-1111-1111-1111-111111111111"]'); return { hasCollectBtn: !!row && row.textContent.includes('立即采集'), disabledSwitches: row ? [...row.querySelectorAll('.admin-switch:disabled')].length : 0 }; })()`);
    ok('uncollected subscription disables recommend/hot switches and shows collect button', subCheck.hasCollectBtn && subCheck.disabledSwitches >= 2, subCheck);

    // 3. Channels -> Watch shows read-only 模块 badge & item_count
    await J(`document.querySelector('[data-tab="channels"]').click()`);
    for (let i = 0; i < 25; i++) { if (await J(`!!document.querySelector('[data-ch-tab="watch"]')`)) break; await sleep(200); }
    await J(`document.querySelector('[data-ch-tab="watch"]').click()`);
    for (let i = 0; i < 25; i++) { if (await J(`document.querySelectorAll('#channels [data-watch-row]').length > 0`)) break; await sleep(200); }
    const watchText = await J(`document.querySelector('#channels').textContent`);
    ok('watch panel shows read-only module badge and item_count', watchText.includes('最近 15 条') && watchText.includes('今日值得看'), watchText.slice(0, 300));

    // 3b. Channels -> Recommend has 5 tabs (no 精选文章, has 候选节目) & AI global strategy
    await J(`document.querySelector('[data-ch-tab="recommend"]').click()`); await sleep(400);
    const recTabs = await J(`[...document.querySelectorAll('[data-rec-module]')].map(b=>b.dataset.recModule)`);
    ok('recommend has 5 tabs (featured, personalized, trending, latest, candidates)', JSON.stringify(recTabs) === JSON.stringify(['featured', 'personalized', 'trending', 'latest', 'candidates']), recTabs);
    await J(`document.querySelector('[data-rec-module="candidates"]').click()`); await sleep(300);
    const candText = await J(`document.querySelector('#channels').textContent`);
    ok('candidates tab renders AI global strategy and batch controls', candText.includes('生成 AI 全局策略') && candText.includes('一键全局应用') && !candText.includes('已配置投放'), candText.slice(0, 300));

    // 4. Analytics -> 本周建议 renders suggestions + insufficient sample hint
    await J(`document.querySelector('[data-tab="analytics"]').click()`);
    for (let i = 0; i < 25; i++) { if (await J(`!!document.querySelector('[data-an-tab="weekly"]')`)) break; await sleep(200); }
    const hasWeekly = await J(`!!document.querySelector('[data-an-tab="weekly"]')`);
    if (hasWeekly) { await J(`document.querySelector('[data-an-tab="weekly"]').click()`); await sleep(400); }
    const weeklyText = await J(`document.querySelector('#analytics').textContent`);
    ok('analytics weekly suggestions tab renders suggestion and sample-insufficient hint', hasWeekly && weeklyText.includes('明星源') && weeklyText.includes('样本不足'), weeklyText.slice(0, 300));

    console.log(`${pass} passed, ${fail} failed`);
    process.exitCode = fail ? 1 : 0;
  } finally {
    c.close(); web.close();
  }
})().catch(e => { console.error('CRASH', e); process.exit(1); });
