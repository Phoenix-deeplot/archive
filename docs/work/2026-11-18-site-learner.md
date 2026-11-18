# 站点学习器：通用算法 + 加工模板 + agent（2026-11-18）

状态：规划中（等用户确认）。用户 11-18 已同意方向（先做实验、实验阶段 robots 只记录、模板由我们自己的服务执行）；本文是细则，确认后才开工。

## 1. 任务清单（用户）

用户原话：

> 实际的我想要的是，类似我的 sitemap 那样，给出不同路径。比如我爬取一个网站平台，利用一个模板和算法，自动识别网页的结构，分栏，标签分类，作者或内容类型。然后在筛选和过滤后，给出采集选项，告诉用户应该可以采集什么 rss。我们的目的不是采集池的追加支持，而是一个通用算法 + 加工模板 + agent 辅助。

- [ ] 做一个“站点学习器”：给一个域名，自动得到“栏目、标签、作者、搜索、内容类型”的地图，和每个入口能不能变成订阅源。
- [ ] 先证明可行，再做减法：实验阶段 robots 不做硬拒绝，只记录。
- [ ] 给出有免费额度或低价的 agent 方案，并用实验比较。

## 2. 规划（Claude）

### 分阶段（每一阶段结束都停下来给用户看数字，用户说继续才进入下一阶段）

| 阶段 | 做什么 | 不做什么 |
|---|---|---|
| 0 | 不带 AI 的学习器（线下命令行）+ 测试集 + 指标报告 | 不改页面、不改线上服务、不写选项表 |
| 1 | 加 agent（命名、分类型、算法失败时提议选择器/接口），和阶段 0 比指标；免费模型和低价模型各跑一遍 | 同上 |
| 2 | 用户看完数字后决定：数字够好就另写规划（粘贴域名 → 学习 → 选项，学到的配方进选项表，标“自动学习”，走每日状态测试；页面上“没有来源时明确说没有”也在这一阶段做，因为它要改 `fsFind`，和 `claude/sub-wizard` 是同一块代码，等向导合并后做不会冲突）；不够好就停，保留已有成果 | 本文不规划 |

### 学习器的流程（阶段 0 的内容）

1. **取证**：首页、`robots.txt`、`sitemap.xml`（含索引里的前几个子文件）、导航里挑出的至多 6 个栏目页。每站总请求不超过 150，同一域名两次请求间隔不少于 2 秒。
2. **判断页面类型**：静态（有链接和正文）/ 空壳（脚本渲染，几乎没有链接）/ 被拦（418、403、验证页）。空壳和被拦只记录，不重试、不换 UA、不绕过。
3. **画地图**：把站内链接按网址形态归类（`/{n}` 数字、`/{slug}` 长名、查询参数名），统计数量和不同取值个数，配上页面上的文字，得到：栏目（有限个、有文字名）、标签/搜索词、作者/用户页、详情页（据此判断内容类型：文章/视频/图片/问答/论坛）。sitemap 的网址同样归类，用来补页面读不到的部分。
4. **候选入口**：每个栏目/标签/作者/搜索产生一个候选；对每个候选按优先级找“订阅源”：页面声明的订阅源 → RSSHub 路由或 Radar 规则（复用 `linkoptions`/`feedresolver` 的现有读取，不改它们）→ 站点的 JSON 接口（阶段 1 由 agent 从页面脚本里找）→ **HTML 列表模板**（找出重复的文章块，生成选择器）。
5. **执行验证**：每个候选的模板真实跑一遍：至少 10 条、每条有标题和链接、再换一个同类页（如另一个栏目）也能出条目，才算通过。不通过的只进报告，不给用户。
6. **输出**：JSON 报告（格式见下）+ 一段给人看的摘要。

### 加工模板（HTML 列表模板）

- 格式（只用 CSS 选择器的一个小子集：标签、`.class`、`#id`、后代空格、`@属性`）：

```json
{"adapter": "html", "url": "https://www.ifanr.com/category/product",
 "item": "div.article-info", "title": "a", "link": "a@href",
 "desc": "p", "time": "time@datetime", "encoding": "utf-8"}
```

- **只从选项表/学习结果读，不从用户输入读**；读取走服务现有的安全读取（`agg`：禁内网地址、超时、体积上限），解析用标准库 `html.parser` 自建树（服务现有 `readable.py`、`htmlsafe.py` 也这样做；`requirements.txt` 只有 `psycopg`、`Pillow`，**不新增第三方依赖**）。
- 不用 RSSHub 的 `/rsshub/transform/html/…`：网关 `api/rsshub.js`（Codex）故意拒绝路由里带网址（否则成了开放代理），不去动它。

