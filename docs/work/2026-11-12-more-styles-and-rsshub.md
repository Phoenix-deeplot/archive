# 更多风格（摄影、游戏、绘画风格、概念设计）、订阅的往期、RSSHub 图片订阅、图片中转与原图（2026-11-12）

状态：已合并到 master（2026-11-12，见 `2026-11-12-gallery-fixes.md` 第 6 节；没有推送、没有部署）。已确认（用户 2026-11-12 回“按推荐”：18 个新风格 + 4 个新分组、20 个订阅推荐、往期第一步 A、RSSHub 名单去掉 7 个站、图片代理和知乎登录先不做、芝加哥的图片经中转）
分支说明：`claude/gallery-fixes` 还没合并，所以 `claude/more-styles` 两个仓库都是从 `claude/gallery-fixes` 开出来的（不是从 master）；合并时先合 gallery-fixes，再合 more-styles。

## 1. 任务清单（用户）

- [x] 1. 多增加一些摄影、游戏、绘画风格（印象派等）、概念设计的图像，或者订阅推荐。
- [x] 2. RSSHub 上有很多图片订阅（Folo 的“图片”分类），检查是否可用。
- [x] 3. 很多订阅只能更新最新一期，为什么不能更新特定时间段？能不能订阅历史往期？有些图片、小说、播客都是连载。
- [x] 4. 是否可以实现 https://songlin.me/2026/08/08/rsshub/ 那篇文章的做法；用户转述“他说可以抓一些需要登录、防爬取的网站，比如知乎”。（已回答，**没做**：那篇文章只是图片防盗链代理，没有说登录抓取；知乎要在 RSSHub 实例上设 cookie，由用户来设，先不做。）
- [x] 5. RSS 里的图都是被压缩的吗？那我们是否走 API 扫描来获取原图？（已回答：看来源；有 API 的图集已经取原图；普通订阅的“原图升级规则”先不做。）

## 2. 查到的事实（2026-11-12 实测，不是猜的）

### 2.1 订阅推荐（摄影、游戏、绘画、概念设计）

- 目录里这几类现在很空：`registry/curated.json` 共 202 条，摄影 8 条、艺术约 9 条、**游戏只有 1 条（云风的博客）**、设计 9 条、概念设定只有 DeviantArt 一条。
- 我试读了 40 个候选订阅源（走代理）：23 个能读且有最新内容：
  - 摄影：PetaPixel、Fstoppers、The Phoblographer、Magnum Photos（更新慢）、Photo-Rumors（器材新闻）。
  - 游戏：Rock Paper Shotgun、Polygon、Kotaku、GameSpot、Eurogamer、IGN、Game Developer，中文的 **机核 GCORES、游研社、触乐**。
  - 艺术：Artnet News、Muddy Colors（概念画家的博客，慢）。
  - 概念 / 设计：Core77、Yanko Design、Creative Bloq。
  - 读不了的：PC Gamer（XML 坏了）、80 Level（证书错）、indienova（404）、ArtStation Magazine（403）、Concept Art World（404）、Smarthistory / Art UK（403）、CGSociety（超时）、Lensculture / 蜂鸟（404）。
- 订阅源是**服务器端**读的，读者的网络连不连得上它们的网站不影响订阅。

### 2.2 新风格的图：wallhaven 够不够（安全级，收藏数 ≥ 15，第 601 张还够）

