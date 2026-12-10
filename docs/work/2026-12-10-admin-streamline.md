# 后台管理精简与两条业务线重构（规划 · 2026-12-10）

状态：已确认，开发中

## 1. 目标与两条业务线

将原 10 个顶栏 Tab + 7 个「运营」嵌套子 Tab 精简为 **7 个顶栏 Tab**，理顺两条业务线：
1. **线 A（订阅管理 → 栏目管理）**：总订阅池只管理 RSS/播客/视频频道等可订阅源（上架/下架/彻底删除/添加/筛选排序/同步用户池）；「栏目管理」拆成 **5 个独立子 Tab（热榜 / 精选文章 / 推荐 / 听什么 / 精选书籍）**，按各自真实数据源（平台 API、音乐 API+播客、RSS 混排、书单书库）差异化精细管理，并直接联动近 14 天数据分析异常提示。
2. **线 B（用户推荐管理 = 合并原投稿库 + 待审 + 已处理 + 用户推荐订阅）**：统一审核用户上传的订阅源、文章链接、图文、书籍小说，AI 初审后人工复核上架/下架/删除/权重/投放栏目与子版块；订阅源审核通过自动入总订阅池并触发采集。
3. **下线冗余模块**：移除「内容编辑（单篇 RSS 人工编辑）」「实验分析」「动态封面（Cover）设置」。

## 2. 分工与改动范围

- **后端 + 管理端 UI（`E:\Ztree\wt\claude-admin-streamline-sd`，分支 `claude/admin-streamline`）**
  1. `docs/admin/index.html`、`docs/admin/admin.js`、`docs/admin/admin.css`：
     - 顶栏收口为 7 个 Tab：`订阅管理 (subscriptions)`、`栏目管理 (channels)`、`用户推荐管理 (ugc)`、`数据分析 (analytics)`、`广告设置 (ads)`、`反馈 (feedback)`、`系统设置 (settings)`（同时保留兼容旧 `data-tab` 测试锚点或迁移测试）。
     - 「订阅管理」：整合 `已收录`/`来源`/`运营订阅池`，支持筛选/排序、上架/下架/彻底删除/添加/同步用户订阅池。
     - 「栏目管理」：5 个独立子 Tab（`热榜`、`精选文章`、`推荐`、`听什么`、`精选书籍`），分别管理平台 API 开关权重、音乐/播客双线、RSS 选源与可读性门槛、首页混排与热榜占比上限、书单/书目排序；顶部显示近 14 天高快跳/低完读异常源快捷降权/移出。
     - 「用户推荐管理」：合并原 `投稿库 (community)` + `待审 (pending)` + `已处理 (done)` + `用户推荐公共订阅源`，支持按类型（全部/订阅源/文章链接/图文/书籍小说）与状态（待审/已上架/已下架/已拒绝）筛选，支持投放栏目/子版块/权重配置与上下架。
     - 「广告设置」：去掉动态 Cover，只保留广告位开关、设备、位置、间隔、单页上限、生效页面。
     - 「系统设置」：合并翻译设置、邀请码与 AI Key/Token 管理。
  2. `opsapi.py` / `adminapi.py`：
     - 兼容现有 `ops` actions，补充 `channel_overview`（返回各栏目 14 天异常源提示）与 `batch_subscriptions`（批量上架/下架/同步用户池）辅助接口，保证未配 DB 时仍可降级展示静态目录与 GitHub 审核流。
  3. `tests/test_opsapi.py`：补充 `channel_overview`、`batch_subscriptions` 单测。

- **E2E 测试（`E:\Ztree\wt\claude-admin-streamline`，分支 `claude/admin-streamline`）**
  1. `devtools/e2e/tests/s_admin_streamline.js`：验证新 7 Tab 顶栏、5 个差异化栏目子 Tab、订阅池筛选/同步操作、用户推荐管理合并筛选（类型+状态）以及 `s_admin_retry` 回归。

## 3. 不许碰

- 不改 `docs/directory.json`
- 不改前台阅读器 `index.html`
- 不推送、不部署、不改线上环境变量

