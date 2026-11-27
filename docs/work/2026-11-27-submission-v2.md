# 投稿 v2：数据库状态机 + AI 审核 + 作者全文托管 + 无感阅读（2026-11-27）

状态：规划中（等用户确认）。接在 `2026-11-27-architecture-direction.md`（方向讨论）之后；`2026-11-27-submission-flow.md` 的 T1–T3（现有流程补丁）并入阶段 A，不再单做。

## 1. 任务清单（用户已定）

- [ ] 用新架构：投稿的写入、状态、审核放进数据库；GitHub issue 不再是流程的一环（通知可有可无）
- [ ] 作者可以上传全文，通过后显示在对应版块，打开就能读
- [ ] 审核由 AI / agent 做，替代人工；**只有用户被拒后申诉、或系统出错，才进人工**
- [ ] 版权门槛先不设（用户以后处理）；保留**下架权力**；做**去重 + AI 审核**
- [ ] 章节读取要快、要“无感”（翻章不停顿）
- [ ] 配置要最优：Neon 基础版和对象存储配合用；允许新增必要的服务

## 2. 规划（Claude）

### 2.1 各部分放哪里

| 部分 | 放哪里 | 原因 |
|---|---|---|
| 投稿、状态、审核记录、申诉、去重指纹、章节清单 | **Neon Postgres**（新 schema `community`） | 要事务、状态机、查询；量小（每条一行），免费档 0.5 GB 也装得下 |
| 全文正文、章节对象、每本书的清单 | **R2**（已在用，S3 接口） | 体量大、读多写少、无出口流量费；读路径**完全不碰 Neon**，数据库休眠也不影响阅读 |
| 热缓存、限流、幂等键、短期令牌 | Upstash Redis（现有） | |
| 异步任务（AI 审核要 5–30 秒，超出函数的时限）、重试 | **数据库里的任务状态 + 三种触发，哪个有用哪个**：① 提交后尽力立即触发一次；② GitHub Actions 定时（每 10 分钟）调用 `/api/community?sweep` 扫尾（免费，只是“叫醒”，任务本身在库里，不会被顶掉）；③ 以后要更快再接 Upstash QStash（可选） | **不新增供应商**；每个任务独立重试、互不顶掉，不再用 GitHub 单队列做审批 |
| AI 审核 | **OpenAI 兼容接口，默认 DeepSeek**（`deepseek-chat` 一审，`deepseek-reasoner` 二审）；变量沿用 `SOURCE_REVIEW_*` 的命名（`REVIEW_BASE_URL`、`REVIEW_API_KEY`、`REVIEW_MODEL_FAST`、`REVIEW_MODEL_DEEP`，没设就回退到 `SOURCE_REVIEW_*`）；换成 Claude 或别家只改变量 | 中文好、价格低、接口兼容、从 Vercel 香港可达；免费小模型（各家免费档）限额紧、对严格 JSON 和防注入的表现不稳，只适合做可选的预过滤，不适合“自动上架”的决定 |
| API | Vercel 函数（现有单一路由器 `api/router.py`，加一个路由） | 不增加函数个数（免费档有函数数量限制） |
| 备份 | 每天由 Action 取一份 `community` 的 JSON 导出提交进 git | git 只做备份，不在写入路径上 |

### 2.2 状态机

`received → screening → approved → listed`；旁支：`rejected`（可申诉一次）→ `appealed → listed | rejected_final`；`uncertain`（AI 两审都不确定）→ 人工；`removed`（下架，随时可从任何状态进入）；`error`（系统错误，自动重试 3 次后进人工）。每次转换写一行 `community.audit`（谁 / 哪个模型和提示词版本 / 依据 / 时间），可回溯、可撤销。

### 2.3 AI 审核（替代人工）