| 组 | 够 600 张的搜索词（总数 / 第 601 张的收藏数） | 不够的 |
|---|---|---|
| 摄影 | photography 2.5 万 / 128，night 1.8 万 / 152，black and white 1.4 万 / 72，macro 6351 / 24，street photography 4666 / 68，aerial view 3725 / 55，long exposure 2693 / 32，bokeh 4187 / 62 | film photography 95、wildlife photography 92 |
| 游戏 | video games 7.4 万 / 175，game characters 2.5 万 / 123，Genshin Impact 5257 / 156，League of Legends 6198 / 88，pixel art 1783 / 43，Cyberpunk 2077 3466 / 26，The Witcher 3 2029 / 23，Zelda 1035 / 20 | Minecraft（第 601 张只有 7 个收藏）、Elden Ring（总共 622、第 601 张 2 个） |
| 绘画风格 | classic art 1527 / 28，surrealism 1280 / 21 | **impressionism 只有 65**、oil painting 483、watercolor 250、ukiyo-e 96、Van Gogh 82、Monet 35、ink painting 29、renaissance 21 |
| 概念设计 | character design 1.7 万 / 157，vehicle design 8261 / 61，creature 5751 / 240 页 / 59，concept art 3740 / 77，robot design 3210 / 28，mecha 2829 / 28，fantasy concept 1128 / 40，sci-fi concept 795 / 22 | environment concept（639，第 601 张 6 个）、matte painting 37 |

- 结论：摄影、游戏、概念设计都能做到每个风格 600 张以上。**绘画风格里“印象派、水彩、浮世绘、油画”这类具体画派，wallhaven 本身就只有几十到几百张**，凑不到 600。

### 2.3 绘画风格：博物馆的开放图库

- 芝加哥艺术博物馆（api.artic.edu，公有领域，IIIF 图片接口可以直接要 400 / 843 / 1686 像素宽，正好对应 `src / mid / hd`）：印象派 171、后印象派 70、写实 61、巴洛克 16。**大陆直连图片是 403**，要经香港的服务。
- 克利夫兰艺术博物馆（CC0，一次请求 100 张）：“印象派”绘画只有 34 张；图片大陆直连能读。
- 大都会艺术博物馆的接口从这里读回 410，没验证。
- 结论：博物馆的图质量好、版权干净，但每个画派只有几十到一百多张。印象派合起来大约 270 张（wallhaven 65 + 芝加哥 171 + 克利夫兰 34），**不到 600**。

### 2.4 RSSHub“图片”分类，在我们自己的实例上能不能用

（实例 `adminbook.zhitree.cn/rsshub`，逐条请求每个路由的示例地址；成人站、屏蔽名单、要密钥的没有请求。）

- 该分类共 86 条路由：**48 条标了成人（不测、不收）、4 条在我们的屏蔽名单、1 条要密钥**，其余 33 条做了测试。
- **19 条能用**（12 个站，每条 6–20 个条目，全都带图）：voronoiapp（6 条）、nasa（2）、google（2）、getdailyart、wallpaperhub、pinterest、rarehistoricalphotos、kosmofoto、fraenkelgallery、35mmc、natgeo、petapixel。
- **14 条不能用**：9 条 RSSHub 自己读不出来（1x、artstation、bjp、cnu.cc、gocomics、magnumphotos 的示例路由等，多半是站点反爬或改版）、3 条超时（500px、dapenti 等）、2 条我们的函数拒绝（wallhaven 路由）。
- 能用的 19 条里，第一张图**不带来源页地址**都能打开（18 条，kosmofoto 的图 404）；没有代理的网络下能直接打开的 14 条，打不开的是 google.com、pinterest 的图站、rarehistoricalphotos 等。也就是说：**这批图片源现在没有防盗链问题**。
- 现有 `registry/pool_block.json` 的 `rsshub_picture_allow` 名单里有 18 个站，其中 1x、bjp、cnu.cc、gocomics、magnumphotos、500px、dapenti 在我们的实例上读不出来，pinterest 能用但不在名单里。

### 2.5 为什么只有“最新一期”

- RSS / Atom 本身没有“按时间段取”的参数：来源给多少条就是多少条，通常是最新的 10–50 条。RSSHub 的路由也一样，少数路由有自己的参数（`limit`、日期、页码），不是通用的。
- 我们这边又截了两次：订阅服务每个订阅源只回最新 **50** 条（`aggregate.FEED_KEEP`），页面每个订阅源本地只留最新 **60** 条（`FEED_KEEP_LOCAL`，旧的会被删）。所以一部 800 集的播客，订阅后也只有最近 50–60 集。
- 公共目录更新时是用来源当前的条目**整体替换**旧快照（`aggregate.py` 的 `snap['items']=res['items']`），不累积历史。
- 连载的几种情况不一样：**播客**的订阅源通常带全部往期（我们读到 500 条为止，现在被截到 50）；**博客**很多有分页（WordPress 的 `?paged=2`、RFC 5005 的 `next-archive`），可以翻；**连载小说**的订阅源只有最新几章，完整的章节目录要用“精选图书”那条线（Legado 书源，Codex 在做）；**连载图片**（画师、摄影师的账号）通常只能读到最近一批。

