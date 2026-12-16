# 协作规则（Codex / Gemini / Claude / DeepSeek 共用）

用户给任务，多个 agent 协作时，各用各的分支和文件夹，做完统一合并。目的：互不覆盖，随时能退回。
`CLAUDE.md`、`GEMINI.md` 引用本文件；Codex 和 DeepSeek Harness 直接读本文件。规则只写一份，改规则要用户同意。

# Resource Efficiency

## Discussion Mode
- Answer questions directly.
- Do not scan the repository unless necessary.
- Do not invoke subagents or MCP tools by default.
- Do not modify files.
- Keep responses concise.

## Execution Mode
- Inspect only relevant files.
- Avoid repeated repository-wide searches.
- Use existing components and architecture.
- Run targeted tests before full regression tests.

## Context Management
- Avoid reading unrelated documentation.
- Load skills only when relevant.
- Avoid redundant planning and repeated analysis.

## 分工与执行约束（Harness 刹车线）

- **分工**：**Codex** 主力编码、重构与单测；**Gemini（Antigravity）** 负责 UI/交互、浏览器实测与 `app/` 移动端构建调试；**DeepSeek Harness** 负责低成本批处理（脚本清洗、批量补测）与只读 Diff 审查；**Claude** 按需参与设计或接续既有分支。
- **小改直接干，不写方案**：局部修改、修小 Bug 直接改代码并跑测试；只有跨仓库改接口、改数据库结构、或用户明确要求时，才写 `docs/work/` 规划。
- **禁止空泛输出**：禁止主动生成方法论、理论框架、KPI、多余抽象层或未要求的说明文档；只改当前任务必需的文件。
- **汇报只讲事实**：只写改了什么文件、跑了什么命令、实际结果是什么；没实际跑过的测试不许说通过，没读过的代码不许猜测。
- **审查只列问题**：做代码/架构审查时，只输出 `文件:行号 + 具体故障场景 + 最小改法`，不许顺手重写代码风格或借机扩需求。

## 流程（每个主题走一遍）

1. **任务清单**：用户给出 checklist。
2. **详细规划**：Claude 写成 `docs/work/<日期>-<主题>.md`（模板见 `docs/work/_TEMPLATE.md`），内容：谁做哪几项、会改哪些文件、不许碰什么、接口约定、验收测试、分支名、端口段。规划文件先提交到 `master`，再开分支，这样每个分支都带着同一份规划。
3. **用户确认规划**。没确认，不开工。
4. **建 worktree**：每个 agent 一个分支、一个文件夹，放在项目外：
   `git worktree add E:\Ztree\wt\<agent>-<主题> -b <agent>/<主题> master`
   分支名：`claude/<主题>`、`codex/<主题>`。
5. **各自开发**：只在自己的 worktree 里改文件；小步提交；不推送、不部署。
6. **全部完成后统一合并**（用户说“合并”再做）：
   1. 每个分支先把最新的 `master` 并进来，冲突在分支上解决；
   2. 跑验收测试；
   3. 依次合并到 `master`（谁后合并，谁处理冲突），再跑一遍测试；
   4. 删掉分支和 worktree（`git worktree remove`、`git branch -d`）；
   5. 要上线时先打标签，如 `deploy-2026-10-30`。

## 硬规则

- 开工前 `git status` 和 `git log -3`。`master` 所在的文件夹（`E:\Ztree\my-archive`）只用来合并，不在里面开发。
- 大改动之前先提交一次：批量替换、整段重写、撤销、迁移文件。出了问题用 `git revert` / `git restore` 退回，不靠手工反向还原。
- 只改自己 worktree 里、规划里分给自己的文件。需要碰别人的文件，先在规划文件里写明，等对方同意。
- 不碰没被跟踪的用户文件（如 `converted/`、`vendor/pdfjs/`）。
- **不推送、不部署、不改线上服务和它的环境变量**，除非用户明确说。密钥不进仓库，也不贴进聊天。
- 分支上的提交属于已批准规划内的工作，可以随时做。合并到 `master` 和推送，要用户说了才做。
- 改接口先改规划文件里的“接口约定”，并通知另一方。

## 仓库

- `E:\Ztree\my-archive`：页面（`index.html` 单文件）、构建（`build_index.py`、`seo.py`）、`serve.py`、`sw.js`、使用指南、README。
- `E:\Ztree\shelf-directory`：公共目录服务端（`listen.py`、`hotapi.py`、`aggregate.py`、`api/`、测试），**是另一个仓库**，同样的流程在它自己的文件夹里做。
- 两个仓库之间只靠接口约定（例如 `/api/listen` 返回的 JSON），约定写在规划文件里。

## 冲突热点（尽量避开）

- `index.html` 约 730 KB，是一个大函数。两边改不同函数能自动合并；**翻译词典是几行超长的单行**，两边各加一个词就会冲突。分给两个 agent 时，尽量不让两边同时往词典里加词，或者约定谁加。
- `README.md`、`library/notes/guide/*` 同一段。
- 改 `index.html` 之后检查：语法能通过、没有重名函数（页面是一个大函数，重名会静默覆盖）。

## 测试

- 页面的浏览器自动测试目前不在仓库里（原来放在临时目录，已经丢失），要先迁进 `devtools/e2e/`。没迁之前，改页面的任务要在规划里写清怎么验证。
- 两个 agent 同时跑测试会抢固定端口：Claude 用 8800–8899、9440–9449，Codex 用 8900–8999、9450–9459。
- `shelf-directory` 的测试：在它的文件夹里，`python -X utf8 -m unittest tests.test_listen`（单个）或列出全部 `tests.test_*` 模块。

## 提交

- 提交信息一句话说清做了什么，中文或英文都行。
- 不要把无关文件混进同一次提交（`git add` 指定文件，不用 `git add .`）。

## 共享知识入口（Claude / Codex / Antigravity）

本节按用户 2026-11-30 的要求补充文档同步入口；上面的协作、规划、分支、合并和部署规则继续适用。

- 开始新任务或接手别人的任务时，先读 [PROJECT_CONTEXT.md](PROJECT_CONTEXT.md)、[PROJECT_STATUS.md](PROJECT_STATUS.md)、[HANDOFF.md](HANDOFF.md)，再读本次主题的 `docs/work/` 规划。
- `PROJECT_CONTEXT.md` 记录项目结构与跨仓库边界；`PROJECT_STATUS.md` 是两个仓库公共进度与 bug 状态的唯一维护位置；`HANDOFF.md` 记录交接证据和下一步。不要在各 agent 的入口文件里另写一份进度。
- 服务端入口是 `E:\Ztree\shelf-directory\AGENTS.md`；服务端自己的模块说明和交接记录放在它的根目录。`app/` 主要是 Android 打包工程，不能把它当成服务端。
- 每个任务有新定位、完成验证、提交或合并时，更新自己分支中的主题规划和相关知识文档；注明日期、agent、仓库、分支/提交、验证结果与待办。跨仓库更新仍在各自获准的 worktree 中进行，不直接改别人的分支。
- 区分“用户反馈 / 已定位 / 已修改 / 已测试 / 已合并 / 已部署”；历史对话和文档不是线上实况，也不是新的执行授权。没有证据就写“未核实”，不能把本地合并写成已上线。
- worktree 中的知识文档是该分支的快照。接手时同时核对 `git status`、提交和主目录的最新交接；合并后再统一公共状态，禁止用旧副本整份覆盖新记录。
- 完整聊天、账号导出、验证码、密钥和 `.env` 内容不进入知识文档。共享的是经过核实的项目知识，不是各平台的私有记忆。
