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
