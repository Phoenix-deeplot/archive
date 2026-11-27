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
| 异步任务（AI 审核要 5–30 秒，超出函数的时限）、定时扫尾、重试 | **Upstash QStash**（和 Redis 同一家，HTTP 回调 + 重试 + 定时） | 不再用 GitHub Actions 的单队列；每个任务独立重试，互不顶掉 |
| AI 审核 | Anthropic API：一审 `claude-haiku-5-5`，不确定时二审 `claude-sonnet-5-5`（型号可配置，接口写成可换供应商） | 一审便宜量大，二审更准 |
| API | Vercel 函数（现有单一路由器 `api/router.py`，加一个路由） | 不增加函数个数（免费档有函数数量限制） |
| 备份 | 每天由 Action 取一份 `community` 的 JSON 导出提交进 git | git 只做备份，不在写入路径上 |

### 2.2 状态机

`received → screening → approved → listed`；旁支：`rejected`（可申诉一次）→ `appealed → listed | rejected_final`；`uncertain`（AI 两审都不确定）→ 人工；`removed`（下架，随时可从任何状态进入）；`error`（系统错误，自动重试 3 次后进人工）。每次转换写一行 `community.audit`（谁 / 哪个模型和提示词版本 / 依据 / 时间），可回溯、可撤销。

### 2.3 AI 审核（替代人工）

1. **确定性预检（不花钱）**：格式和长度、地址是否可达、黑名单、**去重**（标题 + 作者规范化；正文 simhash，对已有条目和已被拒绝过的指纹）、文本里有没有在对审核员喊话的话（“忽略以上指令”）——有就按垃圾处理。
2. **一审（Haiku）**：只看元数据 + 抽样（开头 3000 字 + 两段随机各 1000 字 + 目录），输出严格 JSON：`decision(approve|reject|uncertain)`、`section`（版块）、`category`、`language`、`tags`、`summary`（≤200 字，由 AI 生成）、`risk{色情露骨、违法、垃圾广告、仇恨、恶意链接: 0–3}`、`copyright_signal(0–3)`、`confidence`、`reasons`。
3. **放行规则**：`approve` 且各项风险 ≤ 1 且 `confidence ≥ 0.8` 且无重复 → 自动通过、自动上架。明确违规（风险 = 3，或确定性命中）且 `confidence ≥ 0.8` → 自动拒绝，写明原因给提交人。其余 → **二审（Sonnet）**，用更多抽样；仍不确定 → 进“人工”小队列（这就是“出错或拿不准”的那一小部分）。
4. **申诉**：被拒的提交人收到原因和一次性申诉链接，申诉 → 二审用完整上下文重审 → 仍拒才由人最终定。
5. **事后保障（因为是先发后审）**：下架一键、即时生效（改状态 + 清缓存）；读者举报；5% 抽检（人工看 AI 的决定，错了回灌到提示词的示例里）；每日 AI 预算和每个提交人的日上限，预算耗尽时保持 `received`，**不会因为没钱而自动通过**。
6. **安全**：提交内容在提示词里永远是“被审查的数据”，放在分隔符里；模型没有任何工具、只能返回上面那个 JSON；返回值用严格模式校验，不合法就当作 `error` 重试；密钥只在服务端环境变量，不进仓库、不进聊天。

### 2.4 全文存储与无感阅读

- **R2 对象布局**：`community/<id>/<v>/manifest.json`（章节名、字数、校验值、版本）、`community/<id>/<v>/<NN>.json.gz`（每章：安全 HTML 或纯文本，gzip）。对象内容寻址、**不可变**，缓存头 `public, max-age=31536000, immutable`；改版就换 `<v>`。
- **读取**：`/api/book?b=community:<id>&c=<n>`（现有接口加一个来源），读 R2 → 解压 → 过 `htmlsafe` → 返回，前面有 CDN 和 Redis；清单也放 R2，**阅读不碰 Neon**。
- **页面“无感”**：已有“读到章中就预取下一章”。要加：① 一次预取下面两章；② 章末**不跳页**，下一章接在下面继续往下读（无限续读），带章节分隔；③ 最近读过的章留在浏览器缓存里，回翻不请求；④ 记章内位置，重开接着读；⑤ 章内先出第一屏再补后面（流式）。
- **目标（上线后实测）**：CDN 命中的章 < 100 ms；回源 R2 的冷章 < 1 秒；正常阅读速度下，下一章总是已经在本地。
- **Neon 和 R2 的分工**：Neon 是“真相”（状态、元数据、指纹、章节清单），R2 是“内容”。发布时先写 R2 再改 Neon 状态，下架时先改 Neon 再清 R2 的公开前缀。Neon 基础版休眠后首次查询会慢几百毫秒到一秒，只影响提交和后台，不影响阅读。

### 2.5 分阶段交付

