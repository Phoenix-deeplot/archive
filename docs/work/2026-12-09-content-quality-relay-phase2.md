# 内容精选提纯、无代理全链路中转与站内价值增强（二期规划 · 2026-12-09）

状态：待确认（未确认，不开工）

## 1. 目标

承接一期（`claude/content-quality-relay`，已完成并待合并），补齐前后端联动闭环与站内内容附加价值：

1. **打通 `imgapi.py` 与前端 `GL_READER_RELAY` 图片中转闭环**：解决前端已改写 `/api/img?u=...` 的海外/防盗链正文图片在后端 `HOSTS` 白名单缺失导致回源失败的问题。
2. **中转短缓存与加速**：在 `hotdetail.py` 接入可选 Redis 短缓存（`KV_REST_API_URL` / `REDIS_URL`），降低无服务器冷启动时知乎/HN/V2EX/GitHub 的重复抓取耗时。
3. **抗 RSS 价值衰减（站内内容增值）**：在阅读器顶部与推荐卡片补充结构化阅读导读信息（预估阅读时长、来源与一键中英互译提示），增强站内聚合阅读体验；优化视频受限/不可嵌入时的摘要要点与直达引导。

## 2. 分工与改动范围

- **后端（`E:\Ztree\wt\claude-content-quality-relay-sd`，分支 `claude/content-quality-relay`）**
  1. `imgapi.py`：在 `HOSTS` 白名单安全加入阅读器外网/防盗链图片域名（`miro.medium.com`、`cdn-images-1.medium.com`、`substackcdn.com`、`substack-post-media.s3.amazonaws.com`、`pbs.twimg.com`、`i.guim.co.uk`、`cdn.theatlantic.com`、`www.economist.com`、`assets.aeon.co`、`pic1..4.zhimg.com`、`picx.zhimg.com`、`pica.zhimg.com`），限制仅允许安全图片类型与路径，保持 `MAX_BYTES` 与 `public, max-age=31536000, s-maxage=31536000, immutable` 边缘缓存。
  2. `hotdetail.py`：新增可选 Redis 短缓存（TTL 600s，未配置时静默退回进程内 `_COPY`）。
  3. `tests/test_img.py`、`tests/test_hotdetail.py`：补充新增图片域名白名单放行/非法路径拒绝、Redis 命中与无配置回退单测。

- **前端（`E:\Ztree\wt\claude-content-quality-relay`，分支 `claude/content-quality-relay`）**
  1. `index.html`：阅读器顶部/正文起始补充「预估阅读时长 + 来源导读」轻量元信息条；优化外文长文的一键翻译引导；视频弹窗补充简介要点折叠与不可嵌入提示。
  2. `devtools/e2e/tests/s_content_relay_rank.js`：补充阅读器导读元信息条与视频摘要降级展示校验。

## 3. 不许碰

- 不改 `docs/directory.json`（由构建流水线生成）
- 不推送、不部署、不改线上环境变量

## 4. 验收

- 后端：`python -X utf8 -m unittest tests.test_img tests.test_hotdetail tests.test_hot tests.test_feedapi tests.test_recommendation` 全通过。
- 前端：`syntax_check.py`、`dup_funcs.py` 通过；`run_branch.ps1`（`8820` / `9444`）跑 `s_content_relay_rank,s_dir_cards,s_watch_video_ux,s_card_flow` 全通过。

## 5. 端口

- claude：8800–8899、9440–9449；codex：8900–8999、9450–9459。
