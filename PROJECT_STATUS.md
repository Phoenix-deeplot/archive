# 知树阅读：公共进度与问题状态

## 2026-12-05 Adsterra 广告位置调整（已本地合并）

- 用户反馈广告已能显示，要求恢复原桌面与移动端预留位置。`codex/adsterra-preview` 已把单个 Native Banner 从横跨整行改回原布局：≥1900px 右侧约 260px 固定栏；其余宽度在信息流第 8 条后占一张原尺寸卡片。保留单容器、单脚本；本地语法、重名和响应式断点检查通过。
- 用户反馈的真实广告显示尚未由本地复现（本地脚本仍加载失败）；位置调整按此前授权合入本地 master，未推送或部署。详见 [任务记录](docs/work/2026-12-04-adsterra-native-preview.md)。

## 2026-12-04 Adsterra Native Banner 本地接入（2026-12-05 已本地合并）

- 前台 `codex/adsterra-preview` 已改为单一广告容器、脚本只加载一次、内容流整行展示；脚本加载失败时不留空卡片。语法、重名函数和构建检查通过。
- 真广告验收未通过：Chrome 与内置浏览器的最小原始代码页均为空，Chrome `script.onerror`，本机 HTTP 请求脚本返回 Cloudflare 403。原因尚未定位到域名、IP、代理或平台规则之一。2026-12-05 按用户要求快进合并到本地 master（`5716e51`），未推送或部署；AdSense 页头验证脚本保留。详见 [本轮记录](docs/work/2026-12-04-adsterra-native-preview.md)。

## 2026-12-03 热榜推荐内容过滤与 AI 自动分析（已本地合并）

- 热榜“推荐”候选已排除微信读书、网络小说、公版书、音乐榜及 Google Trends；新闻和播客来源递补，平台热榜保留供用户主动查看。前台代码提交 `7ba231f`，浏览器定向验收 8/8。
- 后台 `POST /api/hot/events/analyze` 原本是唯一生成入口，因此生产环境仅配置 DeepSeek key 不会自动产生分析。现新增每日 UTC 00:00 的受保护热点刷新任务，刷新后分析今日焦点前 3 个事件；来源与市场观测哈希未变时读取数据库缓存，不再请求 DeepSeek。后台代码提交 `58bb0e86`，定向 37 项通过。
- 两项已合入各自本地 `master`，未推送、未部署。线上生效仍需后端部署、目标库迁移 019，以及在服务端配置 `CRON_SECRET` 和 `DEEPSEEK_API_KEY`；本轮未读取生产密钥或执行真实模型调用。详见 [本轮记录](docs/work/2026-12-03-hot-recommendation-filter.md)。

## 2026-12-03 热点事件脉络与 DeepSeek 预测（已本地合并）

- 今日焦点卡片现在明确提示“查看事件脉络”，点击进入独立详情页；时间线只保留进展、时间、相关参与方和来源链接，预测显示判断区间、依据、后续观察项及引用。
- 后端读取 `DEEPSEEK_API_KEY`，生成最多 3 条定性、有来源引用的条件预测；市场预测只接受已配置且有观测数据的资产。未接入访客 GET，生成通过受保护的 `POST /api/hot/events/analyze` 执行。
- 前台与后端 `codex/recommendation-v1` 已分别快进合并到本地 `master`（前台 `454a892`，后端 `1fc481f6`）；未推送、未部署。前台浏览器验收 7 项通过，后端 63 项通过，页面语法和重名检查通过。截图使用本地合成数据，见 [主题记录](docs/work/2026-12-03-hot-event-intelligence.md)。
- 初次实现时迁移状态未核验。2026-12-03 后续只读生产 GET 返回的两个事件均为 `analysis.status=not_generated`；根据后端状态分支，这证明迁移表可用，但 AI 分析缓存尚为空。用户反馈生产环境已添加 DeepSeek key；尚无 cron 执行日志或 DeepSeek 错误证据。行情仍需事件—资产映射和供应商配置。

## 2026-12-03 移动端返回交互与生产 AI 状态

- 事件详情的“返回今日焦点”已调整为便于拇指操作的主题按钮；移动端从左缘右滑可返回。E2E `s_hotintel.js` 9 项通过，包含右滑返回；手机预览图见 [移动端截图](devtools/e2e/shots/hot_event_intelligence_mobile.png)。
- 生产只读 GET `/api/hot/events?lang=zh&limit=5` 返回 2 个事件，均 `analysis.status=not_generated`，没有分析或预测；按后端状态分支，迁移表已就绪。该接口无法判断 cron 是否已部署/运行，也未发起模型调用。
- 推送尝试因 GitHub SSH host key 与 HTTPS TLS 连接失败未成功；前后端部署状态未改变。需要恢复 GitHub 连接后才能触发 Vercel 部署。

## 2026-12-03 统一 API 路由故障（后端本地修复）

