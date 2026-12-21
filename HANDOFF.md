# 知树阅读：跨 agent 交接

## 2026-12-21 · Gemini (Antigravity) · 中英文 FAQ 补全 + 反馈入口旁联动

- 仓库/分支：`my-archive`，worktree `E:\Ztree\wt\agy-faq-seo`，分支 `agy/faq-seo`（基于 `master@6f8ec49`）。未合并、未推送、未部署。
- 应用内（`index.html`）：
  - 侧栏「设置与数据」底部 `.legal-links` 紧邻「反馈」新增「常见问题 / FAQ」按钮（`#faqLink`）；反馈弹窗（`#fbDlg`）内新增快捷入口 `#fbFaqBtn`；个人空间「设置与数据」紧邻「意见反馈」新增 `data-acc-setting="faq"` 入口。
  - 新增原生弹窗 `#faqDlg` 与 `faqOpen()`，支持中/英双语 9 条常见问题，支持 `/#faq` 锚点直达并与反馈窗口双向跳转。
- 静态页面与 SEO（`faq.html`、`en/index.html`、`seo.py`、`devtools/test_seo_pipeline.py`）：
  - 新增中文独立 `faq.html` 并接入 `LEGAL_PAGES`、`LEGAL_LINKS` 与 `sitemap.xml`；更新 `en/index.html` `#faq` 为最新 9 条英文问答。
  - `seo.py` 新增 `_extract_details_faq()` 自动为含可见 `<details>` 问答的页面生成匹配的 `FAQPage` JSON-LD，并在首页 `<noscript>` 中同步输出 `<h2>常见问题</h2>` 与 `/faq.html` 链接。
- 配套中英文推广文案（会话 scratch 目录）：`faq_zh_en.txt`、`keyfeature_zh_en.txt`。

## 2026-12-21 · Gemini (Antigravity) · `/en/` 英文展示页改版 + 中英文双端宣传图集

- 仓库/分支：`my-archive`，worktree `E:\Ztree\wt\agy-en-showcase`，分支 `agy/en-showcase`（基于 `master@83f5c94`）。未合并、未推送、未部署。
- `/en/` 页面与素材（`en/index.html`、`en/home.webp`、`en/reader.webp`、`en/podcasts.webp`、`en/galleries.webp`、`en/mobile.webp`）：
  - 基于线上站点实拍的 PC（`1440×900 @2x`）与移动端（`390×844 @2x`）真实截图重制 5 张 WebP 展示图，替换旧版 `en/home.webp` 并新增 4 场景卡片组（阅读器 / 播客 / 艺术画廊 / 移动端套件），更新 OG/Twitter 元信息与功能卡片文案，每张 `<img>` 均配有完整 `alt` 与宽高属性。
- 配套中/英文宣传图集产出（存于本次会话 Artifact 目录，未提交进代码仓库）：
  - 英文版 5 张 `1920×1080` 横幅 + 12 张高清原图（`promo_showcase.md`）。
  - 中文版 5 张 `1920×1080` 横幅 + 14 张高清原图（`promo_showcase_zh.md`）。
- 校验与待办：在提交后统一运行 `devtools/gate.py`、`devtools.test_seo_pipeline`、`devtools.test_automation` 与临时 `--seo --out dist_check` 验证；确认合并时由用户下达「合并」再合入 `master`。

## 2026-12-11 · DeepSeek Harness · 看板/推荐改造

- 仓库/分支：`my-archive` 本地 `master`（`2d215c6`）；`shelf-directory` 本地 `master`（`98258a71`）。未推送、未部署。
- 后台「为你推荐」重写为五个模块 tab + 候选节目表：搜索/类型/模块状态/排序、行内加入或移出模块、单行权重、批量加入/移出/设权重、规则建议（只应用勾选）、回填默认模块；模块规则和已配置投放收进折叠区。
- 热榜设置每个榜单、听什么目录每条资源都可配置进入哪些首页模块；`GET /api/hot` 与 `GET /api/listen` 接受 `module` 参数，未配置的条目不受影响。读者首页「今日听什么」只从声明了 `featured` 的榜单里选。
- 数据分析新增「模块与来源」子页：各模块表现、来源 × 模块明细（曝光/点击/CTR/完读/快跳/转化/耗时，少于 200 次点击标样本不足）。`analytics_dashboard` 新增 `module_sources`。
- 接口：`save_program.modules`、`backfill_modules`、`save_hot_settings.board.modules`、`save_catalog_item.modules`、`GET /api/hot?module`、`GET /api/listen?module`。详见 [本轮记录](docs/work/2026-12-11-dashboard-recommend.md)。
- 验证：后台浏览器 **100 项通过**；后端 `test_opsapi/test_catalog_lifecycle/test_hot/test_listen/test_recommendation` 159 项、`test_analytics/test_recommendation/test_admin` 51 项通过；`syntax_check`、`dup_funcs`（1106 函数）、SEO 11 项、自动化 3 项、`git diff --check` 通过。
- 未验证：真实 PostgreSQL 上的模块聚合、回填与持久化；预览服务未启动（上一会话的 8966 已不在）。
- 未做：按模块历史表现自动调权（需要足够点击样本）；热榜单榜请求不按模块过滤（热榜页是独立栏目）。

