# 发现订阅：补图集（人像 / 不同风格 / 关键词）、有声书、书单（2026-11-10，11-11 按用户的话重新分析）

状态：**图集部分已被 `2026-11-11-gallery-section.md` 取代**（用户 11-11：只要精选和热门、不限制风格、在“看什么”里做图集页、分阶段）；这份里的**有声书、书单**仍然有效，待确认。下面的图集分析（§1、§2）保留作依据。

（11-11 上午的状态：**分析完成，待用户确认**。用户 11-10 回答了三个问题（“美女”的几类都要找；有声书、书单、图集一起做）并说“后面再做”；11-11 又补了方向：①图集要能按**固定风格或关键词**生成订阅；②RSSHub 的通用转换路由（`/rsshub/transform/...`）“现在可以做了”；③**不开放“任意网页转订阅”给用户**，现在只是**充实资源库**（补订阅 lib）；④“先分析方案”。没确认，不开工。）

## 1. 现状（11-11 实测）

- 目录里：图集 29 条、人像时尚只有 2 条；有声书和书单在“精选图书”页里有，**订阅目录里没有**。
- **Radar 已合并**（shelf-directory 主干的 `feedresolver.py` 有 `_radar_rules`）：用户贴普通链接，先走原生 RSS / 平台解析，没命中再按域名取 RSSHub Radar 规则映射成路由。
- 我 11-10 说的“pixiv、wallhaven、站酷、behance、pinterest 都能订阅”**要更正**。查 RSSHub 官方路由表（`routes.json`）的标记：

| 站 | 路由 | 要不要配置 / 无头浏览器 | 能不能直接用 |
|---|---|---|---|
| wallhaven | `/wallhaven/search/:filter`（关键词 / 分类 / 纯度 / 排序都在 filter 里） | 都不要 | **能，而且按关键词出图** |
| dribbble | `/dribbble/keyword/:keyword`、`/popular/:timeframe` | 都不要 | 能，按关键词 |
| bing | `/bing/search/:keyword`、每日壁纸 | 都不要 | 能 |
| nasa | `/nasa/apod` | 不要 | 能 |
| konachan | `/konachan/sfw/post/popular_recent/:period` | 不要 | 能（**sfw 专用路由**，二次元插画） |
| artstation / behance / pinterest / 站酷 / lofter | 按用户名、话题、发现页 | 不要（lofter 的 tag 路由要配置） | 能，但要先挑好用户名 / 话题 |
| **pixiv** | 全部 7 条（排行榜、搜索、用户……） | **都要在实例上配 Pixiv 令牌** | **不能**，除非你给实例配令牌 |
| tumblr、instagram、微博、推特、小红书、gelbooru | | 要配置 / 反爬 | 不能 |

  结论：之前方案里“Pixiv 日榜”这条不成立，二次元插画改用 konachan sfw、wallhaven 的 anime 分类和 artstation。贴 pixiv 链接时 Radar 会命中路由，但读取会失败（Codex 已有“需要登录 / 配置”的提示）。
- 按关键词出图的公开来源，11-11 实测：wallhaven 搜索接口（sfw、一周热门、关键词 landscape）返回 24 张、有大缩略图；Wikimedia Commons 每日图 Atom 10 条；必应每日壁纸 JSON 8 张；Flickr 公开标签 feed 本机 502、Reddit 403（服务器被挡），**这两个不用**。
- **堂网**：页面是服务端出的（有 49 张图），有不用登录的公开 JSON 列表（`/napi/blog/list/by_filter_id/?filter_id=…`）；实测 `壁纸`、`海报` 有数据，`插画 / 摄影 / 美女 / 二次元 / 风景` 返回 0 条（它的分类名不是这些，要从站上的分类表找）。**图片有防盗链**：不带来源地址 200，带别的站的来源地址 **403**。我们的卡片封面用 `no-referrer`，没问题；文章阅读器里的图要另外验证。

