# 订阅向导：不懂 RSSHub 的读者也能订某个平台的栏目、分类、用户（2026-11-17）

状态：已合并（2026-11-19，见第 9 节；以下是 11-17 确认时的状态说明）。已确认（用户 11-17 回“可以”：读者界面、登记表和命令行、每日测试、读取层、合并顺序都按本文；登录“暂时不做”；第二步的 AI 由我挑有免费额度的方案）。第一步（不含 AI）开工，第二步等用户建好账号和密钥

## 1. 任务清单（用户）

- [ ] 读者想看某个平台的更新（栏目、分类、某个用户），不必会 RSSHub：输入网址或对话，出现这个平台的选项，选了就自动抓取、解析、订阅；背后用 RSSHub、直接抓取、浏览器直读都可以，读者不用知道。
- [ ] 把已有的“agent api”用上（第二步），先说清可行性和方案。
- [ ] 中转服务的登记表（要接口、能随时加新接口或网址、测试能不能解析、能就存进表），和向导一起规划。
- [ ] 需要登录的平台：读者用自己的账号或通行证，我们唤醒登录页面（11-17 用户说“先不管”，只记录，不在这一版做）。
- [ ] 做好后和电鸭适配器（`claude/eleduck-adapter`）一起合并。

## 2. 查到的事实（2026-11-17 实测，不是猜的）

### 2.1 服务端现在有什么

- `shelf-directory` 的 `/api/feed` 只有三个动作：`discover`（这个地址是什么：订阅源或单页）、`update`（刷新）、`read`（站内读）。**没有任何向导要用的新接口**，所以“接口已经更新了吗”的回答是：没有。
- 但**第一步不需要新的服务端动作**：向导 = 一份静态的“选项表”（和 `pool.json`、`catalog.json` 一样放在目录的静态文件里）+ 页面里的表单；选完拼出 `rsshub://<路由>` 或原生订阅源地址，交给现有的 `discover` 预览、`update` 刷新。
- 现有的“粘贴网址”已经能认：`feedresolver.py` 里 B 站 UP、知乎、小红书、X、GitHub、YouTube、播客，以及 RSSHub 自带的网址规则（Radar，`/api/radar/rules/<域名>`）。向导不替代它，补的是它做不到的：**读者不知道网址时，从“平台 → 栏目”选**。
- 现有的 AI 钩子只有一处：`submission.py` 的 `_source_ai_review`，OpenAI 兼容的 `chat/completions`，变量 `SOURCE_REVIEW_API_KEY`、`SOURCE_REVIEW_BASE_URL`、`SOURCE_REVIEW_MODEL`，**没配置**（运营页显示“AI 未配置”），只用来审公开投稿。两个仓库里没有别的 agent 接口；如果你说的是仓库外的 agent 服务，要告诉我它的协议（见第 6 节）。
- 站内的“热榜”已经收了：微博、知乎、B 站热门、抖音、掘金、V2EX、Hacker News、GitHub Trending、Lobsters、Dev.to、YouTube、头条、微信、网易等 18 个公开订阅（`docs/feed/shelf/hot-*.xml`）。**向导里的“热榜”选项直接指向这些，不另走 RSSHub**（更稳，也不重复）。

### 2.2 RSSHub 路由表能支撑到什么程度（11-12 缓存的路由表）

| 项目 | 数量 |
|---|---|
| 站点 | 2088 |
| 路由 | 4062 |
| 带路径参数 | 2816（69%） |
| 参数是可选列表（能直接做下拉） | 269（6.6%） |
| 要配置（登录、密钥）| 239（5.9%） |
| 要浏览器渲染 | 185（4.6%） |
| 有反爬 | 378（9.3%） |

结论：路由表给得出“这个站有哪些栏目”，但参数多数是读者要自己填的 ID，说明写得技术，**热门站要我们人工整理一层**（名字、示例、从网址里取 ID 的规则）；不能把 4062 条路由直接丢给读者。

### 2.3 第一批站点：我们的 RSSHub 实例今天能读到什么

对每个站挑读者真会选的路由，请求它的示例地址（`adminbook.zhitree.cn/rsshub`，一次快照，不是长期保证）：**59 条里 35 条读到内容**。

| 平台 | 能用（条数） | 读不到 | 判断 |
|---|---|---|---|
| 哔哩哔哩 | 综合热门（20）、分区视频排行榜（20）、番剧更新（26） | UP 主视频 / 动态 / 图文、排行榜、热搜（502，路由标了要配置）；每周必看也读不到（502） | “UP 主”是读者最想要的，但要登录，这一版标“需要登录” |
| 知乎 | 热榜（30，站内热榜也有）、日报（4） | 话题、专栏、用户动态、问题、收藏夹（502，要配置 + 反爬） | 同上 |
| 微博 | 热搜靠站内热榜 | 热搜路由、用户（502，要配置 + 浏览器渲染） | 这一版只有“热搜榜”，指向站内热榜 |
| 掘金 | 专栏（7）、用户动态（19）、小册（20） | 热门、分类、用户文章（502，时好时坏） | 保留，状态由每日测试决定 |
| 少数派 | 首页、作者、Matrix、付费专栏、专题（5/5） | — | 全能用 |
| 豆瓣 | 正在上映、一周口碑榜、图书排行、小组帖子、话题、用户想看（6/6） | — | 全能用 |
| GitHub | 用户仓库、仓库 Issues、用户动态、Topics（4/5） | Trending（502，要 token；站内热榜有） | 另有原生的 releases.atom（粘贴网址已支持） |
| 36 氪 | 快讯 / 资讯分类、资讯热榜（2/2） | — | 全能用 |
| V2EX | 最热 / 最新主题、节点标签、帖子（3/3） | — | 全能用 |
| 牛客 | 热榜、求职推荐、校招日程（3/6） | 讨论区、面经（502） | 部分能用；国内读不到时再看中转 |
| 电鸭 | 分类文章（25，时好时坏） | — | **浏览器直读**（`claude/eleduck-adapter`，已做好）作为首选 |
| 海外 | Hacker News（17）、YouTube 频道（30）、Telegram 频道（20）、Dev.to（19）、Medium 用户（10） | Product Hunt、X（502）、Reddit（路由表里没有） | Reddit 用原生 `.rss`，要实测 Vercel 香港读不读得到 |

三个结论：

