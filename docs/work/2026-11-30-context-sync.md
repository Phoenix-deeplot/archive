# 前后台共享知识接入（2026-11-30）

状态：文档接入与检查完成；未提交、未合并、未推送、未部署。

## 1. 用户要求

- my-archive 是前台，shelf-directory 是服务端及后台管理，app/ 主要用于 Android 安装包。
- 现在在两个目录加入 Codex 的文档同步部分，使 Claude、Codex、Antigravity 共用知识体系。

## 2. 实施范围

- 本次为用户明确要求的文档接入，补充现有目录的知识入口，不进行业务开发，不改变既有规划确认与开发 worktree 流程。
- 前台：AGENTS.md 追加知识入口，CLAUDE.md 追加引用；新增 GEMINI.md、PROJECT_CONTEXT.md、PROJECT_STATUS.md、HANDOFF.md 与本文。
- 后台：新增 AGENTS.md、CLAUDE.md、GEMINI.md、PROJECT_CONTEXT.md、PROJECT_STATUS.md、HANDOFF.md，以及 devtools/context/2026-11-30-context-sync.md。
- 公共规则仍只写在 my-archive/AGENTS.md；公共结构与状态集中在前台，后台用相对链接引用，不维护重复公共清单。
- 服务端内部交接放 devtools/context/，不放服务端公开发布的 docs/。前台根目录 Markdown 已被 seo.py 和 .vercelignore 排除。
- Antigravity 的入口采用项目根目录 GEMINI.md / AGENTS.md，依据 [官方规则说明](https://antigravity.google/docs/rules/)；不创建全局配置，也不改用户的应用设置。
- 不修改原有业务修复规划，不把此次文档授权解释成其已确认。

## 3. 接口与同步约定

- 不改 HTTP API、数据库、对象存储或应用打包接口。
- 所有 agent 读取同一份公共状态；新定位、验证、提交和合并后更新自己分支的规划与交接，合并时统一公共状态。
- 独立 worktree 的相对跨仓库链接可能不适用；通过 git worktree list 定位两主目录，只读取主目录最新事实，不直接跨写其他 agent 的目录。
- 文档是版本化知识共享，不是自动同步聊天记录；已有会话需重新读取入口。未提交文件不会自动出现在其他分支、设备或远程仓库。

## 4. 验证

- 已检查 14 份新增/修改文档、49 个本地链接，全部有效；Claude/Gemini 入口包含共享规则引用，后台没有复制公共 bug 清单。
- 两仓库 git diff --check 均通过；调用前台 seo._root_names 验证根目录知识 Markdown 不进入发布清单；后台新增文件均位于 vercel.json 的输出目录 docs/ 之外。
- 对比前台 4 个、后台 7 个原有业务/用户文件的 SHA-256 指纹，全部不变；未触碰原有未提交修改。
- 不运行业务测试或重新构建用户清单，因为本次没有业务代码改动。

## 5. 交接

- 业务优先级和待核实问题见 PROJECT_STATUS.md；仍需确认的修复规划见 2026-11-30-reader-submission-fixes.md。
- 本次没有分支提交、master 合并或部署记录；后续提交只加入本任务明确列出的文档。
