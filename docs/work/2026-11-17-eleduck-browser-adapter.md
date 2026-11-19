# 电鸭：浏览器端直接订阅和阅读（2026-11-17）

状态：已合并（2026-11-19，见第 4 节；用户 11-17 同意方案并说“可以就直接做”）

背景：我们的服务（Vercel 香港）读电鸭会超时（RSSHub 的 `/eleduck/posts` 在线上 502）。查证发现电鸭的接口 `svc.eleduck.com/api/v1/` 对任何站点开放了跨域读取（`Access-Control-Allow-Origin: *`，预检也过）：列表、分类、帖子详情（含全文 HTML）都能由读者的浏览器自己读，走读者自己的网络，不需要服务器、RSSHub 或中转。牛客的接口不放开跨域（且带站点 `Origin` 就 403），这一版不做。详见 `2026-11-17-domestic-relay.md` 第 3 节最后几条。

## 1. 任务清单（用户）

- [ ] 读者在“添加 → 订阅”里粘贴 `rsshub://eleduck/posts`（或 `rsshub://eleduck/posts/<分类id>`），页面自己读电鸭，能订阅、能刷新、能点开读全文
- [ ] 不经过我们的服务、RSSHub 和中转

## 2. 规划（Claude）

### 分工

| 任务 | 负责 | 分支 / worktree | 会改的文件 | 不许碰 |
|---|---|---|---|---|
| 电鸭浏览器端适配器 | claude | `claude/eleduck-adapter` · `E:\Ztree\wt\claude-eleduck-adapter`（my-archive） | `index.html`（`callFeed` 前加一块适配器代码、`callFeed` 开头加一行；`renderFound` 和订阅管理里对这类订阅隐藏“提交为公开源”）、新增 `devtools/e2e/tests/s_eleduck.js` 和 `devtools/e2e/fixtures/eleduck/` | shelf-directory 的一切、`api/rsshub.js`、`feedresolver.py`、翻译词典（不加新词条，提示文字内联）、Codex 的分支 |

Codex：无任务。`codex/account-center`、`codex/account-auth-ui` 改了 `index.html`，但在账号相关的位置，不在订阅区；合并时若冲突由后合并的一方处理。文档（README、使用指南、CHANGELOG）合并前再写。

### 设计

浏览器读别的网站，要对方在响应里允许跨域；服务器读则没有这个限制，所以页面原本的设计是“订阅一律由 `/api/feed` 去读”。适配器只在**一个入口**接上：`callFeed(body)`。

- `callFeed` 开头先问适配器：这个请求是不是电鸭的？是就在浏览器里答，答成和服务**同样的形状**，后面的订阅、阅读、保存、清洗代码一行不改；不是就照旧发给服务。
- `discover`（查找）：认得的地址写法：`rsshub://eleduck/posts[/<分类id>]`、公共 RSSHub 实例上路径为 `/eleduck/posts[/<分类id>]` 的地址、我们自己的规范地址 `https://svc.eleduck.com/api/v1/posts?category=<分类id>&sort=-published_at&page=1`。答复：`{ok:true, kind:'feed', feed:<规范地址>, home:'https://eleduck.com/', title, found, items, browser:true}`；有分类 id 时先读 `/categories` 取名字，没有这个分类就返回错误。订阅里记的就是规范地址（是 http(s) 地址，保存、导出 OPML、同步、导入都照常，导入后仍由适配器认出）。
- `update`（刷新）：读 `/posts?category=&sort=-published_at&page=1`（第一次读 200 条的请求多读第 2 页，共 50 篇）；每篇 → `{url:'https://eleduck.com/posts/<id>', title, summary, date(YYYY-MM-DD), tags:[分类名, 标签名…], lang:'zh'}`；答复 `{status:'ok', items, more:false, content_mode:true}`。和别的订阅混在同一次 `update` 里时，电鸭的在浏览器里读，其余的照旧发给服务，两边结果合并；服务不可用时电鸭仍能更新。
- `read`（站内读）：帖子链接 `https://eleduck.com/posts/<id>` → 读 `/posts/<id>` 的 `content`（HTML），**在浏览器里再清洗一遍**（只留文字、标题、列表、引用、代码、表格、链接、https 图片；去掉脚本、样式、内嵌框架、表单和所有事件属性；去掉和标题重复的第一个 `<h1>`），答 `{ok:true, kind:'article', title, content, lang:'zh', url}`；读不到 → `{ok:false, reason:'gone'|'paywall'|'empty'}`（沿用页面已有的原因码）。页面显示时本来还会用 DOMPurify 再清洗一次。
- 第一版**不做**：“更早的”（`more:false`，不出现这个入口）；牛客；电鸭网页地址（`eleduck.com/...`）的识别。
- 对这类订阅**隐藏“提交为公开源”**：公开收录要由服务端去读，读不了电鸭。
- 超时 15 秒；断网、超时用页面已有的提示（`fsOffline`、`fsSlow`），不加新词条。

### 接口约定