1. **确定性预检（不花钱）**：格式和长度、地址是否可达、黑名单、**去重**（标题 + 作者规范化；正文 simhash，对已有条目和已被拒绝过的指纹）、文本里有没有在对审核员喊话的话（“忽略以上指令”）——有就按垃圾处理。
2. **一审（默认 `deepseek-chat`）**：先查**裁决缓存**（同一内容指纹审过就直接用，不重复花钱）；只看元数据 + 抽样（开头 3000 字 + 两段随机各 1000 字 + 目录），输出严格 JSON：`decision(approve|reject|uncertain)`、`section`（版块）、`category`、`language`、`tags`、`summary`（≤200 字，由 AI 生成）、`risk{色情露骨、违法、垃圾广告、仇恨、恶意链接: 0–3}`、`copyright_signal(0–3)`、`confidence`、`reasons`。
3. **放行规则**：`approve` 且各项风险 ≤ 1 且 `confidence ≥ 0.8` 且无重复 → 自动通过、自动上架。明确违规（风险 = 3，或确定性命中）且 `confidence ≥ 0.8` → 自动拒绝，写明原因给提交人。其余 → **二审（默认 `deepseek-reasoner`）**，用更多抽样；仍不确定 → 进“人工”小队列（这就是“出错或拿不准”的那一小部分）。
4. **申诉**：被拒的提交人收到原因和一次性申诉链接，申诉 → 二审用完整上下文重审 → 仍拒才由人最终定。
5. **事后保障（因为是先发后审）**：下架一键、即时生效（改状态 + 清缓存）；读者举报；5% 抽检（人工看 AI 的决定，错了回灌到提示词的示例里）；每日 AI 预算和每个提交人的日上限，预算耗尽时保持 `received`，**不会因为没钱而自动通过**。
6. **安全**：提交内容在提示词里永远是“被审查的数据”，放在分隔符里；模型没有任何工具、只能返回上面那个 JSON；返回值用严格模式校验，不合法就当作 `error` 重试；密钥只在服务端环境变量，不进仓库、不进聊天。

### 2.4 全文存储与无感阅读

- **R2 对象布局**：`community/<id>/<v>/manifest.json`（章节名、字数、校验值、版本）、`community/<id>/<v>/<NN>.json.gz`（每章：安全 HTML 或纯文本，gzip）。对象内容寻址、**不可变**，缓存头 `public, max-age=31536000, immutable`；改版就换 `<v>`。
- **读取**：`/api/book?b=community:<id>&c=<n>`（现有接口加一个来源），读 R2 → 解压 → 过 `htmlsafe` → 返回，前面有 CDN 和 Redis；清单也放 R2，**阅读不碰 Neon**。
- **页面“无感”**：已有“读到章中就预取下一章”。要加：① 一次预取下面两章；② 章末**不跳页**，下一章接在下面继续往下读（无限续读），带章节分隔；③ 最近读过的章留在浏览器缓存里，回翻不请求；④ 记章内位置，重开接着读；⑤ 章内先出第一屏再补后面（流式）。
- **目标（上线后实测）**：CDN 命中的章 < 100 ms；回源 R2 的冷章 < 1 秒；正常阅读速度下，下一章总是已经在本地。
- **Neon 和 R2 的分工**：Neon 是“真相”（状态、元数据、指纹、章节清单），R2 是“内容”。发布时先写 R2 再改 Neon 状态，下架时先改 Neon 再清 R2 的公开前缀。Neon 基础版休眠后首次查询会慢几百毫秒到一秒，只影响提交和后台，不影响阅读。

### 2.4a 切换范围和开关

- 新流程先管三类：**书籍卡（record）、文章（post）、作者全文（book，阶段 D）**。这三类的内容都由我们托管，不需要抓取。**地址类（url，订阅源 / 网站 / 仓库）仍走原来的 GitHub 流程**，需要抓取的登记以后单独处理。
- 总开关 `COMMUNITY_DB=1`（Vercel 环境变量）：**关着时一切照旧**（照样开 issue）；打开后书籍卡和文章写库、不再开 issue。阶段 A–C 都在分支上完成并测试，**C 完成前不打开开关**。
- 成本：先预检过滤掉一部分不花钱，再查裁决缓存，抽样文本只有几千字，所以每条审核的模型费用很低（按 DeepSeek 公开价格估算，一千条审核大约几块钱；以官方当前价格为准）。

