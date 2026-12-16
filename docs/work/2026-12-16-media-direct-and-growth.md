# 全媒体直达单页、轻量微互动与多平台分发（2026-12-16）

状态：已确认 / 开发中

## 1. 任务清单（用户）

- [ ] 修复并做好不同内容形式（图集灯箱切图、音频原生播放+单集/相关推荐、视频内嵌播放+合集/相关推荐）的 `/c/{id}` 单页展示与持久归档
- [ ] 在 `/c/{id}` 页面底部开放轻量微互动（有用点赞 + 一句话短评，审核通过后渲染进静态/SSR HTML 增益 SEO）
- [ ] 落地低成本多平台流量分发基础设施：IndexNow / 百度主动推送脚本 + 管理后台“每日分发文案包”一键导出（配合 Wechatsync / TG / X 分发）

## 2. 规划（Claude）

### 分工

| 任务 | 负责 | 分支 / worktree | 会改的文件 | 不许碰 |
|---|---|---|---|---|
| 前端 `/c/{id}` 全媒体展示、灯箱/播放器、微互动 UI、SSR、IndexNow 推送脚本 | claude | `claude/media-direct` · `E:\Ztree\wt\claude-media-direct` | `seo_directory.py`、`seo.py`、`api/c.py`、`article-reader.js`、`devtools/test_seo_pipeline.py`、`devtools/e2e/make_demo.py`、`devtools/e2e/tests/s_media_direct.js`、`devtools/distribute_push.py` | `converted/`、`vendor/pdfjs/` |
| 后端全媒体持久归档、`/api/seo/item` 媒体与合集回退、`/api/seo/interact` 微互动、后台每日分发文案包 | claude | `claude/media-direct` · `E:\Ztree\wt\claude-media-direct-sd` | `article_archive.py`、`aggregate.py`、`seo_enricher.py`、`api/`（如路由入口）、`docs/admin/admin.js`、`tests/test_article_archive.py`、`tests/test_seo_enricher.py` | 线上数据库与环境变量 |

### 接口约定

1. **全媒体持久归档与 `GET /api/seo/item?id=<sid>`**
   - `article_archive.py` 支持归档 `article`、`audio`、`music`、`video`、`gallery`、`book`（每条保留 `id, type, shelf, url, title, summary, date, author, lang, tags, image` 以及媒体字段 `audio`, `duration`, `video`, `bvid`, `youtube_id`, `gallery_images`, `ch`）。
   - `GET /api/seo/item?id=<sid>` 返回字段保持向后兼容，补充：
     - `media`: `{ audio, duration, video, bvid, youtube_id, gallery_images }`
     - `series`: 同 `shelf` 的其它单集列表 `[{ id, title, href, date, type }]`（最多 8 条）
     - `related`: 同话题/跨源精选推荐 `[{ id, title, href, source, type }]`
2. **微互动 `GET/POST /api/seo/interact?id=<sid>`**
   - `GET /api/seo/interact?id=<sid>` → `{ ok: true, id, likes: int, comments: [{ id, author, text, created_at }] }`
   - `POST /api/seo/interact`：
     - 点赞：`{ action: "like", id, anon_id }` → `{ ok: true, likes: int }`
     - 短评：`{ action: "comment", id, author, text, anon_id }`（`text` 1–200 字，基础限流与脚本标签过滤）→ `{ ok: true, comment: {...}, comments: [...] }`
   - `/c/{id}` 静态与 SSR 页面读取并渲染已通过的 `comments`（若无可由前端异步读取 `/api/seo/interact`）。
3. **每日分发文案包**
   - `POST /api/ops` `{ action: "daily_digest" }` 返回当天精选条目的结构化摘要包（含标题、AI 导读、`/c/{id}` 短链、标签），管理后台支持一键复制 Markdown（用于 Wechatsync / 知乎 / 公众号 / 即刻 / X 分发）。

### 验收

- `shelf-directory`: `python -X utf8 -m unittest tests.test_article_archive tests.test_seo_enricher tests.test_opsapi tests.test_analytics` 全部通过。
- `my-archive`: `python -X utf8 -m unittest devtools.test_seo_pipeline` 全部通过。
- E2E: `s_media_direct`（覆盖图集灯箱切图、音频 `<audio>` + 同节目合集、视频内嵌播放 + 合集、点赞/短评微互动）、`s_search_direct`、`s_admin_streamline` 全部通过。

### 端口

- claude：8800–8899、9440–9449。

### 风险和要避开的冲突点

- `seo_directory.py` 的 `verify_article_links` 仅校验 `article` 类型挂载 `/article-reader.js`，新增的 `/media-direct.js`（灯箱、视频点击加载、微互动）应独立挂载，不破坏现有 `article` 校验逻辑。
- 不推送、不部署、不改线上环境变量。

## 3. 进度

### claude

- 规划已提交，准备创建 worktree 开工。

## 4. 合并记录

- 合并顺序：
- 合并后的测试结果：
- 删除的分支和 worktree：
