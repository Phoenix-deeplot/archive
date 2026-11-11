# 折叠左栏后的选项卡（2026-11-11）

状态：已确认（用户 2026-11-11 在聊天里确认了方案和两个取舍，说“开始”）

## 1. 任务清单（用户）

- [x] 电脑上把左侧列表折叠后，公共空间的六个选项卡（发现、热榜、今日听什么、图书、文章、看什么）没有入口，没法切换。
- [x] 折叠后右边多出一块空白。
- 用户的想法：把选项卡显示在右侧。

用户确认的取舍：

1. 这一排**不带“全部”**，只放这六个。
2. 折叠后，**书架分类（“我的书架”里的分类）不放进来**，只做公共空间这六个。

## 2. 规划（Claude）

### 现状（已在 1440×900 实测）

- 折叠 = 电脑宽度（≥ 981 px）下 `body.shell2.side-off`，`.side` 隐藏，`#cats`（这些选项卡）在里面，所以没有入口。
- 顶栏 `.top` 只有 [折叠键][搜索 520 px][工具栏]；内容区各块（`.dir-reco`、`.grid`、`.dir-bar`、`.view-head`、`.continue`）最大 1280 px 且靠左，折叠后屏幕越宽右边空得越多。
- 手机上 `#cats` 已经由 `shLayout()` 搬进 `#stripIn`（一排圆角标签）；这次的做法和手机一致：同一个元素换地方，不做两份。

### 设计

1. **选项卡放进顶栏**。顶栏里加一个空容器 `#topTabs`（在搜索框和工具栏之间，平时 `display:none`）。条件：电脑宽度 + 折叠 + 公共空间（`dirOn()`）时，`shLayout()` 把 `#cats` 搬进 `#topTabs`；展开左栏、切到我的书架、变成手机宽度，都由同一个 `shMove` 搬回原位。
2. **只显示六个**：发现 `[data-dbrowse]`、热榜 `[data-dhot]`、今日听什么 `[data-dlisten]`、图书 / 文章 / 看什么 `[data-dlanding]`。其余的类型行和“全部”（`[data-dtype]`）在这一排里用 CSS 隐藏（左栏展开时它们照旧在左栏里）。
3. **样式**：和手机上那排一样的圆角标签，当前项反色；不显示圆点和数字；这一排可以横向滚动，窗口窄时搜索框先缩短（150–300 px），再不够就滚动。点击、键盘、`aria-current` 全部沿用，一个事件处理也不加。
4. **去掉右边空白**：折叠时 `.main` 的左右留白改成 `max(原来的留白, (宽度 − 1280 px) / 2)`，内容（最宽 1280 px）整体居中，顶栏跟着对齐。不折叠时不变。
5. 没有新增文字，不碰翻译词典（不和 Codex 抢词典行）。

### 不做

- 折叠后的书架分类（用户已确认不做）。
- 折叠后“我的书架 | 发现世界”的切换：它在左栏头部，折叠时同样看不到。这一项没被要求，做完后在报告里单独提出，由用户决定。
- 展开状态下的布局不改。

### 分工

| 任务 | 负责 | 分支 / worktree | 会改的文件 | 不许碰 |
|---|---|---|---|---|
| 顶栏选项卡 + 折叠居中 + 测试 | claude | `claude/folded-tabs` · `E:\Ztree\wt\claude-folded-tabs` | `index.html`（顶栏加 `#topTabs`、一段 CSS、`shLayout()` 里一行搬运）、`devtools/e2e/tests/s_sidefold.js`（新）、`devtools/e2e/run_all.ps1`（列出新测试） | 翻译词典行、`hotapi.py`、RSSHub 相关文件、`manifest.js`、`manifest.json` |
| （无） | codex | — | — | — |

### 接口约定

无（只改页面）。`#cats` 是同一个元素，搬运只改它的父节点。

### 验收

