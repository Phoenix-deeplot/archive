# 投稿按类型自动归属版块（2026-11-26）

状态：开发中（11-26 用户确认）

## 1. 任务清单（用户）

用户 11-26 的话：投稿显示的内容和版块不对。投稿了一本《我是成龙》，通过后没有显示在书籍里；搜索能找到，打开只有标题、作者和摘要，不含书籍或文件本身、版权，封面也不对。怀疑读者投稿收录的地址、订阅、音乐等都有这个问题。**正确的是：投稿 → 分析类型（文章、音乐、订阅、链接（视频 / 其他）） → 审核 → 自动归属合适的版块和分类 → 显示在发现世界该版块。**

用户已定的两件事：
- [x] 读者投稿的书籍：收进精选读物 · 书籍，带“读者推荐”小标。
- [x] 音乐：这一步先不做单曲，只收播客和音频订阅；歌曲 / 歌单留到下一步。

## 2. 规划（Claude）

### 现状（我查到的，线上目录和代码，没有碰后台和 GitHub）

线上 `directory.json`（1245 条，54 个书架）：
- 《我是成龙》：`type: book`，书架 `posts`（社区投稿），`image` 空，`license` 空，`placements: []`，地址是一张静态“书籍信息卡”页面（`/p/r47-card/`）。
- **没有显示在书籍里**：页面 `dirList()` 里一行故意把读者的书籍卡（书架 `kind: post`）排除在精选读物之外（“只在全部、搜索和类型里找得到”）。
- **打开后那句话**：“这是读者提交的书籍信息，只有标题、作者和摘要（书单就是写在摘要里的书名），不含书籍或文件本身，版权归原作者所有”，是 `aggregate.py` 的 `post_page()` 里所有“书籍信息卡”页面的固定免责话。表单里的“书籍”本来就是目录卡，不是上传文件。
- **封面不对**：卡片没有图，页面只给“人工精选的书”（有许可的）画书的封面，读者的卡片退回通用封面。
- **其他类型**：
  - 读者的地址投稿（`link` 书架）线上只有 2 条，它们的 `content_type`、`category`、`placements` 全是空；整个目录里 `placements` 非空的是 0 条。
  - 表单里让投稿人自己勾“申请栏目”（精选、最新、热榜…），不勾就是空，发布后哪个栏目也不进（`content_metadata()` 只在“没给”时给默认，空列表算“给了”）。
  - 页面各版块只看条目的 `type`：article → 精选文章，video → 看什么，book → 精选读物，audio → 听什么·播客；`content_type`、`category` 不决定版块。
  - 条目类型里没有“音乐”，所以读者投稿的歌没有地方落脚。

### 类型 → 版块（目标）

| 投稿 | 分析结果（`content_type`） | 条目 `type` | 审核通过后在哪里 |
|---|---|---|---|
| 文章：单篇网页 / Markdown / gist / PDF 文章，或自己写的文章 | article / news | article | 精选文章，栏目按分类自动定 |
| 视频链接 | video | video | 看什么（按平台） |
| 订阅（RSS / 博客 / 频道 / 仓库地址） | feed | 它的条目各按自己的类型 | 一档节目（发现订阅里）；文章 → 精选文章，视频 → 看什么，音频 → 听什么·播客 |
| 播客 / 音频订阅 | podcast / audio | audio | 听什么·播客 |
| 书籍（信息卡） | book | book | 精选读物 · 书籍，带“读者推荐”小标，排在人工精选的后面 |
| 其他链接 / 工具 / PDF | other | article | 精选文章 |
| 音乐（单曲 / 歌单） | music | — | **这一步不收**：表单提示“音乐请投播客或音频订阅”，歌曲和歌单留到下一步（要改音乐服务） |

### 分工

| 任务 | 负责 | 分支 / worktree | 会改的文件 | 不许碰 |
|---|---|---|---|---|
| 页面：读者的书籍卡进精选读物、小标、画的封面、提交窗口 | claude | `claude/submit-routing` · `E:\Ztree\wt\claude-submit-routing` | `index.html`、`devtools/e2e/tests/` 里受影响的测试 | 服务端；Codex 的分支 |
| 服务端：默认归属、类型决定条目 `type`、书籍信息页、检查结果里说明落点 | claude | `claude/submit-routing` · `E:\Ztree\wt\claude-submit-routing-sd`（shelf-directory 仓库） | `aggregate.py`、`submission.py`、`tests/` | 线上服务、环境变量；已有的线上数据 |

### 要改什么