## 2026-12-11 · Codex · 池默认策略

- 订阅管理「订阅池」顶部新增「池默认策略」：默认进入哪些栏目、默认权重、默认分类；存 channel_modules slug pool-default（不进入公开配置）。
- 新增订阅源时自动套用：_save_subscription 后对同 feed_url 的节目补齐未设置的 channels/topic；已配置的不覆盖。新增 action pool_default / save_pool_default。
- 提交：后台 c60a9b0、前台测试 43e233c。后台验收 86 项通过；	est_opsapi 22 项通过。未推送、未部署。
- 仍未做：AI 建议（需要「来源×模块」维度的事件，现有分析只有来源×页面）。

## 2026-12-11 · Codex · 热榜准入三档

- 精选文章子页新增「热榜内容进精选文章的规则」：每个热榜可选 不进 / 有正文才进 / 全部进入，存 channel_modules.articles.config.hot_admission，后台保存即生效。
- 前台 hotAdmission() 读该配置；未配置时沿用旧规则（微博/抖音/头条/百度/小红书/B站热榜/Google Trends 需有正文，其余全进）。
- 提交：前台 4938ab、后台 482b05c1。后台验收 86 项通过。未推送、未部署。

## 2026-12-11 · Codex · 源进入哪些栏目

- 订阅池每个来源新增「进入哪些栏目」（热榜/精选文章/看什么/图集/听什么），存 programs.metadata.channels；空列表=按类型默认。
- 前台 inChannel() 在精选文章、看什么、精选书籍三个目录型栏目按该列表过滤；未配置的来源行为不变。
- 提交：前台 106a96e、后台 3923f675。未推送、未部署。
- 尚未做：热榜/听什么实时列表也按该列表过滤；池级默认策略与栏目默认策略；AI 建议。

## 2026-12-11 · Codex · 热榜平台族、样本平滑、首页回位、广告生效提示

- 仓库/分支：`my-archive` 本地 `master`（`6f0528d`，由 `codex/ux-batch` 合入）；`shelf-directory` `master`（`38ad400d`）。未推送、未部署。
- PC 阅读器：`d8c30be` 之后，电脑上恢复字号 A−/A+ 与点赞/不喜欢浮动条（平时半透明，悬停变实）；半屏工具面板仍只在手机显示。
- 热榜：`index.html` 增加平台族 `hotFamily()`，每栏最多 2 个不同族，总列表前 6 每族 1、之后每族最多 4；编辑权重改为 ±0.12 的加分，不再直接乘分。
- 推荐：`moduleScore()` 增加 `smoothedRate()`，点赞+收藏/打开率按先验 0.5、20 次打开收缩，`conf` 按打开量递增，样本少不再被单个平台带偏。
- 首页：`render()` 记录离开时的 `scrollY`，回到首页后恢复位置；只在同一标签页有效。
- 广告：公共配置在标签页重新可见时静默重读（`visibilitychange`）；后台广告页新增“检查读者端配置”按钮，保存后自动回读并显示“启用/停用 · 每隔 N 条”，未落库时明确报错。
- 验证：`syntax_check`、`dup_funcs`（1105 函数无重名）、`test_seo_pipeline`+`test_automation` 14 项、后台浏览器验收 80 项、后端 `test_opsapi`+`test_catalog_lifecycle` 36 项通过；headless 打开页面无启动异常。
- 未做：视频条数来自线上目录数据（20 条：YouTube 10 + B 站 10），改条数需在 `aggregate` 加来源/加大上限，本轮未改。