### 2.6 RSS 里的图是不是被压缩的

- 不一定，看来源。我下载了上面 12 个能用的图片源各自的第一张图：**宽度从 800 到 3840 像素不等，大多数是大图**（wallpaperhub 3840×2160 / 3.6 MB、natgeo 3072×2048、fraenkelgallery 2975×3000、nasa 2048×1320、35mmc 1886×1162、rarehistoricalphotos 1600×1053），getdailyart 给的是手机版（800×626），pinterest 给的是 `originals` 路径。
- 有 API 的来源我们已经取了原图：图集的 `hd` 是 wallhaven 的原图、Konachan 的 JPEG、堂网的原图（`gallery.py` 里的 `src / mid / hd`）。没有 API 的普通订阅（博客、微博、知乎……），图是订阅源作者放什么就是什么，常见的是缩图（WordPress 的 `-1024x683`、微博的 `mw690`、知乎的 `_b`）。
- 这篇文章（songlin.me）说的只是**图片防盗链的图片代理**：按域名换一个来源页地址、加磁盘缓存。它**没有说**怎么抓需要登录的网站；知乎只是出现在它的“来源页地址对照表”里（知乎的图片域名 zhimg），不是抓知乎内容。

## 3. 要用户确认的取舍

1. **新增哪些风格**（推荐）：先做 18 个，都是 wallhaven、安全级、目标每个 ≥ 600 张，页面的分组多 4 个（“摄影”“游戏”“绘画风格”“概念设计”）：
   - 摄影（6）：街拍、黑白、微距、长曝光、航拍、夜景；
   - 游戏（4）：游戏壁纸、游戏角色、像素风、原神；
   - 绘画风格（3）：古典艺术（古典名画 + 油画）、超现实、**印象派**（wallhaven + 芝加哥 + 克利夫兰，约 270 张，写明不到 600，不硬凑）；
   - 概念设计（5）：概念设定、角色设计、生物设计、机甲、载具设计。
   - 代价：构建时间约 30 分钟 → 约 45 分钟（`gallery.yml` 的超时从 60 分钟放到 120 分钟）；`docs/gallery` 约 8 MB → 约 14 MB；芝加哥的图片要加进图片中转的名单（大陆直连 403），中转的名单只加 IIIF 缩略路径。
   - 其他的（英雄联盟、赛博朋克 2077、巫师 3、塞尔达、飞机 / 机器人设计等）可以以后加，登记表里加一行就行。
2. **订阅推荐**（推荐）：把上面验证过的 20 个订阅源放进 `registry/curated.json`（摄影 4、游戏 10、艺术 2、设计 / 概念 3，外加已有的），自动带上“游戏动漫”“摄影图集”“设计创意”的兴趣和小标签；每周的 Pool 重建目录后出现在“发现订阅”。
3. **订阅的往期**（请选）：
   - **A（推荐，第一步）**：订阅源每个订阅留的条数提到 **200**（服务回 200 条、页面本地留 200 条），并在每个订阅里加“更早的”：按一次再取 50 条更早的，直到来源给完（最多 500 条）。播客一般就是全部往期。
   - **B（第二步，可以以后）**：跟着订阅源自己的分页往前翻（WordPress 的 `?paged=N`、RFC 5005 的 `prev-archive`），最多翻若干页，用于博客和有归档的连载。
   - **C**：公共目录的快照改成累积历史（按链接合并，保留 N 天）。这样“今天 / 本周 / 本月”的标签对目录里的条目更准，代价是快照变大。
   - 不做：连载小说的完整章节（走“精选图书”的章节目录），按任意时间段回溯（来源不支持就取不到）。
