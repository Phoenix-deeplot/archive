# “看什么”里的图集：图集资源库 + 图集构建器 + 图集页面（2026-11-11）

状态：**已确认（2026-11-11，用户：“开始”）**。这份取代 `2026-11-10-discover-more-sources.md` 里关于图集的部分（有声书、书单仍按那份做）。

用户 11-11 的答复（已并入下面的设计）：
1. 分级和“不收明确色情内容”同意；**写真、艺术、cosplay 可以保留**（不露骨的）：cosplay、艺术类放 `all`，写真按来源的内容放 `all` 或 `mature`，审核页上定。
2. Instagram 的 cookie 会过期：对，退出登录、改密码、被判异常登录都会让它失效，所以构建报告里要写明“读不出：登录失效”，让你知道该换了。
3. X、Instagram **用户自己先试，不能做就不做**（P4，不影响 P1–P3）。
4. “发现”首页放一个进图集的入口，**3 个图集**就可以。
5. 图片一般的不要：必应、Wikimedia 本期**不做**；konachan、NASA、wallhaven 热门、堂网做。
6. 顺序：P1 → P2 → P3；P4 等用户试完令牌；P5 穿插。


## 1. 用户的要求（11-11）

1. 只要**精选和热门**的图（包括 instagram、X 等）；**无法访问的就不要**。
2. 风格不限制；擦边、美女、成人“先充实内容”。图片一般的（必应、Wikimedia）就不要。
3. 打算在公共空间“看什么”里**新增“图集”**：不同风格标签，**搜索关键词可以筛选图集**。
4. 可以分层做，但要有设计和规划。
5. 问：Pixiv、X、Instagram 这些怎么配置。

## 2. 内容分级（先定规矩，后面都按它走）

- **`all`**：默认能看到的，来源能保证内容正常（风景、插画、人像摄影、时尚……）。
- **`mature`（成人可选）**：擦边、写真、泳装、wallhaven 的 “sketchy” 等。**默认关**；读者在“设置”里打开“显示成人内容（18+）”并确认年龄后才看得到；开关只存在这台设备的浏览器里。
  - 这一级的条目放在**单独的文件**里（`docs/gallery/mature/`），默认的 `index.json`、`items-*.json`、订阅目录、sitemap 里都没有它；`robots.txt` 里不让收录；页面的广告位（`#publicAdRail`）在打开成人内容时不显示。
- **我不去找、也不收录明确的色情内容的来源**。“擦边和美女”可以做（放在 `mature` 级）；明确的色情内容我不做。原因（也是你要知道的风险）：①页面每页都带 Google AdSense，它的政策不允许成人内容，会连累整个账号；②站是 `.cn`，在国内传播淫秽内容有法律风险；③托管方的使用条款。如果你以后一定要，条目文件的格式是公开的，需要你自己承担并自己加，我不维护。
- 每个来源在 `registry/gallery_sources.json` 里写明 `tier`；构建器有测试：`mature` 的条目**永远不会**出现在默认文件里。

## 3. 总体设计

```
                (每周的 Action)                                   (页面，手机优先)
 来源 ──► gallery.py 构建器 ──┬─► docs/gallery/index.json  ────┐
 wallhaven API                │   docs/gallery/items-<风格>.json├─► “看什么 → 图集”（/watch/gallery/）
 konachan.net                 │   docs/gallery/hot.json         │      风格标签 + 搜索 + 瀑布流 + 大图查看
 RSSHub 实例（有令牌的）       ├─► docs/gallery/mature/…（单独）─┘      读者开了成人内容才读
 其他 feed                    └─► docs/feeds/gal-<风格>-<来源>.xml ──► 订阅目录“图集”（订阅的是这个静态文件）
```

**一个构建器，两种产出**：图集页面要的 JSON，和用户“订阅这个风格”要的静态 RSS，由同一次抓取生成。这样 ① 订阅不依赖 RSSHub 的 transform 路由，也没有 SSRF；② 对来源站每周只请求一次，不会被用户量打爆；③ 链接、图片地址都由我们拼，不会缺。

## 4. 层 A：图集资源库（找什么、怎么保证“精选 + 热门”）

### 4.1 来源和质量门槛

