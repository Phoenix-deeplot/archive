// e2e: what the reader keeps of the music (liked songs, play lists, artists that are followed, songs and artists that are not wanted, the taste table, "listen on hover", the language chip) goes into the synced map like the
// shelf does and comes out of it: the three-way merge of the page (merge3 + syncApply, the code the account sync runs after it has pulled) is run here between "devices" that are states of one page, so that no account is needed:
// a new device gets all of it, two changes at once are settled (a like added on one and one taken away on the other, a song added to the same play list on both), a deletion is a deletion, and after the apply the map
// is what was merged (no endless ping-pong). (demo app :8820, headless Edge)
const { connect, sleep } = require('../cdp');
const BASE = 'http://127.0.0.1:8820/';
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('PASS', name); } else { fail++; console.log('FAIL', name, extra === undefined ? '' : JSON.stringify(extra).slice(0, 700)); } };

(async () => {
  const c = await connect(9444);
  c.autoDialog(true, []);
  const errs = [];
  c.on(m => { if (m.method === 'Runtime.exceptionThrown') errs.push(JSON.stringify(m.params.exceptionDetails.exception && m.params.exceptionDetails.exception.description || m.params.exceptionDetails.text).slice(0, 300)); });
  await c.send('Network.enable'); await c.send('Network.setCacheDisabled', { cacheDisabled: true });
  const J = expr => c.js(`(()=>{ const {state,LS,idb,loadAll,syncSnapshot,merge3,syncApply,lpLikes,lpLists,lpFollows,lpNo,lpTaste,lpAudOn,plSet,pl}=window.__zt||{}; return eval(${JSON.stringify(expr)}); })()`);
  await c.goto('about:blank', 200); await c.clearSite('http://127.0.0.1:8820'); await c.goto(BASE, 1500);
  await J(`localStorage.setItem('archive.intro','1'); localStorage.setItem('archive.lang','"zh"')`); await c.goto(BASE, 2500);
  const song = (id, title, artist, at, extra) => ({ id, title, artist, cover: '', dur: 200, mode: 'stream', audio: '', need: true, url: '', lic: '', from: '', net: 'cn', preview: false, cands: [], pod: false, date: '', show: '', market: 'cn', tags: ['pop'], at, ...extra });
  const KEYS = ['lpLikes', 'lpLists', 'lpFollow', 'lpNo', 'lpTaste', 'lpAud', 'lpLF', 'plSet', 'plMode'];
  const setState = st => J(`(()=>{ ${JSON.stringify(KEYS)}.forEach(k=>localStorage.removeItem('archive.'+k)); const st=${JSON.stringify(st)}; for(const k in st) LS.set(k, st[k]); })()`);
  const musicOf = m => Object.fromEntries(Object.entries(m).filter(([k]) => /^[yuanxt]:|^q:(lp|pl)/.test(k)).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0));
  const merge = (base, loc, rem) => J(`(async()=>{ const merged=merge3(${JSON.stringify(base)}, ${JSON.stringify(loc)}, ${JSON.stringify(rem)}); await syncApply(merged, ${JSON.stringify(loc)}); return merged; })()`);
  const view = () => J(`({likes:lpLikes().map(x=>x.id+':'+x.title).join('|'), lists:lpLists().map(l=>l.name+'='+l.songs.map(x=>x.title).join('+')).join('|'), fol:Object.keys(lpFollows()).sort().join(), no:lpNo(), taste:lpTaste(), aud:LS.get('lpAud',null), lf:LS.get('lpLF','')})`);

  // -------------------------------------------------------------- device A keeps some music
  const stateA = {
    lpLikes: [song('ne:1', '晴天', '周杰伦', 3000, { lang: 'zh' }), song('ne:2', '七里香', '周杰伦', 2000), song('ne:3', 'Peach', 'Someone', 1000)],
    lpLists: [{ id: 'l1', name: '跑步', at: 5000, songs: [song('ne:10', '快歌一', '歌手甲', 0), song('ne:11', '快歌二', '歌手甲', 0)] }],
    lpFollow: { '周杰伦': { at: 4000 } }, lpNo: { ids: ['ne:99'], artists: { '某歌手': 2 } },
    lpTaste: { v: 1, a: { '周杰伦': [4.5, 1790000000000] }, g: { pop: [2, 1790000000000] }, m: { cn: [3, 1790000000000] }, l: { zh: [2.5, 1790000000000] }, n: 12 }, lpAud: false, lpLF: 'ja', plSet: { src: 'speed', data: false, lyr: true, q: 'low' }, plMode: 'shuffle' };
  await setState(stateA);
  const snapA = await J(`syncSnapshot()`);
  const ks = Object.keys(snapA);
  ok('A: the map has the likes (y:), the list (u:), the artist followed (a:), what is not wanted (n: x:), the taste (t:) and the two preferences (q:)', ks.filter(k => k.startsWith('y:')).length === 3 && ks.includes('u:l1') && ks.includes('a:周杰伦') && ks.includes('n:ne:99') && ks.includes('x:某歌手') && ks.some(k => k.startsWith('t:a|')) && ks.includes('t:n') && ks.includes('q:lpAud') && ks.includes('q:lpLF') && ks.includes('q:plSet') && ks.includes('q:plMode'), ks.filter(k => /^[yuanxtq]:/.test(k)));
  ok('A: and only those keys of the music are new (none of the other prefixes was touched: the shelf is empty)', ks.every(k => /^[yuanxt]:|^q:/.test(k)), ks.filter(k => !/^[yuanxt]:|^q:/.test(k)));

  // -------------------------------------------------------------- a new device (B) joins: nothing here, all there
  await setState({});
  const locB0 = await J(`syncSnapshot()`);
  const merged1 = await merge({}, musicOf(locB0), musicOf(snapA));
  const b1 = await view();
  ok('B: the liked songs came, the newest first', b1.likes === 'ne:1:晴天|ne:2:七里香|ne:3:Peach', b1.likes);
  ok('B: the play list came with its songs; the artist followed; what is not wanted', b1.lists === '跑步=快歌一+快歌二' && b1.fol === '周杰伦' && b1.no.ids.join() === 'ne:99' && b1.no.artists['某歌手'] === 2, b1);
  ok('B: the taste table came (artist, kind, part of the world, language, how many things were done)', b1.taste.a['周杰伦'] && b1.taste.a['周杰伦'][0] === 4.5 && b1.taste.g.pop && b1.taste.m.cn && b1.taste.l.zh && b1.taste.n === 12, b1.taste);
  ok('B: "listen on hover" is off and the language chip is Japanese, as on A', b1.aud === false && b1.lf === 'ja', [b1.aud, b1.lf]);
  const pset = await J(`({set:JSON.stringify(plSet), mode:pl.mode})`);
  ok('B: the player\'s settings (which sounds, spare the data, the words, the quality) and the play mode came, and the player uses them', JSON.parse(pset.set).src === 'speed' && JSON.parse(pset.set).data === false && JSON.parse(pset.set).q === 'low' && pset.mode === 'shuffle', pset);
  const snapB1 = await J(`syncSnapshot()`);
  ok('B: the map of what is here now is what was merged (the second sync changes nothing: no ping-pong)', JSON.stringify(musicOf(snapB1)) === JSON.stringify(musicOf(merged1)), [Object.keys(musicOf(snapB1)).length, Object.keys(musicOf(merged1)).length]);

  // -------------------------------------------------------------- changes on both sides at once (the base is what both had after the first sync)
  const stateA2 = JSON.parse(JSON.stringify(stateA));
  stateA2.lpLikes = stateA2.lpLikes.filter(x => x.id !== 'ne:3');                                          // A takes a like away ...
  stateA2.lpLists[0].songs.push(song('ne:12', '快歌三', '歌手乙', 0)); stateA2.lpLists[0].at = 6000;        // ... and adds a song to the list
  await setState(stateA2);
  const remA2 = musicOf(await J(`syncSnapshot()`));
  const stateB2 = JSON.parse(JSON.stringify(stateA));
  stateB2.lpLikes.unshift(song('ne:4', '稻香', '周杰伦', 7000));                                              // B likes a new song ...
  stateB2.lpLists[0].songs.push(song('ne:13', '快歌四', '歌手丙', 0)); stateB2.lpLists[0].at = 6500;        // ... adds another song to the same list
  stateB2.lpFollow['歌手乙'] = { at: 7500 };                                                                // ... and follows an artist
  await setState(stateB2);
  const locB2 = musicOf(await J(`syncSnapshot()`));
  const merged2 = await merge(musicOf(merged1), locB2, remA2);
  const b2 = await view();
  ok('a like added on B and one taken away on A: the new one is there and the one that was taken away is gone (a deletion is a deletion)', b2.likes === 'ne:4:稻香|ne:1:晴天|ne:2:七里香', b2.likes);
  const songsOf = v => v.split('=')[1].split('+').sort().join('+');
  ok('a song added to the same play list on both devices: the list has the songs of both', songsOf(b2.lists) === ['快歌一', '快歌三', '快歌二', '快歌四'].sort().join('+') && b2.lists.startsWith('跑步='), b2.lists);
  ok('the artist followed on B stays, the one followed on both too', b2.fol === '周杰伦,歌手乙', b2.fol);
  const snapB2 = await J(`syncSnapshot()`);
  ok('after the apply the map is what was merged (nothing to send again)', JSON.stringify(musicOf(snapB2)) === JSON.stringify(musicOf(merged2)), [Object.keys(musicOf(snapB2)).filter(k => musicOf(snapB2)[k] !== musicOf(merged2)[k])]);

  // -------------------------------------------------------------- the taste: the weight changed later wins (B is now in the merged state; A is the same map with one weight changed)
  const curB = musicOf(await J(`syncSnapshot()`));
  const remA3 = musicOf({ ...curB, 't:a|周杰伦': '[6,1790000100000]', 't:n': '15' });
  await merge(curB, curB, remA3);
  const b3 = await view();
  ok('a weight of the taste table changed on A (later) and nothing on B: the weight and the count of A come', b3.taste.a['周杰伦'][0] === 6 && b3.taste.n === 15, b3.taste);

  // -------------------------------------------------------------- a play list deleted on one device is deleted on the other
  const base4 = musicOf(await J(`syncSnapshot()`));
  const remA4 = Object.fromEntries(Object.entries(base4).filter(([k]) => !k.startsWith('u:')));
  await merge(base4, base4, remA4);
  ok('a play list deleted on A (B did not change it) is gone on B, and the songs of the other things stay', (await J(`lpLists().length`)) === 0 && (await J(`lpLikes().length`)) === 3);
  ok('...and the map of B has no entry of the list any more', !Object.keys(await J(`syncSnapshot()`)).some(k => k.startsWith('u:')));

  ok('no errors in the page', errs.length === 0, errs);
  console.log(`${pass} passed, ${fail} failed`);
  c.close();
})().catch(e => { console.log('CRASH', e && e.stack || e); process.exit(1); });
