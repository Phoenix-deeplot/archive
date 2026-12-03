# 热榜推荐过滤与事件 AI 自动分析（2026-12-03）

状态：前后台代码已合并到各自本地 `master`；未推送、未部署。

## 范围与接口

- 前台 `index.html` 的热榜“推荐”只选新闻、讨论、播客等有热点价值的来源。微信读书、小说/书籍榜、音乐榜和 Google Trends 不参与推荐，也不占用每栏候选名额；平台热榜仍保留原列表。
- 后端沿用受保护的 `GET /api/hot/events/refresh`。`vercel.json` 每日 UTC 00:00 调用一次；鉴权接受 `CRON_SECRET` 或 `HOT_REFRESH_SECRET`。刷新后用现有分析逻辑处理前 3 个事件，返回 `analysis.status` 和各事件结果。
- `source_snapshot_hash` 包含来源短摘录和已选市场观测；哈希相同则从数据库取已完成分析，失败结果进入重试等待，每日模型调用仍受上限约束。预测版缓存版本号让旧摘要最多重算一次。公开 `GET /api/hot/events` 不发起模型调用。

## 验收与上线条件

- 前台定向浏览器验收 8/8，覆盖排除书籍、音乐、Google Trends 后新闻与播客递补；页面语法和函数重名检查通过。
- 后端 `tests.test_hot_events tests.test_hot_intelligence tests.test_api_router` 共 37 项通过；Python 编译、`vercel.json` JSON 解析和差异检查通过。
- 线上预测须部署后端代码并应用迁移 019，在后端项目配置 `DEEPSEEK_API_KEY` 和供 Vercel Cron 鉴权的 `CRON_SECRET`；首次定时任务或手动触发受保护分析接口后生成内容。用户表示生产已配置 DeepSeek key，本轮没有读取或验证其作用域，也没有调用真实模型。
- 前台代码提交 `7ba231f`，后端代码提交 `58bb0e86`。本地 8922 预览使用合成热点与分析结果。
