# 搜索直达工具与专题页二期：一步直达体验 + AI 对照翻译 + 双语 SEO（2026-12-24）

状态：待合并（`claude/reader-tools-v2` 已完成开发并通过验收，待用户指令“合并”）

## 1. 任务清单（用户）

- [x] **EPUB / PDF 一步进阅读**：`/tools/epub-reader/`、`/tools/pdf-reader/` 选文件或拖拽后跳过“添加”确认弹窗，直接转换并静默写入本机书架、立即全屏进入阅读器 `#reader`（同文件哈希直接续读旧副本）。
- [x] **「双语阅读」重构为「在线翻译与双语对照」（方案 A）**：改路径为 `/tools/translate/`（`/tools/bilingual-reader/` 301 跳转），接入现有 `/api/translate`（`trLines` + 本地段落缓存），内置英文样本可一键试译，页内直接输出「双语对照 / 仅译文 / 仅原文」，支持一键进入阅读器精读对照并关联英文原著。
- [x] **「英语听力」原地在线收听**：`/listen/english/` 挂载主站播放器，保留静态 SEO 节目清单，点击单期直接调用底部 `#plBar` 原地播放（倍速、连播、进度保存），保留次级 `/c/<id>` 详情入口。
- [x] **「英文原著」「公版名著」直达阅读**：`/picks/books/english/`、`/picks/books/classics/` 点书名直接打开章节/第 1 章正文（或续读上次位置），只在右侧保留小「简介」链到 `/c/<id>`。
- [x] **「科技热榜」接入实时切榜**：`/hot/tech/` 保留静态 SEO 列表，加载后启用平台标签切换（离线切换静态分组；在线切入 `/hot/` 科技板块实时榜单 `state.hot.sel.c = 'tech'`、`view = 'boards'` 并提供进入全部热榜入口）。
- [x] **中英双语适配与可见内链**：新增 `/en/tools/...`、`/en/listen/english/`、`/en/picks/books/...`、`/en/hot/tech/` 共 8 个英文静态页，互配 `hreflang` 并写入 `sitemap` / `llms.txt`；页内交互提示与语言切换接入 `zh`/`en`；在主站空书架/公开入口区补全可见链接（不破坏现有布局），提升内链权重。

## 2. 规划（Claude）

### 分工

| 任务 | 负责 | 分支 / worktree | 会改的文件 | 不许碰 |
|---|---|---|---|---|
| 工具直达、在线翻译、听力/原著/热榜直开、双语页与内链 | claude | `claude/reader-tools-v2` · `E:\Ztree\wt\claude-reader-tools-v2` | `reader_pages.py`、`index.html`、`seo.py`、`serve.py`、`vercel.json`、`devtools/test_seo_pipeline.py`、`devtools/e2e/tests/s_reader_tools.js` | `E:\Ztree\shelf-directory`、`master` 直接开发、线上配置 |

### 接口约定

- 前端翻译沿用现有 `shelf-directory` `/api/translate`（`trLines()` / `trRun()` / `trAvailable()`），不新增或修改后端接口；`/api/translate` 未配置或超限时显示明确提示并保留离线进入阅读器能力。
- 中文静态入口：`/tools/epub-reader/`、`/tools/pdf-reader/`、`/tools/rss-reader/`、`/tools/translate/`、`/listen/english/`、`/picks/books/english/`、`/picks/books/classics/`、`/hot/tech/`。
- 英文静态入口：上述 8 个路径全部加 `/en/` 前缀（`/en/tools/...` 等），与中文页互配 `hreflang="zh-CN"`、`hreflang="en"`、`hreflang="x-default"`。
- 旧路径 `/tools/bilingual-reader` 及 `/tools/bilingual-reader/` 在 `vercel.json` 与 `serve.py` 中重定向到 `/tools/translate/`（`/en/tools/bilingual-reader` 同理）。

### 验收

- Python 检查：`python -X utf8 devtools/e2e/syntax_check.py`、`python -X utf8 devtools/e2e/dup_funcs.py`、`python -X utf8 -m unittest devtools.test_seo_pipeline` 全部通过。
- E2E 测试：`s_reader_tools.js` 覆盖：
  1. 16 个中/英静态页生成、`hreflang`、`llms.txt`、`sitemap`、空专题 `noindex, follow`、301 跳转与主站可见内链；
  2. `/tools/epub-reader/` 错误格式报错 + 有效 EPUB 跳过弹窗直接进 `#reader`（含 `/en/tools/epub-reader/` 英文报错与界面）；
  3. `/tools/translate/` 试译样本一键填充 -> `/api/translate` mock 原地输出双语对照并切换三态 -> 一键进阅读器；
  4. `/listen/english/` 点击单期直接驱动 `#plBar` 播放；
  5. `/picks/books/english/` & `/picks/books/classics/` 点击书名直接打开正文/章节，次链保留 `/c/<id>`；
  6. `/hot/tech/` 桌面/手机端（`390x844`）无溢出，支持来源标签切换及进入 `/hot/` 科技板块。

### 端口

- claude：8800–8899、9440–9449（`rig.ps1` 默认端口）。

### 风险和要避开的冲突点

- `index.html` 全文为单一大函数，不能出现重名函数；改后必须跑 `syntax_check.py` 和 `dup_funcs.py`。
- `make_demo.py` 构建时 `directory` 尚未启动，测试有目录与空目录两种状态时需兼容 `rig.ps1` 默认构建。
- `master` 工作区已有用户未提交的 `index.html` 本地修改，本分支所有开发只在 `E:\Ztree\wt\claude-reader-tools-v2` 中进行。

## 3. 进度

### claude

- 已完成并提交至 `claude/reader-tools-v2`（`syntax_check.py` / `dup_funcs.py` / `test_seo_pipeline.py` 16/16 / `s_reader_tools.js` / `s_search_direct.js` 均通过）。

## 4. 合并记录

- 合并顺序：
- 合并后的测试结果：
- 删除的分支和 worktree：
