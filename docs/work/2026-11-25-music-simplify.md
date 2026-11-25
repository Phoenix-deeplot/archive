# 音乐页减法：推荐页、榜单目录、读不到的榜（2026-11-25）

用户 11-25 看了合并后的音乐页，说：推荐页功能重复、层级多、筛选麻烦、页面复杂（今日为你、你喜欢、逛……），要考虑手机；榜单目录太长、电脑上滑不动，要折叠；每个平台的榜和歌单不要太多、有重叠；酷狗和抖音榜打不开。并说“先改能改的，需要确认的先给方案再改”。

## 1. 任务清单（用户）

- [ ] 1. 推荐页：保留“热门歌手”；其他的能优化就放到后面，不能就去掉；手机优先
- [ ] 2. 榜单：目录折叠显示，和原来一样；每个平台的榜和歌单少一点，不要重叠
- [ ] 3. 酷狗、抖音榜打不开
- [ ] 4. （待定）“发现”要不要、怎么做才不麻烦
- [ ] 5. （待定）用中转解决线上读不到的国内来源

## 2. 现状（查证，2026-11-25，线上 `adminbook.zhitree.cn`）

- **酷狗的榜在线上全部 502**（`error: empty`）；同一个地址在家里电脑读得到 30 首。Deezer 的榜在线上全部读空。出口是 Vercel 香港机房（`vercel.json` 的 `regions: ["hkg1"]`），国内音乐站大概是挡了机房地址。
- **抖音榜能打开**（59 首，有缓存），但歌的声音在线上只找得到 Apple 的 30 秒试听或什么都没有（波点、网易云直连在线上读不到），同样的歌在家里电脑能找到网易云整首。
- 中国地区现在有 31 个榜（酷狗 12、网易云歌单 9、网易云官方榜 5、我们自己的 5），是上限 14 的过滤没拦住（酷狗和网易云歌单读不到时“不在快照里”，按“原样提供”放行了）。
- 推荐页（有目录快照时）从上到下：继续＋我的三方块、首次提问、今日为你（电台卡）、因为你喜欢 / 你搜过、逛（语言、风格、场景筛选，手机上是抽屉）、热门歌手、关注的歌手、精选歌单、风格轮播、为你推荐。
- 榜单页：一排地区，下面一排该地区的榜，一行不换行、只能横滑（电脑上没有横滑的手段）。

## 3. 规划（Claude）

### 3.1 现在就做（用户已说“先改能改的”）

**服务（shelf-directory）**

- 榜单目录的过滤（`music_catalog.filter_charts`）改成：
  - 酷狗（`kg-`）和 Deezer（`dzp-`）的榜不再出现在目录里（它们的歌仍可以进快照的歌曲库，读得到就进，读不到就没有）；
  - **从没读成功过的榜不上架**（快照里没有记录的音乐榜，不再“原样提供”）；
  - 每个地区每个平台的榜最多 3 个（我们自己的跨平台榜、华语热歌、韩流、日系、欧美热歌、抖音榜不占名额）；网易云的当日歌单（`nepl-`）全部最多 4 个，Audius 的歌单（`aup-`）最多 2 个，这些只给“精选歌单”，不进榜单页。
- 测试：`tests/test_music_catalog.py` 补上面几条。

**页面（index.html）**

- 推荐页（有快照时）的顺序改成：继续＋我的三方块 → 精选歌单（一个网格，见 3.2）→ 热门歌手 → 关注的歌手（有才出现）→ 为你推荐；首次提问照旧在最上面。**去掉**“今日为你”“因为你喜欢 / 你搜过”“逛”和风格轮播。
- 榜单页：一排地区；该地区的榜**折叠显示**：先露出一排（手机 4 个、电脑 8 个，当前的一定在里面），后面一个“更多 ▾（n）”，点开全部换行显示，再点“收起 ▴”；不再靠横滑。
- 不加说明文字；手机上先看 375 × 812。

### 3.2 用户的决定（11-25）和还待定的