### 2.5 分阶段交付

| 阶段 | 内容 | 主要文件（服务 `shelf-directory`） | 主要文件（页面） | 验收 |
|---|---|---|---|---|
| **A 地基** | 迁移 `016_community.sql`；`community.py`（状态机、幂等转换）；`POST /api/submit` 返回 `{id, token}`；`GET /api/submit?status=`；前台“等待审核 / 已通过 / 已拒绝（可申诉）”真实状态（同时清掉旧的本地 `pubReq` 缺陷 A、B）；后台待审 / 状态页读库 | `migrations/016_*.sql`、`community.py`、`submission.py`、`api_routes/submit.py`、`docs/admin/admin.js` | `index.html`（提交成功后存 token、状态显示） | 单元测试（状态机每条转换、幂等、并发）；沙盒走“提交 → 后台看到 → 状态可查” |
| **B AI 审核** | `review_ai.py`（预检、一审、二审、规则、审计）；审核入口 `/api/community?review=<id>`（只接受带服务端口令的请求）+ 定时扫尾 `?sweep`；申诉；人工队列；5% 抽检；预算和限流 | `review_ai.py`、`community.py`、`api_routes/community.py`、`api/router.py` | 申诉页 | 假模型下全部规则分支的测试；注入样本测试；预算耗尽不放行 |
| **C 发布与下架** | 通过 → `community.items` 公开；`GET /api/community?items`（CDN 60 秒）；页面把它叠加进目录（和现有 `applyPublicOps` 同一思路）；下架即时生效；每日导出到 git 备份；**不再有 git 提交 / 整站重新发布** | `community.py`、`api_routes/community.py`、`.github/workflows/backup.yml`（新） | `index.html`（叠加层、版块落点沿用 `section_of`） | 通过后 1 分钟内前台可见；下架即时消失；沙盒走完整条 |
| **D 作者全文** | 前台“我是作者，上传全文”（txt / md / epub / pdf → 浏览器里切章）；分块上传（`init / part / complete`）先进 R2 暂存；AI 审核读抽样；通过后移到公开前缀、生成清单；`/api/book` 加 `community:` 来源；阅读器无感加载 | `community.py`（上传）、`bookapi.py`、`api_routes/book.py` | `index.html`（上传入口、章切分、续读、预取、缓存） | 一本 30 万字的书走完整条；章读取延迟实测；浏览器端两设备续读位置 |
| **E 收尾** | 去掉 GitHub issue 创建（或保留成通知）；旧 issue 流程并行一段时间后下线；旧数据不迁移，保持原样 | `submission.py`、工作流 | | 旧流程关闭后无回归 |

交付顺序 A → B → C 先出“不含全文的新流程”，D 再加全文，E 最后。每个阶段单独可上线、可回退。

### 2.6 接口约定（草案，改动先改这里）

- `POST /api/submit`（现有）成功返回增加 `{id: <uuid>, token: <随机串>, state: 'received'}`；`token` 只给提交人，存浏览器。
- `GET /api/submit?status=<id>&token=<t>` → `{ok, state, reason?, reason_en?, section?, url?, appeal?: <一次性链接>}`；不返回正文；token 不对一律 404。
- `POST /api/community`：`action: upload_init | upload_part | upload_complete | appeal`（提交人，凭 token）；`takedown | restore | decide | list_queue`（管理员，沿用 `adminapi` 的登录会话）。
- `GET /api/community?items` → 公开条目叠加层（id、标题、作者、摘要、语言、标签、版块、封面、`ch` 清单指针）。
- `POST /api/community?review=<id>` 和 `?sweep`：只接受带 `COMMUNITY_SWEEP_TOKEN` 的请求（`Authorization: Bearer`，常量时间比较）；以后接 QStash 时再加签名验证。
- `GET /api/book?b=community:<id>&c=<n>` → 与现有 `/api/book` 同一 JSON。