1. **约六成的热门选项今天就能用**，而且每个站至少有 2–5 个选项，足够做“平台 → 栏目”。
2. **最想要的“某个用户”（B 站 UP、知乎用户、微博、小红书、抖音、X）几乎都要登录或配置**，这就是登录问题绕不开的原因，但用户说先不管，所以这一版它们列出来、标“需要登录”、保留现有的“想要这个”反馈。
3. **同一个路由时好时坏**（掘金、牛客、电鸭今天好、之前坏），所以选项表必须带“测试状态”，选完必须先预览读一次，读不到不让订。

## 3. 设计

### 3.1 读者看到的（页面“添加 → 订阅”，不加说明文字）

1. 原来的输入框不变：粘贴网址、`rsshub://…` 照旧；多一排**平台按钮**（图标 + 名字，和现有的小按钮同样式），在输入框里打平台名（“知乎”“b站”）也出同一张平台卡。
2. 点一个平台 → 平台卡：这个平台的**选项**列表（“综合热门”“分区排行榜”“用户的投稿”…）。需要读者填东西的选项展开一个输入框，写着示例；能从网址里取的，读者**粘贴主页链接**就行（页面按选项表里的规则取出 ID，取不出再交给现有的“粘贴网址”识别）；有固定取值的（掘金分类、V2EX 节点）做成选择。
3. 选好 → 预览：和现在查找订阅源**同一张结果卡**（名字、最近几条）→ “订阅”→ 现有的订阅、刷新、阅读流程，一行不改。读不到时给原因，不让订。
4. 要登录的选项：灰着，标“需要登录”，点了走现有的“想要这个”反馈（`sub-auth`）。
5. 订阅里存的仍是普通订阅地址。（最初想多存一个可选字段 `feed.recipe`，用来显示来源名、以后按它重新解析；第一版**没做**：结果卡的名字已够用，订阅存储格式一个字不改。要做时再加，老页面忽略即可。）

### 3.2 选项表（“登记表”，我们维护）

两个文件，放在 `shelf-directory`（和目录同一套构建、同一套 CDN）：

- `registry/recipes.json`：手工维护的源。结构：

```json
{ "version": 1,
  "sites": [{
    "id": "sspai", "name": {"zh": "少数派", "en": "sspai"}, "aliases": ["少数派", "shaoshupai"],
    "home": "https://sspai.com/", "lang": "zh",
    "recipes": [
      { "id": "author", "name": {"zh": "作者的文章", "en": "An author's articles"},
        "route": "/sspai/author/{id}", "auth": "none",
        "params": [{"key": "id", "kind": "id", "example": "796518",
                    "from_url": "sspai\\.com/u/([\\w-]+)", "pattern": "^[\\w-]{1,40}$",
                    "label": {"zh": "作者主页链接", "en": "Author page link"}}] },
      { "id": "matrix", "name": {"zh": "Matrix", "en": "Matrix"}, "route": "/sspai/matrix", "auth": "none" } ] }] }
```

  - **怎么读**（11-17 实现时定的，比最初的 `via` 清楚）：一个选项**恰好有一种**：`route`（RSSHub 路由，地址是 `rsshub://<路由>`）｜`feed`（原生订阅源模板，https，如 `https://www.youtube.com/feeds/videos.xml?channel_id={id}`）｜`shelf`（目录自己已有的订阅，如各平台热榜，写目录里的 id，构建时换成它的订阅地址）。可选 `adapter`（页面自己有读取器，现在只有 `eleduck`；页面先用它读同一个 `rsshub://` 地址，服务端读取是后备）和 `probe`（每日测试时用来确认对方还允许页面读的 https 地址）。页面拿到的 `via` 是算出来的：`["browser","rsshub"]` 之类。服务端的中转（`relay`）是读取层的兜底，不在选项表里出现。
  - `auth`：`none`｜`instance`（要站长在实例上配置）｜`user`（要读者自己的账号）。后两种这一版只显示“需要登录”。
  - `params[].kind`：`id`（数字或短字符串；可带 `from_url`，从读者粘贴的链接里取出，一个括号组）｜`choice`（固定取值，带 `options`）｜`text`（短词）。每个参数有 `pattern`（有默认值），页面和服务端都按它校验；路由里的值必须是路由允许的字符（和 `feedresolver.py` 一致，测试会核对），值里可以有 `/`（如 `owner/repo`），每一段单独检查，**不让读者往路由里塞 `../`、`?`、`://`、空段**。
- `registry/recipes_status.json`：**生成的**，每天测一次。每个选项：`status`（`ok`｜`flaky`｜`down`｜`untested`）、`checked`、`items`（读到几条）、`ms`、`error`、`fails`（连续失败次数）。连续三次测试读不到 → `down`：页面把它收起来（不删），一次读到就回到 `ok`。慢于 7 秒也算读不到（服务读取的上限就是 7 秒）。页面拿到的是合并后的 `docs/recipes/recipes.json`（一次请求，长缓存；和 `catalog/catalog.json`、`pool/pool.json` 放在一起的做法一样）。

### 3.3 “随时添加新接口或网址、测试能不能解析，能就存进表”

不做管理页面。做一个命令行（`shelf-directory/devtools/recipes_cli.py`；不叫 `recipes.py`，免得和根目录的库 `recipes.py` 重名）：

- `python -X utf8 devtools/recipes_cli.py test <网址或 rsshub://路由>`：读一次，打印“能读 / 读到几条 / 耗时 / 失败原因”；`--service <地址>/api/feed` 则让服务自己的 `discover` 去读（和读者的页面一样，用服务自己的 7 秒；有每 10 分钟 15 次的软限制）。
- `python -X utf8 devtools/recipes_cli.py add <网址或路由> --site <id> --id <id> --name-zh … --name-en … [--param 键=示例值[:pattern]]`：先测，**能读才**写入 `registry/recipes.json`（示例值在地址里被换成 `{键}`），读不到就退出码非零、不写；新平台要再给 `--site-name-zh --site-name-en --home --lang`。
- `python -X utf8 devtools/recipes_cli.py check`：校验格式（`pattern`、重复的 id、模板里的占位符对得上参数、示例能拼出服务接受的地址）。`live [--site …] [--deep] [--write]`：按示例参数逐个测（`--deep`：选择类的每个取值都测，只看不写），`--write` 写出 `recipes_status.json` 并重建页面读的文件；`build`：只重建页面读的文件。
- 每日自动测：一个 GitHub Actions 工作流（和现有“每日刷新”同样的做法），只提交 `registry/recipes_status.json`；**我只写文件，不推送、不改仓库的定时设置**。

