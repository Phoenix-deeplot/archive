# 订阅发现中心、订阅源池、图集订阅、播客索引（2026-11-10）

状态：已确认（2026-11-10，用户答复见下）；开发中

## 1. 任务清单（用户）

- [ ] 1. 订阅发现中心里的订阅源存进一个池子；用户在全局搜索、订阅搜索时能搜到池子里的源。
- [ ] 2. 推荐订阅页里设“订阅发现中心”：每个中心各自显示最火的 10 个订阅，加“更多”。
- [ ] 3. 加用户预览：订阅前让用户知道这个源是什么内容。
- [ ] 4. 播客同理：Podcast Index（开放、分好类的播客索引：搜索、分类、趋势，每条带 RSS 地址）；图片先不管。
- [ ] 5. 推荐订阅加“图集订阅”，8 个分组（风景与太空、摄影、艺术与设计、海报与平面、历史影像、游戏概念与数字绘画、屏幕壁纸、人像与时尚）；推荐订阅页每个源加封面小图。
- 用户答复（2026-11-10）：8 组可以，可以加图；中心 = 我提到过的所有，包括 RSSHub 内置路由；Kagi 那么多能不能验活 / 用他们的接口检索，**关键词搜出的结果只显示热度最高的前 5 个，存进池子的也是高热度的或分类里热度高的，去掉重复，每个中心存 300 个就够**；热度用订阅量、网站自带的趋势接口或 Tranco 都行；标签源本轮不收（默认，未反对）。

## 2. 规划（Claude）

### 查到的事实（2026-11-10，从这台电脑取的真实数据）

- **体量**：awesome-rss-feeds 约 704 个不重复的源（之前抽样 115 个，58 个打不开）；chinese-independent-blogs 1586 行、1442 行带订阅地址；Kagi Small Web 44145 个；RSSHub 路由表 4060 条、其中 2562 条不需要参数（大头是大学 460、新媒体 400、编程 161、传统媒体 158、政府 139、财经 138、游戏 111，多是某个机构的公告页）。
- **没有一个中心提供检索接口**（Kagi 只有 OPML 和 RSS；awesome-rss-feeds 是文件；indi.blog 是 CSV；RSSHub 是路由表）。所以“按热度取前 N”只能自己算。
- **热度信号**（都试过）：
  - **Feedly 公开的订阅源信息** `https://cloud.feedly.com/v3/feeds/feed%2F<地址>`：不用登录，返回 `subscribers`（订阅人数）和 `velocity`（每周新增）；试了 8 个源全部成功（PetaPixel 66515、Colossal 108965、少数派 7542、阮一峰 733、独立博客 2），每次约 0.5 秒。这是非官方承诺的接口，所以它只是信号之一：取不到就退回 Tranco。
  - **Tranco 流量排名**：整份榜单 `https://tranco-list.eu/top-1m.csv.zip`（100 万行，9.7 MB）能下载，离线匹配，不用逐个站点请求。github.io / substack / medium / wordpress / blogspot 这类共用域名的排名不代表这个源，按“无排名”处理。
  - NewsBlur 的搜索只能按名字，不能按地址查订阅数，不用。
- **许可**：awesome-rss-feeds CC0；chinese-independent-blogs MIT；Kagi Small Web MIT；RSSHub 路由表只引用路由名、分类和示例。池子里只存元数据（名称、订阅地址、网站、标签、最近 3 条标题），不存文章内容；页面写明来源。**不收**：ooh.directory（没找到授权条款）、top-rss-list（没有许可证）——用户要收，先联系作者或自己拍板，加进 `registry/pool_hubs.json` 一行即可。
- **推荐订阅页现状**：`recommended.json` 15 组约 150 个，行里只有文字；订阅时直接存 `feed` 地址，不经过解析；有“推送到公共目录审核”按钮。
- **订阅预览**：`/api/feed` 的 `discover` 已经会返回标题、来源范围和近期条目，可以复用。
- **Codex**：`codex/public-subscription-ui`（my-archive）和 `codex/public-subscription-api`（shelf-directory）已在 2026-11-09 合并；Codex 现在在 shelf-directory 做 RSSHub（分支 `codex/rsshub-route-reliability`，规划 “RSSHub Radar link discovery”）。

### 做法

**A. shelf-directory（池子的数据，分支 `claude/sub-hubs-sd`）**

四个中心：`awesome`（awesome-rss-feeds）、`indi`（chinese-independent-blogs）、`kagi`（Kagi Small Web）、`rsshub`（RSSHub 内置路由）。`pool.py build` 对每个中心：

