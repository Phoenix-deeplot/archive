# 站内全是试听：音质参数、网易云榜单超时、Audius 慢启动、找整首的等待窗口（2026-11-10）

状态：已确认（用户 2026-11-10：“可以，排到后面做”）；**排队中**，在“订阅发现重设计”之后开工

## 1. 任务清单（用户）

- [ ] 用户反馈：小尘 API 明明能用，站内现在却全是试听；Audius 之前能放现在也放不了。问：这个 API 音源是否支持高音质？
- [ ] 1. 波点改传 `br=320kmp3`；播放器设置里加“音质：标准 128k / 高 320k / 无损”，默认“高”。
- [ ] 2. 网易云榜单改成限时检查：并发提高，5 秒内检查完多少算多少，已验证的先出，结果多缓存一段时间。
- [ ] 3. 页面给慢启动的声音更多耐心（8 秒改 15 秒，并显示“正在缓冲”），找整首的等待窗口和切换窗口也放宽。
- [ ] 4. 榜单里已经知道只有试听的歌，在浏览时悄悄预先去找整首。

## 2. 查到的事实（2026-11-10，真实请求 + 用真实音源跑页面）

- **小尘 API 本身没坏**：`https://api.xcvts.cn/api/music/bdyy?msg=…&n=1` 搜索约 1 秒，`play_url` 是 `kuwo.cn` 的整首，HEAD 200、支持 Range，对浏览器的来源页（Referer）没有限制。线上服务现在也能找到：问《告白气球》，第一个候选是波点整首（`bd-lw.kuwo.cn`，47 MB FLAC），第二个是 Apple 试听；备用接口（带 token 的）4 次 0 失败。
- **音质参数写错了**：文档表里写 `bf`，实际生效的是 **`br`**（文档的示例用的是 `br`）；`bf=…` 完全不起作用。我们的 `music_sources.py` 里 `BODIAN = '…?msg=%s&type=json'` 没传任何音质，于是每首歌都是无损 FLAC。同一首《晴天》：`48kaac` 1.6 MB（aac）、`100kogg` 2.8 MB（ogg）、`128kmp3` 4.1 MB、`320kmp3` 10.3 MB、`20201kmflac` 29.7 MB、`2000kflac` 52.8 MB（`192kogg` 实际给了 flac）。备用接口（`api.cxzja.cn`）的音质参数没有查，改之前要查它的文档。
- **网易云榜单整个超时**：线上 `?diag=1` 里三个网易云榜单（`netease:19723756`、`3778678`、`2809513713`）全是 `timeout`。原因：`listen.py` 的 `netease_pool` 取榜单后，对前 80 首各做一次 `netease_outer`（HEAD，8 线程，每次最长 6 秒）；这台电脑上每次约 0.93 秒，80 首约 9.3 秒，超过榜单的时限（约 6–8 秒）。结果：线上 `hot-cn`（华语热歌）188 首**全是 Apple 的 30 秒试听**；`daily`（每日推荐）100 首里 Apple 试听 41、Deezer 试听 15、网易云整首 15、Audius 整首 15、Jamendo 整首 14。
- **找整首赶不上页面的耐心**：`plFinding` 给服务 `PL_UP_MS`（4 秒）找整首，到点先放试听；整首后来找到时，只有 `plAudio.currentTime<12` 才会切过去（`plRetryWhole`、`plSwitch`）。用 `devtools/e2e/tests/real_first_song.js`（真实音源）复现：4.0 秒起放 Apple 试听，11.1 秒整首才找到并切过去。线上第一次问某首歌约 5.5 秒（之后命中缓存 0.3 秒）。
- **Audius 改了跳转**：`https://api.audius.co/v1/tracks/<id>/stream` 现在 302 到 `validator.….r2.cloudflarestorage.com`；这台电脑第一个字节要 **5.0 秒（不走代理）/ 6.1 秒（走代理）**，速度 60–150 KB/s。页面 `PL_STALL_MS` 是 8 秒，`readyState<3` 就换下一个声音，而 Audius 的歌没有试听可退，所以直接失败。
- **Kuwo 声音本身很快**：这台电脑 2.4 MB/s，首包 0.15 秒，所以 FLAC 大并不是起不来，只是重（手机流量、慢网络上更吃亏）。

## 3. 规划（Claude）

### 分工

| 任务 | 负责 | 分支 / worktree | 会改的文件 | 不许碰 |
|---|---|---|---|---|
| 1 波点音质 + 2 网易云榜单 | claude | `claude/music-quality`（shelf-directory）· `E:\Ztree\wt\claude-music-quality-sd` | `music_sources.py`（`BODIAN` 的 `br`、`bodian_detail`、缓存 key 带音质、`resolve` 的 `q=` 参数）、`listen.py`（`netease_pool`、`netease_outer`）、`tests/test_music_sources.py`、`tests/test_listen.py`、README | `hotapi.py`（Codex）、RSSHub 相关文件、订阅池（`pool.py`、`podcastindex.py`） |
| 1 设置项 + 3 耐心 + 4 预找整首 | claude | `claude/music-quality`（my-archive）· `E:\Ztree\wt\claude-music-quality` | `index.html`（播放器设置、`PL_STALL_MS`、`PL_UP_MS`、`plSwitch` 的 12 秒条件、`plBuffering` 提示、列表的预找整首）、新增词典行只用 `Object.assign` 追加、`devtools/e2e`（新增 `s_quality.js`，改 `s_player*`/`s_music_*` 里依赖 8 秒/4 秒/12 秒的地方）、README、指南、更新说明 | 订阅发现页（另一个任务）、翻译词典已有的行 |

