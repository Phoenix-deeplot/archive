# SEO、Sitelinks 子链与 GEO 优化规划

- 分支：`claude/seo-sitelinks-geo`（worktree `E:\Ztree\wt\claude-seo-sitelinks-geo`）
- 目标：不改变现有页面视觉样式、主题与阅读体验，解决单页 HTML 过大（1.78 MB）卡死爬虫、静态导航缺少真实 `<a href>`、Sitelinks 结构化数据与 GEO 语义不足的问题。
- 改动范围：
  1. `seo.py`：`dist/` 构建时把 `<head>` 内联 CSS 与主 JS 拆出为 `app.<hash>.css` / `app.<hash>.js`（源码单文件不变）；静态 HTML 预填 `<nav class="cats" id="cats">` 真实 `<a href>` 栏目链接；补充 `SiteNavigationElement`、`SearchAction`、`FAQPage`、`WebSite.hasPart` JSON-LD，完善 `<noscript>` 栏目导览与 `llms.txt`。
  2. `sw.js`：升级 `VERSION = 'v4'` 并缓存带 hash 的 `app.*.css` / `app.*.js`。
  3. `devtools/e2e/make_demo.py` & `devtools/test_seo_pipeline.py`：兼容外链 `app.*.js` 的 E2E Hook 注入，并增加瘦身/子链/Schema 自动化单测。
- 验收：`python -X utf8 -m unittest devtools.test_seo_pipeline`、`syntax_check.py`、`dup_funcs.py`、真实 `build_index.py --keep-dates --seo` 体积检查及端到端测试。