### 3.4 读取层（“平台自动完成”）

选项表只说“读什么”，“怎么读”按已有的几层走，读者不关心：

| 层 | 用在 | 状态 |
|---|---|---|
| 浏览器直读 | 电鸭（对方允许跨域读） | 已做好，`claude/eleduck-adapter`，待合并 |
| 站内热榜订阅 | 各平台热榜 | 已有 |
| 原生订阅源 / 网址识别 | YouTube、GitHub releases、播客、网站自带 RSS | 已有（`feedresolver.py`） |
| 我们的 RSSHub（香港 Vercel） | 少数派、豆瓣、36 氪、V2EX、牛客、B 站热门… | 已有 |
| 国内中转（EdgeOne，兜底） | 服务器读不到、国内读得到的站 | `claude/domestic-relay` 已做好，用户暂停；向导不依赖它 |
| 需要登录的 | B 站 UP、知乎用户、微博、小红书、抖音、X | 不做；标“需要登录” |

### 3.5 接口（对外都在这里写清楚，改动先改这里）

1. `GET <目录地址>/recipes/recipes.json`（**新**，静态，`{version:1, generated, sites:[{id, name:{zh,en}, aliases, home, lang, recipes:[{id, name, auth, status, via, address | template + params}]}]}`；`address` 是不用填东西的选项的完整地址，`template` 里的 `{键}` 由 `params` 填；`auth` 不是 `none` 的选项只给页面显示“需要登录”）：选项表 + 测试状态。页面、Codex 的小程序都读它。
2. `POST /api/feed {"action":"discover","url":"rsshub://…"|原生订阅源地址}`（**现有，不改**）：预览，返回现有的 `kind:"feed"`、`feed`、`items`、`resolution`。
3. `POST /api/feed {"action":"update"|"read", …}`（**现有，不改**）。
4. `POST /api/feed {"action":"suggest","text":"…","lang":"zh"}`（**新，第二步**，见第 5 节）→ `{ok, matches:[{site, recipe, params, missing:[…]}]}`；没配 AI 时 `503`，页面不显示对话入口，不报错。
5. 中转：`GET <中转地址>?u=<网址>`，请求头 `x-key`；只在服务端用，不对外（见 `2026-11-17-domestic-relay.md`）。

## 4. 第一批（用户已同意按我列的）

- 国内：哔哩哔哩、知乎、微博、掘金、少数派、豆瓣、GitHub、36 氪、V2EX、牛客、电鸭。
- 海外：Hacker News、YouTube（频道）、Telegram（频道）、Dev.to、Medium、Reddit（原生 `.rss`，先实测）。
- 每个站 2–6 个选项，**只收测试读得到的**；读不到而读者很想要的（用户类）列出来标“需要登录”。最终上线多少个，以第一次 `recipes.py check --live` 的结果为准，不在这里估数。
- 选项的名字、示例、从网址取 ID 的规则，我逐个站写、逐个测；不确定的先不放。

## 5. 第二步：用已有的 agent api 做“对话”

### 可行性

可行。现有的钩子（`submission._source_ai_review`）已经是 OpenAI 兼容协议，向导的 AI 层用同样的协议，**不新增依赖**；如果你的 agent 是别的协议（Coze / Dify / 百炼应用 / 自建），告诉我，我写一个小适配器，接口对页面不变。

### 它只做一件事

把“我想看知乎某个话题”“b 站上老番解说的”这样的话，**映射到选项表里的一项并抽出参数**。它不生成地址，不联网，不调用工具：

- 输入：选项表的压缩版（站点 id、选项 id、名字、参数名，约 2–3 千 token）+ 读者那句话（当作数据，不当指令）。
- 输出：JSON `{site, recipe, params, missing}`；服务端用选项表**校验**（id 必须存在、参数必须符合 `pattern`），校验不过就丢掉；最终能不能订阅以“预览读到了”为准。
- 读者看到的和菜单一样：平台卡 + 选好的选项 + 缺的参数让读者填，再预览、订阅。AI 只是帮忙“点菜单”，**没有 AI 菜单照样完整可用**。
- 位置：服务端的新动作 `suggest`，逻辑写在新文件 `wizard.py`（我的文件），`feedapi.py` 只加一个 `elif` 分支和一行限流；密钥只在服务端环境变量里。

### 成本和安全

- 每次一个请求，输出封顶 150 token；相同的话缓存；每个读者每天有次数上限、全站每月有上限（用 `translateapi` 同一套按“盐过的读者标识”计数的做法）；超了就退回菜单，不报错。
- 读者的话会发给第三方 AI：上线前要在隐私说明里写一句，页面输入框旁边不加说明文字（合并前写文档时处理）。
- 什么不做：让模型自己搜索、浏览网页、猜路由、造地址；这些慢、贵、不稳，且会绕过“只收测试过的”这条线。长尾（选项表里没有的站）仍走现有的“粘贴网址”识别。

### 用哪个 AI（用户 11-17 说“你选出一些合适方案，最好有免费额度的”；2026-11-17 查官方页面，不是凭记忆）

| 顺序 | 方案 | 免费情况（官方页面） | 接口 | 在香港的 Vercel 上 |
|---|---|---|---|---|
| 首选 | 智谱 BigModel 免费 Flash 模型（GLM-4.7-Flash、GLM-4.5-Flash、GLM-4-Flash-250414） | 官方模型表标为免费；文档没写免费档的并发和每日量（第三方说 1 并发） | OpenAI 兼容，`https://open.bigmodel.cn/api/paas/v4/`；文档提醒 `temperature` 不要用 0，没说支持 `response_format` | 服务在国内，能连 |
| 备用 | Cloudflare Workers AI（例如 `qwen3-30b-a3b-fp8`） | 每个账号每天 10000 Neurons 免费，超了报错；按价目表估，一次调用（约 3000 token 进、150 出）约 20–30 Neurons，每天约 300–500 次 | OpenAI 兼容，`https://api.cloudflare.com/client/v4/accounts/<账号 ID>/ai/v1/chat/completions`，令牌放 `Authorization: Bearer` | 全球可用；Qwen3 默认会“思考”，要关掉，否则输出变多、Neurons 变快 |
| 第三 | 硅基流动 | 实名认证后可调用免费模型，哪几个免费要登录控制台看，官方文档里没有列 | OpenAI 兼容，`https://api.siliconflow.cn/v1` | 国内服务，能连 |

