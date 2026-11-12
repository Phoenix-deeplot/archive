# 图集的三个问题：美女分类、视频 | 图集切换整页刷新、高清图加载（2026-11-12）

状态：已合并到 master（2026-11-12，见第 6 节；没有推送、没有部署）。已确认（用户 2026-11-12 回“可以”：按推荐，即“美女”风格 + 切换页内化 + 高清 A + C，不做 B；并要求“推荐图片增加到 600”，我理解为每个风格至少 600 张；“多加摄影、游戏、绘画风格、概念设计”另立规划 `2026-11-12-more-styles.md`，不在这份里）

## 1. 任务清单（用户）

- [x] 1. 图集里我让加的“美女”分类找不到。
- [x] 2. 点“视频 | 图集”切换时整页刷新、抖动强烈，会先跳到“发现”再回到图集。正确的应该是工具条不动，只有下面的内容刷新切换。
- [x] 3. 点“高清”显示不出高清图：是加载不出来，还是没有缓存？
- [x] 4. （11-12 加）每个风格的图加到 600 张（上一轮是 445 张以上）。
- [x] 5. （11-12 加，另立规划）多增加摄影、游戏、绘画风格（印象派等）、概念设计的图像，或者订阅推荐。

## 2. 查到的事实（2026-11-12 实测，不是猜的）

1. **“美女”分类不存在，不是没显示出来**。
   - 图集现在“人物”组只有 人像、时尚、Cosplay 三个默认可见的风格。“美女”只是 18+ 里“写真”（泳装、比基尼）的一个同义词，而 18+ 默认关着，所以界面上没有这个分类，搜“美女”也搜不到。
   - 11-10 你说“美女的几类都要找”，我当时的规划（`2026-11-10-discover-more-sources.md`）写的是“美女走 sfw 来源，不收擦边”，但做的时候只有写真放进了 18+，没有做一个默认可见的“美女”风格。这是我漏的。
   - 数据够：wallhaven 的 sfw（purity=100）“人物”类里搜 `women` 有 10.7 万张，按收藏数排到第 440 张还有约 245 个收藏，远高于我们 15 的底线。
2. **切换是整页重新加载，不是页内切换**。
   - “视频 | 图集”是两个普通链接（`<a href="/watch/gallery/">`）。页面里只有左栏 `#cats` 的点击处理会拦下这类链接、用 `publicGo()` 页内切换；`#watchSeg` 这一行没有处理，浏览器就当普通链接整页跳转。
   - 我在线上（books.zhitree.cn/watch/）实测：先在页面里放一个标记，点“图集”，之后标记没了、`navigation.type` 是 `navigate`，确实整页重新加载。重新加载时页面先按记住的状态画出“发现”，路由生效后才变成图集——这就是你看到的“先跳到发现再回来”。
   - 这是图集加进来时就有的问题（`glSegHTML` 的链接从一开始就在 `#cats` 之外）。我上一轮的 `s_watchrow` 只量了切换后标题和这一行的位置，没有检查页面有没有重新加载，所以没发现。
   - 页面里 `#cats` 之外的公共空间链接只有这两个，没有别的同类问题。
3. **高清图：既有“加载不出来”，也有“很慢”，缓存帮不上忙**。实测（这台电脑走代理；没有代理的网络等于大陆的手机）：

   | 来源 | 高清地址 | 走代理 | 不走代理 |
   |---|---|---|---|
   | wallhaven（25 个风格） | `w.wallhaven.cc/full/…` | 0.9 MB 用 4.5 秒，2.6 MB 用 16 秒，2.25 MB 的 PNG 45 秒还没下完，8.4 MB 的 PNG 更久 | 连不上（21 秒超时） |
   | Konachan | `konachan.net/jpeg/…` | 620 KB 用 29 秒 | **403 拒绝** |
   | 堂网 | 原图 | 0.3 秒 | 0.2 秒 |

   - 页面这一侧：`glHdShow()` 直接 `new Image().src = x.hd`，没有进度提示、没有超时、没有重试、没有走中转；慢的时候一直转“加载中”，连不上只弹一下提示。
   - 上一轮做的图片中转只转缩略图，**故意不转原图**（上限 1.5 MB，原图 1–8 MB；Vercel 函数的响应体上限约 4.5 MB），所以高清图没有中转，也没有缓存：浏览器看过一次会留着，页面自己不预载也不记；中转那条路径才有一年的边缘缓存。
   - 还有一件更根本的事：wallhaven 的“标准图”只是 432×243、约 20 KB 的缩略图（wallhaven 只有缩略图和原图两种），放大到大图查看里是糊的。也就是说，对 25 个风格来说，**唯一清楚的图正是连不上或很慢的那张**。