## 2. 方案（三层，从省事到费事）

用户要的是**充实订阅库**，不是给用户一个“网页转订阅”的入口。所以所有转换的网址都由我们预先写好、验过，**用户不输入任何网址或规则**，也就没有“用户让服务器去访问任意地址”的问题。

### 层 1：用 RSSHub 现成的带参数路由，按“风格 / 关键词”批量生成（最省事，先做）

- 写一张**模板表** `registry/gallery_templates.json`：每个来源一个模板（wallhaven、dribbble、bing、konachan sfw、nasa、artstation 的几位画师），再列一张**风格表**（风景、自然、城市、建筑、太空、动物、汽车、极简、抽象、二次元、游戏原画、插画、海报、人像、时尚、街拍、胶片、美食、旅行、海洋、山、花、复古、暗色壁纸……约 25 个，每个有中英文名和关键词）。脚本把“模板 × 风格”展开成订阅源条目，写进目录，进“图集”形式，小标签按风格分。
- 每条订阅源写成 `rsshub://wallhaven/search/<编码后的过滤串>`，目录和页面**已经支持** `rsshub://`（订阅时由服务解析）。
- **安全底线写死在模板里**：wallhaven 一律 `purity=100`（只要 sfw），konachan 只用 `sfw` 路由；不收裸露 / 擦边内容。
- 估计 50–60 条（图集由 29 条到约 85 条），风格 × 来源都有；“人像 / 时尚 / 美女”走 wallhaven 的 sfw 关键词（woman、portrait、fashion……）和精选的时尚摄影；**每条先出缩略图审核页，你否决后才进目录**（和上次的目录审核页一样，但带图）。
- 要碰 Codex 的文件：`feedresolver.py` 的 `_rsshub_route` 现在不允许路由段里有 `%`、`=`、`&`，而 wallhaven 的 `:filter` 就是一串编码的查询参数。需要让它**只对白名单命名空间**（wallhaven、dribbble、bing、konachan）放行编码字符。这是 Codex 的文件，**要等 Codex 同意**；或者模板表直接用现成的、不带特殊字符的路由（nasa、bing 每日、konachan、dribbble 的关键词）先做，wallhaven 的等 Codex。
- 验活和封面：RSSHub 路由在 Actions 里读不了（没有实例），所以每周的 Action 通过**你的实例**（变量 `RSSHUB_BASE`）读一遍，读得出才进目录，并把第一条的图当封面。

### 层 2：RSSHub 通用转换路由 `/rsshub/transform/html|json/...`（给没有路由的站，先做一个试点）

- 用法：我们预先写好“网址 + 选择器 / 字段”，把结果当作一条订阅源放进库里（`rsshub://rsshub/transform/html/<编码网址>/<规则>`）。用户看不到、改不了。
- **要先在你的实例上确认路由开着**，再让解析器**只对白名单目标域名**放行（堂网等）；不然这条路由就是一个公开的“替人访问任意网址”的入口（官方文档自己也警告了）。这部分在 `api/rsshub.js`、`feedresolver.py`，是 Codex 的文件，**要等 Codex 同意**。
- 能做到的：HTML 页面里有重复块（堂网分类页）→ 条目 / 标题 / 链接 / 描述。做不到的：JSON 里只有 id、需要拼出 `…/blog/?id=<id>` 这样的链接（transform 只能取字段值）；要在描述里放**图片**也很有限。
- 所以层 2 只做一个试点（堂网壁纸 / 海报），看效果再决定扩不扩。

### 层 3：我们自己写固定适配器，**构建时生成静态订阅文件**（层 1、2 都不行时）

