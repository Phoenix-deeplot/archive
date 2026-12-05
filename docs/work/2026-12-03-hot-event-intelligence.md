# 热点事件证据与影响分析（2026-12-03）

状态：前后台实现已验收并快进合并到各自本地 `master`；未推送、未部署。合并提交：前台 `454a892`，后端 `1fc481f6`。

## 目标

把“今天发生什么”扩展为可追踪的事件进展：报道来源、证据状态、政治/科研进展、市场同期表现，以及带引用的 AI 摘要。明确区分报道、可追溯证据和推断；不把转载数量当可信度，不把市场同期变化说成因果。

## 分工与文件

- 服务端：hotapi.py、新建 hotintelligence.py / hotmarket.py、api/router.py、新建受保护的事件分析和行情刷新路由、migrations/019_hot_event_intelligence.sql、.env.example、服务端 HANDOFF。
- 前台：index.html 展开事件卡片详情，展示时间轴、来源关系、证据状态、行情指标和 AI 引用；保留旧 items[] 回退。
- 当前同一 Codex 任务维护前后台各自 worktree；不得碰主目录或其他 worktree。

## 接口约定

GET /api/hot/events 保留已有字段并可选增加：

- timeline[]: {id, at, time_basis, kind, status, actor, title, summary, sources[]}。类型包括 report、political_action、research、market_observation、analysis；非报道节点须有引用来源。报道/模型提取一律标记 reported，除非经人工审核改状态。
- evidence: 来源域名数、规范化相同标题簇数、可解释标签。标题簇按规范化后的完全相同标题计算，只是重复报道去重启发式，不叫独立证据或可信概率。
- claims[]: {id, text, kind, actor, action_state, occurred_at, evidence_status, sources[]}；AI 抽取候选，不得单凭模型确认事实。
- market[]: {asset, benchmark, unit, window, observed_return, expected_return, abnormal_return, status, source, updated_at}；不充分时返回不可计算原因。
- analysis: {status, findings:[{text, source_ids}], source_hash, updated_at}。每条判断都有可解析来源；缓存按输入哈希。

受保护的 POST /api/hot/events/analyze 单次限量处理事件，复用现有 OpenAI-compatible REVIEW_* 配置；只处理标题和已有短摘录，不下载正文。POST /api/hot/events/market-refresh 用 HOT_MARKET_REFRESH_SECRET 保护，支持 EIA 与可选 Alpha Vantage。调用预算/结果缓存必须在服务端生效。

## 方案及边界

- 数据迁移新增 source canonical/title cluster、claim/evidence、market observation/result、AI analysis 存储；迁移未应用前 GET 保留旧响应，不让热点页整体报错。
- WTI/Brent 使用 EIA 的 PET.RWTC.D / PET.RBRTE.D 日频现货序列；股票源使用需要密钥的可配置供应商。目标股票/基准必须显式映射，不自动猜测受影响公司。
- 股票使用估计窗口的 market model 计算 AR/CAR；能源先报事件窗口价格变化和历史波动标准化。没有准确事件时间、足够历史或匹配基准时明确返回 unavailable。
- 官方域/论文域只是来源类型候选；主张状态仍需证据关系。AI/科研作为事件相关报道单独标记，AI 对事件的生成解释另列。
- Reuters/WSJ 只处理用户可访问页面或获授权内容；不绕过登录、付费墙或验证码。

## 验收步骤

1. 服务端迁移可重复执行；缺少迁移/密钥时返回明确状态并维持旧热点卡片。
2. 热点含多条来源时，详情按时间显示来源节点；标题近重复聚类不会被标作“多家独立确认”。
3. AI 分析必须有有效来源 ID，重复 source_hash 不重复扣模型调用，超预算请求被拒绝。
4. 市场计算用固定示例序列可复核；缺少价格/事件日期/基准时不显示 0 或虚构结果。
5. 前台语法、重复函数、diff 检查通过；后端定向检查通过；本地预览核对桌面/移动详情。
6. 迁移不应用生产数据库；不合并、不推送、不部署。

## 实施结果（2026-12-03）

