# 订阅发现中心、订阅源池、图集订阅、播客索引（2026-11-10）

状态：规划中（等用户确认下面“要用户定”的几条）

## 1. 任务清单（用户）

- [ ] 1. 三个主要订阅发现中心里的订阅源，全部存进一个池子；用户在全局搜索、订阅搜索时能搜到池子里的源。
- [ ] 2. 推荐订阅页里设“订阅发现中心”：三个中心各自显示 10 个最火的订阅，加“更多”。
- [ ] 3. 加用户预览：订阅前让用户知道这个源是什么内容。
- [ ] 4. 播客同理：Podcast Index（开放、分好类的播客索引：搜索、分类、趋势，每条带 RSS 地址）；图片先不管。
- [ ] 5. 推荐订阅加“图集订阅”，8 个分组（风景与太空、摄影、艺术与设计、海报与平面、历史影像、游戏概念与数字绘画、屏幕壁纸、人像与时尚）；推荐订阅页每个源加封面小图（用户答复 2026-11-10：8 组可以，可以加图）。
- 用户答复：标签源（Flickr / Mastodon / Lemmy）本轮的态度待定，见“要用户定”第 6 条。

## 2. 规划（Claude）

### 查到的事实（2026-11-10，从这台电脑取的真实数据）

- **三个中心的体量**：awesome-rss-feeds 全部主题和国家文件合起来约 **704 个不重复的源**（本次 12 个文件没读成，实际略多；之前抽样 115 个有 58 个打不开）；chinese-independent-blogs **1586 行、1442 行带订阅地址**；Kagi Small Web **44145 个源**（`smallweb.txt` 43469、`smallyt.txt` 262、`smallcomic.txt` 414）。三者差 60 倍，同一个办法装不下。
- **RSSHub 路由表**：4060 条路由，**不需要参数的 2562 条**，但按分类看大头是大学 460、新媒体 400、编程 161、传统媒体 158、政府 139、财经 138、游戏 111——大多是某个机构的公告页，不是“订阅源”；要参数的（用户名、关键词）不能直接存。所以 RSSHub 不放进池子，另做“路由目录”（下一轮）。
- **许可**：awesome-rss-feeds CC0；chinese-independent-blogs MIT；Kagi Small Web MIT。池子里只存元数据（名称、订阅地址、网站、标签、最近几条的标题），不存文章内容；页面写明来源。ooh.directory 没找到授权条款，不收；top-rss-list 没有许可证，不收。
- **“最火”**：这三份清单里都没有订阅人数。可行的办法是用 **Tranco 网站流量排名**（`https://tranco-list.eu/` 的整份榜单文件，离线匹配，不用逐个站点请求）；个人博客大多在 github.io / substack / medium / wordpress 这类共用域名下，排名会失真，这类域名按“无排名”处理，改用“最近更新 + 发文频率”。
- **推荐订阅页现状**：`recommended.json` 15 组约 150 个，行里只有文字；订阅时直接存 `feed` 地址，不经过解析（所以 RSSHub 条目要写成解析后的完整地址）；有“推送到公共目录审核”按钮。
- **订阅预览**：`/api/feed` 的 `discover` 已经会返回标题、来源范围和近期条目（添加→订阅里在用），可以复用，不用新写。

### 做法

**A. shelf-directory（池子的数据，分支 `claude/sub-hubs-sd`）**

1. `registry/pool_hubs.json`：每个中心一项（id、中英文名、网站、许可、署名文字、格式 `opml` / `csv` / `txt`、地址、语言、`mode`）。
2. `pool.py`：`build` 读源清单 → 规范化（只收 https，`url_key` 去重，过 `agg.check_url`）→ 验活（`agg.fetch` + `parse_feed`：最近 150 天有更新才留；记最新日期、条数、频道图或最新条目的图、最近 3 条标题、语言）→ 排名（Tranco）→ 写 `docs/pool/`。连续 3 次失败的源移出。
3. 每次运行有数量上限，按“最久没检查的先查”，所以 4 万多个的 Kagi 分几周查完，不会把一次运行拖到几小时。
4. `.github/workflows/pool.yml`：每周一次 + 手动；单独的工作流，不碰 `daily.yml`。
5. `tests/test_pool.py`：解析 OPML / CSV / TXT、去重、验活（假的取数函数）、排名、写出、`pool` 动作的分页和过滤。