## 4. 验收

- 后端：`python -X utf8 -m unittest tests.test_opsapi tests.test_admin tests.test_community_admin tests.test_community_review tests.test_hot` 全通过。
- 前端 E2E：在 Claude 端口段（`8861` / `8862` / `9444`）跑 `s_admin_streamline.js` 与 `s_admin_retry.js` 全通过。

## 5. Codex 接续与接口约定（2026-12-10）

- 从两个 Claude 分支接续，在各自 `codex/admin-streamline` 工作树导入已提交代码和当时的未提交补丁，再合入最新 master。
- `/api/ops` 的热榜配置管理仅限管理员。沿用 `ops.channel_modules.config`，不改数据库结构。公开 `GET /api/hot` 可附带平台分类、顺序、今日精选开关和权重。公开 `GET /api/hot/events` 可附带 `analysis_visible`；关闭展示时不返回研判内容。生成开关同时约束定时和手动分析。
- 前台仅连接热榜配置和现有广告参数，使用相同栏目布局。订阅、反馈、广告、推荐预览及翻译的后台视图在服务端仓库修改。
- 反馈已处理状态继续存现有 Redis 反馈记录。订阅批量操作按真实 ID 执行，推荐订阅与公共空间分开。收录仍走现有 collect 工作流。

## 6. Codex 验收与交接

- Claude 原始实现：后台 `19deb4bd`，前台验收 `b726632`。未提交交接快照在 Codex 工作树中分别为 `8c858d75` / `cf20630`。
- 订阅池、添加和同步分开；批量操作使用勾选行 ID，公共收录与推荐订阅独立。用户推荐的订阅保留审核入口；旧 GitHub 申请和历史仍可访问。
- 热榜分类、顺序和今日精选权重接入读者页，AI 生成和展示可分别关闭。精选文章与推荐增加子页和候选预览。听什么管理关键歌单与榜单读取，播客节目权重影响读者端排序。
- 反馈分类及处理状态、现有翻译模块、广告页面与模块筛选均已接入。信息流采用配置的实际间隔，保留右侧栏。
- 后端单测 182 项通过，重点复跑 63 项通过。后台精简、旧审核重试、读者热榜三组 E2E 各 11 项通过。另验证广告间隔 6、模块限制、上限与分页偏移。
- 线上只读抽查微博、知乎、GitHub、Hacker News、热点事件、音乐主页、中国大陆播客榜和推荐候选有数据。热点事件首次请求超时，重测返回 2 条。
- 本地后台预览 `http://127.0.0.1:8965/admin/?repo=o/r` 使用合成数据。未合并到 master、未推送、未部署。

## 7. 用户补充（2026-12-10，Codex）

- 本轮修改服务端 `docs/admin/`、`opsapi.py` 和相关测试；前台 `devtools/e2e/` 增加有状态的全模块模拟接口和浏览器流程测试。仅修改现有 Codex 工作树。
- 广告字段兼容空值；平台热榜每行直接添加/移除精选；订阅每行三个滑动开关（推荐给读者、公共空间、启用）及独立删除按钮。
- 接口约定：沿用 `batch_subscriptions` 单 ID/多 ID 操作；暂停只改变启用状态，保留推荐/公共空间偏好，公共节目可见性由偏好及状态共同决定。同步页只保留推荐订阅同步，不再展示同步运营库；用户推荐页删除旧申请入口。
- 所有七个后台模块均提供可修改、可重新读取的合成数据；预览写入只在本地内存，不连接线上数据库或真实工作流。覆盖审核、添加/编辑/删除、分类权重、精选、广告、反馈、分析治理、翻译及邀请码流程；检查桌面/移动端和页面空值。端口沿用 8962–8965 / 9456。

## 8. 用户补充：目录资源上下架（2026-12-10）