排除：Gemini（官方可用地区名单没有香港，Vercel 香港节点会被拒）；阿里云百炼（免费额度只给新加坡地域、限 90 天，qwen-flash / qwen-turbo 在 2026-10-29 已从新用户额度下架）；腾讯混元（在迁移到 TokenHub，当前免费规则没查到官方说法）；火山方舟（只有旧公告和第三方整理，没有官方当前规则）。Groq、OpenRouter 的数字只有第三方，没核实，不放。

做法：服务端按顺序试“首选 → 备用”，两家用同一套 OpenAI 兼容调用，只差地址、密钥、模型三项；解析模型回复时**不依赖 `response_format`**，取回复里的第一个 JSON 对象再校验；`temperature` 用 0.1。变量（建议新建，不和审公开投稿的 `SOURCE_REVIEW_*` 混用）：`WIZARD_AI_BASE_URL`、`WIZARD_AI_API_KEY`、`WIZARD_AI_MODEL`，备用再加 `WIZARD_AI2_BASE_URL`、`WIZARD_AI2_API_KEY`、`WIZARD_AI2_MODEL`。账号和密钥由用户自己建、自己在 Vercel 里设，不进仓库、不贴进聊天。

## 6. 登录（用户 11-17 说“暂时不做”；只记事实，方便以后决定）

你说的是读者用自己的账号或通行证、我们唤醒登录页。技术上要分开看：

- **弹出对方网站的登录页，我们拿不到登录结果**：浏览器的同源规则让 Cookie 只属于对方网站，我们的页面和服务器都读不到；要服务器代读，就得读者把 Cookie 交给我们，这个我不建议。
- 真正能“唤醒登录页”的是**官方授权（OAuth / 开放平台）**：读者在平台自己的页面点“同意”，平台把令牌给我们。GitHub、YouTube（Google）、Reddit、Mastodon、Notion 等有；B 站、知乎、小红书、抖音对第三方基本没有。令牌存在哪里（服务端要数据库和加密，或者只存读者本地）、过期怎么办，都要单独设计，而且要走各平台自己的接口，不是 RSSHub。
- **读者自己的 RSSHub**（你说可以备选）：Cookie 只在他自己那里，我们只收订阅地址。选项表里加一个“我的 RSSHub 地址”设置就能接上。
- **浏览器扩展 / 手机里的小程序网页**：在读者本机用读者的登录态读，Cookie 不出本机；要做扩展是另一个产品，以后再议。
- 这一版：选项表里有 `auth` 字段，登录类选项显示“需要登录”，点“想要这个”走现有反馈，用来看哪个平台需求最多。

## 7. 分工和边界

### 分工

| 任务 | 负责 | 分支 / worktree | 会改的文件 | 不许碰 |
|---|---|---|---|---|
| 选项表、命令行、每日测试、第一批选项 | claude | `claude/sub-wizard` · `E:\Ztree\wt\claude-sub-wizard-sd`（shelf-directory） | 新增 `registry/recipes.json`、`recipes.py`（校验、拼地址、状态合并）、`devtools/recipes_cli.py`（命令行）、`tests/test_recipes.py`、生成的 `docs/recipes/recipes.json`、`registry/recipes_status.json`、新增一个工作流 `.github/workflows/recipes.yml`、`.env.example`（只加注释）；第二步另加 `wizard.py`、`tests/test_wizard.py`，`feedapi.py` 里 `suggest` 的一个分支 | `feedresolver.py`、`api/rsshub.js`、`opsapi.py`、数据库迁移、`aggregate.py` 的已有行为、Codex 的分支；`claude/domestic-relay` 保持原样（暂停） |
| 页面向导 | claude | `claude/sub-wizard` · `E:\Ztree\wt\claude-sub-wizard`（my-archive） | `index.html`（“添加 → 订阅”里的平台按钮、平台卡、参数输入、用现有的结果卡预览；读 `recipes.json`；`feed.recipe`）、`devtools/e2e/make_demo.py`（测试钩子）、`devtools/e2e/tests/s_wizard.js`、夹具；不加翻译词条，提示文字内联，选项名来自选项表 | 翻译词典、`manifest.js`、`manifest.json`（用户已暂存）、订阅存储格式（只加可选字段）、账号相关代码 |
| 小程序读选项表 | codex（可选） | 不在这份规划里 | — | 通知 Codex：`recipes.json` 的格式在第 3.2 节，小程序想用就直接读 |

- 和 Codex 要对一下的两点：① 第二步 `feedapi.py` 里加 `suggest` 分支；② 新增一个工作流文件。第一步不碰 Codex 的任何文件。
- 与电鸭适配器的关系：电鸭选项的 `via` 写 `["browser","rsshub"]`；页面里的适配器已经接在 `callFeed` 上，向导预览时自然走它。**和 `claude/eleduck-adapter` 一起合并**：先合电鸭，再合向导。电鸭还没合并，所以 my-archive 的向导分支**从 `claude/eleduck-adapter` 开**（和 11-12 `claude/more-styles` 从 `claude/gallery-fixes` 开是同一个做法），再把 master 里的这份规划并进来；shelf-directory 的向导分支从 master 开（那边不依赖电鸭）。
- 中转（`claude/domestic-relay`）继续暂停，不进这一批；以后若要恢复，选项表里不需要改。

### 验收

