# 全站探针埋点、管理端数据可视化与热榜卡片流（2026-12-08）

状态：规划中

## 1. 任务清单（用户）

- [ ] 全站探针与数据埋点体系：覆盖所有页面、内容类型（文章/视频/图集/播客/音乐/书籍/笔记/热榜）、互动动作与栏目/订阅停留时长，满足**数据分析、算法推荐、运营和内容推广**。
- [ ] 管理后台数据分析与图表展示：在 `shelf-directory/docs/admin/` 新增「数据分析」标签页（严格遵守现有 CSP `script-src 'self'`，纯前端 SVG/Canvas 图表），提供趋势折线、栏目耗时对比、内容类型分布、互动漏斗、渠道来源与订阅转换榜单，以及零结果搜索词/高跳出源治理表。
- [ ] 热榜—推荐与平台榜单接入卡片流（Card Flow）：在 `热榜` 的「今日精选」与「平台热榜」点击条目时支持连续上下张卡片流切换（含 `#rCardStage` / `#reader` / `#embedDlg` 与移动端抽屉），保持 `1 / N` 位置条与返回正常退回热榜。
- [ ] 热榜全量探针接入：将 `热榜`（今日焦点、今日精选混排卡片与行、平台热榜展开条目及其卡片流跳出）接入统一埋点探针（不依赖实验开关才采集基础曝光/点击/停留/完读）。

## 2. 规划（Claude）

### 分工

| 任务 | 负责 | 分支 / worktree | 会改的文件 | 不许碰 |
|---|---|---|---|---|
| 全站统一 `Tracker` 探针、`热榜` 卡片流与热榜探针 | claude | `claude/telemetry-hotflow` · `E:\Ztree\wt\claude-telemetry-hotflow` | `index.html`, `devtools/e2e/tests/s_telemetry_hotflow.js` | `converted/`, `vendor/`, 已有未提交本地文件 |
| `021_telemetry_analytics.sql`、扩展 `analyticsapi.py` / `recommendationapi.py` / `adminapi.py`、管理端「数据分析」图表页 | claude | `claude/telemetry-hotflow` · `E:\Ztree\wt\claude-telemetry-hotflow-sd` | `migrations/021_telemetry_analytics.sql`, `analyticsapi.py`, `adminapi.py`, `recommendationapi.py`, `docs/admin/index.html`, `docs/admin/admin.js`, `docs/admin/admin.css`, `tests/test_analyticsapi.py`, `tests/test_adminapi.py` | 线上 Vercel 环境变量与数据库直连密钥 |

> 注：目前由单人（claude）串行覆盖前后端；若需并行拆给 codex，可在确认时拆出 `docs/admin/*` 与 `recommendationapi.py` 特征聚合任务。

---

### 总体架构设计（面向分析 / 推荐 / 运营推广）

1. **三合一采集底座（复用既有 `anon_id` + `analyticsapi.py` 隐私模型）**
   - 浏览器侧统一维护 `zt_hot_anon`（全站唯一匿名 ID）与 `zt_hot_session`（会话 ID，首次落地捕获 `entry_path`、`referrer_host`、`utm_source`、`utm_medium`、`utm_campaign`），继续遵守 `navigator.doNotTrack` / `globalPrivacyControl`，服务端使用 `HMAC-SHA256` 单向哈希存储 `anon_id_hash`。
   - 前端将分散的 `hotAnalyticsSend`、`recEvent` 与新增事件归并为轻量全局 `Tracker`（单个 `IntersectionObserver`、15s 可见心跳、`keepalive` + `pagehide` `sendBeacon` 批量上报；`statSend` 继续保留日计数兼容）。

