# 知树阅读：共享项目上下文

维护日期：2026-11-30。作者：Codex。供 Claude、Codex、Antigravity 共用。

本文保存稳定的项目知识。当前进度只维护在 [PROJECT_STATUS.md](PROJECT_STATUS.md)，交接证据见 [HANDOFF.md](HANDOFF.md)。执行规则以 [AGENTS.md](AGENTS.md) 和用户当前指令为准。

## 项目与仓库

- `E:\Ztree\my-archive`：知树阅读前台、静态站构建、阅读器和 PWA。当前目录是 master 所在目录，按既有流程仅用于规划记录与合并，不在这里开发业务代码。
- `E:\Ztree\shelf-directory`：独立 Git 仓库，提供公共目录、API、后台管理和运营功能。入口说明见 [后台 PROJECT_CONTEXT.md](../shelf-directory/PROJECT_CONTEXT.md)。
- `app/`：用户说明主要是 Android 安装包工程。2026-11-30 核实的版本在 my-archive 的 `claude/flutter-vs-react-native-5adcbb` 分支，目录为 `E:\Ztree\my-archive\.claude\worktrees\flutter-vs-react-native-5adcbb\app`，采用 Capacitor，也有 iOS 工程。当前前后台主目录未发现 `app/`，不能把分支中的目录当成已经合并的主线文件。
- 前台站点地址：[books.zhitree.cn](https://books.zhitree.cn/)；服务与管理入口：[adminbook.zhitree.cn](https://adminbook.zhitree.cn/)、[后台管理](https://adminbook.zhitree.cn/admin/)。地址是入口记录，不代表已验证当前部署内容。

## 前台代码地图

- `index.html`：单文件应用，2026-11-30 约 1.67 MB，包含书架、阅读器、EPUB/PDF 转换、订阅、公共内容、音乐、图集、账号同步和投稿。大量函数位于同一个大脚本，重名函数会互相覆盖。
- `library/`：站点书籍、文章、笔记和使用指南；访客浏览器导入的个人文件另存 IndexedDB，不等于仓库内容。
- `build_index.py`：扫描内容、生成 `manifest.json` / `manifest.js`，并调用静态发布流程。
- `seo.py`：静态页面、搜索引擎相关输出、发布文件筛选和检查。
- `serve.py`：本地书架服务；`convert.py`：文档转换；`sw.js`、`manifest.webmanifest`：PWA 与缓存。
- `site.json`：站点配置与公共目录位置；不在知识文档中复制任何私密配置。
- `devtools/e2e/`：已经迁入仓库的浏览器测试、假服务和夹具。说明见 [测试 README](devtools/e2e/README.md)。AGENTS.md 历史段落中“测试尚未迁入”的描述已过时，以实际目录和本条事实记录为准；不擅自改写既有协作规则。
- `docs/work/`：任务规划、接口约定、验收与合并记录；部分旧文件开头的状态没有随合并更新，需结合后面的合并记录及 Git 验证。

## 后台与数据流

- `api/router.py` 是统一 API 入口，`api_routes/` 适配到业务模块。
- 前台通过 `/api/listen`、`/api/feed`、`/api/book`、`/api/submit`、`/api/community`、`/api/auth`、`/api/sync` 等约定与服务端通信；跨仓库不靠复制业务文件联动。
- 公共目录由 `aggregate.py` 等生成静态 `docs/` 内容，经 CDN 分发；后台的 `docs/` 是发布目录，不把内部协作材料放在那里。
- 新投稿状态位于 PostgreSQL 的 `community` schema；章节与图片使用对象存储；审核由 `review_ai.py` 和 sweep 驱动；旧 issue 投稿与新数据库投稿并存，不会因打开开关就自动迁移。
- 私人书架跨设备文件同步与公开投稿是两条不同路径：前者使用客户端加密和账号同步，后者需要公开发布、审核与下架。
- PostgreSQL、Redis、R2、Resend、Vercel 与可选国内中转的职责和配置以代码及对应规划为准；本文件不包含密钥，不宣称线上配置已生效。

## 知识同步方式

- 公共结构以本文件为入口；公共状态只改本仓库 `PROJECT_STATUS.md`，公共交接只追加本仓库 `HANDOFF.md`。
- 后台同名文件保存入口和服务端专有说明，引用这里的公共状态，不维护第二份公共 bug 清单。
- Claude 入口为 `CLAUDE.md`，Codex 入口为 `AGENTS.md`，Antigravity 入口为 `GEMINI.md`。入口只保留读取指引，避免三份不同的进度。
- 两仓库通常相邻，所以使用 `../shelf-directory/` 和 `../my-archive/` 相对链接。独立 worktree 不一定相邻：使用 `git worktree list` 找到对应主目录，读取最新交接；修改仍在本主题获准的 worktree 中完成。
- 新事实写清来源：代码、提交、用户反馈、测试或线上观测。状态必须区分已定位、已修改、已测试、已合并与已部署。
- 文档随 Git 分支和提交共享；未提交文件只对当前文件夹可见。此机制不自动同步平台聊天记录，也不自动改写其他分支或已运行会话的记忆。

## 验证与保护边界

- 改前台后运行 `python -X utf8 devtools/e2e/dup_funcs.py`、`python -X utf8 devtools/e2e/syntax_check.py` 和 `git diff --check`，再按任务运行有意义的浏览器回归。
- 后台按模块运行 `python -X utf8 -m unittest tests.test_<模块>`，和干净 master 基线对照。
- Claude 测试端口：8800–8899、9440–9449；Codex：8900–8999、9450–9459。现有规则未给 Antigravity 单独分配端口；启动前核对占用并在任务规划中约定，不能复用正在使用的固定端口。
- 不覆盖现有工作区改动，不清理用户文件、浏览器存储或云端数据，不推送、不部署；合并另等用户明确指令。