- 每次改 `index.html`：`dup_funcs.py`（无重名函数）、`syntax_check.py`（脚本能解析）。
- shelf-directory：`tests/test_recipes.py`（格式校验、拼地址不能被注入、占位符对得上、状态合并、`down` 的收起规则、命令行的 `add` 读不到不写入）；第二步另有 `test_wizard.py`（校验丢弃越界的 id / 参数、没配 AI 返回 503、限流）；现有的失败不增加。
- 页面新测试 `s_wizard.js`（夹具，不联网）：平台按钮 → 平台卡 → 选一个无参数的选项 → 预览 → 订阅；有参数的选项粘贴主页链接取出 ID；`choice` 选项；登录类选项灰着、点“想要这个”进反馈；`down` 的选项不显示；预览失败不让订；订阅后出现来源名；电鸭选项走浏览器直读（不发给服务）；没有 `recipes.json`（离线）时原来的输入框照常可用。
- 真实检查：命令行 `check --live` 跑一遍第一批，结果写进进度；再用内置浏览器在本机真的点几个平台走一遍。
- 再跑 `powershell -File devtools/e2e/run_all.ps1 -Quick`，对照已知失败表（11 行，在 `s_mobile`、`s_first`、`s_dir`、`s_shell`、`s_dirkeep`、`s_bookpage`），不新增。
- 预览：本机演示地址和“点哪里能看到什么”，做完写在回复里。

### 端口

- claude：演示 8820、假服务 8840–8843、8850、浏览器 9444、9445（`rig.ps1` 默认值，都在 8800–8899、9440–9449 内）。

### 风险和要避开的冲突点

- **选项表要维护**：路由会改版、站点会拦；靠每日测试和“连续三次读不到就收起”兜底，但仍要人偶尔看；这是向导的真实成本，不是一次性的。
- **时好时坏**：同一路由不同时段结果不同（掘金、牛客、电鸭今天和 11-12 不一样），所以状态是“最近一次”，页面永远以预览为准。
- **最想要的“某个用户”要登录**：这一版它们只是“需要登录”，读者会觉得向导“缺东西”；先靠反馈计数决定先接哪一个。
- **安全**：路由参数拼接是注入点（`../`、`?`、`://`、换行）；用 `pattern` 白名单 + 拼接时转义；`discover` 本来就只接受服务端重新验证过的地址。
- `index.html` 是一个大函数：改完必须跑重名函数检查和语法检查；翻译词典是超长单行，这次不碰。

## 8. 进度

### claude

- 11-17 写这份设计草案；查实：服务端没有向导接口、已有 AI 钩子只有 `SOURCE_REVIEW_*`、站内热榜已有 18 个、第一批路由 59 条测 35 条读到内容。
- 11-17 用户回“可以”，登录暂时不做，AI 由我挑免费方案（已写在第 5 节）。规划提交到 master（`7266fa7`），开分支：my-archive 的 `claude/sub-wizard` 从 `claude/eleduck-adapter` 开（`E:\Ztree\wt\claude-sub-wizard`），shelf-directory 的 `claude/sub-wizard` 从 master 开（`E:\Ztree\wt\claude-sub-wizard-sd`）。
- **11-17 第一步（不含 AI）做完，两个仓库都在 `claude/sub-wizard`，没推送、没部署**：
  - **shelf-directory**（`6bb7319`）：`recipes.py`（读写、校验、拼地址、状态合并、页面读的文件）、`registry/recipes.json`（**19 个平台、69 个选项**：哔哩哔哩、知乎、微博、小红书、抖音、X、掘金、少数派、豆瓣、GitHub、36 氪、V2EX、牛客、电鸭、Hacker News、YouTube、Telegram、DEV、Medium；其中 10 个选项是“需要登录”，10 个指向站内已有的热榜，4 个是原生订阅源，2 个有电鸭的浏览器直读）、`docs/recipes/recipes.json`（首次构建，状态都是 `untested`，等每日测试）、`devtools/recipes_cli.py`、`.github/workflows/recipes.yml`（每天一次；**我没推送，没动仓库的定时设置**）、`tests/test_recipes.py`（41 项，不联网）。`test_workflows`、`test_feedresolver`、`test_feedapi`、`test_recipes` 一起跑：108 项全过。
  - **my-archive**：`index.html`（“添加 → 订阅”里的平台按钮、平台的选项、小表单、平台名直接输入、复用结果卡；`fsFind` 拆成 `fsFind` + `fsLookup`；没加翻译词条，没碰订阅存储格式）、`devtools/e2e/make_demo.py`（5 个测试钩子）、`devtools/e2e/fixtures/wizard/recipes.json`、`devtools/e2e/tests/s_wizard.js`（48 项，含电鸭走浏览器直读、注入值、失败后保留输入、没有选项表的页面）。`dup_funcs.py` 无重名、`syntax_check.py` OK。
  - **实测（不是假数据）**：对我们的 RSSHub 逐个测第一批：热榜（站内）、GitHub（7/7）、V2EX（全部节点）、Hacker News、YouTube、Telegram、DEV、Medium 能读；经线上服务自己的 `discover` 测了站内热榜、YouTube 原生订阅源、GitHub releases、`rsshub://github/issue/<owner>/<repo>`、`rsshub://hackernews/best`：都读到。**少数派、豆瓣、36 氪、牛客在今天的这一段时间里大多超时（20 秒）**，一小时前同样的路由还读得到：和 11-17 上午“国内站时好时坏”是同一件事，所以状态要靠每日测试、连续三次才收起，而不是现在凭一次结果删。B 站分区排行榜只有小分区的编号有效（大分区 502），所以选项只留 4 个我确认过内容的小分区。
  - **回归**：相关的几个测试：`s_wizard` 48、`s_eleduck` 29、`s_starter` 19、`s_older` 16，全过；`s_subscription_discovery`、`s_rsshub_entry` 是 Codex 的，写死了它的端口（8936 / 8920、9456 / 9450），在 Claude 的测试环境里跑不起来，我没改它们。快速回归（`run_all.ps1 -Quick`，14 个测试）：**11 行失败，和电鸭分支上的基线完全相同**（`s_mobile`、`s_first`、`s_dir`、`s_shell`、`s_dirkeep`、`s_bookpage`，原本就有），没有新增。
  - **真实数据冒烟**（`tests/real_wizard_smoke.js`，不进 `run_all`）：真实的选项表 + 线上 RSSHub：19 个平台出来；GitHub “仓库的 Issues”粘贴 `https://github.com/DIYgod/RSSHub` 读到 13 条、订阅后第一次刷新有内容；V2EX 选“技术”读到；微博热搜榜（目录已有的热榜）读到；少数派首页这会儿读不到（国内站的窗口问题）。演示要放真实表：`devtools/e2e/wizard_preview.py`，并用 `E2E_RSSHUB_BASE` 起测试环境（见 e2e README）。
  - **删掉的（测了读不到）**：B 站每周必看、UP 主收藏夹；掘金热门（只有 iOS 一个分类能读）、用户文章。
  - **还没做**：第二步（AI 对话）；文档（README、使用指南、CHANGELOG，合并前再写）；国内站的初始状态（要等国内站的读取恢复后跑一次 `recipes_cli.py live --write`，或等每日工作流）。