2. **全链路 4 层事件**
   - **页面与栏目耗时**：`page_view` + `active_time`（覆盖 `discover` / `hot` / `listen` / `watch` / `gallery` / `books` / `articles` / `reader` / `card_flow` / `mine`，心跳携带当前 `module_slug`、`shelf_id`、`content_kind`）。
   - **曝光与推荐归因**：`item_impression`（可见 ≥50% 且 ≥1s，附带 `request_id`、`strategy_version`、`position`、`platform_id`、`program_id`）。
   - **互动与推广转化**：`item_open`（含 `open_from`: `card_body` / `title` / `card_flow_next` / `flow_drawer` / `hot_mix` / `hot_board`）、`engage_action`（`subscribe` / `unsubscribe` / `save` / `like` / `dislike` / `download` / `share` / `open_original`）、`search_action`（含结果数与零结果词）。
   - **消费深度正负样本**：`consume_progress`（文章/卡片流 `<3s` 快跳 vs `>=15s` 及 `25%/50%/90%` 滚动；音频起播、`>=60%` 完听、`<10s` 切歌；图集高清/连续翻页、视频全屏）。

3. **热榜卡片流（`热榜` → 混合卡片流）**
   - 在 `index.html` 中为 `hot` 视图新增热榜序列解析器 `hotReaderOrder()`：
     - **今日精选视图（`hot.view === 'mix'`）**：按 DOM 顺序收集 `#dirReco` 中的 `.hot-mix-card` 与 `.hot-mix-row`（赋予确定键值 `tmp:hotmix:<idx>` 或稳定 URL hash ID `tmp:hot:<hash>` 并缓存元数据到 `state.tmp`）。
     - **平台热榜视图（`hot.view === 'boards'`）**：按当前选中或展开的平台列表行收集 `a[data-hot-i]` 到 `state.visible`。
   - 更新 `hotOpenItem(e, r, p)` / `hotClick(e)`：站内可读正文、Rich 卡片、可嵌入视频或 `hot` 摘要均通过 `flowOpenItem(id, { push: true })` 进入统一卡片流（支持 `‹ 上一条` / `下一页 ›`、位置条、桌面/移动端卡片抽屉，以及回到热榜页时完整恢复滚动位置）；外跳无法内嵌的内容可在 `#rCardStage` 展示摘要与原站链接（保持普通外链/中键新标签不干扰）。
   - 同时为所有热榜卡片/行挂载 `data-analytics-key`、`data-platform-id` 与 `data-module="hot"`，默认开启基础曝光/点击/停留与卡片流深度探针（无实验开启时 `experiment_id='site-default'`、`variant='default'`）。

4. **管理端「数据分析」与可视化图表（`docs/admin/`）**
   - **UI 位置**：在 `docs/admin/index.html` tab 栏增加「数据分析」（`data-tab="analytics"`，需要密码模式连接 DB）。
   - **纯自研轻量图表（合规 `script-src 'self'`）**：
     - 顶部时间范围与维度筛选：`近 7 天 / 近 14 天 / 近 30 天` + 按端别（全部 / 手机 / 桌面）/ 语言筛选。
     - **KPI 概览卡**：活跃访客数（`anon_id_hash` 去重）、总会话数、人均单日停留时长、总曝光 / 点击率（CTR）、订阅/收藏总转化率、卡片流人均连刷数。
     - **SVG 多曲线趋势图**：按日展示活跃访客、有效停留（分钟）、订阅+收藏转化趋势（支持鼠标悬停显示当日明细）。
     - **横向柱状对比图（栏目耗时 & 内容类型偏好）**：对比 `discover / hot / articles / watch / gallery / listen / books` 的停留时长与点击转化；对比 `article / video / podcast / music / gallery / book / hot` 消费耗时占比。
     - **转化漏斗图**：曝光（Impression）→ 点击（Click）→ 有效消费（≥15s 或 ≥50% 进度）→ 互动转化（订阅/收藏/点赞）。
     - **推广渠道归因与运营治理表格**：
       1. 推广来源表（`utm_source` / `referrer_host`：访客数、人均耗时、转化率、次日留存率）；
       2. 订阅源 / 热榜平台吸粉与留存排行榜（按有效完读率 & 订阅转化率排序）；
       3. 高频「0 结果搜索词」清单与「高快跳率（<3s）内容源」治理建议。