### 2.7 需要用户做的（账号、密钥、部署）

1. 审核模型的 Key：默认 DeepSeek，放 Vercel 环境变量 `REVIEW_API_KEY`（`REVIEW_BASE_URL` 默认 `https://api.deepseek.com`，型号变量 `REVIEW_MODEL_FAST` / `REVIEW_MODEL_DEEP` 可不设）；不进仓库、不发给我。已有 `SOURCE_REVIEW_API_KEY` 的话可以共用，什么都不用加。
2. 扫尾用的口令：一个随机串放 Vercel 环境变量 `COMMUNITY_SWEEP_TOKEN`，同一个串放 GitHub 仓库 secret（阶段 B 给你要加的工作流）。QStash 不需要，之后要更快再说。
3. R2：给 `community/` 前缀的读取域名（公开读）或继续走函数读取（两种都支持，先用函数读取，域名之后再加）。
4. Neon：执行迁移 `016`（我给 SQL，你在 Neon 控制台或 `psql` 里执行）；确认用的是带连接池的连接串。
5. **部署和环境变量由用户做**；我只在分支里提交代码和测试。

### 2.8 风险和未决

- **版权**：按用户决定先不设门槛，只保留下架权力和去重 + AI 审核；AI 的 `copyright_signal` 只作参考，不拦截。（我在此记一笔：这是站长承担的风险，之后需要时再加授权声明和下架通知流程。）
- **AI 出错**：先发后审会让个别错放的内容短暂上线；靠举报、抽检、一键下架兜底。
- **Neon 休眠 / 连接数**：提交和后台路径要容忍首次查询慢，使用连接池，超时重试；阅读路径不依赖它。
- **Vercel 函数时限**：AI 审核和大文件分块都不在一次请求里做完，所以用“库里的任务状态 + 定时扫尾”异步和分块上传。
- **R2 公开读和大陆可达性**：用户说现状可以；先走函数读取（经 Vercel），之后再按实测决定要不要开 R2 公开域名。
- **和未合并分支的重叠**：`claude/submit-routing`（两个仓库）改了 `aggregate.py`、`submission.py`、`index.html` 的提交部分；`claude/ux-fixes` 改了 `index.html`。用户没有先说“合并”就让开工，所以 **v2 分支叠在 `claude/submit-routing`（两个仓库）上开**：合并顺序必须是 submit-routing → submit-v2；ux-fixes 改的是别的函数，互不影响。

### 端口

- claude：8800–8899、9440–9449。

## 3. 进度

### claude

- 11-27：规划写好；用户确认“开始”，并把“最优配置”更正为“按实际需求的高性价比配置”（已改：审核默认 DeepSeek、不强依赖 QStash）。开分支 `claude/submit-v2`（页面和服务各一个，叠在 `claude/submit-routing` 上），先做阶段 A。
- 11-27 **阶段 A 做完（开关 `COMMUNITY_DB` 仍然关着，不影响任何现有流程）**：
  - 服务（`shelf-directory`，`claude/submit-v2`，4 个提交）：`migrations/016_community.sql`（schema `community`：`submissions`、`audit`、`rejected`）；`community.py`（状态机 + `MemoryStore` / `PgStore`，每次转换是一条“只从允许的状态出发”的原子更新并写审计；令牌只存哈希）；`submission.py`（`COMMUNITY_DB=1` 时书籍卡和文章写库，不开 issue、不碰 GitHub，查重 / 限流 / 已拒绝都读库；关着时和以前一样；地址类仍走 GitHub）；`GET /api/submit?status=<id>&token=<t>`；`communityapi.py` + `api_routes/community.py` + 路由（后台：list / get / decide / takedown / restore / stats，沿用管理密码会话，拒绝会被记住，申诉成立会清除）；后台页新增“投稿库”标签。
  - 页面（`claude/submit-v2`）：提交成功后保存 `{id, token, title}`，书架卡显示真实状态（审核中 / 已通过正在上架 / 已上架 / 没有通过（悬停看原因）/ 申诉中 / 已下架）；书籍卡也能按标题认出“已列入”；没有 token 的旧记录两周后自动忘掉。
  - 验证：新增测试 49 个，在内存存储和**用户本机 PostgreSQL**（独立库 `zt_community_test`，含两个线程同时决定只有一个生效）上都通过；相关 9 个测试模块 206 个，只剩基线上就有的 4 个失败（test_submission 2、test_records 2），没有新增；后台新标签在真实页面上走通（看全文和审计、拒绝写原因、通过、分组）。页面这边只做了便宜检查（重名函数、语法、`git diff --check`）和加载检查，书架卡各状态徽章没有在真实提交流程里点过（需要阶段 C 的整条链路）。
  - 还没做：审核（阶段 B）、发布和下架到前台（阶段 C）、作者全文（阶段 D）。现在打开开关，书籍卡和文章会进库、能在后台看到和决定，但**通过后不会出现在前台**，所以开关要等 C 完成再开。
  - 用户要做的（阶段 A）：无。等 C 完成时在 Neon 里执行 `016_community.sql`，再把 `COMMUNITY_DB` 设为 1。