- 浏览器直接读的电鸭接口（都是 GET，不带凭证）：`https://svc.eleduck.com/api/v1/categories`（`{categories:[{id,name,…}]}`）、`/posts?category=<id>&sort=-published_at&page=<n>`（`{posts:[{id,title,summary,published_at,category:{name},tags:[{name}],…}], pager:{…}}`）、`/posts/<id>`（`{post:{content,title,paid_type,…}}`）。
- 适配器答复的形状 = 服务 `discover`、`update`、`read` 的形状（`renderFound`、`applyFeed`、`fetchLinkText` 读到的字段），见上。

### 验收

- 每次改完 `index.html`：`python -X utf8 devtools/e2e/dup_funcs.py`（没有重名函数）、`python -X utf8 devtools/e2e/syntax_check.py`（脚本能解析）。
- 新测试 `s_eleduck.js`（用夹具，不联网；在页面里替换 `fetch` 回答电鸭接口）：①`rsshub://eleduck/posts/4` 查找出卡片，名字带分类名，没有“提交为公开源”；②订阅后出现文章，日期、标签、链接正确，不发给 `/api/feed`；③混合 `update`（电鸭加另一个订阅）两边都更新，服务失败时电鸭仍更新；④点开一篇，正文里的脚本、事件属性、内嵌框架被去掉，重复的 `<h1>` 去掉，图片只剩 https；⑤已订阅的重复被拦；⑥分类不存在、网络失败时的提示；⑦导出 OPML 再导入，仍能刷新。
- 再跑 `powershell -File devtools/e2e/run_all.ps1 -Quick`，确认没有新增失败（对照已知失败表）。
- 预览：本机起演示，地址写在回复里，我用内置浏览器真的粘贴 `rsshub://eleduck/posts/4` 走一遍（读的是电鸭真实接口）。

### 端口

- claude：演示 8820、假服务 8840–8843、8850，浏览器 9444、9445（`rig.ps1` 默认值，都在 8800–8899、9440–9449 内）。

### 风险和要避开的冲突点

- **依赖电鸭继续开放跨域**。若它以后收回：订阅失败并提示读不到，不影响别的订阅；所以也不要把“浏览器直读”当成通用办法（42 个国内订阅源里只有 8 个开放）。
- 页面里原本的假设是“网页读不了别人的 feed”，适配器是个例外，注释里写清楚。
- `index.html` 是一个大函数：改完必须跑重名函数检查和语法检查；翻译词典是超长的单行，这次不碰。
- 第三方 HTML 进入页面：浏览器端先清洗，渲染时 DOMPurify 再清洗一次；写入 IndexedDB 的是清洗后的内容。

## 3. 进度

### claude

- 11-17 写规划。
- **11-17 实现并提交在分支 `claude/eleduck-adapter`（`bb6f464`，worktree `E:\Ztree\wt\claude-eleduck-adapter`）**：`index.html` 在 `callFeed` 前加适配器块（`eleduckAddr` 认地址、`eleduckDiscover` / `eleduckUpdate` / `eleduckRead`、`eleduckHtml` 清洗、`localFeed` 路由），`callFeed` 开头一行；`renderFound` 和订阅管理里对这类订阅隐藏“提交为公开源”；`devtools/e2e/make_demo.py` 加 4 个测试钩子（`callFeed feedBody eleduckAddr eleduckHtml`）。没有加翻译词条，没有碰 shelf-directory。**检查**：`dup_funcs.py` 没有重名函数，`syntax_check.py` OK。**新测试**：`s_eleduck.js`（夹具，29 项）全过；`real_eleduck_smoke.js`（真实电鸭、真实无头 Edge，由浏览器自己检查跨域）6 项全过：查找出“电鸭社区 · 访谈故事”和真实帖子、订阅后 50 篇、读一篇全文（约 2.9 万字、4 张图、没有可执行内容）、没有任何请求发给我们的服务。**快速回归**（`run_all.ps1 -Quick`，14 个测试）：分支和主干基线**完全相同**（都是 11 行失败，在 `s_mobile`、`s_first`、`s_dir`、`s_shell`、`s_dirkeep`、`s_bookpage`，原本就有，与本次无关）。**未做**：“更早的”（`more:false`）、牛客、电鸭网页地址的识别、文档（README、使用指南、CHANGELOG 合并前再写）。未推送、未部署。

### codex

## 4. 合并记录

- 合并顺序：2026-11-19 用户说“合并向导和电鸭”，电鸭先合（`6377021`），再合向导（向导分支含电鸭，见 `2026-11-17-subscription-wizard.md` 第 9 节）。合并前把最新的 master 并进分支（没有冲突），文档（README、使用指南中英文、两份隐私页）合并前写好；快进合并（`--ff-only`），没有推送、没有部署。
- 合并后的测试结果：并入 master 后 `s_eleduck` 29 项、`s_epub` 54 项全过；快测的失败行是 master 上原本就有的那批。
- 删除的分支和 worktree：`claude/eleduck-adapter`；`E:\Ztree\wt\claude-eleduck-adapter`。