### robots 与礼貌（实验阶段的做法）

- 配置 `LEARN_ROBOTS=record|respect|ignore`，实验默认 `record`：不因 robots 拒绝读取，但每个候选记 `robots: allowed|disallowed|unknown`。以后“做减法”就是改这个值，不用重写。
- 固定的底线（不随这个开关变）：UA 如实写成 `ZhitreeLearner/0.1`；两次请求间隔不少于 2 秒；每站不超过 150 次请求；遇到 418/403/验证页就停并记 `blocked`；不绕登录、验证码、防火墙；不换 IP/UA 重试。
- **线上服务（`agg`）读取别人网站时遵守 robots 的行为不变**；学习器是线下命令行，不是线上服务。哪天要让线上服务也放开，另行请用户决定。

### Agent（阶段 1）

- 位置：只出现在**学习阶段**（线下、每个域名一次、结果缓存进报告/选项表），**不在读者使用时调用**，所以成本是“每个新域名几分钱”，不是“每个读者每次”。
- 给 agent 的是压缩后的骨架（不超过约 6000 token）：导航链接、网址形态统计、一个列表块的 HTML 片段（截断）；让它输出 JSON；解析时不依赖 `response_format`，取第一个 JSON 对象再校验（同向导规划第 5 节）。
- 它做三件事：给入口起名并标内容类型；剔除噪音（关于我们、加入我们）；算法失败时提议选择器或接口地址。**它的任何输出都必须经第 5 步执行验证才算数。**
- 不引入 Dify/Coze 之类的平台：流程固定，自己写一个很小的调用函数（OpenAI 兼容协议）即可。
- 模型（2026-11-18 查官方页面；数字以开户时官网为准）：

| 角色 | 方案 | 费用 / 额度 | 备注 |
|---|---|---|---|
| 质量上限（实验用） | DeepSeek `deepseek-flash` | 无免费额度；输入（未命中缓存）$0.15–0.3 / 百万，输出 $0.6–1.2 / 百万（闲时半价，高峰是 UTC 周一至周五 01–04、06–10 点）；上下文 1M | 按每站约 18k 输入 + 3k 输出估，50 站约 $0.5（约 ¥3–4），每个新域名约 ¥0.07。国内外都能连 |
| 成本下限（实验用，也是上线首选） | 智谱 BigModel 免费 Flash（GLM-4.7-Flash 等） | 官方标为免费；并发据第三方说 1，官方没写 | OpenAI 兼容；`temperature` 不要用 0 |
| 备用 | Cloudflare Workers AI（如 `qwen3-30b-a3b-fp8`） | 每账号每天 10000 Neurons 免费；约每天 300–500 次调用 | 要关掉“思考”，否则 Neurons 变快 |
| 只能线下用 | Google Gemini（如 `gemini-3.1-flash-lite`、`gemini-3.6-flash`） | 官方页写有免费档，数字页面上没给 | 官方可用地区没有香港，**线上服务（Vercel 香港）会被拒**；免费档内容会被用于改进产品（学习的是公开网页，可接受）；只在 GitHub Actions 或有网络条件的本机用 |
| 备选 | OpenRouter `:free` 模型 | 20 次/分钟；累计充值不足 10 额度时每天 50 次，充值 ≥10 后每天 1000 次 | 免费模型清单会变；适合当临时备胎 |

  没采用：Groq（官方页只给了付费档额度，免费档要登录账号才能看，没核实）；硅基流动免费档只有 9B 级推理/翻译小模型，不适合做结构判断；阿里百炼、腾讯混元、火山方舟见向导规划第 5 节的排除理由。
- 变量（本机环境变量，不进仓库、不贴聊天）：`LEARN_AI_BASE_URL`、`LEARN_AI_API_KEY`、`LEARN_AI_MODEL`，对比用再加 `LEARN_AI2_*`。账号和密钥由用户自己建。

### 测试集和指标

- 测试集 `devtools/learn_set.json`：① 我们已有的 20 个平台（答案已知）；② 约 30 个新站：堆糖、图床/图库、设计站、新闻站、个人博客、论坛、问答、视频站、电子书/小说站各若干，其中至少 8 个是脚本渲染站、至少 4 个有防爬；名单由我先提出，用户过目后才跑。
- 指标：
  - M1 **找回率**：20 个平台里，我手写的选项有多少被学习器的候选覆盖（按入口形态比对）。
  - M2 **验证通过率**：候选里通过执行验证的比例。
  - M3 **可订阅入口数**：每站通过验证的入口数的中位数；有多少站至少 3 个。
  - M4 **边界分布**：静态 / 空壳 / 被拦 / 需登录 各占多少（这就是“通用”的真实边界）。
  - M5 **成本**：每站请求数、耗时、token。