**服务端（shelf-directory）**
1. `content_metadata()`：投稿没给栏目（`placements` 是空列表或没有）时按类型给默认（书籍 / 文章 → `selected`、`latest`，热点 → `trending`、`latest`，音频 / 视频 → `selected`、`latest`）。提交窗口不再让投稿人勾栏目。
2. 条目 `type` 跟着分析出的 `content_type`（只对读者投稿的单条：`link` 书架里的一条、托管文章、书籍信息卡；订阅里的条目仍按各自的内容）：video → video，audio / podcast / music → audio，book → book，article / news / other → article。
3. 书籍信息页（`post_page` 的书籍卡）：画出的封面（内联 SVG，按书名和作者）、书名、作者、页数、摘要、目录；有在线阅读地址就放一个“去阅读”按钮；免责话改成清楚的一句：“读者推荐的书籍信息卡：只有书名、作者、简介和目录，本站不提供书籍文件；版权归原作者所有。”
4. 检查结果（`summarize_*`）多返回 `section`（`articles` / `watch` / `books` / `podcasts` / `none`），提交窗口据此告诉投稿人“通过后会出现在：…”（音乐返回 `none` 和一句原因）。
5. 测试：`tests/test_records.py`、`tests/test_aggregate.py` 加：默认栏目、类型决定 `type`、书籍页、`section`。

**页面（index.html）**
1. `dirList()`：不再把读者的书籍卡排除在精选读物之外；书籍标签和“全部”里它们排在人工精选的书后面，卡片左上角一个小标“读者推荐”（`it.shelf` 的 `kind==='post'` 且 `type==='book'`）。
2. 封面：所有 `type: book` 且没有图的条目都画成书（`bookCoverInner`）；“试读 / 继续阅读”只给人工精选的书；读者的卡片点开是它的信息页（新标签页）。
3. 提交窗口：去掉“申请栏目（可多选）”；检查结果里加一行“通过后会出现在：精选读物 · 书籍”（由服务端的 `section` 来）；“音乐”选项选中时说明只收播客和音频订阅。
4. 测试：`s_submit_sections`、`s_bookpage`、`s_dir_cards` 等随之更新，新增一个“读者书籍卡”的测试。

### 接口约定

- `POST submit_api`，`kind: check` 的返回里 `result` 多一个 `section`（字符串）。旧页面不认识这个字段，忽略即可。
- `directory.json` 的条目：读者投稿的条目 `content_type`、`category`、`language`、`placements`（空时填默认）都有；`type` 按上表。老条目不动。

### 验收

- 服务端：`python -X utf8 -m unittest tests.test_records tests.test_aggregate`（在 shelf-directory 里），新增的用例过，已有的失败项与改之前一致。
- 页面：用本地假目录（含一条读者书籍卡）看：精选读物 → 书籍里有它，带“读者推荐”小标和画的封面，排在人工精选之后；“全部”里也有；点开是信息页。提交窗口里选书籍 / 文章 / 视频 / 订阅 / 播客 / 音乐，检查结果里的“通过后会出现在”对。
- 真实数据预览：线上目录里已有的《我是成龙》在页面里也出现在书籍里（页面改动就够；它的封面和信息页要等服务端部署、目录重建以后才是新的）。

### 端口

- claude：8800–8899、9440–9449；预览用 8822（连线上只读数据）。

### 风险和要避开的冲突点

- 服务端在另一个仓库，**不推送、不部署、不改线上数据和环境变量**；线上目录要等你部署并重建后才会有新字段和新的书籍页。
- 已经投稿、已经发布的条目不会被改动（《我是成龙》的信息页要重新生成才会变，需要管理员重建；页面一侧立刻就会把它放进书籍）。
- `index.html` 是单文件，翻译词典是超长单行，新词条另起 `Object.assign` 行；这一份只动提交窗口、书籍卡和 `dirList`，与已合并的内容不冲突。
- 音乐单曲、歌单的投稿这一步不做（需要先定音乐服务里“读者推荐”的存放方式），不在验收里。

## 3. 进度

### claude