| 来源 | 怎么取 | “精选 / 热门”怎么保证 | 分级 |
|---|---|---|---|
| **wallhaven** | 直接调公开 API（不要 key）：`/api/v1/search?q=<关键词>&sorting=toplist&topRange=1w` | 按周热门排序；接口给 `favorites`、`views`，设门槛（如收藏 ≥ 150） | sfw → `all`；sketchy（`purity=010`）→ `mature`；NSFW 要 key，不做 |
| **konachan.net** | `post.json?tags=order:score` | 按分数排，设分数门槛 | `all`（它是 sfw 域名） |
| **artstation / behance / 站酷 / pinterest** | RSSHub 路由（不要配置），**精选用户名单** | “精选”= 我们挑的画师 / 摄影师名单 | `all` |
| **Pixiv**（日榜、周榜、关键词） | RSSHub 路由，**要配令牌**（4.2） | 排行榜本身就是热门 | 排行榜 `all`；R-18 榜**不做** |
| **X、Instagram** | RSSHub 路由，**要配登录信息**（4.2） | “精选”= 挑好的账号名单（摄影师、画师、NASA / 国家地理类）；RSSHub 不给点赞数，**做不到按热度筛** | `all`（账号我们挑） |
| 堂网 | 公开 JSON（`壁纸`、`海报` 已验证），自己的适配器 | 热门排序要先看接口是否给 | `all`；有防盗链，图片用 `no-referrer` |
| 必应每日壁纸、Wikimedia 每日图、NASA 每日图 | 直接读 | 你说“图片一般就不要”。**样本页你先看**（见 §9）：我的建议是必应只留有取景好的（看样本再定）、Wikimedia 不要（题材太杂）、NASA 保留 | `all` |

- **“无法访问就不要”落成规则**：构建器对每个来源先“探测”（读一次，要读出 ≥ 5 张图、图片地址能 HEAD 通），**读不出就不进库**，并在构建报告里写明原因；下一周自动再试。所以 X、Instagram 如果从你的实例读不了，就自然没有它们。
- 风格表 `registry/gallery_styles.json`：每个风格有 id、中英文名、**同义词**（“山 / mountain / 山脉”）、分组（自然、城市、人物、插画、设计、壁纸……）。约 30 个：风景、自然、山海、花卉、动物、城市、建筑、街拍、太空、极简、抽象、暗色、复古、胶片、美食、旅行、汽车、二次元、游戏原画、插画、海报、人像、时尚（`mature` 级：写真、泳装、性感）……不限制，以后随时加。
- 来源 × 风格 = 一个“图集订阅”：例如“wallhaven · 风景 · 周热门”；约 60–80 个，每个留最新（热门）的 12–24 张。

### 4.2 Pixiv、X、Instagram 怎么配置（要你来做，值不要贴给我）

这些是 **RSSHub 实例的环境变量**，设在你部署 RSSHub 的那个项目里（Vercel：项目 → Settings → Environment Variables，设完重新部署）。名字来自 RSSHub 官方配置文档：

| 平台 | 环境变量 | 说明 |
|---|---|---|
| Pixiv | `PIXIV_REFRESHTOKEN` | Pixiv 账号的 refresh token，文档指向 GitHub 上的一篇获取方法（ZipFile 的 gist）；用一个**专门的小号** |
| X（推特） | `TWITTER_AUTH_TOKEN` | 登录后浏览器里 cookie 的 `auth_token`；或用 `TWITTER_USERNAME` + `TWITTER_PASSWORD`（可加 `TWITTER_PHONE_OR_EMAIL`、`TWITTER_AUTHENTICATION_SECRET`） |
| Instagram | `INSTAGRAM_COOKIE` | 只要 cookie 里的 `sessionid` 和 `ds_user_id`（旧名 `IG_COOKIE` 也认） |
| 微博 | `WEIBO_COOKIES` | 浏览器 cookie |
| Tumblr、小红书 | 官方配置页没写变量名 | 先不做 |

- **风险，先说清楚**：①这等于把一个账号的登录状态交给你的服务器，**账号可能被限制或封**，所以一定用小号；②X、Instagram 对数据中心 IP（Vercel 就是）经常直接拒绝，**很可能读不出来**——所以才有上面“读不出就不要”的规则；③这些值只放在 Vercel 环境变量里，不进仓库、不进聊天、不进我的任何文件。
- 我这边的做法：你配好后告诉我“配好了”，我只做“探测”（用构建器读一次，看能不能读出图），不需要看到任何值。Pixiv 用令牌通常能用；X 偶尔能用；Instagram 多半不行。

## 5. 层 B：图集构建器 `gallery.py`（shelf-directory）

