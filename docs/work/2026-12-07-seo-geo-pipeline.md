# 自动清洗、短链独立页与 SEO/GEO 体系升级（2026-12-07）

状态：已确认 / 开发中（用户确认只做接口与兼容、建多模型 API 弹性池，环境变量与外部配置清单收尾列出）

## 1. 任务清单（用户需求）

- [ ] **更新内容自动处理（增量异步清洗）**：新采集/新提交的公开内容自动触发正文抽取、音视频字幕/Show Notes 提取、去重聚类、结构化情报生成、封面图防盗链转存与质量评分。
- [ ] **每类内容独立短链/HTML 落地页（最优 + 兼容）**：覆盖文章、播客单集、视频、音乐专题、图集与书籍；统一短链 `/c/<id>`（兼容已有 `/c/<id>.html` 做 301 重定向，并支持 `/s/<id>` 短链别名），同时支持 Vercel Serverless 实时渲染与构建期静态生成兜底。
- [ ] **防查重与版权合规（不做全文洗稿）**：基于「极短可控引用 + 编辑导读 + 结构化要点 + 问答（FAQ）+ 跨源同题关联」生成本站独有信息增量；Neon `pgvector` 相似度归并消除重复页；低质/瞬时热搜走 `noindex, follow` 并剔出 Sitemap。
- [ ] **Google / Bing / 百度 SEO + GEO 打通**：主站卡片补站内锚点内链与 `?item=<id>` 深链回跳；分片 `sitemap`（含图片 `image:image`）+ `IndexNow`（Bing）+ 百度主动推送脚本 + 根目录 `/llms.txt` 与完整 Schema.org JSON-LD。

---

## 2. 规划

### 技术底座与成熟库选型（复用现有云盘 / Neon Postgres / AI）

- **数据库（Neon Postgres + `psycopg` + `pgvector`）**：在现有 Neon 库开启 `CREATE EXTENSION IF NOT EXISTS vector;`（若所在分支暂不支持则自动降级到 `datasketch` MinHash LSH），新增内容指纹 `content_hash`、向量聚类 `cluster_id`、结构化 JSONB 与质量标志 `is_indexable`。
- **云盘（Cloudflare R2 / S3，复用 `objectstore.py`）**：抓取的封面图与图集缩略图用 `Pillow` 转码为 WebP 存入 R2 公开桶，消除外链防盗链裂图并提升 LCP；AI 生成的结构化 JSON 同步写一份到 R2/CDN 作低延迟缓存。
- **成熟抽取与安全库**：`trafilatura`（网页正文与作者日期精准抽取）、`yt-dlp`（仅 `--dump-json --write-auto-sub --skip-download` 抽视频元数据与字幕文本）、`feedparser`（播客 Show Notes/章节/时长解析）、`nh3`（XSS 安全过滤）、`pydantic`（AI JSON 输出强校验）、`jinja2`（安全模板渲染）。
- **多模型 AI 弹性池（`ai_pool.py`，按免费优先 → 速度/稳定性 → 熔断切换）**：
  - 统一通过 OpenAI 兼容协议接入（按环境变量自动装配，未配置的自动跳过，密钥绝不进仓库）：
    1. **免费极速/稳定一线池**：**智谱 `glm-4-flash`**（官方永久免费、中文与低延迟稳定）↔ **Google Gemini Flash Free**（`generativelanguage.googleapis.com/v1beta/openai`，长上下文与 JSON Schema 最稳）↔ **Groq**（LPU 推理极快，控速防触发 TPM 限流）↔ **硅基流动 SiliconFlow Free**（开源 Qwen/DeepSeek 免费模型池）
    2. **低成本/活动免费额度二线池**：**阿里千问 DashScope**（`qwen-flash`/`qwen-turbo`，国内高稳定高并发）
    3. **最终兜底池**：**DeepSeek**（`deepseek-chat`，仅当前面免费池均限流/冷却或校验连续失败时触发，并设 `AI_SEO_DAILY_MAX` 预算闸门）
  - **健康调度与自动熔断**：维护每个 Provider 的延迟 EMA、`429` 冷却计时（60–300s）、`5xx`/超时退避与日配额；任一节点返回非法 JSON（`pydantic` 校验失败）或限流时，单次请求内无感自动切换下一个可用节点，确保结构化抽取 100% 合格入库。

### 分工

| 任务 | 负责仓库 | 分支 / worktree | 会改的文件 | 不许碰 |
|---|---|---|---|---|
| 自动清洗队列、多模型 AI 弹性池（`ai_pool.py`）、Neon `pgvector` 聚类、R2 WebP 镜像、`/api/seo/item`、`/api/seo/cover` 与 `/api/cron/seo-enrich` | `shelf-directory` | `seo-geo-backend` · `E:\Ztree\wt\shelf-seo-geo` | `requirements.txt`、新增 `ai_pool.py`、新增 `seo_enricher.py`、新增 `api_routes/seo.py`、`api/router.py`、`vercel.json`（cron）、`tests/test_seo_enricher.py`、`tests/test_ai_pool.py` | `.env`、现有用户数据库表破坏性删除、与任务无关的 `music_relay.py`/`authapi.py` |
| 最优短链路由 `/c/<id>` + 301 兼容、Serverless SSR 渲染、质量准入 `noindex`、分片 `sitemap`、`/llms.txt`、百度推送、前端 `?item=<id>` 深链与卡片内链 | `my-archive` | `seo-geo-frontend` · `E:\Ztree\wt\archive-seo-geo` | `vercel.json`、新增 `api/c.py`、`seo_directory.py`、`seo.py`、`serve.py`（本地预览路由）、新增 `baidu_push.py`、`index.html`（深链打开 + 详情入口）、`devtools/e2e/` 对应验证脚本 | `converted/`、`vendor/pdfjs/`、`manifest.json` 脏数据、线上环境变量与主动部署 |