- 新测试 `s_sidefold.js`：
  - 1440 宽、折叠、公共空间：`#cats` 在 `#topTabs` 里，可见；六个标签的文字顺序对；`[data-dtype]` 行不可见；点每一个标签，`aria-current` 跟着走、页面切换（发现 / 热榜 / 听 / 图书 / 文章 / 看什么）；
  - 展开左栏：`#cats` 回到左栏，`#topTabs` 隐藏，其余不变；
  - 折叠 + 我的书架：`#topTabs` 隐藏，顶栏和现在一样；
  - 1000、1440、1920 宽：顶栏不溢出，搜索框 ≥ 150 px，内容左右留白相差 ≤ 2 px（居中），没有元素超出内容区右边；
  - 手机宽度（390）：`#cats` 仍在 `#stripIn`；从折叠的电脑宽度缩成手机再放大，位置都正确。
- 相关旧测试不退步：`s_public_bar`、`s_search_scope`、`s_lang`、`s_dir`、`s_hotpage`、`s_mobile`、`s_first`、`s_gallery`（`s_dir`、`s_hotpage`、`s_mobile`、`s_first` 在 master 上本来就有失败，只要求和合并前一样）。
- 改完 `index.html` 后跑 `syntax_check.py` 和 `dup_funcs.py`。
- 预览地址和点哪里，开发完给用户（折叠键在顶栏最左；折叠后看顶栏中间一排）。

### 端口

- claude：8800–8899、9440–9449；codex：8900–8999、9450–9459。

### 风险和要避开的冲突点

- `index.html` 里这次只加三处小改动（一个空 `div`、一段 CSS、`shLayout()` 的一行），Codex 的分支（`codex/feed-media-presentation`）也改 `index.html`，不同函数能自动合并。
- `#cats` 被 `shLayout`、`shStep`、`MutationObserver` 引用：搬运之后这些还要能找到它，测试里覆盖（手机的搬运已经在用，风险低）。
- 顶栏已经比较挤：窄窗口（981–1100 px）要特别看。

## 3. 进度

### claude

- 2026-11-11 规划写好，用户已确认，开分支开工。
- 2026-11-11 **做完**（`claude/folded-tabs`，一个提交）：顶栏里搜索框右边加 `#topTabs`；`shLayout()` 在电脑 + 折叠 + 公共空间时把同一个 `#cats` 搬进去（六个胶囊标签，没有“全部”、圆点、数字和书架类型行），其余状态搬回原处；折叠后内容居中（最大 1280 px，左右留白相等）；窄屏（981–1100 px）搜索框最窄 150 px、标签不被截断，英文界面也不溢出。测试 `s_sidefold.js` 25 项全过；`s_public_bar`、`s_search_scope`、`s_lang`、`s_gallery` 不退步；`s_dir`、`s_hotpage`、`s_mobile`、`s_first` 的失败和主干上同样存在。
  - 没做：折叠后“我的书架 | 发现世界”的切换（用户没要，折叠 + 我的书架时顶栏和原来一样）。

### codex

## 4. 合并记录

- 合并顺序（2026-11-11，用户说“合并吧”）：先 `claude/folded-tabs`，再 `claude/watch-tabs`；shelf-directory 的 `claude/gallery-depth` 在这两个之前合并。每个分支先并入最新的 master 再合并（`--no-ff`）。
- 合并后的测试结果：`s_sidefold` 25、`s_public_bar` 28、`s_search_scope` 20、`s_lang` 13、`s_gallery` 60 全过；`s_dir`、`s_hotpage`、`s_mobile`、`s_first` 的失败和合并前的主干一样。两个分支并在一起后又跑了一遍（见 `2026-11-11-watch-tabs-gallery-depth.md`），冲突只有 `run_all.ps1` 里测试清单那一行（两边各加了一个测试名），两个都留下。
- 删除的分支和 worktree：`claude/folded-tabs` 和 `E:\Ztree\wt\claude-folded-tabs`。