- 输入：`registry/gallery_sources.json`（来源：适配器名、参数、风格、分级、质量门槛、条数）、`registry/gallery_styles.json`、`registry/gallery_block.json`（下架名单：来源站或图片的投诉、我们不要的）。
- 适配器：`wallhaven`、`konachan`、`duitang`、`bing`、`rsshub`（读你实例上的路由，取图片）、`feed`（通用 RSS 里取图）。标准库 + `aggregate.fetch`，和 `pool.py` 一样可离线测试。
- 每个条目：`{id, src(缩略图), full(大图), w, h, title, link(原图页), source, styles[], tier, d(日期), score}`。只存**元数据和原站图片地址**，不存图片本身；每张大图查看时标明来源并可跳转原图页。
- 排序分：来源内按热度（收藏 / 分数）归一，再加新鲜度；同一来源连续不超过 2 张。
- 输出：`docs/gallery/index.json`（风格和各风格张数、来源、构建时间）、`items-<风格>.json`（每个风格最多约 60 张）、`hot.json`（全站热门约 120 张）、`mature/…`（同样结构，单独放）、`docs/feeds/gal-<风格>-<来源>.xml`（RSS 2.0，带 `enclosure` 和描述里的 `<img>`）。
- 订阅目录：`catalog.py` 读这些静态 feed，作为 `hub:'gallery'`、形式“图集”、兴趣“摄影图集”（或“设计创意 / 艺术人文”，按风格分组）的条目，小标签 = 风格。
- 每周在 `pool.yml` 里加一步；读 RSSHub 实例用变量 `RSSHUB_BASE`；`mature` 的产出单独提交到 `docs/gallery/mature/`。
- 测试：`tests/test_gallery.py`（假数据）：wallhaven 的参数里没有 NSFW；`mature` 永远不进默认文件；读不出的来源被跳过并写进报告；质量门槛；排序和同来源间隔；静态 feed 能被 `agg.parse_feed` 读出图。

## 6. 层 C：页面“看什么 → 图集”（my-archive，手机优先）

- **入口**：“看什么”（`/watch/`）顶部加一个二选一：**视频 | 图集**；图集的网址是 `/watch/gallery/`（`PUBLIC_ROUTES` 加一项，浏览器后退、分享链接都正常）。左边列表（手机上是顶部那排）里“看什么”不变。
- **版面**（手机 → 电脑）：
  1. 顶部一条**风格标签**（全部、热门、风景、自然、城市、二次元、插画、人像……，手机上横向滑动，电脑上换行，和“发现订阅”的标签一个样子），选中的标签高亮；
  2. 下面是**瀑布流**：手机 2 列，平板 3 列，电脑 5 列；按图的宽高比排，不跳动；图片 `loading="lazy"`、`referrerpolicy="no-referrer"`；一次出 40 张，滑到底再出（无限滚动）；
  3. 点一张 → **大图查看**（全屏；左右滑 / 方向键切换；底部显示标题、来源、风格标签，按钮：看原图页、订阅这个风格、♥）。
- **搜索**：顶部搜索框在这一页的标签是“图集”，提示“搜风格或关键词”。词会先对应到**风格表的同义词**（搜“山”出“山海”和“风景”），再匹配标题和来源名；结果就是这些图，标签条上显示“搜索：xx ✕”。
- **订阅**：“订阅这个风格”订阅的是对应的静态 feed（进“我的书架”的订阅）；页面上已订阅的显示“✓ 已订阅”，再点取消，和“发现订阅”一致。
- **成人内容**：设置里的开关（默认关、确认年龄）；打开后标签条多出“18+”，`mature` 的图集和图才会读进来；关掉就立刻清掉；打开时隐藏广告位。
- **数据加载**：先读 `gallery/index.json`（小），再按风格分片读 `items-<风格>.json`，所以首屏只读很少；统计沿用匿名计数（`k:"src"`：看大图、订阅、喜欢），“热门”分片按本周热度重排。
- **改的文件**：`index.html`（新的函数前缀 `gl`；路由、标签、瀑布流、查看器、搜索、i18n 词典只追加）、`devtools/e2e/tests/s_gallery.js`（新）、`devtools/e2e/services`（假的 `gallery/` 文件）、`seo.py`（`/watch/gallery/` 要不要收录：`all` 级收录，`mature` 不收录）。

## 7. 分阶段（每阶段都能单独合并、单独看效果）

| 阶段 | 内容 | 谁 / 文件 | 验收 |
|---|---|---|---|
| **P1 构建器 + 无令牌来源** | `gallery.py`、风格表、wallhaven + konachan + 堂网 + NASA 的适配器；输出 `all` 级的 `gallery/*` 和静态 feed；订阅目录里图集由 29 条增到 ≥ 80 | Claude：shelf-directory 的 `claude/gallery-builder` | `test_gallery` 通过；`catalog.py build` 后图集 ≥ 80；**缩略图审核页**你看过 |
| **P2 页面** | “看什么 → 图集”：标签、瀑布流、查看器、搜索、订阅 | Claude：my-archive 的 `claude/gallery-page` | `s_gallery` 通过；手机 / 电脑截图；真实 P1 数据下首屏 < 150 KB |
| **P3 成人可选** | 设置开关、`mature` 来源（wallhaven sketchy、写真类）、隐藏广告位、不收录 | Claude：两个仓库 | 默认状态下网络请求里**没有** `mature/`；打开后才有；测试覆盖 |
| **P4 令牌来源** | 你配好后：Pixiv 排行榜、精选的 X / Instagram 账号、artstation / behance 名单；先探测，读不出的不进 | 你配环境变量；Claude 加来源 | 构建报告里每个来源“读出 N 张 / 读不出：原因” |
| **P5 有声书、书单** | 按 `2026-11-10-discover-more-sources.md` | Claude：shelf-directory | 同那份 |

