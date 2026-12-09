# 内容精选提纯、排序算法、CDN加速与无代理全链路中转（一期分层规划 · 2026-12-09）

状态：开发中（分层推进：Layer 1 源与过滤 -> Layer 2 排序与冷启动 -> Layer 3 中转/CDN/图片兜底与前端验证）

## 1. 任务清单（用户）

- [ ] 精选与推荐过滤改为「按是否实际可读/有正文」动态判断，不因原站登录限制错杀有全文/中转正文的内容
- [ ] 补充非技术类优质中英文源（人文、思想、非虚构长文、科技生活、科学艺术）
- [ ] 补充国外社交与舆论热点（Bluesky 官方 RSS、Mastodon RSS、Techmeme；X/Twitter 兼容可选 `RSSHUB_URL`）
- [ ] 重点升级推荐与精选排序算法（内容可读深度分、群体完读/快跳负反馈信号、热榜占比上限、冷启动即时重排）
- [ ] 打通无代理全链路中转与 CDN 加速（知乎问答/专栏中转解析 + 降级卡；正文外网图自动走 `/api/img`；`hotdetail`/`feedapi`/`imgapi` 补边缘 CDN 缓存头与 Redis 短缓存；阅读器预取提速）

## 2. 规划（Claude · 分层实施）

### 分工与分层

- **Layer 1（后端源扩充 + 中转解析 + CDN 缓存头）** — `E:\Ztree\wt\claude-content-quality-relay-sd` (`claude/content-quality-relay`)
  1. `registry/shelves.json`：补充已实测 `200 OK` 的非技术/文化/AI/国际热点免费 RSS 源：
     - 中文科技/文化/AI：`gcores`（机核网）、`qbitai`（量子位）、`solidot`（奇客 Solidot）、`ifanr`（爱范儿）、`geekpark`（极客公园）、`ruanyifeng`（阮一峰网络日志）
     - 非技术深度长文与思想人文：`aeon`（Aeon）、`guardian-longread`（The Guardian · The Long Read）、`nautilus`（Nautilus）、`atlantic`（The Atlantic）、`economist-sci`（Economist Sci&Tech）
     - 国际一线工程与社交/舆论热点：`simonwillison`、`infoq-en`、`techmeme`、`bsky-official`（Bluesky `@bsky.app`）、`mastodon-gargron`（Mastodon `@Gargron`）
  2. `hotdetail.py`：新增 `d_zhihu_question`（`zhihu.com/question/<id>`）与 `d_zhihu_zhuanlan`（`zhuanlan.zhihu.com/p/<id>`）公共摘录解析（抓不到正文/遇 403 时自动降级返回结构化问题摘要 + 关联新闻 + 导读提示，不报错白屏）；新增 `d_hn`（`news.ycombinator.com/item?id=<id>` HN 帖子正文与高赞评论）。
  3. `api_routes/hot.py` / `api_routes/feed.py` / `imgapi.py`：为公共只读中转详情与图片响应补齐 Vercel Edge CDN `Cache-Control: public, max-age=300, s-maxage=1800, stale-while-revalidate=3600` 缓存头（无用户 Cookie、纯公共内容），并在 `hotdetail.py` 接入可选 Redis 短缓存以降低冷启动回源耗时。
  4. `recommendationapi.py` / `analyticsapi.py`：新增只读 `program_quality` 信号聚合（近 14 天 `ops.analytics_events` 各 `shelf_id` 完读率 `engaged_rate` 与快跳率 `quick_bounce_rate`），供前端 `dirScore` 回流校准。

- **Layer 2（前端选品过滤 + `dirScore` 算法升级 + 无代理图片/正文兜底）** — `E:\Ztree\wt\claude-content-quality-relay` (`claude/content-quality-relay`)
  1. **动态可读过滤（替换一刀切）**：`精选文章`（`/picks/articles/`）不再只看来源 ID，而是过滤掉**无正文且无导读摘要的纯关键词热搜**；只要条目有站内可抽正文（`RICH_DETAIL`、`dirReadable(d)`、`summary.length >= 60`）即可进入精选。
  2. **`dirScore(it)` 排序算法升级**：叠加内容深度分（站内直读 `+1.4`、长摘要/导读 `+0.8`、无正文纯热搜 `-2.2`）、群体质量信号（`engaged_rate` 加权 / `quick_bounce_rate` 扣分）、热榜占比上限（推荐区 ≤ 25%）与同源防疲劳 `dirSpread`；新用户点击 1 条或切换 1 次主题即写入 `sessionStorage` 临时偏好实时重排。
  3. **全链路中转 & 图片防裂 & 预取加速**：扩展前端 `RICH_DETAIL` 覆盖知乎问答/专栏与 HN 帖子；阅读器清理正文 HTML 时对海外/防盗链图片自动改写为 `/api/img?u=...` 并配 `onerror` 回退；翻页/列表悬停时静默预取后续 2 篇可读正文提速打开。

### 接口约定

- `GET /api/hot?detail=<url>`：新增支持 `https://www.zhihu.com/question/<id>`、`https://zhuanlan.zhihu.com/p/<id>`、`https://news.ycombinator.com/item?id=<id>`；返回 `{"ok": true, "kind": "html", "title", "content", "meta", ...}`，响应头包含 `Cache-Control: public, max-age=300, s-maxage=1800, stale-while-revalidate=3600`。
- `GET /api/recommend?signals=1`（或 `modules` 兼容）：公开只读返回 `{"ok": true, "programs": {"<shelf_id>": {"engaged_rate": float, "quick_bounce_rate": float, "clicks": int}}}`（无 DB 时优雅返回空映射 `{}`，不阻塞页面）。

### 验收

- **后端**：`python -X utf8 -m unittest tests.test_hot tests.test_hotdetail tests.test_feedapi tests.test_recommendationapi tests.test_analytics` 全部通过；`aggregate.check_source_fields` 校验新增书架 0 报错。
- **前端**：`syntax_check.py`、`dup_funcs.py` 通过；新增端到端 `s_content_relay_rank.js` + 回归 `s_dir_cards`、`s_watch_video_ux`、`s_card_flow` 在 Claude 端口段（`8820` / `8840` / `9444`）通过。

### 端口

- claude：8800–8899、9440–9449；codex：8900–8999、9450–9459。