**B. my-archive（页面，分支 `claude/sub-hubs`）**

1. 推荐订阅页新增“订阅发现中心”区：每个中心一块（名称、一句话、署名链接、10 条最火、“更多 ›”）。“更多”打开这个中心的全部：分类标签、搜索框、分页。
2. 每一行：封面小图（没有就用带首字的色块）、名称、一句描述、最近更新日期、**预览** / **订阅** 两个按钮。预览 = 小窗显示最近 5 条（标题、日期、缩略图、摘要）+ 订阅按钮；先显示池子里存的 3 条标题，再用 `discover` 取最新。
3. 全局搜索（顶部搜索框，“全站”）结果里多一组“订阅源”（最多 5 条 + “更多 ›”）；搜索框左边的小标签加一个“订阅源”。
4. “添加 → 订阅”里输入的不是网址而是名字时搜池子（结果列在输入框下面，每条有预览 / 订阅）。`codex/public-subscription-ui` 已在 2026-11-09 20:43 合进 master（这个对话框刚被改过约 200 行：源 / 单篇的判断、公共申请），所以这一项可以做；动手前先读一遍合并后的代码，只加“名字搜池子”这一处。
5. `recommended.json`：8 个图集分组，每项加 `img`（封面图地址）；候选清单见 `E:\Ztree\my-archive-export\图集订阅候选-待你确认-2026-11-10.md`，用户勾选的才写入；已有 150 项也补上 `img`。
6. 新增界面文字要进中英文词典：**翻译词典是超长单行，只在文件末尾新加一行**，不改已有行（避免和 Codex 冲突）。

**C. 播客索引（第二阶段，等用户给 key）**

- shelf-directory：`podcastindex.py`（按官方文档，实现前再读一遍核对）：`search`（关键词）、`categories`、`trending`（可按分类、语言）；每条带 RSS 地址。密钥 `PODCASTINDEX_KEY` / `PODCASTINDEX_SECRET` **只放服务端环境变量，由用户自己申请和设置，我不看、不要、不写进仓库**。结果缓存 1 小时。
- 页面：推荐订阅页“播客索引”一块：趋势前 10（分类可切换）+ “更多”（分类标签 + 搜索）；沿用现有“试听”和订阅按钮；不放封面图。
- 没有 key 时这一块不显示（和现在需要环境变量的功能一样）。先用假服务做测试，真服务的结果要用户设好 key 后才能验。

### 分工

| 任务 | 负责 | 分支 / worktree | 会改的文件 | 不许碰 |
|---|---|---|---|---|
| A 池子数据 | claude | `claude/sub-hubs-sd` · `E:\Ztree\wt\claude-sub-hubs-sd`（shelf-directory） | `pool.py`、`registry/pool_hubs.json`、`docs/pool/`、`.github/workflows/pool.yml`、`tests/test_pool.py`、README | `aggregate.py` 公共采集行为、`daily.yml`、`hotapi.py`（Codex）、已有 registry 数据 |
| B 页面 + 图集分组 | claude | `claude/sub-hubs` · `E:\Ztree\wt\claude-sub-hubs`（my-archive） | `index.html`（推荐订阅页、全局搜索、预览小窗）、`recommended.json`、`devtools/e2e/`（新增 `s_pool.js`、假服务）、README、指南、更新说明 | “添加→订阅”对话框里除“名字搜池子”以外的部分（源 / 单篇判断、公共申请是 Codex 刚合并的）、热榜页、今日听什么、翻译词典已有的行 |
| C 播客索引 | claude | 同上两个分支（第二阶段） | `podcastindex.py`、推荐订阅页“播客索引”块、测试 | 现有播客搜索（Apple）的行为 |

### 接口约定

池子文件（shelf-directory 发布到 `docs/pool/`，页面从 `directory` 同一个地址下读，静态、带 CORS）：

