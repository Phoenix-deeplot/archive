# SEO 页面渲染与抓取修复（2026-11-13）

状态：已合并到 master（b26cccb），未部署

## 1. 任务清单（用户）

- [x] 对照 Google Search Console 的收录状态检查 Sitemap 页面。
- [x] 核查首页与 Discover 的抓取、索引、canonical 和 robots 信号。
- [x] 修复页面渲染必需的 manifest 资源被 robots.txt 屏蔽的问题。
- [x] 构建后验证 robots.txt、Sitemap 和公开页面输出。

## 2. 规划（Codex）

### 分工

| 任务 | 负责 | 分支 / worktree | 会改的文件 | 不许碰 |
|---|---|---|---|---|
| 修复 manifest 抓取并优化全站公开页面 SEO | Codex | `codex/seo-rendering` · `E:\\Ztree\\wt\\codex-seo-rendering` | `index.html`（仅 metadata）、`seo.py`、本规划文件 | `manifest.js`、`manifest.json`、Vercel 配置、Search Console 账户、线上部署 |

### 接口约定

- 不改变页面 API 或 manifest 格式。
- 生成的 robots.txt 允许抓取 `/manifest.js` 与 `/manifest.json`，因为页面通过它们读取公开内容和公共目录入口。
- manifest 资源不加入 XML Sitemap；Sitemap 仍只列页面 URL。
- 保持当前规范域名 `https://books.zhitree.cn` 和栏目 canonical 不变。

### 验收

- 使用现有 SEO 构建命令生成 `dist/`。
- 验证 `dist/robots.txt` 不再禁止 manifest 资源，且仍包含正确的 Sitemap 地址。
- 验证 Sitemap 中包含首页、`/discover/` 等规范地址，不包含 manifest 资源，且 sitemap 检查通过。
- 检查生成的首页与 Discover HTML 保留页面标题、描述和 canonical。
- 提供本地预览与检查结果；本任务合并但不部署，GSC 的线上渲染检查须在部署后由用户执行。

### 端口

- Codex：8900–8999、9450–9459；如需本地预览，使用空闲端口。

### 风险和要避开的冲突点

- robots.txt 不是访问控制。允许抓取只暴露网站本来公开、页面已经使用的内容元数据。
- 改动不能保证 Google 一定收录；它用于修正可确认的渲染阻断。若 GSC 渲染后仍无正文，需要再单独评估静态渲染方案。
- master 上已有用户暂存的 `manifest.js`、`manifest.json`，不得暂存、覆盖或提交这些改动。

## 3. 进度

### Codex

- 已完成只读审计：SEO 生成器屏蔽了页面依赖的 `manifest.js` 与 `manifest.json`。
- 已在 `seo.py` 移除对 `/manifest.js`、`/manifest.json` 的 robots 屏蔽；两者仍未加入 Sitemap。`python build_index.py --keep-dates --seo --site-url https://books.zhitree.cn` 在隔离副本通过，sitemap 校验和 canonical/robots 定向核验均通过。`converted/` 用户数据未改动。
- 本地预览：`http://127.0.0.1:8915/`。GSC 线上验证待部署后执行。

## 4. 合并记录

- 合并顺序：Codex 分支先同步最新 master，再于 2026-11-16 快进合并；合并后 master 为 `81d0871`。
- 合并后的测试结果：隔离构建 21 个 sitemap URL 通过；20 个 HTML Sitemap 页面均有 title、description、canonical；栏目 canonical/robots/Sitemap 校验通过；首页弹窗逻辑保持不变。
- 删除的分支和 worktree：已删除 `codex/seo-rendering` 与 `E:\\Ztree\\wt\\codex-seo-rendering`。


## 5. 用户确认的扩展范围（2026-11-13）

- 已确认按全站公开页面优化。更新首页定位与描述，补齐栏目页独立的分享 metadata、CollectionPage 结构化数据和无脚本入口，并在 SEO 构建中校验栏目 canonical、robots 与 sitemap 一致。
- 保留首页“现在想看什么？”弹窗、现有导航和版面，不改交互流程。
- 空的“精选图书”仍为 `noindex`，在有可公开浏览的精选书目后再加入 Sitemap；不将私人书架内容作为公共索引内容。
- 修改文件：`index.html`（仅 SEO metadata）、`seo.py`（公开栏目 metadata/结构化数据/校验）、本规划文件。禁止改公共 UI、manifest 数据、Vercel 线上设置、Search Console 账户。
- 验收：全量 `--seo` 构建；核对每个公开栏目唯一 title/description/canonical 与 robots；Sitemap XML 中的栏目链接必须存在且只包含可索引栏目；确认首页弹窗标记/文案保留。