- 一个小脚本（放在 shelf-directory，和 `pool.py` 同级）：读目标站的公开 JSON，写成带图的 RSS（`docs/feeds/<id>.xml`），由每周（或每天）的 Action 提交，页面订阅的就是这个静态文件。
- 好处：**运行时没有任何代理**，没有 SSRF；链接能拼对（`https://www.duitang.com/blog/?id=…`）；图片地址写进 `<enclosure>`；对目标站只有每周一次的请求，不会被用户量打爆。代价：更新的节奏是每周 / 每天，不是实时；每个站要写一个适配器。
- 先做堂网：要先从站上找出分类名和 `filter_id` 的对应表（现在只验证了 `壁纸`、`海报`）。

### 不做

- 不给用户“贴任意网页，自己写选择器转订阅”的入口。
- 不做 Pixiv（除非你给实例配令牌，然后改成在层 1 里加）。
- 不用 Flickr 公开标签 feed、Reddit（服务器被挡）。
- 不收成人内容；风格或关键词里没有可靠的 sfw 开关的来源不进库。

### 有声书、书单（不变，数据工作）

- **有声书**：LibriVox（公有领域，每本书有 RSS）选 20–30 本，中英文各一部分，放“播客”形式、兴趣“读书思考”的新小标签“有声书”；中文只收有公开 RSS 的。
- **书单**：报刊图书榜 / 书评栏目的订阅（纽约时报图书、卫报图书、Literary Hub、Book Riot、The Marginalian 等）和豆瓣读书的新书 / 热门（走 RSSHub），10–15 条，放“榜单”形式、小标签“书单”。站长手写的书单仍留在“精选图书”页。

## 3. 文件、分支、验收

- shelf-directory：`claude/discover-sources`，只改 `registry/gallery_templates.json`（新）、`registry/curated.json`、`registry/catalog_taxonomy.json`（风格小标签、有声书、书单）、一个新的 `gallery.py`（展开模板、生成缩略图审核页）、`catalog.py`（读模板条目）、`tests/test_gallery.py`、`tests/test_catalog.py`、`docs/catalog/*`、`.github/workflows/pool.yml`（读 `RSSHUB_BASE`）。**层 3 的静态订阅文件** 另加 `feeds.py` 和 `docs/feeds/`。
- 要 Codex 同意才碰的：`feedresolver.py`、`api/rsshub.js`（层 1 的 wallhaven 编码参数、层 2 的白名单）。在这份规划里写明，等 Codex 回答。
- my-archive：页面**不改**（图集形式和小标签已经有）；只可能加一个“看图”小改动（图集卡片的封面用第一张图）。
- 验收：`python catalog.py build` 之后图集 ≥ 80 条、有声书 ≥ 20、书单 ≥ 10；每条图集订阅源都由实例读出过且封面不是占位色块；所有 wallhaven 条目都带 `purity=100`（有测试）；审核页你看过并否决了不要的；目录压缩后仍 < 150 KB；`s_catalog` 仍通过；手机预览“图集”下的风格小标签。

## 4. 要你定

1. **层 1（RSSHub 现成路由 × 风格 / 关键词）先做**，同意吗？这条最快，价值最大。
2. **“美女”**：只走 sfw 来源（wallhaven sfw 的人像 / 时尚关键词、精选时尚摄影、konachan sfw），**不收擦边和成人内容**。你上次说“都需要找”，我理解为“这几类都要有”，不是要成人内容；如果你的意思不同，请直接说。
3. **层 2、层 3 要不要做**：我建议只做堂网一个试点，用层 3 的静态文件（最稳）；层 2 等 Codex 把白名单做出来再试。
4. Pixiv：不做（要配令牌），可以吗？
5. 你的 RSSHub 实例是否可以读（我要用 `RSSHUB_BASE` 在每周的 Action 里验活）？

## 5. 进度

### claude

- 2026-11-11 分析写好（实测路由标记、关键词来源、堂网的接口和图片防盗链），等用户确认。
- 2026-11-11 图集部分已改由 `2026-11-11-gallery-section.md` 做完（P1–P3 合并）；这份里的**有声书、书单**还没做。

## 6. 合并记录

- 合并顺序：
- 合并后的测试结果：
- 删除的分支和 worktree：