- `pool/index.json`：`{"v":1,"generated":"2026-11-10","hubs":[{"id","name","name_en","home","license","credit","lang","count","mode":"full|search","cats":[...],"top":[条目 × 10]}]}`——推荐订阅页首屏只读这一个小文件。
- `pool/<hub>.json`（`mode:"full"`）：`{"v":1,"hub":"awesome","items":[条目…]}`——点“更多”或搜索时才读，读到的放进浏览器的 Cache API。
- 条目：`{"id":"<hub>-<8位哈希>","name","feed","home","lang","cat":["Photography"],"tags":[],"desc":"≤120 字","d":"2026-11-09"（最新一条的日期）,"n":20（条数）,"img":"https://…"（没有就省略）,"s":["最近 3 条的标题"],"r":流量排名（0=无）}`
- `mode:"search"`（Kagi，4 万多条）：不下发整份文件；页面调用既有路由的新动作：`POST /api/feed {"action":"pool","q":"rust","hub":"kagi","cat":"","lang":"","page":1}` → `{"ok":true,"total":123,"items":[条目…]}`，每页 20 条。没有验活过的条目没有 `d` / `n` / `s`。
- 订阅仍是存 `feed` 地址（和现在一样，不经过解析）；预览走已有的 `discover`。

### 验收

- shelf-directory：`python -X utf8 -m unittest tests.test_pool` 通过；全套回归和主干上已知的 7 个失败一致；用真实源跑一次 `pool.py build --limit 200`，看验活通过率、写出文件大小（目标：`index.json` < 60 KB，每个 full 中心文件 gzip 后 < 250 KB）。
- 页面：`s_pool.js` 新增（中心区 10 条 + 更多、搜索出现“订阅源”组、预览小窗、封面回退、手机宽度）；`s_reco`、`s_dir`、`s_first` 不新增失败；页面语法 + 重名函数检查。
- 预览地址和各处要点击的地方，完成后写在进度里。

### 端口

- claude：8800–8899、9440–9449。

### 风险和要避开的冲突点

- `index.html` 是一个大函数：新函数加 `pool` 前缀，改完跑重名检查。
- Codex 的公共订阅提交界面已合并，改的是“添加 → 订阅”对话框；我改的推荐订阅页、全局搜索结果、预览小窗基本不重叠，只有 B-4 要进那个对话框，做之前先读合并后的代码。shelf-directory 那边 `codex/public-subscription-api` 也已在 2026-11-09 合并；Codex 现在在 shelf-directory 做 RSSHub（分支 `codex/rsshub-route-reliability`，11-10 的规划 “RSSHub Radar link discovery”），所以 A 部分不碰 `submission.py`、`opsapi.py`、`feedresolver.py` 和任何 RSSHub 相关文件；“RSSHub 路由目录”留给下一轮，和 Codex 的 Radar 规划一起定。
- 池子是第三方清单的元数据，不是我们审核过的内容：页面上的措辞是“来自 XXX 的收录”，不写“推荐”；公共目录审核按钮不出现在中心区的行里（默认只有预览和订阅）。
- 工作流只在推送到 GitHub 后才会运行；池子第一次出现要用户推送后手动跑一次 `pool.yml`。
- Kagi 的源很多是个人小站，验活用诚实的 User-Agent，遵守 robots 之外的礼貌限速（每个域名一次、总并发 ≤16）。

## 要用户定（我的默认写在后面）

1. **三个中心是哪三个？** 默认：awesome-rss-feeds、chinese-independent-blogs、Kagi Small Web。RSSHub 路由表不放进池子，下一轮单独做“路由目录”。
2. **Kagi 的 44145 个怎么存？** 默认：全存，但只放服务端，由 `pool` 动作搜索，页面不下载整份；中心区只显示最火的 10 个。另一个办法是只收验活后排名前 3000 个，不做服务端搜索。
3. **“最火”的算法**：默认 Tranco 流量排名，共用域名和无排名的用“最近更新 + 发文频率”。
4. （已解决，不用定）`codex/public-subscription-ui` 已合并，B-4 照做。
5. **播客索引**：你自己去 https://api.podcastindex.org 注册拿 key，设进 shelf-directory 的 Vercel 环境变量；我先按官方文档和假服务做完，真服务等你设好再验。
6. **标签源**（Flickr / Mastodon / Lemmy）：默认本轮不收。要收，先做“跳过 adult 评级的图”。

## 3. 进度

### claude

- 2026-11-10 规划写好，等用户确认。

## 4. 合并记录

- 合并顺序：
- 合并后的测试结果：
- 删除的分支和 worktree：