## 3. 要用户确认的取舍

1. **“美女”做成什么**（推荐）：新增一个默认可见的风格“美女”（人物组里排第一），只走 sfw：wallhaven `purity=100`、人物类，搜索词 `women`、`beautiful woman`、`girl`、`model`，合并去重，目标 ≥ 600 张。同义词：美女、美人、女生、女孩、beauty、woman、girl。把“美女”从 18+ 的“写真”同义词里拿掉（写真、泳装、比基尼留在 18+，仍然默认关）。订阅目录里多一个“美女”图集订阅。
   - 不做：把 18+ 的擦边图放进默认可见的“美女”（原因同 11-11 规划：AdSense 政策和国内法律风险）。
2. **高清图怎么办**（请选，推荐 A + C）：
   - **A（一定做）页面这一侧**：点“高清”后按钮显示“加载中”并有真实的等待提示；60 秒读不到就停下，写明“高清图在你的网络下读不到”，给“重试”和“去原站看”（图的来源页）；读到的高清图记在内存里，同一张再点不重新下载；Konachan 的 403 也走同一个提示。
   - **B（可选）高清经中转**：中转多放行 `w.wallhaven.cc/full/…` 和 Konachan 的 `/jpeg/…`，**只有 ≤ 4 MB 的**（超过的页面还是直连）。大陆手机能看到大部分 JPEG 的高清，不能看大的 PNG。代价：用你的 Vercel 流量（Hobby 档每月 100 GB，一张 3 MB 的高清图每被看一次就是 3 MB，边缘缓存之后仍计流量），而且高清图不再只是“点了才加载”，是实打实地经你的服务。
   - **C（推荐）让“标准图”真的清楚**：中转新增 `&w=1280`：服务在香港读到原图、缩成 1280 像素宽的 JPEG（约 150–250 KB），缓存一年，页面的大图查看里用它做“标准图”。这样大陆的手机不点“高清”也能看到清楚的图；原图本身仍不经中转（缩小后的图不是原图，下载按钮仍按原来的规则）。代价：`requirements.txt` 加 Pillow（Vercel 上能装，本机已有 12.3）；每张图第一次要读一次原图并缩放（函数有 10 秒限制，读不到或太大时退回缩略图）；不用重建图集数据，页面从 `hd` 地址推出缩放地址。
   - 都不做 B、C，只做 A：高清图在大陆无代理的网络下仍然看不到，页面会说清楚。
3. **切换（不用选，是缺陷）**：给 `#watchSeg` 里的两个链接加页内切换（`publicGo`），按住 Ctrl / Shift / 中键仍能在新标签页打开；切换时标题、那一行不动，只换下面的内容。

## 4. 规划（Claude）

### 每个风格 600 张（第 4 项）

- `gallery.py`：`TARGET` 400 → 600，`DEPTH` 440 → 640（wallhaven 历史收藏榜多读约 8 页），`PER_STYLE` 500 → 700（文件里留的数；带窗口标记的图仍然全留，页面读一个文件最多 1000 张，够用）。收藏数底线 15 不变。
- 先量过每个 wallhaven 搜索词的供给（第 601 张时的收藏数和页数，见进度），不够的风格加搜索词；真实构建后列出不足 600 的风格，**不硬凑**（不够就写明张数和原因）。
- 代价：构建时间约 20 分钟 → 约 30 分钟（每个请求仍间隔 1.6 秒）；`docs/gallery` 约 5.6 MB → 约 8 MB。Konachan 仍只取每个风格 100 张（样图单张 400–800 KB）。

### 分工