- **音乐主页和打开歌单（用户 11-25 的最终说法，替换前面做过的“一个网格”）**：没有“发现”标签；歌单尽量**扁平**、由算法**动态**排。
  - 主页三块：① **感兴趣**（替换“继续”）：一排手动滑的小方块，依次是 感兴趣（按口味每天推荐的歌）、我喜欢的、最近播放、我的歌单，然后是语言 / 风格 / 场景（口味、一天里的钟点、日期决定顺序）；② **热门精选**：热门歌单（真实封面）和热门歌手混在一排，**和原来的风格轮播一样自己滑**（2.8 秒一格，手一碰就停），每天顺序不同；③ **为你推荐**：歌曲，占主要界面。
  - **点任何一个歌单或歌手，才进入两栏**：宽屏左边是所有歌单的一列（扁平，当前的在中间并高亮），右边是歌曲；手机顶部是一排可滑的小条（当前的在中间）；点另一个歌单，歌曲就地淡入换掉；返回箭头回主页（回到离开时的位置）。歌手是目录里这位歌手的歌（本机算，立刻出），带“关注”。
  - 点歌单时的加载：旧的先留着、新的淡入，没有数据时显示骨架行；打开两栏后空闲时依次预读前 10 个歌单。
- **抖音榜：先下架**（用户 11-25：“可以”）。服务的榜单目录不再提供它；中转通了以后再恢复。
- **中转（11-25 傍晚用户要“能兼容抖音和酷狗榜接口”，已做，在 shelf-directory 的分支 `claude/music-relay`（`E:\Ztree\wt\claude-music-relay-sd`），没合并、没部署）**：新的 `music_relay.py`（酷狗、抖音榜和波点的接口经国内的 EdgeOne Pages 函数读，网易云一首歌能不能放用 `nf=1` 问第一个跳转，波点声音的大小也经它看；它不回答就回到直连，连续失败 3 次歇 60 秒）；函数是 `claude/domestic-relay` 里的 `relay/edgeone/`（只取这个文件夹和它的测试，没有合并那个分支，那里的 `aggregate.py` 读文章兜底不要），加了转发 Referer、`nf=1`、`x-relay-length`；设了中转，榜单目录把酷狗的榜（每个地区 ≤ 3）和抖音榜放回来。本机用真函数试过：服务经它读到酷狗榜 150 首、抖音榜 59 首，网易云 14 首歌的“能不能放”和直连完全一样；探测脚本 6 项全 OK。测试：`tests/test_music_relay.py` 9 项、`relay-function.test.mjs` 13 项，shelf-directory 全部测试仍是已知的 28 项。部署和配置见该分支的 `relay/README.md`。**线上通不通，要用户部署函数后跑探测。**
  - **11-25 晚：已合并**（用户说“合并”，shelf-directory 快进到 92d93bf6，分支和 worktree 已删，没推送、没部署）。用户的中转函数（EdgeOne Pages 中国站）已部署，用 EdgeOne 环境变量里的密钥跑完整探测 6 项全 OK（酷狗榜 30 首、网易云榜 200 首、当日歌单 12 个、波点、抖音榜 59 首、网易云 8 首里 5 首能放；耗时 1–4 秒，是经本机代理测的）。排错记录：一开始一直 403，是上传的新函数还没生效；新版函数拒绝时会说 `key_configured`（只是布尔值）；环境变量 `RELAY_KEY` 比文件里的 `KEY_FALLBACK` 优先；不走代理直连预设域名会被平台 401（要 `eo_token`）。shelf-directory 全部测试仍是已知的 28 项，`test_music_relay` 9 项、函数 14 项全过。
  - **还要用户做的**：① 部署 shelf-directory（线上现在跑的是合并中转之前的代码，所以没有酷狗和抖音榜）；② Vercel 设 `RELAY_URL`、`RELAY_KEY`（和 EdgeOne 里的一样）；③ 在 GitHub Actions 手动跑一次 “Music snapshot”；④ 贴在聊天里的那把旧密钥要换：把 EdgeOne 的 `RELAY_KEY` 改成 `E:\Ztree\relay-upload\relay.key` 里的新值（重新部署），Vercel 也设成它，换完重新探测，然后删掉 `E:\Ztree\relay-upload`。

### 3.3 分工