### 做法

1. **音质**：服务的 `resolve` 接受 `q=low|high|lossless`（默认 `high`），对应 `br=128kmp3` / `320kmp3` / `2000kflac`；缓存 key 带上音质；页面在设置里选，resolve 请求带上它（`省流量` 打开时强制 `low`）。备用接口先查它的音质参数名再接，查不到就只给它默认。`bodian_detail` 里 `KUWO` 的主机检查和 `head_ok` 照旧；`size` 来自 HEAD，页面“手机流量 · 约 N MB”的提示自然变小。
2. **网易云榜单**：`netease_pool` 的检查改成并发 24、总预算 5 秒，已验证的先出（至少保证榜单前 30 首里验证过的都出），没检查完的不出；结果缓存加长（过期副本能用一天的机制已有，沿用）。`netease_outer` 超时从 6 秒降到 3 秒。
3. **耐心**：`PL_STALL_MS` 8 秒→15 秒（`readyState<3` 且 `networkState` 还在加载时再多等一轮）；加载中显示“正在缓冲…”（播放条和小圆钮）；`PL_UP_MS` 4 秒→6 秒；`plSwitch` 的 `currentTime<12` 放宽到 25 秒。设置里 `plStallMs`、`plUpMs` 这两个本地覆盖保留。
4. **预找整首**：列表里 `preview:true` 且没有整首候选的歌，行进入视口停留 800 毫秒后用 `lpResolve` 悄悄问（一次一首，同时最多 2 个，已问过的不再问；手机流量且省流量时不做）；已有的“鼠标放上去 / 开播时预找下两首”保留。

### 接口约定

- `GET /api/listen?resolve=1&t=&a=&d=&id=&lang=&region=&q=low|high|lossless`：新增可选 `q`；没带等于 `high`；回答的候选里 `size` 是所选音质的大小。旧页面不带 `q` 也能用（得到 320k，而不是以前的 FLAC）。
- 页面本地设置 `plSet.q`（`LS` 里和 `src`、`save` 放一起）。

### 验收

- 服务：`tests.test_music_sources`、`tests.test_listen` 通过，新增：`br` 写进请求、缓存 key 带音质、`q` 非法值回到 `high`、网易云榜单在“HEAD 很慢”的假服务下 5 秒内返回已验证的部分。全套和主干上已知的 7 个失败一致。
- 页面：`s_quality.js`（设置三档、请求带 `q`、省流量强制 `low`、慢启动的声音 15 秒内不换、“正在缓冲”、25 秒内整首仍接上、预找整首的并发和去重）；`s_player`、`s_player2`、`s_music_core`、`s_music_failover`、`s_music_modes`、`s_music_list`、`s_music_search`、`s_listen` 不新增失败；页面语法 + 重名函数检查。
- 用真实音源再跑一遍 `real_first_song.js`：整首应在 6 秒内接上或一开始就是整首；线上部署后用户再看华语热歌里网易云整首是否回来。

### 端口

- claude：8800–8899、9440–9449。

### 风险和要避开的冲突点

- `index.html` 的播放器一段是大函数里的密集代码，改的时间常数在测试里有依赖（`PL_STALL_MS` 等），改完要跑上面那批音乐测试。
- 备用接口的 token 只在服务端环境变量里，我不要、不看；本机只用小尘公开接口验证，不多耗用户的备用接口额度。
- 网易云对海外 IP 的限制：Vercel 的区域（`hkg1`）下检查的耗时我只在本机测过；部署后以线上 `?diag=1` 为准。
- 这个任务排在“订阅发现重设计”之后；两个任务都改 `index.html`，不同时开分支，避免冲突。

## 4. 进度

### claude

- 2026-11-10 诊断完成，规划写好，排队。
- 2026-11-10 **做完**（shelf-directory `claude/music-quality`、my-archive `claude/music-quality`）：
  - 1 音质：`music_sources.py` 的 `BODIAN_BR`（low 128kmp3 / high 320kmp3 / lossless 2000kflac），`resolve` 接受 `q=`，错的值当 `high`，缓存 key 带音质；备用接口的音质没有接（没查它的文档，用它的默认）。页面：播放设置里“音质”三档，默认“高”，手机流量 + 省流量时用“标准”。
  - 2 网易云榜单：`listen.py` 并发 24、预算 5 秒、单次 3 秒，只放验证过的、按榜单顺序。
  - 3 耐心：`PL_STALL_MS` 15 秒（首包到了再多等半轮）、“正在缓冲…”（播放条；折叠后的小圆钮没做）、`PL_UP_MS` 6 秒、切整首的窗口 25 秒。
  - 4 预找整首：列表里只有试听的歌，在屏幕上停够约 0.8 秒后悄悄找整首（一次最多 2 首、每首一次；手机流量且省流量时不做）。
  - 测试：服务端 `test_music_sources`、`test_listen` 125 条；页面 `s_quality.js`（新）、`s_music_core`（多一行设置）、`s_player`/`s_player2`/`s_music_failover`/`s_music_modes`/`s_music_list`/`s_music_search`/`s_listen` 不新增失败（`s_player` 有 1 条主干原有的失败：卡片按钮是“收藏”而不是“加入列表”）。
  - 没做：用真实音源再跑 `real_first_song.js`；网易云在线上（Vercel）的耗时，部署后看 `?diag=1`。

## 5. 合并记录

- 合并顺序：shelf-directory 和 my-archive 各自在“订阅发现”之后合并（2026-11-10）。
- 合并后的测试结果：见 `2026-11-10-discover-catalog.md`。
- 删除的分支和 worktree：同上。