---

### 接口约定

#### 1. `POST /api/analytics/events`（`shelf-directory/analyticsapi.py` 扩展）

- 请求体 `{ "events": [ ... ] }`（单批 `1..50` 条，保留既有字段兼容 `hot-layout-v1`，新增可选字段）：

```json
{
  "event_id": "uuid",
  "occurred_at": "2026-12-08T05:20:00Z",
  "event_name": "page_view | item_impression | item_click | item_open | active_time | engage_action | consume_progress | search_action | experiment_exposure",
  "experiment_id": "site-default",
  "variant": "default",
  "anon_id": "uuid",
  "session_id": "uuid",
  "page_space": "dir | mine",
  "module_slug": "discover | hot | articles | watch | gallery | listen | books | card_flow | reader | shelf",
  "content_key": "dir:... | hot:... | pic:... | local:... | ...",
  "content_kind": "article | video | podcast | music | gallery | book | note | hot",
  "shelf_id": "optional-shelf-id",
  "program_id": "optional-program-id",
  "platform_id": "optional-platform-id",
  "request_id": "optional-recommend-request-id",
  "strategy_version": "optional-recommend-version",
  "position": 1,
  "action_detail": "subscribe | save | like | dislike | download | share | open_original | card_body | card_flow_next |...",
  "progress_pct": 0,
  "active_seconds": 15,
  "result_count": 0,
  "query_tag": "optional-sanitized-search-or-col",
  "utm_source": "optional",
  "utm_medium": "optional",
  "utm_campaign": "optional",
  "referrer_host": "optional-hostname",
  "entry_path": "optional-pathname",
  "locale": "zh | en",
  "country_code": "CN",
  "device_class": "mobile | desktop | tablet | other"
}
```

- 约束与兼容：
  - 保留 `hot-layout-v1` 原 4 个事件写入与既有 `test_analyticsapi.py` 用例全通过。
  - 当前端未传 `experiment_id` / `variant` 时默认记为 `'site-default'` / `'default'`，不再被丢弃。
  - 禁止原始搜索词含 PII，单条字段设严格长度上限（`64..120`）与类型范围检查（`active_seconds` `0..900`，`progress_pct` `0..100`）。

#### 2. `POST /api/admin`（新增 `action: "analytics_dashboard"`，需要管理员 Bearer Session）

- 请求：`{ "action": "analytics_dashboard", "days": 14, "device": "all | mobile | desktop", "locale": "all | zh | en" }`
- 返回：

```json
{
  "ok": true,
  "status": 200,
  "data": {
    "range": { "days": 14, "from": "2026-11-25", "to": "2026-12-08" },
    "summary": {
      "uv": 0,
      "sessions": 0,
      "avg_active_seconds": 0,
      "impressions": 0,
      "clicks": 0,
      "ctr": 0,
      "engaged_consumes": 0,
      "conversions": 0,
      "retention_d1": 0,
      "avg_flow_depth": 0
    },
    "daily": [
      { "day": "2026-12-08", "uv": 0, "active_minutes": 0, "impressions": 0, "clicks": 0, "conversions": 0 }
    ],
    "modules": [
      { "module_slug": "hot", "uv": 0, "active_minutes": 0, "impressions": 0, "clicks": 0, "conversions": 0 }
    ],
    "kinds": [
      { "content_kind": "article", "opens": 0, "active_minutes": 0, "engaged_rate": 0, "conversions": 0 }
    ],
    "funnel": [
      { "step": "impression", "count": 0 },
      { "step": "click", "count": 0 },
      { "step": "engaged", "count": 0 },
      { "step": "convert", "count": 0 }
    ],
    "top_shelves": [
      { "shelf_id": "...", "name": "...", "clicks": 0, "active_minutes": 0, "sub_rate": 0, "quick_bounce_rate": 0 }
    ],
    "channels": [
      { "source": "direct | bing | wechat | utm:...", "uv": 0, "avg_active_seconds": 0, "conversions": 0, "d1_rate": 0 }
    ],
    "search_gaps": [
      { "query": "...", "searches": 0 }
    ],
    "hot_platforms": [
      { "platform_id": "...", "impressions": 0, "clicks": 0, "ctr": 0, "flow_hops": 0 }
    ]
  }
}
```