- 生产 `/api/analytics/config` 日志显示 `Handler` 缺少 endpoint 的 `_send`。已定位为统一 router 直接用主 Handler 调 endpoint `do_*`，没有绑定 endpoint 自有辅助方法；同一问题也会让热点 Cron 刷新处理器缺少 `_run`，导致刷新/AI 分析无法启动。
- 后端在 `codex/hot-analysis-auto` 本地分支修复为分发前绑定 endpoint helper；需要部署后才能消除线上报错并验证 AI 生成。当前尚未推送/部署；GitHub SSH host key 与 HTTPS TLS 连接仍失败。

## 2026-12-04 热点 AI 触发成功但模型输出无效

- 用户手动触发刷新后 HTTP 200；生产事件 API 实际返回两个事件均 `analysis.status=error`、`error_code=invalid_model_output`，无 findings/predictions。更新时间约北京时间 09:17，证明任务触发过，但模型响应未被解析成合规的引用分析。
- 后端分支已改为容忍 JSON 前后说明文字并输出具体的安全解析错误码；前台事件详情在 `error` 状态显示明确失败提示。修复尚未推送/部署，不能视为线上已修好。

## 2026-12-01 推荐首页第一阶段（Codex 分支）

- 前后台 `codex/recommendation-v1` 已修改公共目录推荐接口、首页顺序和独立推荐事件入口；本地假数据预览在 `http://127.0.0.1:8926/`。
- 已连接本地 PostgreSQL 并实测接口 HTTP 200；所连接实例的 `ops.programs` 和 `ops.content_items` 均为 0，故尚无真实内容返回。迁移与目录同步未执行，线上效果未验证。
- 评审修复了订阅源默认不入候选池、回退卡片误归因、共享缓存复用 request_id 等问题。服务端定向 30 项、前台定向浏览器 4 项通过；推荐分支已快进合回两个本地 `master`，未推送或部署。
- 本版是发布时间基线，前台保留本机兴趣与热度排序；尚无向量排序、A/B 对照及有效阅读/播放事件，不能量化效果提升。详见 [主题记录](docs/work/2026-12-01-recommendation-v1.md)。

最后核对：2026-11-30（Asia/Shanghai），Codex。覆盖 my-archive 与 shelf-directory。本文是公共状态的唯一维护位置；后台 [PROJECT_STATUS.md](../shelf-directory/PROJECT_STATUS.md) 仅引用本文。

## 当前任务与授权

- 前后台共享知识文档接入已完成，Claude、Codex、Antigravity 共用入口。用户随后回复“继续”，确认由 Codex 执行业务修复规划。
- 业务任务顺序已定：先修 bug，再检查设计缺陷，最后新增优化功能。
- [业务修复规划](docs/work/2026-11-30-reader-submission-fixes.md) 已获用户确认，准备建立独立分支实施；不推送、不部署，合并另等用户明确要求。
- 本轮文档接入记录：[2026-11-30-context-sync.md](docs/work/2026-11-30-context-sync.md)。
- 12-01：Antigravity 的 `agy/ui-tokens`（UI 令牌与多级 tab 改版）在 5 个提交后停在「二级 tab 默认隐藏」这条反馈；DeepSeek Harness 按用户「PC 端不能只靠鼠标提示」补了静默圆点 + 唤醒胶囊，并统一了二级 tab 的颜色尺寸；用户 12-01 17:05 确认后把 9 个提交快进合并进本地 `master`（`3ed8ff4`），未推送、未部署。见 [规划](docs/work/2026-12-01-ui-tokens.md)。
- 12-03：精选书籍扩展——维基文库新增 26 本中文公版（1610 章，标题转简体并清洗）、豆瓣五类目录书 96 本（`catalog: true`，只跳豆瓣）、书单 16 → 21 个；页面加了 默认/可站内读/热度 的单按钮切换，公版封面重做，豆瓣封面走图片中转。`my-archive` 与 `shelf-directory` 都在 master，`agy/ui-tokens` 已全部并入；未推送、未部署。详见 [HANDOFF](HANDOFF.md)。

## 已核实的主线与分支

- my-archive/master：`5476690`，11-28 投稿 v3 合并记录；包含 `274fef2` 的书架全文投稿与图片处理，以及 `51f00ad` 的提交进度展示。
- shelf-directory/master：`43fab161`，包含 `51d5f485` 的全文托管能力查询与 `df4b2f29` 的 HTML/图片章节处理。
- 投稿 v2/v3、跨域预检修复和 11-27 体验修补已进入本机主线；见 [v3 记录](docs/work/2026-11-28-submit-v3.md)、[体验修补记录](docs/work/2026-11-27-ux-fixes.md)。
- 密码登录/加密文件同步已有主线合并提交（前台 `528e35a`，后台 `9579c71a`）；EPUB 同步后显示 Blob 的修复已有前台合并提交 `fddb48a`。不能用旧规划里“未开始”的文字推翻 Git 证据。
- 运营后台 `claude/ops-sandbox`、`claude/ops-pool`、`claude/ops-pool-r2` 仍有未合并提交；页面分支最近提交为 `85d0c6b`、`8f90d35`、`c9eeca3`。这是 11-20/21 的另一主题，不是 11-29 最后四项任务的开发分支。
- 应用壳分支 `claude/flutter-vs-react-native-5adcbb` 最近提交 `ffb58fb`；其中 `app/` 有 Android/iOS 工程，未据此认定已合并或发布。

