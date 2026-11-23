# 投稿通过后看得见、管得着（2026-11-20）

状态：**已合并（用户 11-23 说“订阅投稿的 bug 可以合并”；管理页的重设计 R0–R2 不在这次）**。S1–S6 在两个仓库的分支 `claude/submit-visibility` 上做完并测过（用户 11-20 说“开始”；S4 第 3 点“定时补跑”先不做）。后台整体重设计和本机测试环境见 `2026-11-20-ops-backend-redesign.md`，“这次不做”里的几项也已记到那里。

背景：用户 11-20 提了四件事：投稿窗口里“申请进入栏目”没有栏目名；管理页里点了“通过”的 issue 一直是“处理中”；一本通过的书（《我是成龙》）前台和管理页都没有；通过的订阅源在栏目里找不到。查证见第 2 节“现状”。

## 1. 任务清单（用户）

- [ ] S1 投稿窗口里“申请进入栏目”显示栏目名，勾选的栏目真的送出去
- [ ] S2 通过后的书籍卡片（社区投稿）在公共空间能看到
- [ ] S3 管理页里“已批准、处理中”太久的申请有提示，并能一键重试
- [ ] S4 审核任务别因为排队被顶掉
- [ ] S5 运营后台能看到、能管理书籍卡片和文章（现在导入不进去）
- [ ] S6 登记表里被弄乱码的标签修回来，以后写入时拦住

## 2. 现状（查证结果，2026-11-20；线上数据是当天从 adminbook.zhitree.cn 读的）

**两条进口，一个落点，一层展示：**

| | 谁提交 | 去哪审 | 通过之后 |
|---|---|---|---|
| 进口一 | 读者在“收录”窗口提交：网址（订阅源地址也走这里）、写文章、书籍卡片（`kind` 为 `url` / `post` / `record`） | 管理页“待审”（GitHub issue） | 打 `approved` → GitHub Action 登记 → 出现在“已收录”（`registry/shelves.json`、`posts/*.md` → `docs/directory.json`） |
| 进口二 | 读者在自己书架的订阅上点“申请加入公共空间”（`kind=source`） | 运营后台“订阅目录”队列（运营库 `ops.source_submissions`） | 审核通过且勾了公共空间 → 触发 `collect.yml` → 同样落到“已收录” |
| 展示层 | — | 运营后台：公共 / 推荐开关、隐藏、权重、栏目、广告 | 只管“同步到运营库”的那一份副本；页面读 `/api/ops?public=1` 叠加在目录上 |

所以：**“已收录”是目录本身（以仓库为准），运营后台是它上面的展示层，不是第二个审核入口。** 两处没接上：

1. 书籍卡片和读者文章进了“已收录”，但运营库的同步只导入登记表里的订阅源，自动生成的书架 `posts`（社区投稿）和 `books`（精选图书）被跳过。线上目录里有 40 条没进运营库，正好是 38 本精选图书加 2 条社区投稿。
2. 网址进口里贴的订阅源地址，不经过运营审核，直接进“已收录”；同步进运营库时 `recommend_enabled` 默认关（只有标了“精选”的才开），所以不会自己进栏目。线上 60 个节目里只有 1 个开着推荐，没有一条内容被指定到栏目。

**四件事的原因：**

- S1：`applyPublicOps` 把栏目存成 `Map(slug → {enabled, device, limit, config})`，值里没有 `slug`；投稿窗口（`index.html` 的 `applyMetaControls`）和订阅源申请窗口（`sourceApplyModules`）却读 `m.slug`，得到 `undefined`，5 个按钮名字和值都是空的，勾了也送不出栏目。本机演示没有线上栏目数据，所以没发现。用线上同样形状的数据已复现。
- S2：`dirBuild` 在读目录时，把“没有章节列表、也不是可读页面”的书整条丢掉（11-12 的 `850fe80` “精选图书仅展示站内可读内容”）。这条规则管的是全站：书籍卡片只有书名、作者、摘要，所以“全部”、搜索、书籍类型里都看不到。线上实测：搜“成龙”找到 0 篇，目录里有它（`b1caf6bd25`）。
- S3 / S4：线上仓库私有，读不到 Actions 的运行记录，原因未确认。已知的是：`submissions.yml`、`gallery.yml`（最长 120 分钟）、`pool.yml`（60 分钟）等共用并发组 `registry`，GitHub 对一个组只留一个排队位，新的会顶掉旧的排队；用户手动重打 `approved` 后立刻处理成功，说明流程本身是通的，第一次的那次运行没有跑起来。
- S5：见上面第 1 条。补充（11-20 用线上数据算的）：发现页所有推荐区块（今日 3 件、编辑精选、为你推荐）只从“推荐开关打开、或没有运营记录”的节目里挑（页面的 `canRecommend`）。线上 1437 条里这个池只有 90 条：50 条来自唯一开了推荐的 “6 Minute English”，38 条精选图书和 2 条社区投稿是因为没有运营记录才算“可推荐”。所以 S5 给这两个书架建节目时，**必须把推荐设为开**，否则同步一点就把这 40 条挤出推荐池。线上发现页也核对了：“今日 3 件值得看”只有一张卡，没有“编辑精选”。
- S6：登记表里 7 个书架共 10 个标签值是“UTF-8 被当成 GBK 读”的乱码（如 `鏁呬簨` 本应是 `故事`），是用 Bash 工具跑命令行时中文被弄乱写进去的；线上目录里故事FM 的标签就是乱码。