| 任务 | 负责 | 分支 / worktree | 会改的文件 | 不许碰 |
|---|---|---|---|---|
| 页面：切换页内化、高清的等待 / 超时 / 重试 / 记忆、（C）标准图用缩放地址、测试 | claude | `claude/gallery-fixes` · `E:\Ztree\wt\claude-gallery-fixes`（my-archive） | `index.html`（`#watchSeg` 的点击、`glHdShow`、`glOpen` 取标准图的几行、词典里新加的几个词只追加）、`devtools/e2e/tests/s_watchrow.js`、`devtools/e2e/tests/s_gallery.js`、`devtools/e2e/services/sync_dev.py`（假中转认 `w=`） | 翻译词典里和图集无关的行、`manifest.js`、`manifest.json` |
| 服务：美女风格、（B/C）中转 | claude | `claude/gallery-fixes` · `E:\Ztree\wt\claude-gallery-fixes-sd`（shelf-directory） | `registry/gallery_styles.json`、`registry/gallery_sources.json`、`registry/catalog_taxonomy.json`（小标签 `g-beauty`）、`imgapi.py`、`requirements.txt`（C）、`tests/test_gallery.py`、`tests/test_img.py`、`docs/gallery/**` 和 `docs/feeds/**`（真实构建一次）、README B4g | `hotapi.py`、RSSHub 相关文件（Codex 的） |
| （无） | codex | — | — | — |

### 接口约定

- `GET {img_api}?u=<编码后的 https 地址>&w=<宽度>`（只有 C 才有 `w`）：`w` 只接受 480–1600 的整数；有 `w` 时 `u` 可以是 `w.wallhaven.cc/full/…`（wallhaven 原图）或 Konachan 的 `/jpeg/…`，服务读到原图后缩放，**只返回缩放后的 JPEG（≤ 1.5 MB），永远不返回原图字节**；没有 `w` 时和现在一样只认缩略图路径。其余（`Cache-Control` 一年、主机名单外 400、太大 413、上游失败 502）不变。
- （B 才有）没有 `w` 时多放行高清路径，响应上限 4 MB。
- 数据文件格式不变（`mid` 仍是缩略图，页面从 `hd` 推缩放地址，没有 `img_api` 或中转出错时退回 `mid`）。新风格 `beauty` 是和别的风格一样的 `items-beauty.json`，`index.json` 多一项。

### 验收

- 切换（页面）：`s_watchrow` 新增：点“图集 / 视频”后页面没有重新加载（放标记，点后标记还在，`performance.timeOrigin` 不变）；切换过程中任何一帧都没有 `body.dir-discover`（用 MutationObserver 记录）；标题和那一行的 top / left 在切换前后和过程中不变；浏览器后退 / 前进在两个标签间正常；Ctrl+点击不拦截。
- 高清（页面）：假的慢图片服务下，点“高清”出现等待提示；超过时限出现失败说明、“重试”和“去原站看”，重试能成功；成功过的同一张再点不再请求；Konachan 403 同样提示。
- 美女：默认状态下“人物”组里有“美女”，张数 ≥ 600；搜“美女”默认就能找到它，不需要打开 18+；18+ 的“写真”还在、默认文件里仍没有任何 `mature` 的图（现有测试）。
- C：`test_img` 用 Pillow 当场生成图片测缩放（尺寸、格式、大小上限、`w` 越界、主机 / 路径名单、原图不外泄）；e2e 的假中转认 `w=`，手机宽度下大图用缩放地址、出错退回缩略图。
- 回归：`s_gallery` 60、`s_watchrow` 27、`s_sidefold` 25、`s_public_bar`、`s_search_scope`、`s_lang`、`s_catalog`；`s_dir`、`s_hotpage`、`s_mobile`、`s_first` 的失败和主干一样；shelf-directory 全套只剩已知的 7 个失败；改 `index.html` 后跑 `syntax_check.py` 和 `dup_funcs.py`。
- 真实构建一次（这台电脑走代理，约 30 分钟）：每个风格（包括“美女”）≥ 600 张，不够的列出来；成人可选一级同样。
- 预览地址和点哪里，开发完给用户。

### 端口

- claude：8800–8899、9440–9449；codex：8900–8999、9450–9459。

### 风险和要避开的冲突点

- 能验证和不能验证的要说清：C 只能用假服务和单元测试证明；Pillow 在 Vercel 上能不能装、10 秒内够不够，要**部署后**才知道，退路是退回缩略图（页面不坏）。本机预览也看不到真实的中转效果。
- 流量：C 的缩放图约 200 KB 缓存一年，比 B 省得多；B 要你自己判断流量。
- `index.html` 只改 `#watchSeg` 的点击、`glHdShow`、`glOpen` 里取标准图的几行，不碰别的函数；词典只追加几个新词，Codex 的分支（`codex/feed-media-presentation`）如果同时往词典加词会冲突，合并时由后合并的一方处理。
- 每天的 Gallery 构建会自动带上新风格；这次先在本机真实构建一次，让预览和提交里就有数据。