- 后台 + 前台均在本工作树 `E:\\Ztree\\wt\\codex-admin-streamline`；配套 API 在 `E:\\Ztree\\wt\\codex-admin-streamline-sd`。不改数据库 schema，不触碰线上数据，不推送/部署。
- 资源：音乐歌单、音乐榜单、播客榜单、播客节目可以上架/下架；精选书籍中的书、书单、有声书可以上架/下架和软删除/恢复。资源管理不设推荐开关；读者端内容筛选仅依据上架状态与删除墓碑。个人私人收藏/播放记录不随公共目录下架而删除。
- 服务端接口约定（Codex 后端实现者 2026-12-10 确认）：`POST /api/ops` action=`catalog` 返回 `data:{items:[{type,id,name,name_en,enabled,deleted,source,...}],types:[...],warnings:[]}`；action=`save_catalog_item` 接受 `{type,id,enabled?,deleted?}`，成功返回保存后的行。type 固定 `music_playlist`、`music_chart`、`podcast_chart`、`podcast_program`、`book`、`booklist`、`audiobook`。前四类仅有 `enabled`；后三类支持 `deleted`，恢复墓碑时保留下架状态，UI 可显式传 `enabled:true`。默认 `enabled=true, deleted=false`；管理列表保留动态来源消失后的配置/墓碑。存储使用 `ops.channel_modules` slug=`catalog-settings` 的 `config.items`，无新 schema。
- 服务端负责筛选动态听什么资源、独立有声书/图书来源，并暴露公开 catalog 状态；静态 `docs/directory.json` 的书、书单需通过前台读取 `/api/ops/public` 状态过滤。该端点在公开配置故障时采用“静态目录照常、运营下架覆盖不可用”的回退，UI需如实显示错误，不伪造成功。
- 前端 `docs/admin/admin.js`：听什么榜单/歌单由只读测试清单改为可搜索、状态可见、上/下架切换；播客节目由“公共空间/推荐/权重”改为启用上下架；精选书籍拆书/书单/有声书清单，各支持上/下架和软删除/恢复，取消推荐操作。模拟服务和 `s_admin_streamline.js` 覆盖保存、重读持久状态、读者端过滤、已删除恢复与空清单错误。
- 图表评估范围：删去低决策价值、与这些资源生命周期重复的推荐权重；保留基于真实读者事件且能触发明确治理动作的 CTR×完读质量四象限。若样本不足，显示样本量/不足状态而不是将模拟值当生产结论；本轮不扩充新图表。
- 验收：后端 catalog 与各公共 API 的过滤/恢复/墓碑持久化单测；前台后台模拟浏览器验收；`node --check docs/admin/admin.js`、`python -X utf8 devtools/e2e/dup_funcs.py`、`python -X utf8 devtools/e2e/syntax_check.py`、`git diff --check`。分别更新前后台 HANDOFF，最终仍须用户单独说“合并”才合并两仓库。

### 补充验收

- 已修改：广告空名称、空配置和空行兼容；反馈列表原生 `replaceChildren(null)` 会显示文字 `null`，改为过滤空节点。
- 已修改：平台热榜行内添加/移除精选；订阅三枚独立滑动开关、编辑与独立删除；暂停保留偏好，恢复时同步公共节目状态。同步页删除运营库操作，说明自动同步并可检查读者端实际推荐目录。
- 已修改：删除用户推荐管理的旧申请入口及加载，保留当前投稿与读者推荐订阅审核。
- 已模拟验证：七模块种子数据与内存写入、刷新保留、重置；新公开订阅模拟 collect 后成为节目；推荐预览反映保存后的节目权重。翻译测试、模型审核和 GitHub 工作流均为本地模拟。
- 自动验收：`s_admin_streamline.js` 72 项浏览器检查；后端 `tests.test_opsapi tests.test_admin tests.test_community_admin tests.test_community_review` 94 项通过；JS 语法和 `git diff --check` 通过。无未捕获浏览器异常。
- 预览继续使用 `http://127.0.0.1:8965/admin/?repo=o/r`，演示密码 `fixture-password`。顶部可重置数据；服务重启也会恢复种子数据。启动命令见 `devtools/e2e/README.md`。
- 状态：仅本地 Codex 分支修改和验收，未合并、未推送、未部署。