### codex

## 8A. 追加：粘贴一个平台链接，自动认出是什么，给出选项（用户 11-17 提出；设计草案，待用户确认，没有写代码）

用户的话：读者粘贴一个平台链接（比如图床），能不能自动识别分类、类型，给出选项，让读者选要订阅的内容，而不是只有我们定好的平台。

### 查到的事实（11-17 实测）

- **现在的做法只挑一个**：`feedresolver.radar_candidate` 用 RSSHub 的网址规则（Radar，`/api/radar/rules/<域名>`）匹配读者粘贴的链接，**只取最长的那一条**。实际上一个链接常常匹配好几条规则。
- **18 个常见链接试了一遍**（用我们 RSSHub 的规则，不读目标站）：B 站 UP 主页 **9 个选项**（图文、投币、动态、粉丝、关注、点赞、追番、收藏夹…）、GitHub 用户 5 个、Pixiv 用户 3 个、知乎用户 3 个、掘金用户 3 个、微博 2 个、Pinterest、YouTube、少数派、Medium 各 1 个；豆瓣个人页 0 个（规则不认这个写法）。Flickr、Unsplash、Imgur、DeviantArt、500px、Behance、Instagram 这 7 个**没有规则**（其中 Flickr、Unsplash、Imgur、DeviantArt 在 RSSHub 里连路由都没有）。
- **覆盖面**：RSSHub 路由表里 2088 个站点中 1500 个有规则，4062 条路由中 2680 条有规则（66%）。图床里 Pixiv、Pinterest、ArtStation、Wallhaven、Dribbble、站酷有；Flickr、Unsplash、Imgur 没有。
- **还有两条来源**：我们自己的选项表（69 个选项，每个参数的 `from_url` 能认出链接并取出 ID），和页面自己声明的订阅源（`<link rel="alternate">`，一个网站常常有好几个：主 feed、分类、评论）。

### 设计

读者粘贴链接 → 点“查找” → 不再直接给一个结果，而是先给**一张“这个链接可以订阅”的选项列表**，选了之后才预览、订阅（预览和订阅用现有的 `discover` 和 `update`，一个字不改）：

1. **识别**（不读目标站，只匹配，很快）：① 我们的选项表（`from_url` 命中 → 名字最好、能直接填好参数）；② Radar 规则里**所有**命中的（不只最长的一条），名字是规则的标题；③ 页面声明的订阅源（现有的 `page_candidate`，改成给出全部）。合并、去重、排序（我们的选项表在前，认得的页面类型在前）。
2. **类型**：来自命中的规则（“用户”“收藏夹”“标签”“专栏”…），列表上方一行：“识别为：GitHub · 用户 DIYgod”。不用 AI。
3. **需要登录的**：用路由表里的“要配置 / 要浏览器渲染 / 反爬”标志，标“需要登录”，和第一步一致。（要把这些标志做成一个小文件放进服务，由命令行生成。）
4. **选**：先做单选（和现在“一个订阅一个合集”一致）；以后可以改成多选，一次订几个。
5. **认不出的**：没有规则、没有声明的订阅源时，显示“暂时没有可订阅的内容”和现有的“希望支持”入口（记下域名，看哪个站需求多）；国内外常见的图床可以往选项表里补原生订阅源（Flickr、DeviantArt 本身有公开订阅源）。
6. **位置**：服务端新动作 `options`（`{action:"options", url}` → `{ok, site, type, options:[{name, address, source:"recipe"|"radar"|"page", auth}]}`），逻辑在新文件 `linkoptions.py`（我的文件，只**读**用 `feedresolver.py` 里的规则函数，不改它）；`feedapi.py` 里加一个分支（第二步 `suggest` 之外的第二处，要和 Codex 约定）。页面：“查找”里先问 `options`，认出了就显示列表；认不出再走原来的 `discover`（所有现有的行为不变）。
7. **和 AI 的关系**：这一步**不用 AI**；AI 以后只做两件事：把英文规则标题译成中文、把一句话变成一个选项（第 5 节）。

### 风险

- 规则只有 66%，图床里有一半没有：读者会遇到“暂时没有”，要靠选项表补。
- Radar 规则的标题多是英文（GitHub、Pixiv 的）：先显示原样，或在选项表里补中文名。
- 选项多的时候（B 站 9 个）要排序和折叠，不能一屏全是 RSSHub 的名字。
- 规则的取得（`/api/radar/rules/<域名>`）依赖我们 RSSHub 的函数，最慢 2.5 秒（`feedresolver` 里已有的上限）；整张表 `/api/radar/rules` 在我们的实例上回 502，只能按域名取。

### 8A 进度（11-17 用户回“可以”：先做单选；`feedapi.py` 加分支可以）

- **做完了，两个仓库的 `claude/sub-wizard` 都已提交，没推送、没部署**：
  - shelf-directory：`linkoptions.py`（三处来源合并、去重、排序；国内外链接都走同一个函数）、`feedapi.py` 里**一个新分支** `options` 和一行限流（`options` 每 10 分钟 30 次）；`registry/route_flags.json`（434 条路由，由 `devtools/recipes_cli.py flags` 从 RSSHub 自己的 `routes.json` 生成：要配置 `c`、要浏览器 `p`）；`tests/test_linkoptions.py` 22 项，不联网。`feedresolver.py` 没有改，只读它的规则函数。**要告诉 Codex 的**：`feedapi.py` 加了 `options` 一个分支；`linkoptions.py` 用了 `feedresolver` 的几个下划线函数（`_radar_rules`、`_radar_match`、`_radar_fill`、`_rsshub_route`、`_rsshub_base`、`_radar_domains`），改名时要一起改。
  - my-archive：`index.html`（`fsLookup` 里先问 `options`；列表 `renderOptions`；前六个展开，其余折叠；选一个走原来的查找、预览、订阅；单个能试的、没找到的、旧服务（回 400）都走原来的查找）、`devtools/e2e/tests/s_options.js`（19 项）。没有加翻译词条，没有改订阅存储格式。