## 线上状态：保留用户的新反馈

- 11-28 规划记载当时未推送、未部署、COMMUNITY_DB 关闭。这只是当时记录。
- 用户 11-29 后续明确说已经设置 `COMMUNITY_DB=1`，《我是成龙》审核通过，但“投稿库”界面没有显示。此反馈优先于上面的旧部署记录。
- 当前实际部署版本、连接的数据库、旧/新投稿归属尚未在线核实。不能再简单断言“空白是因为开关未开”，也不能声称所有本地修复已经上线。

## Bug：优先修复

- BUG-01 投稿库找不到已通过作品。状态：用户反馈，线上根因未确定。代码证据：`docs/admin/admin.js` 默认 `cmGroup='waiting'`，接口只按状态查询，新库不读旧 issue。需要分别验证“只看了待处理”“历史稿件在旧系统”与实际查询/部署问题；不能未经证据批量迁移或重审。
- BUG-02 中文书被标成英文。状态：已定位，未修复。`index.html` 的 `upRun()` 只检查第一章前 2000 字是否有汉字，英文版权页或空首章会误判，前端传来的语言又会优先用于公共条目。
- BUG-03 全文投稿后没有真实封面。状态：已定位，未修复。`community_books.public_item()` 的 `image` 固定为空串，上传协议未单独传封面；书架/EPUB 已有封面不等于公开条目有封面。
- BUG-04 书架 EPUB 转 HTML 丢图。状态：已定位默认路径，未修复。`epConvert()` 仅在 `opt.images` 开启时登记图片；普通阅读路径没有保留图片，和 v3 的投稿取图路径不同。
- BUG-05 EPUB 大量空行或空白页。状态：用户反馈，待夹具复现。已看到图片剥除与按文本判空的相关路径，但不能把推测写成唯一根因；需区分空章节与只有图片的有效章节。

## 设计缺陷：bug 后处理

- DESIGN-01 未完成上传。状态：代码路径已确认，完整复现待做。upload_init 创建 received 状态、done=false 的记录，next_at 延后 24 小时；审核入口没有完整的“上传完成”保护与过期暂存清理，可能占名额、空间并误入审核。
- DESIGN-02 平台中断后的审核重试。状态：已定位缺少统一上限的路径，线上重复扣费未观测。过期 screening 会重新领取，但中断恢复未完整执行次数上限；需覆盖并发领取、尝试计数、预算与申诉边界。
- DESIGN-03 已有内容去重和审核结果缓存，不能笼统说“每次扫描都调用模型”；但残缺上传、失败重试、发布失败与临时对象清理需要分别验证。
- DESIGN-04 下架后章节、图片、封面和 CDN 的一致性，以及恢复需要保留哪些对象，待专项验证。

## 最后增加的优化

- OPT-01 投稿管理按类型筛选、搜索、分页、数量和原始链接。目前每组默认最多 50 条，不能只过滤已取回的第一页冒充全库搜索。
- OPT-02 简单模式。用户已同意方向：栏目可多选或只选一个；书架和添加入口可选；手机导航随选择调整；单栏目直接进入；隐藏入口不阻止直接链接；始终保留设置与退出路径。
- 上述方向及完整实现规划已获确认；bug/设计验收前不先做界面优化。

## 测试证据与限制

- 11-28 合并记录：相关后台 12 个模块共 397 项，仍有 9 个历史基线失败（test_submission 2、test_records 2、test_bookapi 5）；PostgreSQL 存储/提交/订阅地址 91 项通过。此为历史记录，本轮未重新执行。
- 前台浏览器测试已经在 `devtools/e2e/`；历史失败包含缺失夹具或过时断言，不能把所有失败都当成产品 bug，也不能不复现就全部忽略。
- 本轮文档检查：14 份文档、49 个本地链接有效，两仓库 git diff --check 通过；前台发布筛选和后台内部文档位置检查通过；11 个原有业务/用户文件 SHA-256 不变。本轮没有运行业务回归。

## 工作区保护

- 本轮开始时前台已有修改：`index.html`、`manifest.js`、`manifest.json`、`converted/ft.json`。另有上一轮新增、尚未提交的业务修复规划。
- 后台已有修改：`.env.example`、`authapi.py`、四份 `docs/feeds/gal-wallhaven-*.xml`；另有未跟踪的 `sampler.csv`。
- 这些改动不得混入文档任务、覆盖或清理。Git 状态会继续变化，每次接手仍需重新核对。