- 11-27 **阶段 B、C、D、E 做完（开关 `COMMUNITY_DB` 仍然关着）**，用户说“继续所有的，完成后给我预览”：
  - **B 审核**（服务 `review_ai.py`）：预检（对审核员喊话的文字按垃圾处理，不调用模型）→ 裁决缓存（同一内容不重复花钱）→ 一审 → 拿不准则二审（读更多文本）→ 规则（`decide`：通过要“模型说通过 + 置信度 ≥ 0.8 + 各项风险 ≤ 1”，拒绝要“模型说拒绝且有把握，或严重风险”，其余是拿不准）→ 二审后仍拿不准进人工；失败按 1、5、30 分钟重试，第四次进人工；每日预算 `REVIEW_DAILY_MAX`（默认 300）用完就保持待处理，绝不因没钱而通过；申诉由深度模型重读一次，成立 → 通过，否则 → 人工终审；通过的按 5% 抽检（后台“抽检”分组）；模型是任何 OpenAI 兼容接口（默认 DeepSeek，变量沿用 `SOURCE_REVIEW_*` 的命名，`REVIEW_*` 优先；深度模型默认和快模型同一个，`deepseek-reasoner` 对严格 JSON 输出的支持没验证过，所以没当默认）；`REVIEW_PROVIDER=mock` 是规则版替身，用于测试和本机预览。触发：`/api/community` 的 `sweep`（带 `COMMUNITY_SWEEP_TOKEN`）每次审核几秒；`.github/workflows/community-sweep.yml` 每 10 分钟调一次；`REVIEW_INLINE=1` 时提交当场审核。后台新增“立即审核”和“抽检”。
  - **C 发布和下架**（`community_books.py`）：通过即上架（公开前缀，最后写清单）；下架立刻删公开文字（暂存留着，恢复就是复制）；`GET /api/community?items`（读者投稿叠加进目录的条目）、`?card=<id>`（信息页，所有字符转义）；页面把它们并进 `directory.json` 的条目（`mergeCommunity`），书籍卡 / 文章 / 作者的书各按自己的方式打开；浏览器每次重新核对清单，只有 Vercel 的 CDN 缓存一分钟（`Vercel-CDN-Cache-Control`；一开始用 `stale-while-revalidate` 让浏览器先给旧清单，预览里撞上了，已改）。
  - **D 作者全文**：`objectstore.py`（R2 的 S3 接口，或本地目录）；上传按章分块（`upload_init / upload_part / upload_complete`，最多 800 章、250 万字、一章 12 万字）；暂存区不公开；`/api/book?b=community:<id>&c=<n>` 从对象存储读，读路径不碰数据库；页面“上传全文”窗口（txt / md，UTF-8 或 GBK，按“第N章 / Chapter N / # ”切章，没有标题就每约 6000 字一段），“我上传过的书”列表和申诉；阅读器读到章中 20 秒后一次预取后面两章。
  - **E**：书籍卡和文章在新流程里不再开 GitHub issue（开关打开时）；地址类（订阅源 / 网站 / 仓库）仍走 GitHub，因为要抓取登记。
  - 验证：相关 14 个测试模块共 463 个，只剩未改动分支上同名的已知失败 9 个（test_submission 2、test_records 2、test_bookapi 5）；新增测试：`test_community`（含 PostgreSQL）、`_submit`、`_admin`、`_review`、`_books` 共 100+ 个；PostgreSQL（用户本机，独立库）上存储层和提交层 53 个全过；本机预览（真 PostgreSQL + 本地目录当对象存储 + 规则版审核）里在真实页面上走通：作者书上架并按章读（预取后两章）、文章和书籍卡出现在“精选文章 / 精选读物”（读者推荐标）、文章在阅读器里读出来、上传 3 章的书自动审核上架、广告书被拒并显示原因、申诉后转人工、后台“立即审核 / 已上架 / 已拒绝 / 抽检”。
  - **没验证 / 没做**：真实的 DeepSeek（模型调用只用本机假的 HTTP 服务测过请求格式和密钥不外泄）；真实的 R2（只用假客户端测）；Neon（用的是本机 PostgreSQL）；章末无缝续读（做的是预取，没做同页续读）；文字的近似重复检测（现在靠完整指纹 + 标题 / 作者 / 简介相似）；每日导出到 git 的备份；EPUB / PDF 上传。
  - 用户要做的：见最终说明（Neon 执行 `016_community.sql`；Vercel 环境变量 `COMMUNITY_DB=1`、`REVIEW_API_KEY`、`COMMUNITY_SWEEP_TOKEN`、R2 的四个变量；GitHub 仓库 secret `COMMUNITY_SWEEP_TOKEN`；部署）。合并顺序：submit-routing（两个仓库）→ submit-v2。

