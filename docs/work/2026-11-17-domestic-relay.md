# 国内中转：让站内读和订阅更新读得到国内站（2026-11-17）

状态：规划中（等用户确认第 2 节开头的 5 件事）

前情和全部实测数据在 `2026-11-16-sources-interview-study-deals-skills.md` 的“进度”里。一句话：线上服务（Vercel 香港）读不到一部分国内站，站内读对少数派、人人都是产品经理、游研社、机核全部失败，且要白等约 14.6 秒才报“连不上”；腾讯云广州的函数（EdgeOne Pages 云函数）读这几个站只要 0.1～0.6 秒。测试包在 `E:\Ztree\promo\edgeone-probe\`（不进仓库），探测脚本 `E:\Ztree\promo\rsshub-test\edge_probe.py`。

## 1. 任务清单（用户）

- [ ] 国内站的站内读、订阅更新、读者贴的国内链接，走广州的中转函数；中转不可用时回退到现在的直连
- [ ] 站内读连不上时，别让读者白等 14 秒
- [ ] 用户自己做：重新部署最新的中转函数并跑一遍探测（见 2.4）

## 2. 规划（Claude）

### 2.0 要用户先定的 5 件事（我的建议在前）

1. **中转放行哪些域名**。建议：**中转只放行一份名单**（域名后缀），名单和服务端共用同一个文件 `registry/relay_hosts.json`，由打包脚本把它写进要上传的函数里。理由：①KEY 万一泄露，别人也只能读名单里的国内站，不是任意网站；②腾讯云条款可能不允许把函数当通用代理用（我没查证，名单形态更像“几个站的订阅抓取器”，风险小）；③名单只有一份，不会两边不一致（服务端名单比函数新时，函数回 `blocked_host`，服务端自动回退直连，不会坏）。代价：加新站要重新打包上传一次函数。备选：不设名单、只做公网地址校验，省维护，但上面两条风险都在。另需定：**名单里要不要包含整个 `.cn`**（读者贴 `.cn` 链接就能用，但范围宽）。我的建议：先包含，不合适再收。
2. **哪些请求走中转**。建议 v1：**主机命中名单才走中转，名单外照旧直连**；名单外的未知国内站先不管（v2 再考虑“直连失败后自动试一次中转”）。
3. **站内读的白等**。建议：取 robots.txt 时遇到**连接类失败**（超时、连不上，不含 404 等 HTTP 错误），直接报“连不上”，不再接着取文章页，白等从约 14.6 秒降到约 7 秒。这改的是 `aggregate.py` 的公共行为（所有走 `robots_allows` 的地方），需要你同意。
4. **要不要在 Vercel 预览里验证**。Vercel 香港到广州函数这一跳的耗时只能在 Vercel 上测，要把分支推送出去生成预览部署，再在预览环境里设两个环境变量。按规则这要你明确说才做。我的做法：先在本机用假中转和你的真中转测完，再问你。
5. **环境变量和密钥**：KEY 只放 Vercel 的环境变量和中转平台，不进仓库、不贴聊天。中转函数在仓库里的版本用占位符，KEY 从平台环境变量读（平台是否支持要你在控制台“环境变量”里确认；不支持就继续写进上传的文件，文件不进仓库）。

### 2.1 分工

| 任务 | 负责 | 分支 / worktree | 会改的文件 | 不许碰 |
|---|---|---|---|---|
| A. 服务端中转分支和 B. 站内读快速失败 | claude | shelf-directory：`claude/domestic-relay` · `E:\Ztree\wt\claude-domestic-relay-sd` | `aggregate.py`（`fetch` 加中转分支和几个小函数；`robots_allows` 区分连接类失败）、`feedapi.py`（`reading` 里打开中转开关；`_page_article` 接住连接类失败）、新增 `registry/relay_hosts.json`、新增 `tests/test_relay.py`、新增 `tests/relay-function.test.mjs`、`.env.example`（末尾加 `RELAY_URL`、`RELAY_KEY`） | `feedresolver.py`、`api/rsshub.js`（RSSHub 这一版不走中转）、`hotapi.py`、`listen.py`、数据库迁移、线上环境变量和部署、Codex 的三个分支 |
| C. 中转函数（仓库里的正式版） | claude | 同上 | 新增 `relay/edgeone/cloud-functions/api/relay.js`、`relay/edgeone/index.html`、`relay/pack.py`（把名单写进函数、产出可上传的文件夹）、`relay/live_check.py`（用户本机运行的验证脚本）、`relay/README.md` | 同上 |
| 页面 | 不改 | | `index.html` 不动（错误提示沿用现有文案） | |

Codex：无任务。核对过：`codex/public-source-protocols`、`codex/legado-book-picks`、`codex/account-auth-service` 都没改 `aggregate.py` 和 `feedapi.py`；`codex/account-auth-service` 改了 `.env.example`，我只在末尾追加两行，合并时若冲突由后合并的一方处理。文档（README、使用指南、CHANGELOG）按惯例合并前再写。

### 2.2 接口约定

**中转函数（HTTP）**

- 请求：`GET {RELAY_URL}?u=<目标网址，百分号编码>&t=<秒，默认 8，最大 20>&max=<字节，默认 3 MB，最大 5 MB>`
- 请求头：`x-key: <KEY>`（必须，**只认请求头**，不认查询串，免得进日志）。可选转发：`User-Agent`（用调用方的，没带才用默认）、`Accept`、`Accept-Language`、`If-None-Match`、`If-Modified-Since`。不转发 Cookie 和 Authorization。
- 成功（**哪怕目标站自己回了 404 或 403**）：状态码与目标站一致；最多跟 4 次跳转，每一跳都重新校验；响应头带 `x-relay: 1`、`x-relay-final-url`、`x-relay-ms`，并给出目标站的 `content-type`、`etag`、`last-modified`；正文最多 `max+1` 字节。
- 中转自己的错误：状态码加头 `x-relay-error: <代码>`，正文为 JSON。代码：`forbidden`（KEY 不对）、`bad_url`、`blocked_host`（不在名单、非 https、非 443、带账号、主机名解析到非公网地址）、`connect_failed`、`timeout`、`body_failed`、`too_large`。
- 服务端据此判断：**响应里没有 `x-relay: 1` 就是“中转不可用”**（包括平台自己的 502 网页）。
- 只 GET；连接时校验解析到的每个地址都是公网地址（不只是检查时）；`Cache-Control: no-store`。

**服务端（`aggregate.fetch`）**

- 启用条件：环境变量 `RELAY_URL` 和 `RELAY_KEY` 都有，**并且**当前线程在 `feedapi.reading()` 里（线程内开关，每日目录构建、热榜、音乐等其他调用 `fetch` 的地方不受影响，默认行为不变）。
- 流程：先照旧过 `check_url`（本机和内网地址、端口、凭证）→ 主机命中名单 → 先走中转 → 中转不可用就回退直连（只用 `DEADLINE` 剩下的时间）；中转给出了目标站的回答（含 404、403）就照该回答处理，**不再回退**（那是目标站的答案）。
- 返回值和异常保持不变：`(最终网址, 小写响应头, 正文)`；4xx、5xx 抛 `Refused(…, code)`；304 抛 `Unchanged`；超 `max_bytes` 的处理同现在。
- 熔断：单个实例内中转连续失败 3 次，60 秒内不再试，直接直连；防止中转挂了拖慢每次读取。
- 日志：只记主机名、耗时、是否回退；不记 KEY、不记完整网址。

### 2.3 验收

自动测试（shelf-directory 里，`python -X utf8 -m unittest tests.test_relay` 和全部 `tests.test_*`；JS 部分 `node --test tests/relay-function.test.mjs`）：

1. 没设环境变量：行为和现在完全一样，现有测试一个不改、全部通过。
2. 设了、命中名单、在 `reading()` 里：请求发给假中转，带 `x-key`、`u`、`t`、`max` 和转发的 UA、Accept；正文、最终网址、`etag` 正确还原。
3. 不在 `reading()` 里（每日构建）：即使设了也直连。
4. 目标站 404 → `Refused` 带 404 且不回退；304 → `Unchanged`；未命中名单 → 直连。
5. 中转连不上、超时、没有 `x-relay` 头 → 回退直连，总时间不超过 `DEADLINE`；连续失败 3 次后熔断。
6. KEY 不出现在日志、异常信息、返回给读者的内容里。
7. 站内读：robots.txt 连接类失败 → 约 7 秒（测试里用缩短的超时）内报 `unreachable`，且不再取文章页；robots.txt 返回 404 → 照常读。
8. 中转函数（Node）：没带 KEY、KEY 在查询串里、KEY 错 → 403；回环、私网、链路本地、IPv6 映射地址、`localhost`、带账号、非 443、非 https、不在名单 → `blocked_host`；跳转到私网被拒；正文卡住 → 504 `body_failed`；超过 `max` → `too_large`；`x-relay` 头一直在；UA 被转发。

真机验证（需要你动手）：

- 你部署最新函数后，在本机设好环境变量，运行 `python relay/live_check.py`：对少数派、人人都是产品经理、游研社、机核各做一次站内读和订阅更新，打印结果和耗时，不打印 KEY。
- 验收数字：四个站站内读 4/4、每篇 3 秒内（本机家宽到广州函数）；订阅更新 4/4；原来能读的（IT之家、appinn 等）不变慢。
- Vercel 预览验证见 2.0 第 4 条，要你说了才做。

### 2.4 你现在可以做的（不用等这份规划）

重新部署 `E:\Ztree\promo\edgeone-probe\`（和上次一样上传整个文件夹；KEY 已在文件里，我没动），再跑 `python E:\Ztree\promo\rsshub-test\edge_probe.py https://<预设域名> <KEY>`。这次输出多了三段：“读者在用、线上读不到的 4 个”、“按线上 7 秒口径”、“站内读 4 个站”。把输出（不含 KEY）贴给我。另外在控制台看三件事并告诉我：预设域名有没有有效期、免费额度（请求数、时长）、是否有“环境变量”设置。

