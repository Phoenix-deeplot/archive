# 知树阅读：跨 agent 交接

## 2026-12-01 · Codex · 推荐分支评审

- 两仓库 `codex/recommendation-v1` 已合入各自最新 `master`。后端修复目录源默认候选资格与 GET 响应共享缓存；前台只把服务端实际排到首页的卡片归因于 `featured-v1`，曝光需持续可见 1 秒，精选栏保留原有本地排序。
- 后端 `tests.test_recommendation tests.test_api_router tests.test_opsapi` 30 项通过；前台语法、重复函数、定向浏览器 4 项通过。最新静态目录核算 1,244 条符合候选规则，但本地数据库运营表为空，未执行同步和迁移。
- 当前仍是时间排序基线，没有线上 A/B 或有效阅读/播放事件，不能声称提升。主目录 `master` 存在用户未提交改动，尚未合回主线；未推送、未部署。

## 2026-12-01 · Codex · 推荐首页第一阶段

- 前后台分支均为 `codex/recommendation-v1`；接口约定、改动、定向验证与未覆盖范围见 [主题记录](docs/work/2026-12-01-recommendation-v1.md)。本地预览 `http://127.0.0.1:8926/`。
- 未合并、未推送、未部署。运营目录到真实数据库的推荐查询及迁移仍需在线下数据库验收；有效阅读和播放事件待后续接入。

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