- 11-26 已做（两个分支都叫 `claude/submit-routing`，没合并）：
  - **服务端**（shelf-directory，`e2f643ad`）：`content_metadata()` 没选栏目（没给或空列表）就按类型给默认；`link` 书架里的单条地址按决定的类型落点（video → video，book → book；`LINK_TYPES`）；书籍信息页（`post_page`）：画出来的封面（`book_cover_svg()`，内联 SVG，书名和作者都转义）、“读者推荐的书籍”、摘要、目录、有在线阅读地址就有“去阅读 / Read it”按钮和域名，免责话改成“这是读者推荐的书籍信息卡：只有书名、作者、简介和目录，本站不提供书籍文件；版权归原作者所有。”；检查结果多一个 `section`（`section_of()`：articles / watch / books / podcasts / subscriptions / none）；最终提交里 `content_type` 是 music 就拒绝（400 `music`，说明改投播客或音频）。新增 5 个测试（默认栏目、书籍页、封面、单条链接的类型、`section` 和音乐）；该仓库这几组测试里原来就失败的 4 个（`test_records` 2、`test_submission` 2）和改之前一样。
  - **页面**：读者的书籍卡（书架 `kind` 是 `post` 或 `link`、`type` 是 book、没有许可）不再被排除在精选读物之外，排在人工精选的书后面，卡片上是“读者推荐”小标，封面是画出来的书（原来就有），没有“试读”（`isReaderBook()`、`dirMetaLine()`）；提交窗口去掉“申请栏目（可多选）”，检查结果下面一行“通过后会出现在：…”（服务端给 `section`，改类型时页面按同一规则跟着变；音乐是红字说明和关着的提交按钮）。真实数据：线上的《我是成龙》现在出现在 精选读物 → 书籍 的最后。
  - **测试**：`s_submit_sections` 重写（12 项）、`s_dir_cards`（读者的卡排在后面并带小标，14 项）、`s_bookpage` 41 过；`s_bookcards` / `s_books` 的 3 项是旧的“期刊”前提（原来就失败）；`s_bookpaged` 在一起跑时有 4 项偶发（单独跑 61 全过）。
  - 预览：页面 http://127.0.0.1:8822/picks/books/ （连线上数据，书籍标签翻到最后），新的书籍信息页样子 http://127.0.0.1:8823/p/r48-card/ （服务端生成的页面，本地生成；线上要等你部署并重建目录）。
- 11-26 用户补充：**要的效果是“点击打开，直接阅读”**，不是一页简介。查到的原因：读者的书籍卡在目录里的地址是本站托管的“信息页”，点开只有标题、作者和摘要；书自己的网址只写在那张信息页里。已改（服务端 `claude/submit-routing` 第二个提交）：**书籍卡有网址时，目录里的条目地址就是书的网址**（点开就去读那本书）；表单里选了“在线书籍”的（标签 `在线书籍`），条目还带 `readable: true`，**点开在站内阅读器里直接读正文**（`READ_ONLINE_TAG`）；没有网址的书籍卡只有信息页（没有正文可读），提交窗口里“一本书”那一项加了一句提示：想让读者点开就能读，请选“在线书籍”并填上能免费在线读的网址。验证：预览里加了一条演示书（公有领域的 The Gift of the Magi，地址是 en.wikisource），点开站内直接读正文；《我是成龙》本身没有网址，所以点开仍是它的信息页（预览里已经能打开新的信息页）。
- 还没做 / 留给下一步：音乐单曲和歌单；老条目（已经发布的信息页）不重新生成；没有网址的书没有正文，需要提交人补网址后重新投稿。

## 4. 合并记录

- 合并顺序：11-27 用户说“合并”。页面仓库：`claude/submit-routing` → `claude/submit-v2`（叠在它上面，已含当时的 master）→ `claude/ux-fixes`（先把 master 并进分支，无冲突），三个都快进到 master `0621d76`；master 文件夹里用户本地的 `index.html` 一行（`accountAuth.configured=true`）先暂存、合并后还原。服务仓库（shelf-directory）：`claude/submit-routing` → `claude/submit-v2`（先并 master，无冲突）快进到 master `9573d053`；`.env.example`、`authapi.py`、`sampler.csv` 是别人未提交的，没动。
- 合并后的测试结果：服务：相关 21 个测试模块 676 个，合并前后都只剩 9 个基线上就有的失败（test_submission 2、test_records 2、test_bookapi 5）；PostgreSQL 上存储层和提交层 53 个全过。页面：浏览器测试 14 个（`s_submit_sections`、`s_dir_cards`、`s_gallery`、`s_artist`、`s_watchrow`、`s_dir`、`s_books`、`s_bookcards`、`s_shell`、`s_mobile`、`s_first`、`s_hot`、`s_search_scope`、`s_sections`），与干净 master 上的基线逐行对比：体验修补最初多出 14 行失败（图集分组芯片多了“换一批”图标、默认顺序被随机扰动），已改（图标不算分组、默认顺序保持稳定，只有按了“换一批”才扰动；推荐页的三张拼图仍按天轮换；测试同步并新增一条检查），重跑后 0 行新增，其余 `s_gallery` 的 5 行（高清锁定，需要原始夹具）与基线相同。
- 删除的分支和 worktree：页面：分支 `claude/submit-routing`、`claude/submit-v2`、`claude/ux-fixes` 和它们的 worktree（以及临时的 `_tmp-base`）；服务：分支 `claude/submit-routing`、`claude/submit-v2` 和两个 worktree。没推送、没部署；`COMMUNITY_DB` 仍关着。