## 2026-12-10 · Codex · 目录资源上下架与软删除

- 分支/工作树：`my-archive` `codex/admin-streamline`（`E:\Ztree\wt\codex-admin-streamline`），配套 `shelf-directory` 同名分支（`E:\Ztree\wt\codex-admin-streamline-sd`）。未合并、未推送、未部署。
- 后台：`docs/admin/admin.js` 的「听什么」改为三个真实清单（音乐歌单与榜单 / 播客榜单 / 播客节目），「精选书籍」拆成书籍 / 书单 / 有声书；每行只有上架/下架，书籍三类另有删除/恢复；去掉了这些资源的推荐开关。节目保存会带 `group_id`，删除为软删除墓碑，恢复后先保持下架。
- 前台：`index.html` 读取 `/api/ops?public=1` 的 `data.catalog`，按 `book`（bid）与 `booklist` 过滤公共目录，下架/删除不再展示；私人书架与播放记录不受影响。
- 测试：后台浏览器验收 80 项通过（含新增 `admin_catalog_flows.js`：下架/上架、节目从读者组消失、书/书单删除与恢复、有声书下架、无残留推荐开关）；`syntax_check`、`dup_funcs`（1104 函数）、`node --check` 通过。后端 `tests.test_catalog_lifecycle tests.test_opsapi` 36 项通过，其余回归由后端同批完成。
- 图表现状：四象限保留（有真实点击/完读事件才可用），增加样本不足提示（<200 次点击不建议据此停推）；未新增图表。资源生命周期不再与推荐权重混用。

## 2026-12-10 · Codex · 后台补充模拟验收

- 沿用两个 `codex/admin-streamline` 工作树，接续 `bfad542` / `ff90bd60`。新增项与接口约定见本主题规划第 7 节。
- 模拟接口集中在 `devtools/e2e/fixtures/admin_simulation.js`，启动说明见 `devtools/e2e/README.md`；所有写入仅在本地进程内存。`admin_simulation_flows.js` 验证七模块完整操作，和原验收共 72 项通过。
- 后端暂停与恢复不再重置订阅去向，公共节目可见性按公共开关与暂停状态共同计算；新增回归测试，四组共 94 项通过。未合并、未推送、未部署。

## 2026-12-10 · Codex · 后台精简续作

- 前台 `E:/Ztree/wt/codex-admin-streamline`，后台 `E:/Ztree/wt/codex-admin-streamline-sd`，均为 `codex/admin-streamline`。配置约定、验证证据和未部署状态见 [任务记录](docs/work/2026-12-10-admin-streamline.md)。
- 读者端沿用原有布局。热榜消费分类、顺序、精选启用和人工权重；事件详情按公开字段显示 AI 研判；广告按模块和配置间隔插入。
- 页面语法、函数重名和三组 E2E 验证通过。尚待合并和发布。

## 2026-12-10 · Antigravity · 播放器关闭图标、全部平台入口与热榜深度影响展示

- 仓库与分支：`my-archive` 分支 `agy/ux-readability`（worktree `E:\Ztree\wt\agy-ux-readability`，基于 `master@be1fe48`）；配套服务端分支 `shelf-directory` `agy/ux-readability`。已提交本地分支，未合并、未推送、未部署。
- 改动：
  - `index.html`：底部播放器 `#player .pl-more` 新增低存在感迷你关闭按钮（`.pl-shut-mini` + `plShutWithUndo`）；`renderDirBar` 平台模式首位补齐“全部平台”入口（`dpAllPlat`）；`hotEventDetailsHTML` 与 `hotEventTimelinePageHTML` 渲染热榜 AI 深度分析 `analysis.impacts` 联动影响路径。
- 验证：`devtools/gate.py`、`devtools.test_seo_pipeline`、`devtools.test_automation` 共 13 项通过；`syntax_check`、`dup_funcs`（1104 函数无重名）、`git diff --check` 通过。

## 2026-12-10 · Antigravity · 全站卡片与画廊图片补充详细 SEO alt 文本