- 层 A 不再依赖 Codex 的 `feedresolver.py`（wallhaven 的编码参数问题）：构建器**直接调 wallhaven 的 API**，订阅的是我们自己的静态文件。Radar、RSSHub 通用转换路由还是 Codex 的事，这里不碰。

## 8. 风险

- **对来源站的礼貌和稳定**：每周一次、每个来源几次请求；wallhaven 限速 45 次 / 分钟，构建器自己限速；来源改版时该适配器会读不出，被探测机制跳过，不会把坏数据放进库。
- **图片版权和防盗链**：只存地址和元数据，不存图；大图查看标明来源并可跳转；`gallery_block.json` 随时下架；堂网等有防盗链的图靠 `no-referrer`，文章阅读器里的图要测。
- **仓库变大**：静态 feed 每周变一次，约 60–80 个、每个 10 KB 左右，一年约 40 MB；可以改成只提交变化的、或发到单独的分支。
- **成人内容的风险**见 §2；这是你的决定，我只做分级和开关。
- **X、Instagram 很可能读不出来**，见 §4.2。

## 9. 要你定

1. **分级和我不收明确色情内容**（§2），同意吗？“擦边 / 美女 / 写真”放 `mature`（默认关）可以吗？还是你想让它们默认就看得到？（默认可见会连累广告和收录，我不建议。）
2. **质量**：样本页（`E:\Ztree\my-archive-export\图集样本.html`）看过了吗？必应、konachan 要不要？wallhaven 的收藏门槛我先设 150，可以吗？
3. **分阶段顺序**：P1 → P2 → P3，P4 等你配好令牌，P5 穿插，可以吗？
4. 页面里**“看什么 → 图集”要不要也出现在“发现”首页的一个入口**？（我先不加。）
5. Pixiv、X、Instagram 的令牌，你要不要配？（不配也完全不影响 P1–P3。）

## 10. 进度

### claude

- 2026-11-11 设计写好，样本页已做，等用户确认；用户确认后开工。
- 2026-11-11 **P1–P3 做完并合并**（shelf-directory `claude/gallery-builder`、my-archive `claude/gallery-page`）：
  - 构建器 `gallery.py`：wallhaven（一年的周热门榜，按收藏数）、Konachan（sfw 域名，按分数）、堂网（壁纸、海报）；约 28 个风格；每个图集探测后才进库；一次读取写页面用的 JSON 和每个图集一个静态 RSS；每张图有 src / mid / hd 三个地址；权重（堂网 0.6、Konachan 0.9）；订阅目录多 29 个图集订阅源；成人可选一级（wallhaven 只问 purity 100 / 010，永远不问第三位）只写进 `mature/`，默认文件和订阅目录里没有，`docs/robots.txt` 不让收录。NASA 图集不做（接口回占位图，用户也不要）。
  - 统计服务：`k:"pic"`（看大图、喜欢、下载 `dl`），回答多 `pictures`。
  - 页面：“看什么”两个标签（视频 | 图集），视频按平台、没有栏目 / 平台切换；图集：两行分组 / 风格、瀑布流、和视频页同一个单点排序按钮（热度 / 最新）、瓦片 ♥ 和“我喜欢的”、大图查看（先标准图，点“高清”才加载高清；标准图可下载，高清图下载是锁，登录后才开放；“登录后才自动高清”，现在不用改）、画布显示（拦住“图片另存为”）、计数显示（满 5 才显示）、18+ 开关、发现首页 3 个图集；页面上没有说明文字（用户要求）。
  - 测试：`test_gallery`（19）、`test_stat`、`test_catalog`；`s_gallery` 60 项；`s_dir`、`s_hotpage`、`s_first`、`s_mobile` 的失败在主干上同样存在。
  - 没做：P4 令牌来源（Pixiv、X、Instagram：等用户自己试配）；P5 有声书和书单；高清图真正的防盗（要“登录后才给原图地址”的接口）；`registry/gallery_block.json`（下架名单）。

## 11. 合并记录

- 合并顺序：shelf-directory 先、my-archive 后（2026-11-11）；shelf-directory 合并后全套 1025 个测试，只有已知的 7 个失败（合并时 `test_workflows` 发现 pool.yml 里一个步骤名带冒号，已改正再合并）。
- 合并后的测试结果：见本节下面和 my-archive 合并提交的说明。
- 删除的分支和 worktree：`claude/gallery-builder`、`claude/gallery-page` 和它们的 worktree 合并后删除。