## 3. 规划（Claude）

### 分工

全部由 claude 做，codex 无任务。codex 现有分支和 master 比没有差异；如果它在自己的工作区里有没提交的改动碰到下面的文件，由后合并的一方处理。

| 任务 | 仓库 | 会改的文件 | 不许碰 |
|---|---|---|---|
| S1、S2 | my-archive | `index.html`（`applyMetaControls`、`sourceApplyModules`、`dirBuild` 里的书籍过滤、`dirList` 里“精选图书”页的过滤）；新增 `devtools/e2e/tests/s_submit_sections.js`、`s_dir_cards.js` 和需要的夹具；`devtools/e2e/run_all.ps1` 的测试列表 | 翻译词典（不加新词条，要用的词用已有的）、个人书架的存储格式、阅读器、别的 agent 的文件 |
| S3 | shelf-directory | `docs/admin/admin.js`（待审卡片）；新增验证脚本放 `devtools/` | 运营后台部分（`renderOps` 等）、`aggregate.py` |
| S4 | shelf-directory | `.github/workflows/submissions.yml` | 其他工作流 |
| S5 | shelf-directory | `opsapi.py`（`sync_directory`、`_source_kind`）、`tests/test_opsapi.py` | 已应用的迁移（不新增表、不新增迁移）、订阅池、广告 |
| S6 | shelf-directory | `aggregate.py`（标签写入处）、新增 `devtools/fix_mojibake_tags.py`、对应测试 | 登记表数据本身要等拉取线上最新之后再改，见下 |

分支和工作区（合并前不用同名分支）：

- my-archive：`claude/submit-visibility` · `E:\Ztree\wt\claude-submit-visibility`
- shelf-directory：`claude/submit-visibility` · `E:\Ztree\wt\claude-submit-visibility-sd`

### 各项怎么做

**S1**：栏目列表改成读 Map 的键（`[...modules.entries()]` 里 `enabled` 的键）；名字先用已有的 `module_<slug>`，没有就用 `SOURCE_PLACEMENT_LABELS`，再没有才显示 slug 本身；两个窗口共用一个取栏目的函数，不再各写一份。

**S2**：`dirBuild` 的过滤放行 `shelf === 'posts'` 的书籍卡片（社区投稿；精选图书仍要求可读）。“精选图书”页（`dirList` 的 `booksPage` 分支）只放 `isPickedBook`（有授权信息）的书，所以社区书籍卡片不会混进“精选图书”，只出现在“全部”、搜索、类型“书籍”里；点开是它的卡片页（`adminbook.zhitree.cn/p/…`，新标签页）。书籍卡片没有封面图，按现有书籍卡的样子画（不新增样式词条）。要确认：侧栏数字、“精选图书”页的书目、书单（`booklists`）都不变。

**S3**：待审卡片里，有 `approved` 标签、issue 还开着、且 `updated_at` 距今超过 5 分钟时，卡片上显示“批准后超过 N 分钟还没处理”，给两个按钮：“重试”（先 `DELETE /issues/{n}/labels/approved`，再 `POST /issues/{n}/labels`，重新触发工作流，之后沿用现有的 `watch` 等结果）和“看运行记录 ↗”（链接到 `github.com/<repo>/actions/workflows/submissions.yml`）。提示文字写在 `admin.js` 里，这个页面没有词典。