- **建议的成功线（用户可改）**：静态站里 ≥70% 至少产出 3 个通过验证的入口；全部站里 ≥40%；M1 ≥60%；agent 版比无 AI 版有明显提升（M2 或 M3 至少高 10 个百分点）才值得带 agent。

### 分工

| 任务 | 负责 | 分支 / worktree | 会改的文件 | 不许碰 |
|---|---|---|---|---|
| 学习器、HTML 列表执行器、测试集、报告 | claude | `shelf-directory`：`claude/site-learner`（**从 `claude/sub-wizard` 开出**，因为要用 `recipes.py`、`linkoptions.py`，合并顺序在向导之后）· `E:\Ztree\wt\claude-site-learner-sd` | **新文件**：`sitelearn.py`（取证、地图、候选）、`htmlfeed.py`（模板执行器和选择器子集）、`devtools/learn_cli.py`、`devtools/learn_set.json`、`tests/test_sitelearn.py`、`tests/test_htmlfeed.py`、`tests/fixtures/learn/*`（几个站首页的小快照，去掉脚本和个人信息）、`docs/learn/`（报告） | `feedresolver.py`、`api/rsshub.js`、`opsapi.py`、`migrations/`、Codex 的分支；阶段 0/1 也不改 `feedapi.py`、`recipes.py`、`registry/recipes.json`、`agg` 的读取规则 |
| 规划进度、阶段报告 | claude | `my-archive`：`claude/site-learner`（只放本规划的进度，阶段 2 才可能改页面）· `E:\Ztree\wt\claude-site-learner` | 本文件的“进度”小节 | `index.html`（阶段 0/1 不改） |
| — | codex | 不参与 | — | — |

### 接口约定

- 学习结果（阶段 0/1 只落成文件，不进线上）：

```json
{"domain": "www.ifanr.com", "learned_at": "2026-11-18", "version": 1,
 "evidence": {"home": "static|shell|blocked", "status": 200, "bytes": 115542,
              "sitemap": {"status": 200, "locs": 84}, "robots": {"crawl_delay": null}},
 "map": {"sections": [{"label": "产品", "template": "/category/{slug}", "example": "https://www.ifanr.com/category/product", "count": 6}],
         "tags": [], "authors": [], "search": [], "content_types": {"article": 49, "video": 24}},
 "candidates": [{"id": "section-product", "kind": "section", "label": "产品", "type": "article",
                 "method": "declared|rsshub|json|html", "address": "…或 HTML 模板",
                 "robots": "allowed|disallowed|unknown",
                 "verify": {"items": 20, "with_title": 20, "with_link": 20, "stable": true, "ms": 900}, "status": "ok|failed|blocked"}]}
```

- 阶段 2 若进入产品，学习结果会转成现有选项表（`registry/recipes.json` 的 `options`）的一个新来源，字段另议，需要时改本节并通知 Codex（`feedapi.py` 的 `options`、`linkoptions.py` 已在向导规划里登记）。

### 验收

- 阶段 0：
  - `python -X utf8 -m unittest tests.test_sitelearn tests.test_htmlfeed`，只用离线快照，不连网；
  - 命令行演示：`python -X utf8 devtools\learn_cli.py learn www.ifanr.com`，在终端看到地图和候选；
  - 对测试集跑 `learn_cli.py batch`，生成 `docs/learn/report-<日期>.md`（指标表 + 每站一行 + 失败原因分类）。
  - 本阶段**没有页面预览**，用户看报告和命令行输出。
- 阶段 1：同一测试集再跑，报告里加“无 AI / 免费模型 / 低价模型”三列对比，附实际 token 和费用。

### 端口

- 本阶段不起服务。若需要，claude：8800–8899、9440–9449。

### 风险和要避开的冲突点

- 脚本渲染站和防爬站读不到：这是边界，不是缺陷，要如实统计。
- 站点改版会让模板失效；阶段 2 才处理（每日状态测试发现、agent 重新学习）。
- 学习器在选项表之外另起一套文件，阶段 0/1 不碰选项表，所以不会和向导分支冲突；阶段 2 合并时再处理。
- 线上放开 robots 有声誉和法律上的暴露，不在本规划范围，需要用户另行决定。

## 3. 进度

### claude

### codex

## 4. 合并记录

- 合并顺序：（在 `claude/sub-wizard` 之后）
- 合并后的测试结果：
- 删除的分支和 worktree：