1. 读源清单（OPML / CSV / TXT / routes.json），规范化（只收 https，`url_key` 去重）；同一个网站（域名 + 第一段路径）只留一个；跨中心也去重（先到先得，顺序 awesome、indi、kagi）。
2. 去掉挡名单里的（`registry/pool_block.json`：域名和 RSSHub 站点名；默认挡 RSSHub 里写真 / cosplay 聚合站、成人站等，用户想放行就删那一行）。
3. 算热度：`heat = max(Feedly 分, Tranco 分) + 新鲜度分`。Feedly 分 = `12·log10(1+订阅数)`；Tranco 分 = `8·(7 − log10(排名))`（非共用域名、排名有效时）；新鲜度分 = `10·0.5^(最近一条距今天数/30) + 0.3·min(每月条数, 20)`（验活时才有，没验活的为 0）。
4. 候选数先砍到可处理的量：Kagi 先按 Tranco 取前 1500（没有任何热度信号的不收）；awesome / indi 全部问 Feedly；RSSHub 按“站点网址”的 Tranco 排序（路由没有订阅量）。
5. 按热度从高到低**验活**（`agg.fetch` + `parse_feed`：150 天内有更新才留；记最新日期、条数、频道图或最新条目的图、最近 3 条标题、语言、描述），凑够 300 个活的为止；分类先保底（每个分类先拿热度最高的几个），剩下的按热度补满。RSSHub 路由没有 RSSHub 实例没法验，标 `v:false`，页面订阅时再解析。
6. 写 `docs/pool/index.json`（四个中心的信息 + 各自前 10 个）和 `docs/pool/pool.json`（全部，约 1200 条，gzip 后目标 < 150 KB）。
7. `registry/pool_state.json`：缓存 Feedly 结果和验活结果（带时间，30 天内不重问），连续 3 次验活失败的源移出；Action 把它提交回仓库。
8. `.github/workflows/pool.yml`：每周一次 + 手动；单独的工作流，不碰 `daily.yml`；礼貌限速（Feedly 并发 ≤4，验活并发 ≤12，每个域名同时 1 个）。
9. `tests/test_pool.py`：解析 OPML / CSV / TXT / routes、规范化与去重、挡名单、热度公式、选 300（分类保底）、验活（假的取数函数）、写出格式、状态缓存。

**B. my-archive（页面，分支 `claude/sub-hubs`）**

1. 推荐订阅页新增“订阅发现中心”区：每个中心一块（名称、一句话、署名链接、最火 10 个、“更多 ›”）。“更多”打开这个中心的全部 300 个：分类标签、搜索框、分页。
2. 每一行：封面小图（没有就用带首字的色块）、名称、一句描述、最近更新日期、订阅人数（有就写）、**预览** / **订阅**。预览 = 小窗显示最近 5 条（标题、日期、缩略图、摘要）+ 订阅按钮；先显示池子里存的 3 条标题，再用 `discover` 取最新。RSSHub 条目订阅时先用 `discover` 解析（`rsshub://路由` → 你的实例），解析失败就显示后端给的原因。
3. 全局搜索（顶部搜索框，“全站”）结果里多一组“订阅源”（**只显示热度最高的 5 个**，有“更多 ›”）；搜索框左边的小标签加一个“订阅源”。
4. “添加 → 订阅”里输入的不是网址而是名字时搜池子（同样最多 5 个，每条有预览 / 订阅）；动手前先读合并后的代码，只加这一处。
5. `recommended.json`：8 个图集分组，每项加 `img`（封面图地址）；入选 = 候选清单 `E:\Ztree\my-archive-export\图集订阅候选-待你确认-2026-11-10.md` 里标 ★ 的源（用户没有另挑，按我的建议全收）；**不收标签源、不收 RSSHub 条目**（RSSHub 内置路由走池子）；已有 150 项也补上 `img`。
6. 新增界面文字要进中英文词典：**翻译词典是超长单行，只在文件末尾新加一行**，不改已有行。

**C. 播客索引（第二阶段，等用户给 key）**

- shelf-directory：`podcastindex.py`（按官方文档，实现前再读一遍核对）：`search`、`categories`、`trending`（可按分类、语言）；每条带 RSS 地址。密钥 `PODCASTINDEX_KEY` / `PODCASTINDEX_SECRET` **只放服务端环境变量，由用户自己申请和设置，我不看、不要、不写进仓库**。结果缓存 1 小时。
- 页面：推荐订阅页“播客索引”一块：趋势前 10（分类可切换）+ “更多”（分类标签 + 搜索，搜索结果只显示热度最高的前 5）；沿用“试听”和订阅按钮；不放封面图。没有 key 时这一块不显示。先用假服务做测试，真服务等用户设好 key 再验。

### 分工

