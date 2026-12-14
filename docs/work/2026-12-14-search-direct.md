# 2026-12-14 搜索直达（Codex，按用户五项规划执行）

两个仓库均为 codex/search-direct。前台改 seo_directory.py、seo.py、api/c.py、阅读入口与测试。服务端改 aggregate.py、seo_enricher.py、分析看板和测试。
接口约定：目录构建按稳定 ID 增量保存公开文章记录，退出最新列表不清理，已撤下来源不参与回填。GET /api/seo/item?id= 保持兼容，支持档案回退。/c/{id} 静态与动态共用阅读视图，正文通过已有 /api/feed read 请求，失败保留导读和原站。Sitemap 构建检查 ID、canonical、阅读入口和来源一致。按信息量与检索意图选择导读候选。站内使用 /api/analytics/events，站长平台取已授权数据。
验收以历史 ID、错误 ID、失效来源、重复导读、损坏分片、阅读成功与失败为主。端口 8900–8999，9450–9459。仅本地验收，不发布。
