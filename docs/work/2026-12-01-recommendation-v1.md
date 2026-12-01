# 推荐首页第一阶段（2026-12-01）

状态：开发中

## 1. 任务清单（用户）

- [x] 开新分支着手推荐算法实现，并给出 check 标准与步骤。
- [ ] 接入公共内容条目和推荐首页，记录曝光及有效反馈。

## 2. 规划（Codex）

### 分工

| 任务 | 负责 | 分支 / worktree | 会改的文件 | 不许碰 |
|---|---|---|---|---|
| 推荐 API、存储和事件 | Codex | `codex/recommendation-v1` · `C:\Users\Wu\.codex\worktrees\recommendation-v1-backend\shelf-directory` | 路由、推荐模块、迁移、定向测试 | 密钥、线上服务、用户未提交文件、部署 |
| 首页推荐与事件回传 | Codex | `codex/recommendation-v1` · `C:\Users\Wu\.codex\worktrees\recommendation-v1\my-archive` | `index.html`、E2E 定向测试 | `converted/`、manifest 及其他已有用户修改 |

### 接口约定

- `GET /api/recommend?module=featured&limit=20&offset=0`：只返回公开、启用推荐且未隐藏的运营目录条目。响应 `{ok, items, next_cursor, request_id, strategy_version}`；条目带 `content_key/title/summary/kind/language/url/cover/tags/reason`。`next_cursor` 是下一页的 offset 字符串。
- `POST /api/recommend`：推荐事件批量写入 `ops.recommendation_events`；事件带 `event_id/request_id/position/strategy_version/anon_id/session_id/content_key/event_name/occurred_at`，单批 1–50 条。事件仅限曝光、点击、收藏、有效阅读、播放和不喜欢；重复 event_id 幂等。
- 前台首页异步请求推荐候选，使用已有本地画像做轻量重排；接口失败继续显示当前 `dirHomeHTML` 排序。
- 公共目录身份使用现有 `content_key`；不将私人订阅或个人阅读记录上送服务端。派生特征单独存储，不放进会被目录同步整列覆盖的 `metadata`。

### 验收

- 服务端：GET 参数及分页边界校验；隐藏/禁推荐/下架条目不返回；POST 事件字段验证、哈希匿名 ID、幂等写入及超限拒绝有定向单测。
- 前台：推荐返回后调整首页顺序；空列表、断网和服务错误保持现有 UI；曝光需可见至少 1 秒，点击/成功收藏记事件；事件携带展示位置与策略版本。有效阅读与播放尚未接入。
- 检查：运行受影响服务端单测、前台 `syntax_check.py` / `dup_funcs.py`、定向浏览器测试、`git diff --check`。不运行全量历史长套件。
- 按时间切分候选日志检查，比较基线与推荐结果的有效消费率、收藏率、负反馈率和内容重复率；无生产流量前只验行为正确性，不声称推荐效果提升。

### 步骤

1. 在两个仓库各自 `codex/recommendation-v1` 上实现和提交。
2. 先落数据库迁移和 API/事件定向测试，再接首页与浏览器测试。
3. 执行以上 check，记录实际结果和未覆盖范围。
4. 分支保持待审；不合并、不推送、不部署。

### 风险和要避开的冲突点

- `ops.content_items` 当前只覆盖运营同步进公共索引的内容；首版范围依赖该索引，读者私有订阅仍留在浏览器。
- 热度按内容类型/来源归一化；发布时间与首次发现时间分开，避免旧热榜条目冒充新内容。
- PostgreSQL 是否安装 pgvector 未核实，本阶段不依赖向量扩展；先用已有标签/文本信号，向量召回待确认部署能力与模型。

## 3. 进度

### Codex

- 已创建前台分支 `codex/recommendation-v1`。后台仓库仍有 master 上既存用户改动，实施前须在干净 worktree 开分支。
- 已在两个独立 worktree 开同名主题分支；预览使用本地假目录和假推荐接口。
- 服务端已修改 `recommendationapi.py`、`api_routes/recommend.py`、`api/router.py`，新增迁移 `018_recommendation_events.sql`；前台已修改 `index.html` 与预览假服务。未应用迁移到线上。
- 定向服务端 `tests.test_recommendation tests.test_api_router` 共 14 项通过；前台定向浏览器 3 项通过；语法、重复函数与两仓库 `git diff --check` 通过。
- 预览：`http://127.0.0.1:8926/`；本地假服务 `http://127.0.0.1:8946/api/recommend?module=featured`。预览演示推荐顺序和曝光事件，服务端真实数据库连接尚未验收。

## 4. 合并记录

- 两个主题分支均已合入各自最新 `master`；尚未合回主目录 `master`。主目录有用户未提交改动，须保留。
- 未推送、未部署。

## 5. 2026-12-01 评审与机制

- 服务端从 `ops.content_items` 联结 `ops.programs`，排除下架、暂停、隐藏和运营关闭的条目；按栏目类型与可选标签过滤，按发布时间倒序返回。`reason` 只是展示说明，不参与排序。
- 公共目录同步现在默认允许订阅源参与候选；显式关闭仍有效。对最新静态目录核算，1,244 条条目都符合候选资格。当前本地连接的运营表为 0，尚未实际同步。
- 首页“今日推荐”在前台限制最近 72 小时、跳过已读/不喜欢，并限制每来源 1 条；服务端顺序只作用于这一栏。“精选”继续使用前台已有的热度、时间、运营权重与本机兴趣排序。
- 事件只记录服务端实际排序且显示在“今日推荐”的卡片；可见面积至少 50% 持续 1 秒才记曝光。GET 不共享缓存，避免多个读者共用 request_id。
- 这仍是时间排序基线，不包含向量召回、学习排序或 A/B 分流；有效阅读和播放事件未接通，不能计算相对效果提升。后端定向 30 项、前台定向浏览器 4 项、语法和重复函数检查通过。