## 5. 进度

### claude

- 2026-11-12 事实查清（线上实测整页刷新、高清图实测速度、wallhaven 的美女数据量），规划写好，等用户确认第 3 节的取舍。
- 2026-11-12 用户确认（“可以，推荐图片增加到600”）后做完，两个仓库的分支 `claude/gallery-fixes`：
  1. **美女**：新风格 `beauty`（wallhaven 安全级人像，人物组第一个），759 张；
  2. **视频 | 图集切换不刷新**：`#watchSeg` 的点击改走 `publicGo`（不再是链接跳转），页头不动、只换下面的内容；
  3. **高清图**：图片中转 `GET /api/img?u=&w=480..1600`（Pillow 缩成 JPEG ≤ 1.5 MB）当“标准图”，页面 `glSized/glStd`、`glHdShow` 数秒、90 秒后“重试 / 去原站看”、只留最近两张；原图不带宽度时仍拒绝；
  4. **每个风格 600 张**：`TARGET=600`、`DEPTH=640`、`PER_STYLE=700`；真实构建 27 个风格都在 649 张以上，18+ 一级 735 以上，`docs/gallery` 约 8 MB。
  - 测试：`s_galfix.js`（新）、`s_gallery.js` 60、`s_watchrow.js`；shelf-directory：`test_gallery`、`test_img`。
  - 没验证：Pillow 在 Vercel 上能不能装、10 秒够不够（不够时页面退回缩略图，不会空）。

### codex

## 6. 合并记录

- 合并顺序（2026-11-12，用户说“合并”）：三条线叠在一起，先把 master 并进 `claude/gallery-fixes`，再依次把它并进 `claude/more-styles`、`claude/mobile-tabs`（都没有冲突，master 只多了规划文件和 Codex 的 `submission.py` 修复），然后在 master 上 `--no-ff` 依次合并。
  - shelf-directory：`3b67962`（claude/gallery-fixes）→ `f7b06e0`（claude/more-styles）。
  - my-archive：`a942628`（claude/gallery-fixes）→ `1f002ce`（claude/more-styles）→ `26a484d`（claude/mobile-tabs）。
- 合并后的测试结果：合并后的 master 和 `claude/mobile-tabs` 的文件完全一样（`git diff` 为空），所以在这条分支上跑的就是合并后的结果。
  - my-archive 浏览器测试全部 54 个（40 分钟）：我的测试全过（`s_galfix` 32、`s_gallery` 60、`s_watchrow` 29、`s_older` 16、`s_phonebar` 35、`s_public_bar` 28、`s_sidefold` 25、`s_audiobook` 32、`s_search_scope` 20、`s_lang` 13 等）；不通过的 15 个（`s_mobile`、`s_first`、`s_dir`、`s_fresh`、`s_hotpage`、`s_rich`、`s_player` 一项、`s_listen` 一项、`s_books`、`s_bookcache`、`s_bookcards`、`s_bookpage`、`s_dirkeep` 一项、`s_music_list`、`s_music_lyrics`）在合并前的 master 上用同样的顺序重跑，**同样不通过**，不是这次合并带来的；只有 `s_fresh` 不同：原来 4 项不过，现在在第一项就停了，因为它读的“四个时间标签”已经是一个按钮（要改成读按钮，还没改）。
  - shelf-directory 全部 45 个测试模块：不通过的 `test_api_router` 1、`test_bookapi` 5、`test_booklists`、`test_books`、`test_submission` 2 个错误在合并前的 master 上一样（Codex 负责的部分）；我的 `test_gallery` 37、`test_img` 19、`test_feedapi` 43，Codex 的 `test_public_sources` 8，以及 `test_workflows`、`test_catalog`、`test_pool` 在合并后的 master 上重跑全过。
- 删除的分支和 worktree：shelf-directory 的 `claude/gallery-fixes`、`claude/more-styles` 和 `E:\Ztree\wt\claude-gallery-fixes-sd`、`...-more-styles-sd` 已删；my-archive 的 `claude/gallery-fixes`、`claude/more-styles`、`claude/mobile-tabs` 和 `E:\Ztree\wt\claude-gallery-fixes`、`...-more-styles`、`...-mobile-tabs` 也已删。**没有推送、没有部署。**
