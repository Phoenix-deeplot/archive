@AGENTS.md

## 给 Claude 的补充

- 回复用中文。大的或有歧义的设计，先讨论再动手。
- 给用户看预览时，把测试地址写清楚，并说明点哪里能看到什么。
- Windows：Bash 工具会弄乱 `$`、here-doc、引号和中文，写脚本用 Write 工具，再用 PowerShell 5.1 运行（没有 `&&`）。
- 页面是一个大函数：改完跑重名函数检查和语法检查。
- 规划文件由 Claude 写、用户确认；任务进度写在规划文件的“进度”部分，各写各的小节。

## 共享项目知识

开始或接续任务时读取 [PROJECT_CONTEXT.md](PROJECT_CONTEXT.md)、[PROJECT_STATUS.md](PROJECT_STATUS.md)、[HANDOFF.md](HANDOFF.md)。与 Codex、Antigravity 共用这些文档；不在本文件复制维护进度。更新方式见 `AGENTS.md` 的“共享知识入口”。