- 仓库与分支：`my-archive` 分支 `agy/img-alt`（worktree `E:\Ztree\wt\agy-img-alt`，基于 `master@be1fe48`）。已提交本地分支，未合并、未推送、未部署。
- 改动：
  - `index.html`：针对 Bing Webmaster 提示根页及 `/discover/`、`/hot/`、`/listen/`、`/watch/`、`/watch/gallery/`、`/picks/books/`、`/picks/articles/` 图片缺少详细 `alt` 的问题，新增 `imgAlt()` 与 `dirImgAlt()`，补齐全部 44 处静态与动态渲染 `<img>`（品牌 Logo、书架/目录/热榜卡片、听书有声书、音乐歌单榜单与播放器、图集瀑布流与预览弹窗、RSS 正文缺省图及个人中心卡片）的语境化 `alt`（含标题 + 作者/来源 + 栏目/载体说明）。
  - `devtools/test_seo_pipeline.py`：新增 `test_index_rendered_imgs_have_descriptive_alt` 防止回归。
- 验证：提交后执行 `devtools/gate.py`、`syntax_check`、`dup_funcs`、`devtools.test_seo_pipeline`、`devtools.test_automation` 与 `git diff --check` 全部通过。

- 合并核实（2026-12-10，Codex）：前端 `agy/ux-readability` 已由 `b6fe863` 进入本地 master；本次合并 `agy/img-alt@2fb0df6`，保留上述两轮改动。未推送、未部署；服务端仓库未纳入本次合并。

## 2026-12-09 · Antigravity · 多 Agent 自动化流水线与发布前置脚本

- 仓库与分支：`my-archive` 分支 `agy/auto-workflows`（worktree `E:\Ztree\wt\agy-auto-workflows`，基于 `master@f150b6a`）；配套服务端分支 `shelf-directory` `agy/auto-workflows`（worktree `E:\Ztree\wt\agy-auto-workflows-sd`，基于 `master@fb739f4f`）。已提交本地分支，未合并、未推送、未部署。
- 新增工具：
  - `devtools/wt.py`：双仓库 Worktree 建树（`new`）、版本遗漏/未合分支/游离目录巡检（`audit`）以及带主干保护 stash 与门禁检验的合并清理（`land`）。
  - `devtools/gate.py`：基于变更文件路由的统一质量门禁（密钥/红线拦截、`syntax_check`、`dup_funcs`、`test_seo_pipeline`、`test_automation`、服务端对应 `tests/test_*.py`、`node --check`）。
  - `devtools/release_prep.py`：发布前双仓串联核对脚本。
  - `.github/workflows/seo-build-push.yml`：主干 SEO 校验、静态构建、`baidu_push.py`（自动按日额度上限）与可选 `indexnow.py` 自动工作流（待合入推送及配置 GitHub Secret `BAIDU_PUSH_TOKEN` 后生效）。
- 验证：`devtools.test_automation` + `devtools.test_seo_pipeline` 共 12 项通过；`gate.py` 与 `release_prep.py` 实跑通过；`git diff --check` 通过。

## 2026-12-08 · Antigravity · 阅读器翻译同批去重与提醒展示

- 仓库与分支：`my-archive` 分支 `agy/translate-quota`（worktree `E:\Ztree\wt\agy-translate-quota`），基于 `master@a3dd6f4`；配套后台分支 `shelf-directory` `agy/translate-quota`（worktree `E:\Ztree\wt\agy-translate-quota-sd`）。未合并、未推送、未部署。
- 改动：`index.html` 的 `trLines` 与 `trRun` 在批量请求 `/api/translate` 前按 `sha` 对同一批未命中缓存的重复文本去重；`trCall` 记录 `d.warnings` 到控制台，并在 `admin` 账号下首次提示。
- 验证：`devtools/e2e/dup_funcs.py`（1097 个函数无重名）、`devtools/e2e/syntax_check.py`、`git diff --check` 通过；未单独启动浏览器跑 `s_translate.js` 端到端。

## 2026-12-05 · Codex · Adsterra 位置调整

- 用户反馈真实广告已能显示，要求恢复原预留位置。`codex/adsterra-preview` 的 `index.html` 已改为 ≥1900px 右侧固定广告栏，其余宽度为信息流中原尺寸单卡；只移动一个广告节点，不重复加载脚本。
- 语法、函数重名和 390/1280/1920px 断点检查通过。本地脚本仍加载失败，真实广告外观未复现；本轮位置调整按此前授权合入本地 master，未推送或部署。记录见 [Adsterra 任务文档](docs/work/2026-12-04-adsterra-native-preview.md)。

## 2026-12-04 · Codex · Adsterra Native Banner 本地预览

