# 今日听什么：榜单的歌曲列表改为两列（2026-11-13）

状态：已合并到 master

## 1. 任务清单（用户）

- [x] 今日听什么 → 榜单：歌曲列表为两列。

## 2. 规划（Claude）

### 现状

“为你推荐”的歌曲行在宽屏（900 px 以上）是两列，榜单和其它歌单是一列（11-05 我有意这样做：“榜单顺着往下读”）。榜单一列时右边大片空白，用户要改成两列。代码：`.lp-rows{grid-template-columns:minmax(0,1fr);max-width:820px}` 和 `@media (min-width:900px){.lp-rows.lp-forrows{两列}}`；“为你推荐”给列表加了 `lp-forrows`，`lpSongsHTML()`（榜单、发现里的风格和场景歌单、我的歌单）没有加。

### 做法

- `lpSongsHTML()` 里，音乐一侧（不是播客）的歌曲行也加 `lp-forrows`：宽屏两列，铺满到右边，一行一行排（第 1 名在左、第 2 名在右，再往下），“再加载 30 首”时前面的位置不动。
- 手机和窄屏（900 px 以下）仍是一列；播客一侧不动；搜索结果和歌手页不动。
- 范围说明：榜单、发现里的歌单、我的歌单用的是同一个函数，所以三处一起变两列，保持一致。

### 分工

| 任务 | 负责 | 分支 / worktree | 会改的文件 | 不许碰 |
|---|---|---|---|---|
| 榜单歌曲两列 | claude | `claude/chart-columns` · `E:\Ztree\wt\claude-chart-columns` | `index.html`（`lpSongsHTML` 一处）、`devtools/e2e/tests/s_listen.js` | `miniprogram/`、翻译词典单行 |

### 验收

- 1280 px 宽：榜单的歌曲两列，右列贴到页面右边，名次 1、2 在同一行。
- 1280 px 宽：发现里的歌单、我的歌单同样两列；播客的榜单仍是一列。
- 手机（390 px）：仍是一列，不横向滚动。
- `s_listen` 新增 2 条（宽屏两列、手机一列），其余同基线。
- 预览：http://127.0.0.1:8820/listen/ → 榜单。

### 端口

- claude：8800–8899、9440–9449。

## 3. 进度

### claude

- 11-13 完成：`lpSongsHTML()` 里音乐一侧（榜单、发现里的歌单、我的歌单）的歌曲行加 `lp-forrows`，宽屏（900 px 以上）两列，一行一行排；手机、窄屏、播客一侧仍一列。预览里 1280 px 下“华语热歌”两列、30 首。
- 新测试 `s_chartcols` 7 条（已加进 `run_all.ps1` 的总列表）。
- 发现：`s_listen.js` 在 master 上从第 97 行起就是坏的（一条检查失败后在第 109 行崩溃），后面的检查都没跑；不是这次引起的，没动它。往那里加检查走不到，新检查另放在 `s_chartcols.js`。
- 文档：README 的“今日听什么”条、中英文使用指南各加了一句列数说明。

## 4. 合并记录

- 合并顺序：`claude/chart-columns` 合并到 master。
- 合并后的测试结果：`s_chartcols` 7、`s_music_data` 11、`s_music_core` 27、`s_quality` 4、`s_focus` 53、`s_player2` 11、`s_music_search` 43、`s_artist` 18、`s_music_modes` 17、`s_phonebar` 35、`s_audiobook` 36，全过；`s_listen` 仍是原来的坏法。
- 删除的分支和 worktree：`claude/chart-columns`、`E:\Ztree\wt\claude-chart-columns`。
