# 系统架构概览（my-archive）

> 面向多 Agent（Codex / Gemini / Claude / DeepSeek）的持久化上下文索引；具体任务规划与接口变更见 `docs/work/<日期>-<主题>.md`。

## 1. 仓库定位与边界

- **前台（`E:\Ztree\my-archive`）**：知树阅读（ZhiTree Books）静态书架、多格式阅读器与订阅客户端。
- **后台与公共服务（`E:\Ztree\shelf-directory`）**：独立仓库，负责公共目录分发、RSS/正文代理、投稿审核、账号与跨设备同步；两仓之间仅通过 HTTP 接口契约交互。
- **移动端外壳（`app/`）**：基于 Capacitor 8（`cn.zhitree.books`）将静态页面打进 Android / iOS 安装包，原生层补充媒体后台播放、本地文件与分享能力。

## 2. 核心目录与文件

| 路径 | 职责 |
| :--- | :--- |
| `index.html` | 单文件核心前端应用（约 730 KB，书架、阅读器、笔记、订阅、播放器、同步 UI） |
| `build_index.py` / `seo.py` / `indexnow.py` | 扫描 `library/` 生成卡片索引、SEO 页面与推送索引 |
| `serve.py` / `sw.js` | 本地预览静态服务与 Service Worker 离线缓存 |
| `recommended.json` / `site.json` | 推荐订阅配置与站点配置（含 `directory` 地址） |
| `devtools/e2e/` | 浏览器端到端测试与页面检查脚本（`dup_funcs.py`、`syntax_check.py`） |
| `app/src/native.js` | 原生桥接代码（经 `esbuild` 打包至 `app/www/native.js`） |
| `app/scripts/build_www.py` | 将网站文件复制并改写到 `app/www/` |
| `app/scripts/configure_native.mjs` | 对生成的 `app/android/` 与 `app/ios/` 注入权限与后台音频配置 |
| `app/scripts/build_android.ps1` | Windows 一键构建 Android Debug APK（检查 Node ≥ 22、SDK、JDK 21） |

## 3. 前后端接口边界（对接 `shelf-directory`）

- **静态目录读取**：直接拉取 `directory.json`、`pool/index.json`、`pool/pool.json`、`recipes/recipes.json`、`gallery/`。
- **动态 API（Vercel `api/router.py`）**：
  - `/api/feed`：`discover` / `update` / `read`（代读 RSS 与正文提取，不落库；电鸭与 Stack Exchange 由浏览器直连，不经此接口）。
  - `/api/submit` & `/api/community`：读者投稿检查、提交、封面上传与列表查询。
  - `/api/book`：章节与已发布封面读取。
  - `/api/auth` & `/api/sync`：账号登录与书架/笔记加密同步（大文件直传 Cloudflare R2）。