- 工作分支 `codex/adsterra-preview`，规划和验收记录见 [2026-12-04-adsterra-native-preview.md](docs/work/2026-12-04-adsterra-native-preview.md)。只修改前台代码与交接文档；2026-12-05 按用户要求快进合并到本地 master（`5716e51`），未推送、未部署。
- 用户确认一个网站只有一个 Native Banner 单元，`4:1` 是该单元的布局选项；提供的最新 GET CODE 与先前脚本地址、容器 ID 相同。本分支只创建一个容器、加载一次脚本，并把广告放在内容流整行。脚本加载失败时移除空卡片。
- `syntax_check.py`、`dup_funcs.py`、SEO 构建通过。真实广告未显示：在完整页面及仅含原始代码的本地测试页上均未填充；Chrome `script.onerror`，本机 HTTP 请求脚本返回 Cloudflare 403。不能据此确定是域名限制、IP、代理还是平台规则。此前同一脚本在另一网络状态曾跳至诱导“允许”的页面，因此也仍需无异常跳转验证。
- 下一步：上线后在桌面与手机宽度查看真实广告、确认单次加载和安全跳转。AdSense 页头验证脚本保留，原广告位由 Adsterra 替换。

## 2026-12-04 · Codex · 热点 AI 失败状态显示

- 手动刷新返回 HTTP 200 后，生产 GET 仍显示两个事件 `analysis.status=error`、`invalid_model_output`，没有任何 AI 内容。HTTP 200 是外层刷新成功，不是事件分析成功。
- `index.html` 已将事件详情的失败状态单独显示为“AI 分析暂时失败”，与“尚未生成”区分。相应后端改进 JSON 提取和安全错误分类，待部署。

## 2026-12-03 · Codex · 生产统一路由故障与 AI 未生成

- `/api/analytics/config` 的 Vercel 日志显示 `Handler` 缺少 `_send`。本地代码比对确认：统一 router 直接以主 Handler 作为 endpoint `do_*` 的 `self`，未绑定 endpoint helpers；因此 analytics config/events、legado、recommend helpers 和热点 `_run` 都有风险。
- 已在后端 `codex/hot-analysis-auto` worktree 的 `api/router.py` 添加缺失 helper 的实例绑定。热点 Cron 路由依赖 `_run`，这是 AI 分析不触发的一条可复现代码路径；修复尚未推送和部署，线上状态尚未验证。

## 2026-12-03 · Codex · 移动端事件页返回操作

- 在事件脉络详情页将“返回今日焦点”优化为移动端大触控按钮，并添加左缘右滑返回；E2E `s_hotintel.js` 9 项通过，手机截图为 `devtools/e2e/shots/hot_event_intelligence_mobile.png`。
- 生产 `GET /api/hot/events?lang=zh&limit=5` 返回 2 个事件，均 `analysis.status=not_generated` 且无预测。公开接口只能证明缓存分析还没有，无法证明 cron 是否运行或 DeepSeek 请求是否报错；需要部署日志确认。
- 代码尚未推送。GitHub SSH host key 验证失败，HTTPS TLS 握手也失败；尚无 Vercel 部署证据。

## 2026-12-03 · Codex · 热榜推荐过滤与 AI 自动触发

- 用户指出热榜推荐仍有微信读书、书籍和音乐，点击价值低。`hotMixSources()` 在候选源选择前排除相应平台及 Google Trends，新闻/播客自动递补；“平台热榜”入口保留。前台提交 `7ba231f`，本地 E2E 8/8，语法和重名函数检查通过。
- DeepSeek key 仅提供模型凭证；此前分析只在受保护 POST 中生成。后端增加每日 UTC 00:00 的 Vercel Cron，调用已鉴权的热点刷新并分析今日焦点前 3 个事件。已有 `source_snapshot_hash`、数据库分析缓存和每日预算继续控制调用；后台提交 `58bb0e86`，定向 37 项通过。
- 两项已合入本地 `master`；前台原有未提交文件经哈希核对保持原样。未推送、未部署。真实分析须后端部署、目标库迁移 019、服务端 `DEEPSEEK_API_KEY` 与 `CRON_SECRET`；本轮未读取生产配置或发起真实模型请求。主题记录见 [热榜推荐过滤与自动分析](docs/work/2026-12-03-hot-recommendation-filter.md)。

## 2026-12-03 · Codex · 今日焦点事件脉络页与 DeepSeek 预测