- 本地实现已完成：时间轴展示来源报道、政治/科研主张、行情观测和带引用 AI 分析；主张仍明确标作报道候选。来源域与标题簇只展示为证据线索，并显示样本范围，不提供未经校准的可信度百分比。
- 服务端新增迁移 019、受保护的分析/行情刷新接口、EIA 及 Alpha Vantage 适配器；AI 与行情刷新使用数据库 advisory lock 避免并发重复调用，分析还具备来源哈希缓存和每日上限。
- 前台事件详情可展开，提供中英文来源/时间/状态提示、市场窗口统计、免责声明及 AI 引用链接；移动端展示和桌面点击已用浏览器验收。
- 后端验证：`tests.test_hot_intelligence`、`tests.test_hot_market`、`tests.test_hot_events`、`tests.test_api_router` 共 39 项通过；变更 Python 模块 `py_compile` 通过。
- 前台验证：`devtools/e2e/tests/s_hotintel.js` 的 6 项浏览器断言通过；`dup_funcs.py` 无重复函数（1,026 个函数），`syntax_check.py` 与 `git diff --check` 通过。截图：`devtools/e2e/shots/hot_event_intelligence.png`（本地合成数据，不是线上内容）。
- 初次实现时数据库迁移未在线核验。2026-12-03 后续只读生产 GET 两个事件均返回 `analysis.status=not_generated`；后端实现仅在 `intelligence_ready`（迁移表可用）时返回该状态，因此生产迁移已就绪，但没有 AI 分析记录。定时触发代码尚未成功推送，部署端是否已运行 cron 需在 Vercel 日志确认。当前没有真实股价/油价数据。
- 前台代码提交 `445ed99`，后端代码提交 `98fcf50e`；均留在各自 `codex/recommendation-v1` worktree。不合并、不推送、不部署。

## 2026-12-03 后续：独立脉络页与 DeepSeek 预测

- 今日焦点条目改为明确的“查看事件脉络”按钮，点击后进入独立页面；时间线精简为关键时间、进展、相关参与方和报道来源，移除样本统计、内部时间依据与原始状态提示。
- 前台为预测展示情景、时间范围、定性可能性、判断依据、后续观察项和有效来源链接。后端优先读 `DEEPSEEK_API_KEY`，模型最多输出 3 条条件预测；不输出数字概率或目标价，市场预测只允许使用已配置且有观测值的资产。
- 生产页面读取分析结果，不会由访客页面触发模型。生成仍由受保护 `POST /api/hot/events/analyze` 执行，要求 `HOT_ANALYSIS_SECRET`；按输入哈希缓存并受每日预算限制。后续只读生产 GET 返回 `not_generated`，按服务端状态分支说明迁移表已就绪，但缓存还未生成。
- 验收：后端 `tests.test_hot_intelligence`、`tests.test_hot_market`、`tests.test_hot_events`、`tests.test_api_router`、`tests.test_community_review` 共 63 项通过；前台 `s_hotintel.js` 7 项通过；页面语法通过，1,031 个函数无重名；本地合并后复验通过。
- 预览截图 `devtools/e2e/shots/hot_event_intelligence.png` 为合成数据。前台本地 `master` 为 `454a892`，后端本地 `master` 为 `1fc481f6`。未推送、未部署；用户反馈生产环境已有 DeepSeek key，本轮未访问该环境，也未调用真实模型。

## 2026-12-03 后续：移动端事件页返回操作

- 事件详情“返回今日焦点”改为移动端至少 46px 高的主题按钮，带圆形返回图标、按压状态与触控优化；窄屏从屏幕左缘向右滑动也会返回详情前页面，仅在事件详情页、起点位于左侧 72px 内且位移满足阈值时触发。
- `devtools/e2e/tests/s_hotintel.js` 增加右滑返回验收，并输出手机视口截图 `devtools/e2e/shots/hot_event_intelligence_mobile.png`。
- E2E：热点智能详情相关 9 项通过（事件入口、内容、预测、移动宽度、按钮返回、右滑返回、推荐过滤）。
- 生产只读探测：`GET /api/hot/events?lang=zh&limit=5` 返回 2 个事件，二者 `analysis.status=not_generated`，均无 finding/prediction。按后端 `intelligence_ready` 分支，这证明迁移所需表存在；公开 GET 不能判断 cron 是否运行或模型调用错误。未触发模型请求。
- 推送尝试被网络阻断：GitHub SSH 提示 host key verification failed，HTTPS 也未完成 TLS 握手；代码仍是本地 worktree 状态，未部署。