| 任务 | 负责 | 分支 / worktree | 会改的文件 | 不许碰 |
|---|---|---|---|---|
| A 池子数据 | claude | `claude/sub-hubs-sd` · `E:\Ztree\wt\claude-sub-hubs-sd`（shelf-directory） | `pool.py`、`registry/pool_hubs.json`、`registry/pool_block.json`、`registry/pool_state.json`、`docs/pool/`、`.github/workflows/pool.yml`、`tests/test_pool.py`、README | `aggregate.py` 公共采集行为、`daily.yml`、`hotapi.py`、`submission.py`、`opsapi.py`、`feedresolver.py` 和任何 RSSHub 相关文件（Codex 在做）、已有 registry 数据 |
| B 页面 + 图集分组 | claude | `claude/sub-hubs` · `E:\Ztree\wt\claude-sub-hubs`（my-archive） | `index.html`（推荐订阅页、全局搜索、预览小窗、“添加→订阅”里名字搜池子这一处）、`recommended.json`、`devtools/e2e/`（新增 `s_pool.js`、假服务）、README、指南、更新说明 | “添加→订阅”对话框里别的部分（源 / 单篇判断、公共申请是 Codex 刚合并的）、热榜页、今日听什么、翻译词典已有的行 |
| C 播客索引 | claude | 同上两个分支（第二阶段） | `podcastindex.py`、推荐订阅页“播客索引”块、测试 | 现有播客搜索（Apple）的行为 |

### 接口约定

池子文件由 shelf-directory 发布到 `docs/pool/`，页面从 `directory` 同一个地址读（静态，带 CORS）：

- `pool/index.json`：`{"v":1,"generated":"2026-11-10","hubs":[{"id","name","name_en","home","license","credit","lang","count","cats":["Photography",…],"top":[条目 × 10]}]}`——推荐订阅页首屏只读这个小文件。
- `pool/pool.json`：`{"v":1,"generated":"…","hubs":[同上，没有 top],"items":[条目…]}`——点“更多”或搜索时才读，读到的放进浏览器的 Cache API。
- 条目：`{"id":"<hub>-<8位哈希>","hub":"awesome","name","feed","home","lang","cat":["Photography"],"tags":[],"desc":"≤120 字","d":"2026-11-09"（最新一条的日期）,"n":20（条数）,"img":"https://…"（没有就省略）,"s":["最近 3 条的标题"],"sub":订阅人数（没有就省略）,"h":热度（整数，越大越火）,"v":true（验过活）}`；RSSHub 条目：`"feed":"rsshub://<路由>"`、`"via":"rsshub"`、`"v":false`、没有 `d` / `n` / `img` / `s`。
- 订阅仍是存 `feed` 地址（和现在一样，不经过解析）；RSSHub 条目例外，先走 `discover`。预览走已有的 `discover`。
- 不新增服务端动作（Kagi 的全文件不进页面）。

### 验收

- shelf-directory：`python -X utf8 -m unittest tests.test_pool` 通过；全套回归和主干上已知的失败一致；真实源跑一次 `pool.py build`，记录每个中心验活通过率、最终条数、`index.json` 和 `pool.json` 的大小（目标 `index.json` < 60 KB，`pool.json` gzip < 150 KB）。
- 页面：`s_pool.js` 新增（中心区 10 条 + 更多、搜索出现“订阅源”组且最多 5 条、预览小窗、封面回退、RSSHub 条目先解析、手机宽度）；`s_reco`、`s_dir`、`s_first` 不新增失败；页面语法 + 重名函数检查。
- 预览地址和各处要点击的地方，完成后写在进度里。

### 端口

- claude：8800–8899、9440–9449。

### 风险和要避开的冲突点

- `index.html` 是一个大函数：新函数加 `pool` 前缀，改完跑重名检查。
- Feedly 的接口不是官方承诺的：只当一个信号，取不到整个流程照样跑（退回 Tranco）；缓存 30 天，并发 ≤4，遇到 429 停。
- 池子是第三方清单的元数据，不是我们审核过的内容：页面措辞是“来自 XXX 的收录”，不写“推荐”；中心区的行默认只有预览和订阅，没有“推送到公共目录审核”。
- 工作流只在推送到 GitHub 后才运行：池子第一次出现要用户推送后手动跑一次 `pool.yml`。本机跑出来的第一版也会提交到分支里，预览用。
- 验活用诚实的 User-Agent，每个域名同时只有一个请求。

## 要用户定（已答复的不再列；剩下的）