- 用户要求今日焦点卡片可进入独立事件时间线、精简标签，并增加 DeepSeek 预测。前台实现“查看事件脉络”入口与独立 hash 页面，去掉样本计数、内部时间依据和原始状态提示；保留关键进展、来源及 AI 预测的时间范围、定性可能性、依据、观察项和引用。
- 后端优先使用 `DEEPSEEK_API_KEY`，默认走 DeepSeek OpenAI-compatible API；预测要求有效来源 ID，限制为至多 3 条定性情景，不输出数字概率/目标价。已实现的行情预测必须匹配配置资产及可用观测。
- 两仓库主题分支已合并到本地 `master`：前台 `454a892`、后端 `1fc481f6`。本地预览 `http://127.0.0.1:8920/hot/` 使用合成数据；截图 `devtools/e2e/shots/hot_event_intelligence.png`。前台浏览器验收 7/7，语法与函数重名检查通过；后端定向测试 63/63。
- 迁移 019 未在目标数据库执行；用户表示生产环境已有 DeepSeek key，但本轮未读取生产环境或发起真实模型请求。AI 由受保护 `POST /api/hot/events/analyze` 触发，需部署环境配置 `HOT_ANALYSIS_SECRET` 并在迁移后调用；公开 GET 不会触发模型。
- 前台主目录的用户改动 `AGENTS.md`、`GEMINI.md`、`converted/ft.json`、`manifest.js`、`manifest.json` 经哈希核对未变；未跟踪 `docs/ARCHITECTURE.md`、`docs/LESSONS.md` 保留。未推送、未部署。

## 2026-12-03 · Codex · 热点事件智能分析实现

- 主题规划与接口约定：[热点事件证据与影响分析](docs/work/2026-12-03-hot-event-intelligence.md)。前后台各在自己的 `codex/recommendation-v1` worktree。
- 前台 `index.html` 增加可展开事件详情：按时间显示来源报道、政治/科研进展、行情观测与 AI 引用；证据标签注明样本大小，市场结果注明不代表因果。`devtools/e2e/tests/s_hotintel.js` 的桌面/移动验收 6 项通过，截图 `devtools/e2e/shots/hot_event_intelligence.png` 使用合成数据。
- 后端增加迁移 019、`/api/hot/events/analyze` 和 `/api/hot/events/market-refresh`；引用 ID 校验、来源哈希缓存、每日预算、数据库 advisory lock、EIA/Alpha Vantage 日频适配和 market-model/historical-mean 事件窗计算均在服务端实现。保留旧 `items[]` 与迁移未应用时的兼容读取。
- 定向测试 `tests.test_hot_intelligence tests.test_hot_market tests.test_hot_events tests.test_api_router` 共 39 项通过；Python 编译与前台语法、重名函数、差异检查通过。
- 迁移 019 未应用，市场凭证/资产映射未提供；无真实行情或真实 AI 模型输出的线上验收。未合并、未推送、未部署。接手后先核对两个 worktree 与主题记录，不要把 E2E 截图当生产数据。
- 代码提交：前台 `445ed99`，后端 `98fcf50e`；各自提交在对应 worktree 的 `codex/recommendation-v1`。

## 2026-12-01 · Codex · 推荐分支评审

- 两仓库 `codex/recommendation-v1` 已合入各自最新 `master`。后端修复目录源默认候选资格与 GET 响应共享缓存；前台只把服务端实际排到首页的卡片归因于 `featured-v1`，曝光需持续可见 1 秒，精选栏保留原有本地排序。
- 后端 `tests.test_recommendation tests.test_api_router tests.test_opsapi` 30 项通过；前台语法、重复函数、定向浏览器 4 项通过。最新静态目录核算 1,244 条符合候选规则，但本地数据库运营表为空，未执行同步和迁移。
- 当前仍是时间排序基线，没有线上 A/B 或有效阅读/播放事件，不能声称提升。两个主题分支已快进合回本地 `master`，合并前用户改动已恢复；未推送、未部署。

## 2026-12-01 · Codex · 推荐首页第一阶段

- 前后台分支均为 `codex/recommendation-v1`；接口约定、改动、定向验证与未覆盖范围见 [主题记录](docs/work/2026-12-01-recommendation-v1.md)。本地预览 `http://127.0.0.1:8926/`。
- 已合并、未推送、未部署。运营目录到真实数据库的推荐查询及迁移仍需验收；有效阅读和播放事件待后续接入。

