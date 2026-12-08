// E2E: Full-site telemetry probes, Hot (mix & boards) Card Flow navigation, and engage/search event capture.
const { connect, sleep } = require('../cdp');
const { writeDir } = require('../dir_fixture.js');
const { SHOTS } = require('../paths');

const APP_PORT = Number(process.env.E2E_APP_PORT || 8820);
const HOT_PORT = Number(process.env.E2E_HOT_PORT || 8840);
const CDP_PORT = Number(process.env.E2E_CDP_PORT || 9444);
const ORIGIN = `http://127.0.0.1:${APP_PORT}`;
const BASE = ORIGIN + '/';
const SVC = `http://127.0.0.1:${HOT_PORT}`;

let pass = 0, fail = 0;
const ok = (name, cond, extra) => {
  if (cond) { pass++; console.log('PASS', name); }
  else { fail++; console.error('FAIL', name, extra === undefined ? '' : JSON.stringify(extra).slice(0, 800)); }
};
const get = p => fetch(SVC + p).then(r => r.json());
const waitAnalytics = async (pred, ms = 12000) => {
  const until = Date.now() + ms;
  let events = [];
  do {
    events = await get('/__analytics_events');
    if (events.some(pred)) return events;
    await sleep(160);
  } while (Date.now() < until);
  return events;
};