### codex

## 4. 合并记录

- 合并顺序：11-27 用户说“合并”。页面仓库：`claude/submit-routing` → `claude/submit-v2`（叠在它上面，已含当时的 master）→ `claude/ux-fixes`（先把 master 并进分支，无冲突），三个都快进到 master `0621d76`；master 文件夹里用户本地的 `index.html` 一行（`accountAuth.configured=true`）先暂存、合并后还原。服务仓库（shelf-directory）：`claude/submit-routing` → `claude/submit-v2`（先并 master，无冲突）快进到 master `9573d053`；`.env.example`、`authapi.py`、`sampler.csv` 是别人未提交的，没动。
- 合并后的测试结果：服务：相关 21 个测试模块 676 个，合并前后都只剩 9 个基线上就有的失败（test_submission 2、test_records 2、test_bookapi 5）；PostgreSQL 上存储层和提交层 53 个全过。页面：浏览器测试 14 个（`s_submit_sections`、`s_dir_cards`、`s_gallery`、`s_artist`、`s_watchrow`、`s_dir`、`s_books`、`s_bookcards`、`s_shell`、`s_mobile`、`s_first`、`s_hot`、`s_search_scope`、`s_sections`），与干净 master 上的基线逐行对比：体验修补最初多出 14 行失败（图集分组芯片多了“换一批”图标、默认顺序被随机扰动），已改（图标不算分组、默认顺序保持稳定，只有按了“换一批”才扰动；推荐页的三张拼图仍按天轮换；测试同步并新增一条检查），重跑后 0 行新增，其余 `s_gallery` 的 5 行（高清锁定，需要原始夹具）与基线相同。
- 删除的分支和 worktree：页面：分支 `claude/submit-routing`、`claude/submit-v2`、`claude/ux-fixes` 和它们的 worktree（以及临时的 `_tmp-base`）；服务：分支 `claude/submit-routing`、`claude/submit-v2` 和两个 worktree。没推送、没部署；`COMMUNITY_DB` 仍关着。