### 接口约定（两仓契约）

1. **`GET /api/seo/item/<id>`**（`shelf-directory` 提供，供 `my-archive` Serverless SSR `/api/c` 与构建期拉取）：
   - 成功 `200` 返回 JSON：
     ```json
     {
       "id": "001b36a58d",
       "type": "audio|article|video|music|gallery|book",
       "title": "原标题",
       "seo_title": "长尾优化标题",
       "url": "https://原站地址",
       "lang": "zh",
       "date": "2026-12-07",
       "updated_at": "2026-12-07T05:00:00Z",
       "author": "作者/主播",
       "tags": ["标签1", "标签2"],
       "cover_webp": "https://cdn.../covers/001b36a58d.webp",
       "is_indexable": true,
       "quality_score": 82,
       "index_reason": "ok|thin_content|hot_stub|duplicate_cluster",
       "intro": "80-120字编辑导读（非原文照搬）",
       "takeaways": ["要点1", "要点2", "要点3"],
       "faq": [{"q": "核心问题？", "a": "简洁回答"}],
       "quote": "≤100字核心引用",
       "entities": ["实体1", "实体2"],
       "cluster_id": "cl_xxx",
       "cluster_items": [{"id": "xxx", "title": "...", "source": "...", "href": "/c/xxx"}],
       "related": [{"id": "yyy", "title": "...", "href": "/c/yyy"}],
       "shelf": {"id": "xxx", "name": "节目名", "description": "..."},
       "media": {"audio_url": "", "dur": 1840, "gallery_images": []}
     }
     ```
   - `404` 当条目不存在或已下线时返回 `{"error": "not_found"}`（`my-archive/api/c` 输出 `404` + `noindex`，不制造软 404）。
2. **`directory.json` 向后兼容扩展字段**（供 `seo_directory.py` 批量构建与前端消费）：
   - 在现有条目上按需附带可选字段：`intro`, `takeaways`, `faq`, `is_indexable`, `cover_webp`, `cluster_id`（无这些字段时两端降级兼容）。
3. **短链与重定向规范（最优 + 兼容）**：
   - 规范 Canonical URL 统一为 **`https://books.zhitree.cn/c/<id>`**（节目页 **`/c/p-<pid>`**）。
   - **`/c/<id>.html` → `/c/<id>`（301 永久重定向）**，兼容已有 Sitemap、外链与旧构建页面。
   - **`/s/<id>` → `/c/<id>`（301 重定向）**，提供更短的分享路径别名。
   - **App 深链约定**：独立页点击「在知树阅读打开 / 立即收听」跳转 **`/<section>/?item=<id>`**（如 `/discover/?item=<id>`、`/listen/?item=<id>`、`/picks/articles/?item=<id>`），`index.html` 加载目录后自动定位打开对应阅读器或播放器。

### 验收

1. **后端 (`shelf-directory`)**：
   - `python -X utf8 -m unittest tests.test_ai_pool tests.test_seo_enricher` 全部通过（覆盖：多 Provider 顺序装配、429 自动冷却切换下一个可用源、JSON 校验失败自动故障转移、内容哈希命中跳过 AI、Neon 向量/MinHash 聚类合并、热搜短条判定 `is_indexable=false`、WebP 转存 mock）。
   - 本地触发增量清洗任务后，长文章/播客生成非空 `intro` + `takeaways` + `faq`，纯热搜短标题不被误推 AI。
2. **前端与构建 (`my-archive`)**：
   - `python -X utf8 build_index.py --seo --site-url https://books.zhitree.cn` 构建成功：`sitemap.xml` 自动拆分为分片站点地图，仅包含 `is_indexable=true` 条目；`dist/llms.txt` 生成且可访问；`dist/c/*.html` 薄弱页全部包含 `noindex, follow`。
   - `dup_funcs.py`、`syntax_check.py` 与 `s_dir_cards` / `s_hot` E2E 通过；浏览器实测访问 `/discover/?item=<id>` 与 `/listen/?item=<id>` 能直接打开对应文章或开始播放，点击 `/c/<id>` 详情入口正常渲染并具备完整 JSON-LD。

### 端口

- 本次由单一主代理依次或分别在两仓 worktree 验证：端口遵循 `8800–8899`、`9440–9449`。

### 风险和要避开的冲突点

- **`index.html` 冲突控制**：仅在 `?item=` 深链解析与卡片底部/角落轻量详情入口做最小增量改动，不重改刚合并的 Bento 卡片布局。
- **Neon / Vercel 冷启动与超时**：AI 清洗绝不放在用户请求同步链路中，只走 Cron / 异步批处理队列每次处理有限条数（如 `batch=20`），避免 Vercel Function 10s/60s 超时。
- **R2 公开读权限**：若 R2 桶未绑公开 CDN 域名，可通过 `shelf-directory` 现有图片代理或配置 R2 Custom Domain，规划确认时核对环境变量名即可（密钥不入库）。

---

## 3. 进度

- 待用户确认规划。

## 4. 合并记录

- （完成后填写）