(async () => {
  writeDir();
  await get('/__hot?reset=1');
  await get('/__analytics?reset=1');

  const c = await connect(CDP_PORT, { newShell: true });
  c.autoDialog(true);
  await c.send('Network.enable');
  await c.send('Network.setCacheDisabled', { cacheDisabled: true });

  const J = expr => c.js(`(() => { const {state, LS, render, openReader} = window.__zt || {}; return eval(${JSON.stringify(expr)}); })()`);
  const waitFor = async (expr, ms = 9000) => {
    const until = Date.now() + ms;
    while (Date.now() < until) {
      const v = await J(expr);
      if (v) return v;
      await sleep(120);
    }
    return await J(expr);
  };

  await c.desktop(1280, 900, 1);
  await c.goto('about:blank', 200);
  await c.clearSite(ORIGIN);
  await c.goto(BASE + '?utm_source=demo_src&utm_medium=social&utm_campaign=launch', 1800);
  await J(`localStorage.setItem('archive.intro','1'); localStorage.setItem('archive.ver','"2026-10-22"'); localStorage.setItem('archive.dirIntroOff','1'); localStorage.setItem('archive.guideTipOff','1');`);
  await c.goto(BASE + '?utm_source=demo_src&utm_medium=social&utm_campaign=launch', 2400);

  // 1. Public Discovery view & search probe (including UTM attribution + zero-result search)
  await J(`document.querySelector('[data-space="dir"]').click()`);
  await waitFor(`document.body.classList.contains('dir-discover') && document.querySelectorAll('#dirReco [data-did], #grid [data-did]').length > 0`);

  let evs = await waitAnalytics(e => e.event_name === 'page_view' && e.module_slug === 'discover');
  const pvDisc = evs.find(e => e.event_name === 'page_view' && e.module_slug === 'discover');
  ok('discover page_view captures module and UTM attribution', !!(pvDisc && pvDisc.utm_source === 'demo_src' && pvDisc.utm_campaign === 'launch' && pvDisc.experiment_id === 'site-default'), pvDisc);

  await J(`(() => { const q = document.querySelector('#q'); q.value = 'xyznonexistentterm99'; q.dispatchEvent(new Event('input', {bubbles: true})); })()`);
  await sleep(300);
  evs = await waitAnalytics(e => e.event_name === 'search_action' && e.query_tag === 'xyznonexistentterm99');
  const srchZero = evs.find(e => e.event_name === 'search_action' && e.query_tag === 'xyznonexistentterm99');
  ok('zero-result search emits search_action with result_count 0', !!(srchZero && srchZero.result_count === 0), srchZero);

  // Clear search back cleanly
  await J(`(() => { const q = document.querySelector('#q'); q.value = ''; q.dispatchEvent(new Event('input', {bubbles: true})); })()`);
  await sleep(300);

  // Like a directory card -> engage_action
  await J(`document.querySelector('#grid .card[data-did] [data-d="like"], #dirReco .card[data-did] [data-d="like"]')?.click()`);
  evs = await waitAnalytics(e => e.event_name === 'engage_action' && e.action_detail === 'like');
  ok('voting like on directory item records engage_action', evs.some(e => e.event_name === 'engage_action' && e.action_detail === 'like'), evs.filter(e => e.event_name === 'engage_action'));

  // 2. Hot (mix): probes + Card Flow navigation
  await get('/__analytics?reset=1');
  await J(`document.querySelector('#cats [data-dhot]').click()`);
  await waitFor(`document.body.classList.contains('dir-hot') && document.querySelectorAll('#dirReco .hot-mix-card, #dirReco .hot-mix-row').length >= 3`);

  const mixProbeDom = await J(`(() => {
    const first = document.querySelector('#dirReco .hot-mix-card, #dirReco .hot-mix-row');
    return first ? { key: first.dataset.analyticsKey || '', plat: first.dataset.platformId || '', kind: first.dataset.contentKind || '', topic: first.dataset.contentTopic || '', orderLen: (window.__zt.state.visible || []).length } : null;
  })()`);
  ok('hot mix cards expose analytics key, platform_id, content_kind, content_topic, and state.visible order', !!(mixProbeDom && mixProbeDom.key.startsWith('p:') && mixProbeDom.plat && mixProbeDom.kind && mixProbeDom.topic && mixProbeDom.orderLen >= 3), mixProbeDom);

  evs = await waitAnalytics(e => e.event_name === 'item_impression' && e.module_slug === 'hot' && String(e.content_key).startsWith('p:'));
  ok('hot mix items emit qualified item_impression events with platform_id and content_topic', evs.some(e => e.event_name === 'item_impression' && e.module_slug === 'hot' && e.platform_id && e.content_topic), evs.filter(e => e.event_name === 'item_impression'));

  // Click card body (not the <a>) on first mix card to enter Card Flow
  await J(`document.querySelector('#dirReco .hot-mix-card .hot-mix-source, #dirReco .hot-mix-row .hot-mix-num').click()`);
  await waitFor(`(!document.querySelector('#reader').hidden || (document.querySelector('#embedDlg') && document.querySelector('#embedDlg').open)) && !!window.__zt.state.flowId`);
  const flowPosExpr = `(!document.querySelector('#reader').hidden ? (document.querySelector('#readerPos').textContent || document.querySelector('#readerMobilePos').textContent || '') : document.querySelector('#embedDlg').open ? document.querySelector('#embedFlowPos').textContent : document.querySelector('#sgFlowPos')?.textContent || '').trim()`;
  const flow1 = await J(`(() => ({
    open: !document.querySelector('#reader').hidden || (document.querySelector('#embedDlg') && document.querySelector('#embedDlg').open),
    flowId: window.__zt.state.flowId,
    pos: ${flowPosExpr},
    stage: !document.querySelector('#rCardStage').hidden
  }))()`);
  ok('clicking hot mix card enters Card Flow with counter 1 / N', flow1.open && flow1.flowId && /^1\s*\/\s*\d+$/.test(flow1.pos), flow1);

  await c.shot(SHOTS + '/hot_cardflow_mix.png');

  // Step next in Card Flow
  await J(`(!document.querySelector('#reader').hidden ? document.querySelector('#readerNext') : document.querySelector('#embedDlg').open ? document.querySelector('#embedNext') : document.querySelector('#sgFlowNext')).click()`);
  await sleep(450);
  const flow2 = await J(`(() => ({
    flowId: window.__zt.state.flowId,
    pos: ${flowPosExpr}
  }))()`);
  ok('stepping next in hot Card Flow advances to card 2', flow2.flowId && flow2.flowId !== flow1.flowId && /^2\s*\//.test(flow2.pos), flow2);

  // Back to Hot mix
  await J(`(!document.querySelector('#reader').hidden ? document.querySelector('#readerBack') : document.querySelector('#embedDone')).click()`);
  await waitFor(`document.querySelector('#reader').hidden && !(document.querySelector('#embedDlg') && document.querySelector('#embedDlg').open)`);
  ok('Back from hot Card Flow returns cleanly to Hot page', await J(`document.body.classList.contains('dir-hot') && document.querySelectorAll('#dirReco .hot-mix-card, #dirReco .hot-mix-row').length > 0`));

  // Verify item_open and consume_progress were fired from Card Flow transition
  evs = await waitAnalytics(e => e.event_name === 'item_open' && e.event_name === 'consume_progress' || (e.event_name === 'consume_progress'));
  ok('hot Card Flow emits item_open and consume_progress', evs.some(e => e.event_name === 'item_open' && e.platform_id) && evs.some(e => e.event_name === 'consume_progress'), evs.map(e => [e.event_name, e.module_slug, e.platform_id]));

  // 3. Hot (boards): row probe attributes + Card Flow on row body click + Hot search probe
  await get('/__analytics?reset=1');
  await J(`document.querySelector('#dirReco [data-hot-view="boards"]').click()`);
  await waitFor(`document.querySelectorAll('#dirReco .hot-board-desktop .hot-row[data-hot-i]').length > 0`);

  const boardProbeDom = await J(`(() => {
    const r = document.querySelector('#dirReco .hot-board-desktop .hot-row[data-hot-i]');
    return r ? { key: r.dataset.analyticsKey || '', plat: r.dataset.platformId || '', kind: r.dataset.contentKind || '', orderLen: (window.__zt.state.visible || []).length } : null;
  })()`);
  ok('hot board rows expose analytics attributes and populate state.visible', !!(boardProbeDom && boardProbeDom.key.startsWith('p:') && boardProbeDom.plat && boardProbeDom.orderLen >= 3), boardProbeDom);

  // Click rank badge (body of .hot-row, not <a class="hot-t">) -> enters Card Flow!
  await J(`document.querySelector('#dirReco .hot-board-desktop .hot-row[data-hot-i] .hot-rank').click()`);
  await waitFor(`(!document.querySelector('#reader').hidden || (document.querySelector('#embedDlg') && document.querySelector('#embedDlg').open)) && !!window.__zt.state.flowId`);
  const boardFlow = await J(`(() => ({ flowId: window.__zt.state.flowId, pos: ${flowPosExpr} }))()`);
  ok('clicking hot board row enters Card Flow', !!(boardFlow.flowId && /^1\s*\//.test(boardFlow.pos)), boardFlow);

  await J(`(!document.querySelector('#reader').hidden ? document.querySelector('#readerBack') : document.querySelector('#embedDone')).click()`);
  await waitFor(`document.querySelector('#reader').hidden && !(document.querySelector('#embedDlg') && document.querySelector('#embedDlg').open)`);

  // Hot search filter probe
  await J(`(() => { const q = document.querySelector('#q'); q.value = 'hotsearch00'; q.dispatchEvent(new Event('input', {bubbles: true})); })()`);
  await sleep(300);
  const dbgHotSearch = await J(`({ href: location.href, dHot: state.dHot, dirOn: document.body.classList.contains('in-dir'), qVal: document.querySelector('#q')?.value, hotQNone: !!document.querySelector('#hotQNone'), qKind: document.querySelector('#qScope')?.dataset.kind })`);
  evs = await waitAnalytics(e => e.event_name === 'search_action' && e.query_tag === 'hotsearch00');
  ok('hot board search filter emits search_action with module hot', evs.some(e => e.event_name === 'search_action' && e.module_slug === 'hot' && e.query_tag === 'hotsearch00'), { dbgHotSearch, evs: evs.map(e => [e.event_name, e.module_slug, e.query_tag, e.result_count]) });

  console.log(`\n${pass} passed, ${fail} failed`);
  c.close();
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