**S4**：①`check` 任务（只评论和打标签、不提交）改用按 issue 编号分开的并发组，不再排在长任务后面；②`approve` / `reject` 要提交生成文件，仍留在 `registry` 组，不动。③**待你定**：加一个每 30 分钟的补跑工作流，找出“有 `approved`、没有 `listed`、超过 10 分钟”的 issue，用现有 `batch` 一次处理。它能兜住所有被丢的运行，但要多用 Actions 额度，且定时任务本身可能晚点；先不做，等你说要。

**S5**：`sync_directory` 把目录里 `kind` 为 `post` / `books` 的书架也当成节目导入（`_source_kind` 增加 `books → manual`）：新建的节目 `public_enabled = true`、`recommend_enabled = true`（保持现在“没有记录就按可推荐”的行为，页面上看不出变化）；`ON CONFLICT` 已经不覆盖运营改过的开关，保持。这样这些条目才有运营库里的条目：能隐藏、能设权重、能指定栏目，书籍卡片 front matter 里的栏目建议也才会被应用（只应用库里存在的栏目，未知的忽略，沿用现有规则）。

**S6**：①脚本 `devtools/fix_mojibake_tags.py`：只在“按 GBK 编码再按 UTF-8 解码能完整还原、结果有汉字、且和原文不同”时才改，先 `--dry-run` 列出，再写；②`aggregate.py` 写入标签前同样检测，能还原就还原（正常的中文不会满足这个条件）；③测试：10 个已知乱码值都能还原，正常中文标签不被动。**数据本身的修复要在用户把线上最新拉取下来之后做**（我这边的 SSH 取不到线上，本地 `remote/master` 是 11-18 的旧引用，线上有机器人提交，如 Vox）。

### 接口约定

- 管理页重试：`DELETE /repos/{repo}/issues/{n}/labels/approved`，成功（200）或标签不在（404）后 `POST /repos/{repo}/issues/{n}/labels` 带 `{"labels":["approved"]}`；沿用管理页现有的令牌或会话。
- 运营库同步（`POST /api/ops` 的 `sync_directory`）：返回形状不变；多导入的两个节目 `directory_id` 是 `posts`、`books`，条目的 `content_key` 仍是 `dir:<directory 条目 id>`。
- 页面和目录之间：`directory.json` 不改；页面只改读它时的过滤。

### 验收

- 每次改 `index.html`：`python -X utf8 devtools/e2e/dup_funcs.py`、`syntax_check.py`。
- S1：新测试 `s_submit_sections.js`（用线上形状的运营数据）：投稿窗口 5 个栏目都有名字和值；勾选后 `applyMetaPayload().placements` 是对的；订阅源申请窗口也列出栏目；中英文各一遍；没有运营数据时仍用默认 5 个。
- S2：新测试 `s_dir_cards.js`：夹具里放一条 `shelf: posts`、`type: book`、没有章节的卡片：它出现在“全部”、搜索“成龙”能找到、类型“书籍”里有；“精选图书”页的书目、数量、书单和改之前一样；别的架子上同样没有章节的书仍被丢掉。
- S3：本机起 `docs/admin`，页面里替换 `fetch` 回答 GitHub 接口：刚批准（<5 分钟）不提示；超过 5 分钟提示并出现两个按钮；点“重试”按顺序发 DELETE、POST；失败时显示原因。
- S4：`submissions.yml` 过语法检查（YAML 能解析、并发组写法正确）；真正的效果要推送后才看得到。
- S5：`python -X utf8 -m unittest tests.test_opsapi`，新增用例：`posts`、`books` 的条目会导入、新节目的开关符合上面写的、已有节目的开关不被覆盖、书籍卡片的栏目建议被应用。
- S6：新增用例见上；`aggregate.py` 的现有标签测试不变。
- 回归：`powershell -File devtools/e2e/run_all.ps1 -Quick`，失败行对照已知的 15 行（`s_shell`、`s_dir`、`s_mobile`、`s_bookpage`、`s_dirkeep`、`s_first`、`s_lang`、`s_readerui`、`s_text`）没有新增；shelf-directory 全部测试模块，失败的 28 项对照合并前 master 没有新增。
- 预览：本机起演示（8820），地址和点哪里看什么写在完成说明里。

### 端口

- claude：演示 8820、假服务 8840–8843、8850，浏览器 9444、9445（`rig.ps1` 默认值）。

### 风险和要避开的冲突点