| 任务 | 负责 | 分支 / worktree | 会改的文件 | 不许碰 |
|---|---|---|---|---|
| 页面（推荐页顺序、榜单折叠） | claude | `claude/music-simplify` · `E:\Ztree\wt\claude-music-simplify` | `index.html`（推荐页、榜单页那几段，新词用 `Object.assign(I18N…)`，不动翻译长行）、`devtools/e2e/tests/s_music_rec.js` 等音乐测试、README、使用指南、更新说明 | 播放器、同步、账号 |
| 服务（榜单目录过滤） | claude | `claude/music-trim` · `E:\Ztree\wt\claude-music-trim-sd`（shelf-directory） | `music_catalog.py`、`tests/test_music_catalog.py`、README B4c | 账号、同步、运营库、`aggregate.py`、`feedapi.py` |
| Codex | 没有分到 | | | |

### 3.4 验收

- 服务：`python -X utf8 -m unittest tests.test_music_catalog tests.test_listen_charts tests.test_listen`；全部 `tests.test_*` 失败的仍是已知的 28 项。
- 页面：`s_music_rec`、`s_music_home`、`s_music_mobile`、`s_music_sync`、`s_music_player`、`s_listen`、`s_music_list` 等音乐测试；完整测试和合并前的基线比，失败的行相同；每次改 `index.html` 跑 `dup_funcs.py`、`syntax_check.py`。
- 预览：用真实来源的预览（`devtools/music_preview.py`），地址和点哪里看什么写在完成说明里；手机尺寸 375 × 812。
- 线上读不到的榜（酷狗）在预览里本机是读得到的，所以“不上架”要用假服务验证（榜不在快照里就不出现）。

### 端口

- claude：8800–8899、9440–9449。

### 风险

- 去掉两排之后，`s_music_rec.js` 里对应的断言要一起改。
- “从没读成功过的榜不上架”：快照第一次建好之前（或来源整体读不到时）目录会比平时短，页面本来就能处理（退回按榜单逐个读）。

## 4. 进度

### claude

2026-11-25：3.1 和 3.2 里用户已决定的部分做完，在两个分支上，**没有合并、没有推送、没有部署**。

- 服务 `claude/music-trim`（`E:\Ztree\wt\claude-music-trim-sd`）：榜单目录不再提供酷狗、Deezer 和抖音的榜；从没读成功过的榜不上架（当日歌单和 Audius 歌单例外：它们的编号每天、每个实例都不一样，快照里可能没有）；网易云官方榜每个地区最多 3 个，当日歌单最多 14 个（网易云一次给 30 个，取前 16）、Audius 歌单最多 2 个（它们是主页的“热门精选”，不进榜单页）。新增 `devtools/relay_probe.py`（探测中转，不打印密钥）。测试：`test_music_catalog` 补了 5 条，三个音乐测试模块 113 项全过。
- 页面 `claude/music-simplify`（`E:\Ztree\wt\claude-music-simplify`）：主页和打开歌单按 3.2 的最终说法做了（感兴趣一排、热门精选一排自己滑、为你推荐；点歌单或歌手进两栏）；去掉“今日为你”“因为你喜欢 / 你搜过”“逛”（连同筛选抽屉）、一个网格、风格轮播和“继续”卡，连同它们的代码、样式和词；一种语言是一张本机算出来的歌单（目录里这种语言的歌，口味排前，同一歌手最多两首，100 首）；榜单页的榜折叠（手机 4 个、电脑 8 个，当前的一定可见，“更多 n ▾ / 收起 ▴”，不再横滑）；鼠标可以拖动两排。测试：`s_music_rec`（30）全过，`s_music_home`（19）、`s_music_mobile`（18）、`s_music_sync`、`s_music_player`、`s_music_core`、`s_music_data`、`s_music_reco`、`s_music_lyrics`、`s_music_whole`、`s_artist`、`s_chartcols`、`s_music_search`、`s_view_titles`、`s_focus`、`s_music_modes`、`s_music_failover`、`s_sidefold`、`s_phonebar` 全过；`s_music_list`、`s_listen` 的失败行和合并前相同（`s_music_list` 里“没有封面的歌有音符”那一行有时过有时不过，是图片加载的时序）。假服务 `sync_dev.py` 补了新歌、飙升两个跨平台榜和三个华语风格。
- 11-25 下午的修整（用户看了预览后的意见）：歌单条里名字太长 → 加省略号并去掉开头的 `[标签]`，歌单标题缩小让按钮留在同一行；歌单分散不好找 → “全部歌单”面板（按 为你 / 热门歌单 / 语言 / 风格 / 场景 / 歌手 分组，入口是感兴趣那排的最后一块和手机上歌单条的第一个按钮），电脑上的歌单列里有分组名、手机的条里是细线；榜单页手机上改成可滑的方块（电脑上仍是标签，多于 8 个时“更多”）；滚动条改成细的、用主题色的（全局，`*{scrollbar-width:thin}` 加 webkit 的）。`s_music_rec` 33 项全过，`s_music_home`、`s_music_mobile` 过；完整的浏览器测试在跑（滚动条是全站样式）。
- 11-25 傍晚（用户的回复）：电脑上两排方块的两端加小箭头（有鼠标的宽屏上，能往哪边滑才显示哪边的）；记住上次放歌的歌单，作为“感兴趣”那排的第二块“继续 · 歌单名”（带播放标记，点开就是那张歌单；每次从歌单里放歌就更新，存在本机 `lpLast`）；歌单搜索框不做（顶部的搜索是搜歌和歌手，歌单靠“全部歌单”面板分组找，一共四十来个）。完整的浏览器测试：失败的行和合并前基线相同，没有新增（滚动条全站样式没有带来新的失败）；`s_music_rec` 38 项全过，`s_music_home`、`s_music_mobile`、`s_music_player` 过。
- 预览（真实来源，用本机出口）：`http://127.0.0.1:8811/listen/`。
- 还没做：文档（README、使用指南、更新说明、sd 的 README B4c）等用户说“合并”前补；中转（3.2）等用户跑探测。

