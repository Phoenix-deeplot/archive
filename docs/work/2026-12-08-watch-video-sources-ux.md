# 「看什么」视频来源扩充与移动端单层筛选设计（2026-12-08）

状态：规划中

## 1. 任务清单（用户）

- [ ] 扩充视频平台来源与条数（解决目前仅 `hot-bilibili` 10 条 + `hot-youtube` 10 条共 20 条热榜太少的问题；同时支持需免费 Key 的 YouTube 热门及免 Key RSS 视频源）
- [ ] 增加 **纪录片、动画、AI 相关、高收藏** 的优质视频内容
- [ ] 优化「看什么」界面显示设计：**避免多级 tab**，充分考虑移动端单手触控与横滑浏览体验

## 2. 规划（Claude）

### 分工

| 任务 | 负责 | 分支 / worktree | 会改的文件 | 不许碰 |
|---|---|---|---|---|
| 扩充 B 站分领域热榜 + 免费高质视频源 + 采集条数提升 | claude | `claude/watch-video-ux` · `E:\Ztree\wt\claude-watch-video-ux-sd` | `hotapi.py`, `opsapi.py`, `registry/shelves.json`, `tests/test_hot.py`, `tests/test_opsapi.py`（视需要） | `docs/directory.json`（由日常工作流生成） |
| 「看什么」单层横向筛选胶囊与移动端触控优化 + 高收藏排序 + 视频题材埋点 | claude | `claude/watch-video-ux` · `E:\Ztree\wt\claude-watch-video-ux` | `index.html`, `devtools/e2e/tests/s_watch_video_ux.js` | `converted/`, `vendor/`, `Ganet` 校验行 |

### 接口与数据约定

1. **热榜视频平台（`hotapi.py`）**：
   - 新增免 Key B 站垂类排行榜（复用 `p_bilibili`，返回标准视频条目 `url` + `heat` + `note` + `img` + `body`，支持站内 `embedOf` 播放）：
     - `bilibili_know`（B 站知识科普榜，`rid=36`）
     - `bilibili_tech`（B 站科技数码榜，`rid=188`）
     - `bilibili_anime`（B 站动画榜，`rid=1`）
     - `bilibili_doc`（B 站纪录片榜，`rid=177`）
     - `bilibili_film`（B 站影视榜，`rid=181`）
   - 保留 `bilibili`（总榜）与 `youtube`（支持免费 `YOUTUBE_API_KEY`，`maxResults=50`）。
2. **目录视频源与条数提升（`opsapi.py`, `registry/shelves.json`）**：
   - `HOT_FEED_BASE` 与 `shelves.json` 中视频热榜拉取条数由 `n=10` 提升至 `n=25`（总热榜视频可达百余条）。
   - 新增经实测连通（`HTTP 200`）的免 Key RSS 精品频道与 B 站分区：
     - **AI 与科技**：`Two Minute Papers`、`Fireship`、`3Blue1Brown`、`hot-bilibili-tech`、`hot-bilibili-know`
     - **纪录片**：`DW Documentary`、`hot-bilibili-doc`
     - **动画与短片**：`Kurzgesagt – In a Nutshell`、`Vimeo Staff Picks`、`hot-bilibili-anime`、`hot-bilibili-film`
     - **科普人文**：`Veritasium`、`TED`
3. **「看什么」单层无嵌套 UI（`index.html`）**：
   - 保持 `#dirBar` 隐藏，杜绝二/三级堆叠 Tab；保留 `#watchSeg` 单一水平区：
     - 模式切换 **`视频 | 图集`** + **单行横向可滑筛选胶囊**：`全部` · `AI 与科技` · `纪录片` · `动画` · `科普人文` · `高收藏`
     - 移动端：`flex-wrap: nowrap; overflow-x: auto; scrollbar-width: none; scroll-snap-type: x proximity`，单个胶囊触控高度 `>= 40px`，选中项自动水平居中，零换行挤压，首屏即见视频卡片。
     - 点击 **`高收藏`**：筛选高热度/高收藏口碑条目并按热度/收藏综合分排序（不增加额外排序下拉菜单）。
   - 保持 `s_watchrow.js`、`s_card_flow.js` 既有交互契约不破坏。

### 验收

- 后端：`python -X utf8 -m unittest tests.test_hot tests.test_opsapi tests.test_analytics` 全部通过；校验新增 B 站分区、YouTube RSS 与 Vimeo 解析格式。
- 前端：`dup_funcs.py`、`syntax_check.py`、`devtools.test_seo_pipeline` 通过；新增 `s_watch_video_ux.js`（验证桌面端 1280px 与移动端 390px 下无多级 Tab、单行横滑零水平溢出、触控高度 `>= 40px`、`AI 与科技 / 纪录片 / 动画 / 高收藏` 筛选及卡片流播放正常），并复跑 `s_card_flow.js`、`s_telemetry_hotflow.js`。
- 预览与端口：Claude 使用 `8800–8899`、`9440–9449`。

### 风险和要避开的冲突点

- `index.html` 上已有未提交的验证注释，仅在新建 worktree 中基于已提交 `master` 开发，合并时避开前 3400 行。
- 避免打破 `#watchSeg .gl-seg` 及 `a[data-dlanding="gallery"]` 等已有路由切换行为。

## 3. 进度

### claude
- 待用户确认规划后创建 worktree 并开始开发。

## 4. 合并记录

- 待定