4. **RSSHub 图片源**（推荐）：把在我们实例上读不出来的 7 个站（1x、bjp、cnu.cc、gocomics、magnumphotos、500px、dapenti）从 `rsshub_picture_allow` 里去掉（读不出的订阅放在目录里只会让读者点进去失败）；能用的 12 个站里 11 个已经在名单里，pinterest 的示例路由是某个账号的画板、不是通用的，不加；成人分类仍然不收。读不出来的路由想救的话要看 RSSHub 本身（反爬、需要浏览器），不是我们这边能改的。
5. **图片代理 / 防盗链 / 原图**（推荐：暂时只做小的一步）：
   - 现在 19 个能用的图片订阅源**没有一个需要来源页地址**，所以这篇文章的代理对它们**没有用**；有用的场景是微博（sinaimg）、知乎（zhimg）、豆瓣（doubanio）、Pixiv（pximg）、微信（qpic）这类源，等我们真的要订阅这些源时再做。做法和我们的 `/api/img` 同一套：**固定的域名名单 + 每个域名固定的来源页地址 + 只转图片 + 缓存一年**，不是开放代理。
   - 现在做的小的一步：芝加哥艺术博物馆的图片经中转（第 1 项要用）。
   - 登录 / 防爬取的网站（知乎等）：RSSHub 的这类路由要在**实例上设 cookie**（比如 `ZHIHU_COOKIES`），由你来设，值不要贴给我；账号可能被限制，Vercel 的 IP 常被拒，成功率不高，所以我们之前就决定“知乎的回答去原站看”。要试的话我只做“探测”，和之前的 Pixiv / Instagram 一样。不建议现在做。
   - “原图”：有 API 的来源（图集那三个来源，以后的 Pixiv）已经取原图；普通订阅里的缩图可以按域名写“升级规则”（例如去掉 WordPress 的 `-1024x683`、把 `mw690` 换成 `large`），要做的话单独一步，每条规则要实测，不是现在。

## 4. 规划（Claude）

### 分工

| 任务 | 负责 | 分支 / worktree | 会改的文件 | 不许碰 |
|---|---|---|---|---|
| 新风格、芝加哥中转、订阅推荐 | claude | `claude/more-styles` · `E:\Ztree\wt\claude-more-styles-sd`（shelf-directory，从 `claude/gallery-fixes` 合并之后的 master 开） | `registry/gallery_styles.json`、`registry/gallery_sources.json`、`registry/catalog_taxonomy.json`、`registry/curated.json`、`registry/pool_block.json`（只改 `rsshub_picture_allow`）、`gallery.py`（芝加哥的适配器）、`imgapi.py`、`.github/workflows/gallery.yml`（超时）、测试、`docs/gallery/**`、`docs/feeds/**` | `hotapi.py`、RSSHub 相关文件、`api/rsshub.js`（Codex 的） |
| 页面：新分组、往期 | claude | `claude/more-styles` · `E:\Ztree\wt\claude-more-styles`（my-archive） | `index.html`（`GL_GROUPS`、`FEED_KEEP_LOCAL`、订阅里的“更早的”、词典只追加）、`devtools/e2e/tests/` | 翻译词典里和这些无关的行、`manifest.js`、`manifest.json` |
| 订阅服务：往期（A） | claude | 同上 | `feedapi.py`、`aggregate.py`（`FEED_KEEP`）、`tests/test_feedapi.py` | 同上 |

### 接口约定

- 订阅服务 `update`：每个订阅源的回答最多 200 条（原来 50）；多一个可选的请求字段 `before`（一个 ISO 日期或条目的链接），回这个之前的最多 50 条，回答里多 `more: true|false`。不带 `before` 的请求和现在一样（兼容旧页面）。
- `GET {img_api}?u=…`：名单多 `www.artic.edu/iiif/2/<id>/full/<宽>,/0/default.jpg`（宽只认 400 / 843 / 1686）。
- 新风格是一般的 `items-<风格>.json`，`index.json` 里 `group` 多四个值：`photo`、`games`、`paint`、`concept`。

### 验收

