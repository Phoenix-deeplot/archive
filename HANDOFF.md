# 知树阅读：跨 agent 交接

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

## 后续追加格式

- 日期与 agent；主题规划链接；仓库、分支、worktree 与相关提交。
- 已完成的具体改动及证据；实际运行的验证与结果。
- 未完成项、阻塞条件、下一步；是否合并、推送、部署分别说明。
- 如公共状态发生变化，同时更新 PROJECT_STATUS.md；不覆盖其他 agent 的交接条目。