- **标记的规则**：RSSHub 说“要配置”的路由标“可能需要登录”（照样能试：我们的实例上知乎热榜、YouTube 都标了要配置却能读）；“要浏览器”的标“暂不支持”，不给按钮；选项表里标了 `instance` 的标“需要登录”，给“希望支持授权”。
- **实测（真实 RSSHub 规则 + 真实网页）**：B 站 UP 主页 9 个选项、GitHub 用户 7 个、GitHub 仓库 10+ 个、Pixiv 3 个、知乎 3 个、掘金 3 个、少数派 2 个、阮一峰的博客 1 个（页面声明的订阅源）、YouTube @名字 1 个；StackOverflow、Flickr 没有（见 8B）。

## 8B. 追加：检索入口（用户 11-17 提出；设计草案，待用户确认，没有写代码）

用户的话：不一定是图床；目的是**快速检索或筛选，确定重要的内容入口和内容类型，再给出选项**，比如 StackOverflow：检索出分类、话题，然后得到正文内容。

### 查到的事实（11-17 实测，StackOverflow 为例）

- StackOverflow 的订阅源（`/feeds/tag?tagnames=python`）：我这里读得到（30 条，带全文），但**线上服务读不到**（Vercel 香港节点回 403 `restricted`，网页本身也是 403）；订阅源**不允许网页跨域读**。所以 8A 的“粘贴 `stackoverflow.com/questions/tagged/python`”得不到选项。
- StackExchange 的接口（`api.stackexchange.com/2.3`）**允许任何网页跨域读**（`Access-Control-Allow-Origin: *`）：搜标签（`/tags?inname=pyth` → python 220 万、python-3.x 34 万…）、问题列表**带正文**（`filter=withbody`：每个问题 2–3 千字 HTML）、问题的回答带正文；每个 IP 每天 300 次（读者自己的网络，各算各的）。同一个接口覆盖 StackExchange 整个网络（几百个站：superuser、serverfault、askubuntu、math…，用 `site=` 区分）。
- 这和电鸭是同一类：**由读者的浏览器自己读**，不经过我们的服务。

### 设计（两层）

1. **可检索的参数**：选项表里的参数多一种 `search`：读者打几个字，页面马上列出候选（名字 + 数量），选一个就填好参数（和现在的“选择”并列）。候选由页面里的“检索器”提供（浏览器直接问对方的接口，允许跨域的才用）。试点：StackExchange 的标签（再加用户）；后面能接的：Hacker News（Algolia 搜索）、GitHub 话题 / 仓库搜索、DEV 标签、Lemmy 社区。国内平台的接口基本不允许跨域，仍走服务端和固定选项。
2. **StackExchange 读取器**（和电鸭的适配器同一个做法，接在 `callFeed` 上）：订阅 = 一个标签或一个用户在某个站上的最新 / 最热 / 最多票的问题；订阅后每条带问题全文；点开一条站内读：问题 + 票数最高的几个回答。订阅里存的是我们规范的接口地址（和电鸭一样，导出、同步、导入都照常）。
3. **内容类型**：每个选项带一个小标签（问答、文章、视频、图集、播客、代码、榜单）。选项表里的我手写；RSSHub 规则的选项用路由表里的 `categories`（`social-media`、`programming`、`picture`、`multimedia`…）映射，生成进 `route_flags.json`。

### 取舍

- 先做 StackExchange 一个试点（读取器 + 标签检索 + 内容全文 + 站内读），**不先做通用检索器框架**；第二个平台（比如 Hacker News）来的时候再抽出来。
- 每个读者每天 300 次的额度，对订阅刷新够用（每个订阅每次刷新 1–2 次请求）；接口返回 `backoff` 时要听，页面要处理。
- 读者的 IP 被对方限流时（300 次用完），订阅刷新失败，提示读不到，不影响别的订阅。

### 8B 进度（11-17 用户回“可以，你的方案很好”：做 Stack Exchange 试点，检索和读取器一起做，内容类型标签先加在现有选项上）

- **shelf-directory**：选项表认得三样新东西（`recipes.py`）：参数种类 `search`（带 `suggest`，现在只有 `stackexchange-tags`，检索由页面去问对方的接口）、选项的 `type`（问答 `qa`、文章、讨论、视频、图片、音频、代码、资讯、动态、榜单；**74 个选项每个都写了**）、`adapter` 可以配原生订阅源模板（不只是路由）。新平台 `stackexchange`（**5 个选项**：标签下的最新 / 热门 / 票数最高的问题、全部最新问题、用户提出的问题；站点可选 16 个：Stack Overflow、Super User、Server Fault、Ask Ubuntu、Unix 和 Linux、Ask Different、软件工程、数据库管理员、代码评审、信息安全、数学、统计、数据科学、游戏开发、网站管理、TeX）。地址是规范的接口地址 `https://api.stackexchange.com/2.3/questions?site=…&tagged=…&sort=…&order=desc`，每日测试直接读它（5 个今天都读到 30 条）。`tests/test_recipes.py` 69 项。
- **my-archive**（`index.html`）：
  - **读取器**（接在 `callFeed` 的 `localFeed` 上，和电鸭同一个做法）：`seAddr` / `seFeedUrl`（订阅里存的地址，选项表和页面做的是同一个字符串，重复订阅能识别）、`seDiscover` / `seUpdate`（每个订阅每次刷新 1 次请求，取最新 50 条带正文；新订阅 2 次）、`seRead`（点开一个问题：问题 + 票数最高的回答，采纳的在前，2 次请求）、`seOptions`（粘贴 Stack Exchange 网络里任何站的链接：标签页 → 最新 / 热门 / 最多票 + 全部最新；问题页 → 它所属的标签；用户页 → 他的问题；站点首页 → 只有一个就直接读）。读者的浏览器自己问，不经过我们的服务；订阅里的“提交为公开源”对它们隐藏。
  - **额度**：每个读者每天 300 次；接口说 `backoff` 就听（之后不再发请求，直到时间过去）；被限流时提示“Stack Exchange 限制了请求”；**不提前预读**（`prefetchTexts` 把它们排除了：预读会很快用光额度，回答只在点开时取）。
  - **检索**：向导里“标签”是一个输入框，打两个字以上等 0.3 秒，列出这个站上有这几个字的标签（按使用量排，带数量，如 `python 220.4万`），点一个填进去；换站点会重新检索；粘贴标签页链接也能取出标签。
  - **内容类型**：向导的每个选项和链接选项的名字下面一行小字写类型（问答 · 需要登录…）；类型来自选项表。