### 端口

- claude：假中转 8810、Node 函数测试 8811；其余在 8800–8899、9440–9449 内。

### 风险和要避开的冲突点

- **Vercel 香港到广州函数那一跳没测过**：你的电脑到平台总耗时 2～22 秒、抖得很，不能代表它。中转有熔断和回退，最坏情况不比现在差太多，但收益可能打折；预览验证（2.0 第 4 条）就是为了测它。
- **预设域名可能有有效期或限制**，免费额度也未确认；平台还改过名（EdgeOne Pages 已更名 EdgeOne Makers）。这是引入的第三方依赖，降级策略就是回退直连。
- 国内站可能封这个广州出口；我们的站内读用诚实 UA、遵守 robots、不带 Cookie，这一点不变，所以中转**必须转发服务自己的 UA**，不能假装 Chrome（测试包里的 Chrome UA 只是测试用）。
- `aggregate.py` 的 `fetch` 是公共函数：只在 `reading()` 里生效、默认关闭，是为了把影响限在“读者请求”这一条路径。
- 名单形态下，新增国内站要重新打包上传函数；服务端名单比函数新时会自动回退直连，不会出错。

## 3. 进度

### claude

- 11-17 写第一版规划，没有改代码。
- 11-17 用户重新部署最新函数（广州出口，电信）并跑完探测：18 项读到 15；读者在用的那 4 个源 4/4；站内读（少数派、人人都是产品经理、游研社、机核的最新文章页加 robots.txt）4/4；函数内耗时 0.1～0.6 秒（博客园 2.5、品玩 2.7 秒）；没通过的仍是品玩、36氪、虎嗅（站点自己返回网页壳或验证页）。用户电脑到平台的总耗时仍是 1.6～17 秒，抖，Vercel 到它那一跳仍没测。
- 11-17 用户问“站内读被限制的，能访问全部资源吗”。答：中转只解决“位置”一种原因，即 `readable.Unreadable` 十种原因里的 `unreachable`（以及一部分因境外 IP 被拒的 `blocked`）；`login`、`paywall`、`needs_js`、`empty`、`pdf`、`robots`、站点验证页等站点自己的限制不变，也不去绕过（诚实 UA、遵守 robots、不带 Cookie）。资源方面：服务器只取文字页面，整理成安全子集后文章里的图片是读者浏览器按原地址自己加载（`referrerpolicy="no-referrer"`），音频、视频、内嵌框架会被丢掉，所以图片等资源不经过中转。域名名单形态下，名单外的站仍按现在直连，不是“全部”。

### codex

## 4. 合并记录

- 合并顺序：
- 合并后的测试结果：
- 删除的分支和 worktree：