公共进度只维护在 [PROJECT_STATUS.md](PROJECT_STATUS.md)，稳定结构见 [PROJECT_CONTEXT.md](PROJECT_CONTEXT.md)，规则见 [AGENTS.md](AGENTS.md)。本文件追加交接证据，不复制完整聊天或密钥。

## 2026-11-30 · Codex · 接续 Claude 并接入共享知识

- 范围：两个仓库的项目上下文与 agent 入口；按用户明确要求补充文档。业务代码未修改，Git 提交与部署未执行。
- 读取的仓库：`E:\Ztree\my-archive`、`E:\Ztree\shelf-directory`；当前都在 master，有用户未提交内容，见公共状态中的保护清单。
- 还原了 Claude 最后会话：用户四项问题实际在 11-29 10:19（Asia/Shanghai）提出，10:32 补充“开关已开但投稿库为空”“EPUB 丢图和空白”，并回复“按推荐”；Claude 随后因账号验证限制中断，没有为这轮任务创建开发分支或业务修改。
- 11-28 是前一轮投稿 v3 的合并时间。不要把现存 ops 分支当作最后四项任务的未完成实现。
- 旧的“未部署、开关关闭”描述已被用户后续反馈部分更新；线上版本和数据归属仍需核实。
- Codex 已补写 [业务修复规划](docs/work/2026-11-30-reader-submission-fixes.md)，状态待确认；用户指定的工作顺序是 bug → 设计 → 优化。此次文档接入不是业务规划的确认。
- 新增前后台同名知识入口和 Claude/Codex/Antigravity 读取指引；公共状态集中在前台，后台引用，服务端模块与交接另存本仓库。
- 应用边界：`app/` 主要用于 Android 打包，当前核实版本在 Claude 的 Capacitor 应用分支；没有把应用文件移入主线。
- 验证范围：文档链接、规则单一来源、Git 差异、知识文件不进入前台静态发布、后台内部记录不放进公开 docs，以及已有业务文件指纹不变。实际结果记入 [文档接入记录](docs/work/2026-11-30-context-sync.md)。
- 下一步：让新会话读取 AGENTS.md → PROJECT_CONTEXT.md → PROJECT_STATUS.md → HANDOFF.md；已有会话需要重新读取。业务开发先按既有确认流程推进修复规划，优先调查 BUG-01 和复现 BUG-05。

## 2026-12-03 · DeepSeek Harness · SEO：目录条目独立页面与收录

- 问题（线上 `books.zhitree.cn` 实测）：所有路由返回同一个 1.6 MB 应用外壳，HTML 里只有约 2 千字导航，条目（文章/音频/视频/书籍）由 `adminbook.zhitree.cn/directory.json` 在浏览器里取；8 个栏目页几乎同构；`/picks/books/` 当时是 `noindex, follow`；sitemap 只有 20 个地址。Googlebot UA 取到 200、robots.txt 允许、meta robots 正常，所以不是被挡，而是「已抓取、未编入索引」的典型：没有可索引的正文、页面重复。
- 改动（`seo.py` + 新增 `seo_directory.py`）：构建时读取公共目录，给每个条目写 `/c/<id>.html`（独立 title、description、canonical、JSON-LD，正文含简介、作者、来源节目、日期、标签、书的章节目录），写 `/c/` 总目录，栏目页的 `<noscript>` 列出本栏目条目（最多 200 条），`/picks/books/` 改为可索引，描述里带条目数。实测生成 1226 个条目页、sitemap 1248 个地址；构建校验通过。
- 内容风险（不是被挡的原因，但会影响收录质量）：目录里有 22 条优惠码/联盟类文章（已不生成独立页）、168 条只有「第 N 名 · 浏览…」的榜单占位、197 条没有简介；另外 `library/books/` 里还有 z-library 的 PDF（`政治的人生-王沪宁-z-library…pdf`）会随站点发布，robots 只挡了另一个，建议移除或挡掉。
- 未部署：这次只在本机构建验证（临时 `dist_seo/` 已删除），线上仍是旧版本。

## 2026-12-03 · DeepSeek Harness · 精选书籍：书源、豆瓣目录书、封面与筛选