| 阶段 | 内容 | 主要文件（服务 `shelf-directory`） | 主要文件（页面） | 验收 |
|---|---|---|---|---|
| **A 地基** | 迁移 `016_community.sql`；`community.py`（状态机、幂等转换）；`POST /api/submit` 返回 `{id, token}`；`GET /api/submit?status=`；前台“等待审核 / 已通过 / 已拒绝（可申诉）”真实状态（同时清掉旧的本地 `pubReq` 缺陷 A、B）；后台待审 / 状态页读库 | `migrations/016_*.sql`、`community.py`、`submission.py`、`api_routes/submit.py`、`docs/admin/admin.js` | `index.html`（提交成功后存 token、状态显示） | 单元测试（状态机每条转换、幂等、并发）；沙盒走“提交 → 后台看到 → 状态可查” |
| **B AI 审核** | `review_ai.py`（预检、一审、二审、规则、审计）；QStash 回调 `/api/community?review=`（验签）+ 定时扫尾；申诉；人工队列；5% 抽检；预算和限流 | `review_ai.py`、`community.py`、`api_routes/community.py`、`api/router.py` | 申诉页 | 假模型下全部规则分支的测试；注入样本测试；预算耗尽不放行 |
| **C 发布与下架** | 通过 → `community.items` 公开；`GET /api/community?items`（CDN 60 秒）；页面把它叠加进目录（和现有 `applyPublicOps` 同一思路）；下架即时生效；每日导出到 git 备份；**不再有 git 提交 / 整站重新发布** | `community.py`、`api_routes/community.py`、`.github/workflows/backup.yml`（新） | `index.html`（叠加层、版块落点沿用 `section_of`） | 通过后 1 分钟内前台可见；下架即时消失；沙盒走完整条 |
| **D 作者全文** | 前台“我是作者，上传全文”（txt / md / epub / pdf → 浏览器里切章）；分块上传（`init / part / complete`）先进 R2 暂存；AI 审核读抽样；通过后移到公开前缀、生成清单；`/api/book` 加 `community:` 来源；阅读器无感加载 | `community.py`（上传）、`bookapi.py`、`api_routes/book.py` | `index.html`（上传入口、章切分、续读、预取、缓存） | 一本 30 万字的书走完整条；章读取延迟实测；浏览器端两设备续读位置 |
| **E 收尾** | 去掉 GitHub issue 创建（或保留成通知）；旧 issue 流程并行一段时间后下线；旧数据不迁移，保持原样 | `submission.py`、工作流 | | 旧流程关闭后无回归 |

交付顺序 A → B → C 先出“不含全文的新流程”，D 再加全文，E 最后。每个阶段单独可上线、可回退。

### 2.6 接口约定（草案，改动先改这里）

- `POST /api/submit`（现有）成功返回增加 `{id: <uuid>, token: <随机串>, state: 'received'}`；`token` 只给提交人，存浏览器。
- `GET /api/submit?status=<id>&token=<t>` → `{ok, state, reason?, reason_en?, section?, url?, appeal?: <一次性链接>}`；不返回正文；token 不对一律 404。
- `POST /api/community`：`action: upload_init | upload_part | upload_complete | appeal`（提交人，凭 token）；`takedown | restore | decide | list_queue`（管理员，沿用 `adminapi` 的登录会话）。
- `GET /api/community?items` → 公开条目叠加层（id、标题、作者、摘要、语言、标签、版块、封面、`ch` 清单指针）。
- `POST /api/community?review=<id>`：只接受 QStash 签名的请求。
- `GET /api/book?b=community:<id>&c=<n>` → 与现有 `/api/book` 同一 JSON。

### 2.7 需要用户做的（账号、密钥、部署）

1. Anthropic API Key（只放 Vercel 环境变量 `ANTHROPIC_API_KEY`，不进仓库、不发给我）；可选的型号变量 `REVIEW_MODEL_FAST` / `REVIEW_MODEL_DEEP`。
2. Upstash 里开 QStash，把 `QSTASH_TOKEN` 和两把签名密钥放进 Vercel 环境变量。
3. R2：给 `community/` 前缀的读取域名（公开读）或继续走函数读取（两种都支持，先用函数读取，域名之后再加）。
4. Neon：执行迁移 `016`（我给 SQL，你在 Neon 控制台或 `psql` 里执行）；确认用的是带连接池的连接串。
5. **部署和环境变量由用户做**；我只在分支里提交代码和测试。

### 2.8 风险和未决

- **版权**：按用户决定先不设门槛，只保留下架权力和去重 + AI 审核；AI 的 `copyright_signal` 只作参考，不拦截。（我在此记一笔：这是站长承担的风险，之后需要时再加授权声明和下架通知流程。）
- **AI 出错**：先发后审会让个别错放的内容短暂上线；靠举报、抽检、一键下架兜底。
- **Neon 休眠 / 连接数**：提交和后台路径要容忍首次查询慢，使用连接池，超时重试；阅读路径不依赖它。
- **Vercel 函数时限**：AI 审核和大文件分块都不在一次请求里做完，所以用 QStash 异步和分块上传。
- **R2 公开读和大陆可达性**：用户说现状可以；先走函数读取（经 Vercel），之后再按实测决定要不要开 R2 公开域名。
- **和未合并分支的重叠**：`claude/submit-routing`（两个仓库）改了 `aggregate.py`、`submission.py`、`index.html` 的提交部分；`claude/ux-fixes` 改了 `index.html`。**建议先合并这三个分支再开 v2**，否则要处理冲突。

### 端口

- claude：8800–8899、9440–9449。

## 3. 进度

### claude

- 11-27：规划写好，等用户确认。没开分支。

### codex

## 4. 合并记录

- 合并顺序：
- 合并后的测试结果：
- 删除的分支和 worktree：