### codex

（没有分到这个任务。）

## 5. 合并记录

- 合并顺序（2026-11-25，用户说“合并”）：① shelf-directory `claude/music-trim` 快进合并（它的 master 没动过）；② 页面 `claude/music-simplify`（先补文档，再把 master 并进分支，再快进）。没有推送、没有部署、没有打标签。
- 合并前补的：README（推荐页、点开歌单、榜单页、测试数）、使用指南“听什么”一条、更新说明（把上次合并时写的“推荐页重做”那一条改成现在的样子，中英）、隐私页（本机多存“上次放歌的歌单”）、shelf-directory README B4c（榜单目录现在提供什么、每个平台的名额、中转探测）。
- 合并后的测试结果：shelf-directory 全部测试模块：1202 项，失败 17 + 出错 11，和合并前 master 的 28 项完全相同；页面浏览器测试（39 项，含全部音乐测试和快速回归）：失败的行和合并前的基线相同（s_dir 4、s_mobile 3、s_music_list 3、s_text 2、s_bookpage、s_dirkeep、s_first、s_hotpage、s_lang、s_listen、s_player、s_readerui、s_shell 各 1、s_seo_sections 12），没有新增；音乐测试全过：`s_music_rec`（38）、`s_music_home`（19）、`s_music_mobile`（18）、`s_music_sync`、`s_music_player`、`s_music_core`、`s_music_search`、`s_music_reco`、`s_music_data`、`s_music_lyrics`、`s_music_whole`、`s_artist`、`s_focus`、`s_view_titles`、`s_chartcols`、`s_music_modes`、`s_music_failover`、`s_sidefold`、`s_phonebar`、`s_audiobook`、`s_player2`。
- 删除的分支和 worktree：`claude/music-simplify`、`claude/music-trim` 和它们的 worktree `E:\Ztree\wt\claude-music-simplify`、`claude-music-trim-sd`。
- **要用户做的**：部署（页面和 shelf-directory 都要部署，榜单目录的新规则才在线上生效）；之前说的 `LISTEN_BUILD_TOKEN`（Vercel 环境变量 + GitHub Secret，同一个值）还没设的话快照不会建；部署后看线上：热门精选里的网易云歌单有没有（Vercel 能不能读 30 个当日歌单）；真手机上看滑动、两栏、全部歌单面板；中转要不要继续，跑 `devtools/relay_probe.py`。