- 仓库与分支：`my-archive`、`shelf-directory` 都在 **master**；`agy/ui-tokens` 已全部并入 master（`master..agy/ui-tokens` 为 0），没有待合并分支。
- 书籍数量：维基文库新增 26 本中文公版（1610 章，标题已转简体、剥掉 `{{另|…}}`/`-{冲}-`/`{{註|…}}` 这类标记），中文书 26 → 52 本。
- 豆瓣目录书：抓「小说/历史/哲学/科学/诗歌」五个标签各 20 本，去重 96 本，作为 `catalog: true` 条目入库（只登记、跳豆瓣，不托管正文）；新增 5 个豆瓣书单。
- 页面：精选书记录页一颗「筛选/排序」药丸，点一下在 默认 → 可站内读 → 热度 之间切换；卡片上能读的是「试读」，仅目录的是「去豆瓣」；搜索与筛选同时生效。移动端是同一颗按钮（40px 高），没有多级菜单。
- 封面：公版书重做为「纸面 + 书色书脊 + 语种/授权小字 + 宋体标题」；豆瓣封面走 `/api/img` 中转（`imgapi.py` 已放行 `img*.doubanio.com` 的书封路径）。
- 提交：`my-archive` 13f9d0b、4fcf78a、7ee9043、57a2072 等；`shelf-directory` 97a8202c、e790d013 等，均已在各自 master 历史中。未推送、未部署。
- 验证：`dup_funcs.py` 1019 个函数无重名、`syntax_check.py` OK；演示站实测三种模式切换、书单、搜索（马伯庸 5 本）。豆瓣封面在本机仍回退纸面封面（没有中转服务），需部署后台后确认。
- 已知限制：96 本目录书只能跳豆瓣；诗经截到 300 章（站点上限）；部分古籍回目只有「第 X 回」；余下 16 本维基文库候选被限流 429 挡住，待补。

## 2026-12-01 · DeepSeek Harness · 接续 agy/ui-tokens 的二级 Tab

- 主题规划：[UI 设计令牌与多级 Tab 收口](docs/work/2026-12-01-ui-tokens.md)。仓库 `my-archive`，分支 `agy/ui-tokens`，worktree `E:\Ztree\wt\agy-ui-tokens`，基线 `master@c57c909`。
- 接手时分支已有 5 个提交（Antigravity，11-30 19:21 至 12-01 11:10，都在 `index.html`）。Antigravity 停在用户的第 11 条反馈：二级 tab 默认不要显示，切换时才突出；它给了方案但没有开工。
- 本轮按用户「PC 端不能只靠鼠标提示」的要求实现：手机只留居中圆点，滑动或点圆点浮出胶囊 1.8 秒；宽屏文字行常驻、圆点隐藏。覆盖看什么、精选读物、听什么；未改精选文章的栏目 chip。
- 把三处抢手势的滑动监听合成一处（`watchSwipe` → `l2Swipe`，没有二级时才 `shStep`）。之前实测划一下会先切书单、再跳到精选文章。
- 提交 `3786d8d`（`index.html` + 规划文件），`3e692d7`（统一二级 tab 药丸、滚动唤醒）。12-01 17:05 用户确认后已快进合并进本地 `master`：`master` = `3ed8ff4`，合并前把主目录里未提交的 AGENTS/GEMINI/文档/`index.html` 一行 auth 改动 stash，合并后原样恢复；未推送、未部署。
- 验证：`dup_funcs.py` 1015 个函数无重名；`syntax_check.py` OK；演示站 + Playwright 截图核对了手机 390px、桌面 1280px、深色主题、真实书籍目录（38 本）、合成左滑。
- 回归未通过且未修：快速套件 25 条新失败、`s_first` 未跑完；复跑 8 个相关测试同样 25+1 条失败，`s_watchrow` 崩在已删除的 `.gl-seg a[data-wtab=""]`。这些都是按旧 UI 写的断言，详见规划第 4 节。
- 下一步：先按新交互改这些断言，再处理 `s_first` / `s_dir` / `s_shell` 的崩溃，然后真机验收；合并要用户明说。

## 后续追加格式

- 日期与 agent；主题规划链接；仓库、分支、worktree 与相关提交。
- 已完成的具体改动及证据；实际运行的验证与结果。
- 未完成项、阻塞条件、下一步；是否合并、推送、部署分别说明。
- 如公共状态发生变化，同时更新 PROJECT_STATUS.md；不覆盖其他 agent 的交接条目。
