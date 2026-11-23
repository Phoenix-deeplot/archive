# 音乐“整首优先”修复（2026-11-23）

状态：已合并（见 4）。这是一个小的修 bug 任务，开工时没有先写规划，这份是做完后补的记录。

## 1. 任务清单（用户）

- [x] “今日听什么”里推荐的 Apple Music 歌是 30 秒试听；切到“整首优先”或波点，播放时仍然是试听，重新播放还是试听。默认就是整首优先：点一首歌自动找合适的音源放整首；正在放试听时，切换音源或整首优先后立刻放整首，后面队列里的歌也一样。
- [x] 是否优化 UI，让切换音源更方便（很多用户不知道这个功能），或者自动无感切换。

## 2. 规划（Claude）

### 分工

| 任务 | 负责 | 分支 / worktree | 会改的文件 | 不许碰 |
|---|---|---|---|---|
| 页面播放逻辑、来源标签、测试、文档 | claude | `claude/music-full` · `E:\Ztree\wt\claude-music-full` | `index.html`、`devtools/e2e/tests/s_music_whole.js`、`s_music_search.js`、`services/sync_dev.py`、`run_all.ps1`、README、使用指南 | `shelf-directory`（服务端不用改） |

### 接口约定

- 没有改接口。页面照旧问 `/api/listen?resolve=1&t=&a=&d=&id=&lang=&region=&q=`，多用了已有的 `fresh=1`（不用服务那边记着的“没有整首”）。

### 验收

- `s_music_whole`（新）、`s_music_search`（旧预期按新规则改）和其余音乐 / 播放器测试通过；页面快速回归失败的是原来的 15 行。
- 真实服务对照：同一首 Apple Music 歌，没改的页面放 30 秒试听，改过的页面放整首。

## 3. 进度

### claude

原因（都在 `index.html` 的播放器里）：

1. Apple Music 的歌时长是 30（试听的长度），`plLenCheck` 拿找到的整首（约 3 分钟）和它比，判成“长度不对”，退回候选里排在后面的试听。这是主因。现在歌长不到 45 秒时不比。
2. “问过一次”被记成永久（`rsDone` / `rsAsked`）。现在读者按的（点歌、再放、上一首 / 下一首）和选“整首优先”会再问（`lpRedo` / `lpRedoAll`，带 `fresh=1`）。
3. 改“音源”设置对正在放的歌没有作用。现在 `plSrcChanged` 马上找整首、从同一位置接上；选“只用免费合规源”也马上生效。
4. 提前问来的结果只写进了 `lpSeen` 里的歌，没写进播放条里的那份（`state.tmp`）。`lpApplyResolve` 现在两份都写。
5. 自动找整首只对国内读者。现在对所有读者（`lpUpgrade` 去掉了地区条件；`lpPromise` 仍按读者一侧的来源算）。

UI：以自动为主；“正在播放”页歌名下加一个来源标签（“波点音乐 · 整首 ▾” / “Deezer · 试听 ▾”），点开是这首歌的音源列表。

测试做的时候学到的：页面自己的“二次询问”（`plRetryWhole`，2.5 秒后）会掩盖“没有再问”，测试里要等它先跑完；假服务的 6 秒试听放完会接到列表第一首，所以要同时检查放的是哪一首；假服务里试听歌写 30 秒（`Whole Song One…Four`），整首的假声音是 12 秒。

### codex

（没有分到这个任务。）

## 4. 合并记录

- 合并顺序：先把 `master`（含 Codex 的 `codex/password-preview`）并进 `claude/music-full`，无冲突，再合并到 `master`。
- 合并后的测试结果：见合并时的汇报。
- 删除的分支和 worktree：`claude/music-full`、`E:\Ztree\wt\claude-music-full`。