- 每个新风格 ≥ 600 张（印象派写明不足），真实构建一次；`index.json`、18+ 一级不变。
- 页面：新的四个分组出现，手机上一排能滑；`s_gallery`、`s_watchrow`、`s_galfix` 不退步；往期：假订阅源有 300 条，订阅后有 200 条，按“更早的”再来 50 条直到 300，页面本地不超过上限、旧的不被删。
- shelf-directory：新测试（`before`、200 条上限、芝加哥名单），现有失败不增加。

### 端口

- claude：8800–8899、9440–9449；codex：8900–8999、9450–9459。

### 风险和要避开的冲突点

- 同一个分支名在两个仓库用（和上一次一样），`index.html` 改的是 `GL_GROUPS` 一行和订阅里的几行；Codex 的分支如果同时往词典加词会冲突，后合并的一方处理。
- 要在 `claude/gallery-fixes` 合并之后再开，不然两个分支都改 `gallery_sources.json`。
- 订阅留 200 条会让本地存储变大，页面有上限且旧的会删；订阅源很多时更新变慢。

## 5. 进度

### claude

- 2026-11-12 事实查清（RSSHub 逐条请求、订阅源试读、wallhaven 供给、博物馆接口、订阅的条数上限），规划写好，等用户确认第 3 节的取舍。
- 2026-11-12 用户回“按推荐”后做完，两个仓库的分支 `claude/more-styles`（从 `claude/gallery-fixes` 开出）：
  1. **18 个新风格、4 个新分组**（摄影 6、游戏 4、绘画风格 3、概念设计 5）+ 芝加哥艺术博物馆来源 `artic`（IIIF，必须带 `AIC-User-Agent` 头，否则 403；大陆直连 403，图片走中转，名单只加 IIIF 缩略路径）；真实构建：45 个风格，44 个在 649 张以上，**印象派 381 张**（博物馆 241 + wallhaven 140，写明不足）；`docs/gallery` 约 12 MB；`gallery.yml` 超时 120 分钟；
  2. **20 个订阅推荐**进 `registry/curated.json`（现在 222 条），分组 en-photo / en-games / zh-games / en-art / en-design；`rsshub_picture_allow` 去掉读不出的 7 个站；
  3. **订阅的往期（第一步 A）**：服务 `limit`（≤ 200）、`before`、`more`、`older`、一次回答 1200 条上限；页面新订阅要 200 条、本地留 200（最多 500）、“管理合集”里“更早的”一次再取 50 条；
  4. 页面 `GL_GROUPS` 多四个分组、`GL_RELAY` 加 `www.artic.edu`、`GL_HD_RELAY`。
  - 测试：`s_older.js`（新，16）、`s_galfix.js` 32、`s_gallery.js` 60、`s_watchrow.js`；shelf-directory：`test_feedapi` 43、`test_gallery` 37、`test_img` 19。
  - 没做（按推荐先不做）：图片代理 / 防盗链、知乎登录、“原图升级规则”、往期的 B / C 两步；Pixiv、Instagram 的令牌要你在 RSSHub 实例上自己设。
  - 没验证：博物馆图片从香港的中转能不能读到（本机网络直连 403）、Pillow 在 Vercel 上。

### codex

## 6. 合并记录

- 合并顺序、测试结果、删除的分支和 worktree：三条线一起合并，记录写在 `2026-11-12-gallery-fixes.md` 的第 6 节（shelf-directory `3b67962` → `f7b06e0`；my-archive `a942628` → `1f002ce` → `26a484d`）。
- 合并后要用户自己做的（我没做）：推送两个仓库；shelf-directory 在 Vercel 上 `vercel --prod`（图片中转、Pillow、订阅往期、博物馆图片都靠它；Pillow 和香港节点能不能读到芝加哥的图还没实测）；页面 `vercel --prod`；GitHub Actions → Gallery 手动跑一次（不然北京时间明天 02:30 才自动跑，在这之前线上的 `docs/gallery` 还是旧的）；Pixiv、Instagram 的令牌在 RSSHub 实例上设（值不要贴给我）。
