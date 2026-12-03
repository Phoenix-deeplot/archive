# 热点事件证据与影响分析（2026-12-03）

状态：Codex 在两个 codex/recommendation-v1 worktree 实施；不合并、不推送、不部署。

## 目标

把“今天发生什么”扩展为可追踪的事件进展：报道来源、证据状态、政治/科研进展、市场同期表现，以及带引用的 AI 摘要。明确区分报道、可追溯证据和推断；不把转载数量当可信度，不把市场同期变化说成因果。

## 分工与文件

- 服务端：hotapi.py、新建 hotintelligence.py / hotmarket.py、api/router.py、新建受保护的事件分析和行情刷新路由、migrations/019_hot_event_intelligence.sql、.env.example、服务端 HANDOFF。
- 前台：index.html 展开事件卡片详情，展示时间轴、来源关系、证据状态、行情指标和 AI 引用；保留旧 items[] 回退。
- 当前同一 Codex 任务维护前后台各自 worktree；不得碰主目录或其他 worktree。

## 接口约定

GET /api/hot/events 保留已有字段并可选增加：

- timeline[]: {id, at, time_basis, kind, status, actor, title, summary, sources[]}。类型包括 report、political_action、research、market_observation、analysis；非报道节点须有引用来源。报道/模型提取一律标记 reported，除非经人工审核改状态。
- evidence: 来源域名数、相似标题簇数、可解释标签。标题簇只是重复报道去重启发式，不叫独立证据或可信概率。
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
