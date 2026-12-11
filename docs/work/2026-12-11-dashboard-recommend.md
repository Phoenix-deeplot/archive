# 看板与推荐改造（2026-12-11）

状态：本地实现并验证，未推送、未部署。

## 1. 范围

接续 `2026-12-10-admin-streamline.md` 之后用户确认的下一批：

1. 「为你推荐」整页重写：五个模块 tab、候选节目表、筛选排序、规则建议、批量、回填默认；
2. 热榜、听什么接入模块归属（后台配置 + 接口参数 + 读者端首页过滤）；
3. 数据分析增加「来源 × 模块」维度；
4. 未声明模块的节目回填为显式全部模块。

## 2. 改动

### 后台（`shelf-directory`）

- `opsapi.py`
  - `get_programs` 增加 `contents`（已发布内容数）。
  - 新增 `backfill_modules`：只给 `metadata.modules IS NULL` 的节目写入五个模块，返回 `updated`。
  - `save_hot_settings` 保存每个热榜的 `modules`，并与已有 board 配置合并，旧客户端不传 `modules` 时不会清掉。
- `hotapi.py`
  - `board_index` 输出 `modules`；`GET /api/hot` 接受 `module=featured|selected|personalized|trending|latest`，按模块过滤榜单列表；空列表/未配置表示不限制。
- `catalog_lifecycle.py`
  - 目录条目支持 `modules` 读写，`listing`/`public` 返回；
  - `filter_groups` / `filter_programs` 增加可选 `module`，只过滤声明了模块的条目，未声明的维持原行为。
- `listen.py`
  - `GET /api/listen` 接受 `module`，过滤榜单组和播客节目；返回的组带 `modules`。
- `analyticsapi.py`
  - `dashboard` 的模块聚合补充完读、转化；
  - 新增 `module_sources`：按 `module_slug × 来源` 聚合曝光、点击、CTR、完读率、快跳率、转化、停留时间。
- `docs/admin/admin.js`
  - 「为你推荐」页改为五个模块 tab + 候选节目表（选择/节目/类型/内容数/当前模块/本模块表现/权重/本模块/操作），支持搜索、类型、模块状态、排序；行内加入/移出模块，权重保存；批量加入/移出/设权重；规则建议（按内容形式给模块和基准权重，只应用勾选项）；按本模块数据给出移出/提权建议（点击 ≥100：快跳率 ≥35% 建议移出，CTR 高于本模块均值且完读 ≥55% 建议 +3）；回填默认模块；模块规则与已配置投放收进折叠区。候选表的「本模块表现」读取近 14 天 `module_sources`，少于 200 次点击显示样本不足。窄屏只保留选择、节目、权重、本模块、操作五列。
  - 热榜设置每行增加五个模块勾选框并随保存写入。
  - 听什么/目录资源表增加模块勾选，保存即写 `catalog-settings`。
  - 数据分析新增「模块与来源」子页：各模块表现表、来源 × 模块明细表，点击少于 200 次标记样本不足。

### 前台（`my-archive`）

- `index.html`
  - `lpCleanGroup` 保留听什么榜单的 `modules`；
  - 首页「今日听什么」只从声明了 `featured` 的榜单里选，未声明的维持原行为。
- `devtools/e2e/fixtures/admin_simulation.js`：模拟节目模块、回填、热榜模块、目录模块、`/api/hot?module`、`/api/listen?module`、分析模块数据。
- `devtools/e2e/tests/`：`s_admin_streamline.js`、`admin_simulation_flows.js`、`admin_catalog_flows.js` 覆盖新页面与模块行为。

## 3. 接口约定

- `POST /api/ops` `action=save_program`：`modules` 为五个 slug 的数组；缺省不修改，`[]` 仍表示“未限制/全部可见”。
- `POST /api/ops` `action=backfill_modules`：`{ok:true,data:{updated,modules}}`。
- `POST /api/ops` `action=save_hot_settings`：`board.modules` 可选，缺省保留原值。
- `POST /api/ops` `action=save_catalog_item`：`modules` 可选，缺省保留原值。
- `GET /api/hot?module=<slug>`、`GET /api/listen?module=<slug>`：未配置模块的榜单/组不受影响。

## 4. 验证

- 后台浏览器验收（模拟服务）：`s_admin_streamline.js` **100 passed, 0 failed**，覆盖模块 tab、加入/移出、权重、规则建议、按数据移出/提权、模块 CTR、回填、热榜模块、目录模块、分析模块页；桌面 1280 与手机 390 宽度截图检查通过。
- 后端定向：`tests.test_opsapi tests.test_catalog_lifecycle tests.test_hot tests.test_listen tests.test_recommendation` **159 项通过**；`tests.test_analytics tests.test_recommendation tests.test_admin` **51 项通过**。
- 前台：`devtools/e2e/syntax_check.py` OK；`dup_funcs.py` 1106 个函数无重名；`devtools/test_seo_pipeline.py` 11 项、`devtools/test_automation.py` 3 项通过；`git diff --check` 通过。
- 未验证：真实 PostgreSQL 上的 `module_sources` 聚合与回填（本地无运营库）；未部署、未推送。
- 提交：后台 `98258a71`、前台 `2d215c6`（均本地 `master`）。

## 5. 剩余边界

- 热榜的模块参数只过滤「榜单列表」；单独请求某个榜单仍按平台可用性返回，因为热榜页是独立栏目。
- 分析模块维度依赖现有事件里的 `module_slug`；历史事件没有模块的会落在 `(other)`。
- 真正按模块数据调整权重需要有足够点击量；当前规则建议只按内容形式给基准，不读取历史表现。