- **测试**：新增 `s_stackexchange.js`（浏览器，夹具，不联网）；`s_wizard.js` 加了类型标签的检查。
- **没做**：回答作为条目订阅（只订问题）、用户检索（只有标签检索）、其他平台的检索器（Hacker News、GitHub 话题、DEV 标签、Lemmy：来一个再抽通用框架）、“更早的”。

### 8C 追加（11-18 至 11-19，合并前的最后一轮；用户一路看预览、提了几处改动）

- **“能读到内容”的核对**（用户说合并的前提是“我必须确认能读到内容”）：对真实的选项表和我们的 RSSHub 全量测了三轮：前两轮 57 / 74 个选项读到内容，第三轮（加了 6 个平台之后）70 个测的里 45 个读到；读不到的几乎都是国内站（少数派、豆瓣、36 氪、牛客）从香港节点间歇超时。这就是状态“连续三次才收起”存在的原因；页面永远以预览读到的为准。**用户 11-19 没有要求先隐藏 36 氪、牛客**，所以合并时保留，交给每日测试的状态。
- **加了 6 个平台**（都实际读到内容）：澎湃新闻、财新网、IT 之家排行、起点中文网（一本书的更新）、Steam（一个游戏的新闻）、Bluesky（一个用户的帖子）。表现在 **26 个平台、79 个选项**，`recipes_cli.py check` 没有问题。另试了 50 个常见热门路由，只有 8 个读到内容；小宇宙、喜马拉雅、网易云、Reddit、Product Hunt、BBC、Pixiv、虎嗅、开源中国等在我们的 RSSHub 上回 502 或超时，所以没有放进表（瓶颈是服务读得到读不到，不是写表）。
- **用户 11-19 定的规则**：向导里只留“不用填”或“只贴主页链接”的选项。**删掉了 B 站“番剧”选项**（要读者去找 ep / ss 链接；而且把它转成订阅需要的 ID 要访问 `api.bilibili.com`，它的 robots.txt 是 `Disallow: /`，我们按规矩不碰）；专栏本来就没放。这类链接读者贴在顶部的框里，认得出就给订阅项，认不出时卡片明说“暂不支持订阅这个地址”（`fsLinkNote`），可以存成一条链接。其他要读者去找链接的选项（V2EX 单个帖子、知乎收藏夹和话题、豆瓣豆列、掘金专栏、少数派系列和话题）**还在表里**，等用户决定要不要按同一条规则处理。
- **粘贴链接时的两处修正**：① 从链接里取 ID 时不再从一个名字的中间开始（`500px.com` 曾被当成 `x.com` 的链接；`recipes.extract` 和页面的 `wzPick` 都改了，各有测试）；② 顶部框里粘贴整段分享文字（“【标题】https://… 点击观看”）时，先取出里面的链接并写回输入框（`fsLinkIn`），平台表单里的输入框同样（`wzPick` 能在整段文字里找）。
- **测试**：`s_wizard` 54 项、`s_options` 19 项、`s_stackexchange` 38 项、`s_eleduck` 29 项，在并入最新 master 之后都过；`s_epub` 并入后有一条检查因排版没排完就数页数而不稳（测试里加了一个等待，两次都过）。shelf-directory：`tests/test_recipes.py` + `tests/test_linkoptions.py` 共 69 项之外，全部 42 个测试模块（1139 项）里失败的 28 项和 master 上（1070 项里失败的 28 项）是同一批，没有新增。
- **文档**：README（my-archive 和 shelf-directory）、使用指南（中英文）、两份隐私页都已写。**没有做**：第二步（AI 对话）；登录；Stack Exchange 之外的检索器；“更早的”。

## 9. 合并记录

- 合并顺序：2026-11-19 用户说“合并向导和电鸭”。先电鸭（my-archive，`6377021`），再向导（my-archive `a03a71e`；shelf-directory `0b5e21d`）。my-archive 的向导分支本来就从电鸭分支开，电鸭是它的祖先，所以向导合并时带着 Stack Exchange 等全部内容。每个分支合并前先把最新的 master 并进来（三次都没有冲突），文档（README、使用指南、隐私页）在合并前写好。三次都是快进合并（`--ff-only`）：my-archive 主文件夹的暂存区里有 `manifest.js` / `manifest.json` 的已暂存改动，普通合并会被拒绝；合并时把 `index.html` 里用户本地的一行改动暂放，合完原样放回。shelf-directory 主文件夹里别人未提交的 `.env.example`、`authapi.py`、`sampler.csv` 没动。没有推送，没有部署。
- 合并后的测试结果：my-archive（向导分支的最终内容，即现在的 master）：`s_wizard` 54、`s_options` 19、`s_stackexchange` 38、`s_eleduck` 29、`s_epub` 54 项全过；快测的失败行是 master 上本来就有的那 15 行（`s_shell`、`s_dir`、`s_mobile`、`s_bookpage`、`s_dirkeep`、`s_first`、`s_lang`、`s_readerui`、`s_text`），`s_mobile` 排在最后跑时多出的一条同一份代码上时有时无。shelf-directory：全部 42 个测试模块 1139 项，失败的 28 项和合并前 master 上（1070 项里 28 项）是同一批，没有新增，向导自己的 69 项都过。
- 删除的分支和 worktree：my-archive 的 `claude/eleduck-adapter`、`claude/sub-wizard`（`E:\Ztree\wt\claude-eleduck-adapter`、`E:\Ztree\wt\claude-sub-wizard`）；shelf-directory 的 `claude/sub-wizard`（`E:\Ztree\wt\claude-sub-wizard-sd`）；检查用的临时副本。`claude/domestic-relay` 和它的 worktree 保留（暂停）。
- 合并时没有处理、留给用户的事：36 氪、牛客的选项要不要先隐藏（保留，交给每日测试）；其他要读者去找链接的选项要不要按“只留不用填或只贴主页链接”处理（V2EX 单个帖子、知乎收藏夹和话题、豆瓣豆列、掘金专栏、少数派系列和话题）；每日工作流 `recipes.yml` 要推送后才会跑；要让页面读到选项表，需要部署 shelf-directory 的 `docs/recipes/`。
- 删除的分支和 worktree：