1. **ooh.directory、top-rss-list** 想收吗？（默认不收，原因见上。）
2. **播客索引**：你自己去 https://api.podcastindex.org 注册拿 key，设进 shelf-directory 的 Vercel 环境变量；我先按官方文档和假服务做完，真服务等你设好再验。
3. **RSSHub 挡名单**默认挡写真 / cosplay 聚合站和成人站（名单写在 `registry/pool_block.json`），要放行直接改那个文件。

## 3. 进度

### claude

- 2026-11-10 规划写好并按用户答复修订。
- 2026-11-10 **A 池子数据完成**（shelf-directory `claude/sub-hubs-sd`）：`pool.py`、`registry/pool_hubs.json`、`pool_block.json`、`pool_state.json`、`.github/workflows/pool.yml`、`docs/pool/`（第一版真实数据）、README B4d。真实构建结果：awesome 277（读过的 490 个候选里 277 个活，没凑满 300）、indi 300、kagi 300、rsshub 300，共 1177 条；`index.json` 19 KB（gzip 8 KB），`pool.json` 507 KB（**gzip 175 KB，比规划的 150 KB 大**：每条带 3 个标题和描述；要缩小可以只留 2 个标题）。第一遍真实构建发现并修了：共用主机和平台（amazonaws、cloudfront、YouTube、bsky 等）借了母站的流量排名，个人博客中心只认站点自己的域名，名字只是主机名的改用订阅源自己的标题，RSSHub 里要登录的个人路由（Notifications / Personal / Subscriptions…）和带通配符 `*` 的路由、官方标了 `nsfw` / `requireConfig` / `requirePuppeteer` 的路由都不收，封面不收图标和带过期签名的地址。测试 `tests/test_pool.py` 33 条；shelf-directory 全套和 master 上已知的 7 个失败一致（`test_records` ×2、`test_submission` ×2、`test_feedresolver` ×3），没有新增。
- 2026-11-10 **B 页面完成**（my-archive `claude/sub-hubs`）：推荐订阅页最上面的“订阅发现中心”（四个中心，最火 10 个，“更多”= 全部 + 分类行 + 显示更多，搜索时每个中心只显示最火 5 个）、每行封面（或带首字的色块，图片加载失败也回退）、预览小窗、RSSHub 条目先解析再订阅（解析失败的写出服务给的原因，提示不会被随后的重绘清掉）、顶部搜索框下的“订阅源”（最火 5 个，“更多”带着搜索词去推荐订阅页）、“添加 → 订阅”里输入名字搜池子；`recommended.json` 新增 8 个图集分组（28 个源，每个今天都重读过）和封面（推荐订阅里 202 项中 89 项取得到合适的图片，其余用带首字的色块）。浏览器测试 `s_pool.js` 41 条，`s_reco` 36、`s_starter` 19、`s_search_scope` 20 全过。同一批测试里发现并修了：预览打开 `recommended.json` 里的行会静默失败（那些行没有收录时的标题）。
- 2026-11-10 **C 播客索引完成（用假索引测过，真实索引要你设 key）**：shelf-directory `podcastindex.py`（`/api/listen?pidx=status|categories|trending|search`，按官方 OpenAPI 描述核对过认证头和字段；key 和 secret 只在环境变量 `PODCASTINDEX_KEY` / `PODCASTINDEX_SECRET`，不进地址、回答、错误信息），`tests/test_podcastindex.py` 9 条；页面里“播客索引”是一个“活”的中心（趋势 10 个、更多 = 分类行 + 30 个、搜索 5 个，不放封面图以外的东西），服务回答 `configured:false` 时这一块不显示；`s_pidx.js` 15 条（假服务 `/__pidx?on=1|0` 用真实的处理器回答一个编造的索引）。
- 没有在这次验证到的：真实的 Podcast Index（没有 key）；真实的 RSSHub 实例（`rsshub://` 条目只测了假服务的解析成功 / 失败两条路）；手机真机；Feedly 公开接口以后会不会变（变了就只剩流量排名）；GitHub Actions 上跑 `pool.yml`（要推送后手动跑一次）。
- 主干上本来就失败、不是这次造成的浏览器测试：`s_shell`（点筛选面板 `#flPanel`，master 上这个面板已经没有了，测试没跟着改）、`s_first`（崩溃）、`s_dir` 2 条、`s_mobile` 3 条（紧凑卡片 / 三个点 / 列表视图）加那条已知的“发布日期”计数串扰。我没有为这次在 master 上单独重跑，依据是合并记录里记下的同一批失败。

## 4. 合并记录

- 合并顺序：和“订阅发现重设计”一起合并（2026-11-10）；其中页面部分已被重设计取代（订阅发现中心 → 一份目录），池子、Podcast Index、RSSHub 解析沿用。
- 合并后的测试结果：见 `2026-11-10-discover-catalog.md`。
- 删除的分支和 worktree：同上。