#### 3. 数据库迁移（`shelf-directory/migrations/021_telemetry_analytics.sql`）

- 扩展 `ops.analytics_events`（新增上述维度列及宽表索引，允许空值兼容旧行）并新增 `ops.analytics_daily_rollup` 预聚合表（或按天物化视图 + 定时刷新函数），同步更新 `cleanup_expired_events()` 保留周期（明细 90 天，日汇总 365 天）。
- `recommendationapi.py` 增加基于近 7/30 天 `analytics_events` 有效消费时长、完读率与快跳率的排序权重融合接口（供 `/api/recommend?module=personalized` 及质量惩罚使用）。

---

### 验收

1. **后端（`E:\Ztree\shelf-directory`）**
   - `python -X utf8 -m unittest tests.test_analyticsapi tests.test_adminapi tests.test_recommendation` 全量通过（含新事件校验、`analytics_dashboard` 聚合统计、推荐负向快跳惩罚测试）。
   - 在本地测试服务启动下打开 `/admin/`，登录进入「数据分析」页签：SVG 趋势折线图、栏目耗时柱状图、内容形态柱图、转化漏斗图、渠道归因表与订阅/热榜榜单无 CSP 报错、响应式无横向溢出。
2. **前端与热榜卡片流（`E:\Ztree\my-archive`）**
   - `devtools/e2e/dup_funcs.py`、`devtools/e2e/syntax_check.py` 通过。
   - 新增/更新 E2E 脚本 `devtools/e2e/tests/s_telemetry_hotflow.js`（以及跑通既有 `s_hot.js`、`s_hotpage.js`、`s_rich.js`、`s_card_flow.js`）：
     - 打开 `/hot/`（「今日精选」及「平台热榜」），验证页面进入上报 `page_view`、卡片曝光 ≥1s 上报 `item_impression`；
     - 点击热榜条目进入阅读器 / Rich 卡片 / 视频弹框，验证位置条显示 `1 / N` 且点击「下一个」或抽屉可在热榜条目间连续切换，返回 cleanly 回到 `/hot/`；
     - 验证点击收藏/喜欢/切换文章进度/15s 心跳/搜索无结果均批量进入 `/api/analytics/events`。
   - 预览端口：前端 `8810`、测试 rig `8820`/`8840`/`9444`。

### 端口

- claude：8800–8899、9440–9449；codex：8900–8999、9450–9459。

### 风险和要避开的冲突点

- **Vercel 匿名数据库吞吐**：前端必须防抖批处理（每 1.2s 或满 10 条发一次，`active_time` 仅 15s 心跳与 `pagehide` 发送），避免高频写入打爆免费额度 Postgres。
- **管理员端 CSP 限制**：`docs/admin/index.html` 禁止内联脚本与外链 JS（`script-src 'self'`），图表必须由 `docs/admin/admin.js` 原生构建 `<svg>` / `<canvas>`，并保留已有 `hot-layout-v1` 实验接口兼容。
- **热榜卡片流 ID 稳定性**：部分热榜行目前使用即时 `tmp:hot:...` 与 `tmp:rich:...`，接入 `flowOpenItem` 时需统一存入 `state.tmp` 并保证 `state.flowId` 与 `state.visible` 匹配，避免出现上/下一张错位。
- **`index.html` 词典行冲突**：`I18N.zh` / `I18N.en` 为超长单行，新增文案统一集中追加。

## 3. 进度

### claude

### codex

## 4. 合并记录

- 合并顺序：
- 合并后的测试结果：
- 删除的分支和 worktree：