- **推送前必须先把线上最新拉下来**：线上有机器人提交（`list: issue #N`）改了 `registry/`、`docs/`，本地没有；直接推送会被拒，合并时 `registry/`、`docs/` 可能冲突。这一步要用户在自己的终端做（我这边的 SSH 取不到）。
- **生效要推送加部署**：S1、S2 要部署 my-archive；S3 的 `admin.js` 和 S5 的 `opsapi.py` 要部署 shelf-directory（Vercel），S5 还要在运营后台点一次“同步目录到运营库”；S4 要推送到 GitHub。这次都不推送、不部署。
- S2 放开的是“社区投稿”里的书籍卡片，不是所有没有章节的书；如果以后精选图书里也有只带简介的书，仍被丢掉，这是 11-12 的有意决定。
- `index.html` 是一个大函数：改完检查重名函数和语法；翻译词典的超长单行这次不碰。
- 前台过滤规则改了，页面在本机缓存的目录副本（Cache API `zt-dir`）存的是目录原文，每次读取都重新过滤，不用升版本；写代码时再确认一次。

### 这次不做（记下来，等你决定）

- **新订阅源默认进不进“推荐”**：现在默认不进，运营后台手动开；要不要改成默认开？→ 见 `2026-11-20-ops-backend-redesign.md` 的 R1 和 D4（自动资格，可手动开关）。
- **两个进口要不要合成一个**（贴网址和“申请加入公共空间”都走同一个审核）：是更大的设计，要先讨论。→ 同一份规划“这次不做”，等订阅池做完再看。
- **来源申请里的栏目只存在运营库的订阅池里**，不会带到目录条目上；要先查它在页面上到底怎么用，再决定怎么带。
- **书籍卡片的自动标签质量差**（《我是成龙》得到“知道”“爸爸”这样的标签）：来源是目录里的标题自动提取，不在这次范围。
- **Vox 没有领域标签**：现在就能在管理页“来源”里给它选“新闻”，不用改代码。**Fireside（#39）没登记**：等 S3 的重试，或者在 GitHub 上手动重打 `approved`。

## 4. 进度

### claude

- S1：投稿窗口和“申请加入公共空间”窗口共用 `placementSlugs()`，读 `state.dirOps.modules` 这个 Map 的键（以前读 `m.slug`，值里没有这个字段，所以是五个空按钮、什么也送不出去）；没有运营数据时仍是默认五个。测试 `s_submit_sections`。
- S2：`dirBuild` 放行“社区投稿”书架（`kind: post`）里的书籍卡片；“精选图书”页（`dirList` 的 `bkp` 分支）不放它们，所以只出现在“全部”、搜索、类型“书籍”里。测试 `s_dir_cards`。
- S3：管理页卡片对批准后超过 5 分钟还没处理的申请写出提示，有“重试”和“看运行记录 ↗”（`docs/admin/admin.js`）。测试 `s_admin_retry`（假 GitHub，端口用 `E2E_FAKEGH_PORT`、`E2E_ADMIN_PORT`，别和本机测试环境的 8861 撞）。
- S4：`submissions.yml` 里 `check` 每个 issue 一个并发组，`approve` / `reject` 仍在 `registry` 组。“定时补跑”没做（等你说要）。
- S5：`sync_directory` 也为目录里自己生成的两个书架（读者的文章和书籍卡片、精选图书）建节目，公开、可推荐，这样它们的条目能在运营库里隐藏、设权重、指定栏目。上线后要在运营后台点一次“同步目录到运营库”。
- S6：`aggregate.py` 写标签前把被 GBK 读乱的 UTF-8 还原（`norm_tags`），`devtools/fix_mojibake_tags.py` 列出并修登记表里已有的；线上数据本身的修复要等你把线上最新拉下来之后做。

### codex

## 5. 合并记录

- 合并顺序：先把当时的 `master`（含音乐整首优先、Codex 的密码登录和文件同步）并进两个仓库的分支，再各自快进合并。页面只有 `run_all.ps1` 的测试清单冲突，两边都留；shelf-directory 没有冲突。
- 合并后的测试结果：见合并时的汇报。
- 删除的分支和 worktree：两个仓库的 `claude/submit-visibility` 和 `claude-submit-visibility`、`claude-submit-visibility-sd`。
- 没有推送、没有部署。生效要：推送前先把线上最新拉下来（线上有机器人提交）；部署 my-archive（S1、S2）和 shelf-directory（S3 的 `admin.js`、S5 的 `opsapi.py`）；S4 要推送到 GitHub 才有效；S5 要点一次“同步目录到运营库”。
