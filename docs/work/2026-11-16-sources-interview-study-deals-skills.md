# 新增订阅源：面试 / 留学 / 折扣购物 / Skill（2026-11-16）

状态：规划中（等用户确认，没动代码、没动线上）

## 1. 任务清单（用户）

- [ ] 1. 加电鸭社区 `rsshub://eleduck/posts`、牛客网 `rsshub://nowcoder/recommend`，再加一些面试或留学比较热门的更新。
- [ ] 2. 加一些折扣码、Skill、购物的更新。
- [ ] 3. 先出方案：说明这些板块哪些是精华，适合留存什么内容，针对什么用户会到网站。

## 2. 规划（Claude）

### 2.1 先说结论

1. **用户给的两个路由现在读不到。** 电鸭和牛客在我们的 RSSHub 上都是 34 秒超时后报“RSSHub 暂时无法读取此来源”（通过我们的更新服务订阅，结果一样）。网站本身从这台电脑打开正常，不是路由写错，是我们的 RSSHub 节点读不了。
2. **这不是这两个站的个别问题。** 我另测了 17 个国内站的 RSSHub 路由：只有 3 个读得到（IT之家排行、B 站热门、知乎日报），9 个同样 34 秒超时（36氪、少数派、SegmentFault、InfoQ、豆瓣、开源中国、HelloGitHub、人人都是产品经理、极客公园），另外 5 个是路由不存在或别的错误。原因是国内站挡了我们的服务节点（`vercel.json` 里 `regions: ["hkg1"]`）。所以**中文的面试、留学、折扣内容（牛客、电鸭、一亩三分地、ChaseDream、什么值得买）现在都读不到。**
3. **能读到的、而且最贴合现有用户的，是 Skill / AI 工具更新，其次是面试里的常青内容（算法、八股、每日一题）。** 折扣码不建议做，购物只做很小一块。
4. 要让中文来源可用，需要一个读得到国内站的 RSSHub（见 2.5），这是单独的一件事，要用户决定。

### 2.2 实测（2026-11-16；“服务”= 通过我们的更新服务订阅，就是读者点订阅时真正发生的；“本机”= 从这台电脑读，之后订阅时要再验一次）

**面试 / 求职**

| 来源 | 结果 |
|---|---|
| V2EX 酷工作 `rsshub://v2ex/tab/jobs` | 服务通过，当天更新，招聘帖 |
| LeetCode 每日一题（中文）`rsshub://leetcode/dailyquestion/cn` | 服务通过，每天 1 条 |
| Hello 算法 hello-algo（GitHub 提交） | 服务通过，当天更新 |
| JavaGuide（GitHub 提交） | 本机通过，21 天前更新 |
| coding-interview-university（GitHub 提交） | 本机通过，8 天前更新 |
| Pragmatic Engineer（职场） | 服务通过，3 天前更新 |
| Hacker News 招聘 hnrss | 服务通过但慢（9 秒）；“Who is hiring”本机通过，当天更新 |
| **牛客网（推荐、讨论、校招日程、求职中心）、电鸭社区、一亩三分地、LeetCode 中国文章** | **读不到** |

**留学**

| 来源 | 结果 |
|---|---|
| Inside Higher Ed、University Affairs（加拿大）、QS 大学资讯、PrepScholar（美本申请） | 本机通过，2 到 12 天前更新（都是英文） |
| IELTS Liz（212 天前）、Magoosh GRE（152 天前） | 能读但已很久不更新，不收 |
| **ChaseDream、GTER、GradCafe、一亩三分地、Times Higher Education（403）、EducationUSA（403）、Reddit（429）** | **读不到** |

**折扣 / 购物**

| 来源 | 结果 |
|---|---|
| Slickdeals 首页、DealNews、Hip2Save（美国折扣，英文） | 服务通过，当天更新 |
| Wirecutter（《纽约时报》选购评测） | 本机通过（慢，9 秒） |
| IT之家 | 服务通过，当天更新 |
| **什么值得买**（订阅源 `post.smzdm.com/feed`） | **服务超时**（从国内这台电脑能读，我们的节点读不到） |
| Dealmoon、Dealsea（404）、Brad's Deals / Krazy Coupon Lady（XML 格式不合规）、Reddit（429） | 不能用 |

**Skill / AI 工具**

| 来源 | 结果 |
|---|---|
| Claude Code 发布说明（GitHub releases） | 服务通过，2 天前 |
| OpenAI Codex 发布说明（GitHub releases） | 本机通过，当天（但多是 alpha 版本号，噪音大） |
| Anthropic 新闻、Anthropic 工程博客、OpenAI 新闻（RSSHub） | 通过，0 到 6 天前 |
| anthropics/skills、VoltAgent/awesome-agent-skills、claude-plugins-official（GitHub 提交） | 服务通过，当天或 2 天内更新；**但提交标题是 “Merge pull request #1358”，读者看不懂**，只适合给订阅用的人，不适合当“文章”展示 |
| obra/superpowers（GitHub 提交，带版本发布）、travisvn/awesome-claude-skills（201 天前）、openai/skills（144 天前，已弃用） | 前者能用，后两个不收 |

> 说明：我的测试把更新服务的“查太频繁”限制碰了一下（429），几分钟后自动恢复，不影响读者。

### 2.3 哪些板块是精华、回来的理由、哪些用户会来

判断标准：和现有用户（AI 产品讨论群、共读群、爱用订阅的人）合不合；读者有没有每天回来的理由；内容能放多久；风险和成本。

| 板块 | 判断 | 理由 |
|---|---|---|
| **Skill / AI 工具更新** | **精华，第一优先** | 和现有用户最合：群名就是“AI 产品讨论群”。更新快，错过就落后，所以每天有回来的理由；来源（GitHub、官方博客）零散，网站把它们放在一处就有价值；全都读得到；风险最低。 |
| **面试 / 求职** | **精华里的常青部分：算法、八股、每日一题；招聘动态做轻量** | 学生和程序员有稳定需求，每日一题能养成习惯，算法和八股内容放很久，适合收进书架。秋招、春招是旺季。中文社区（牛客、电鸭、一亩三分地）读不到，现在只能靠 V2EX、LeetCode、GitHub 的资料库撑场。 |
| **留学** | **先不做重点** | 季节性强（申请季 9 到次年 1 月，放榜季 3 到 5 月）；最有价值的是中文社区（一亩三分地、ChaseDream、小红书），全读不到；英文官方源对中文用户价值有限。等有了读得到国内站的 RSSHub 再做，现在只放 3 到 4 个英文源作为引子。 |
| **购物** | **只做很小一块** | 离“个人数字图书馆”的定位最远，回来的人是为了找便宜，不是为了读；中文主力来源（什么值得买）读不到；美国折扣对大部分中文用户用处小。可以做的是热榜里那个现在空着的“购物”栏（线上 10 个栏目里它是空的）和“买前攻略”（Wirecutter 这类，常青）。 |
| **折扣码** | **不建议做** | 折扣码没有公开订阅源（RetailMeNot 一类不提供），做出来只能是抓取加返利；过期快、需要天天盯；和品牌冲突；放广告的站点上大量返利内容容易被判低质量。 |

**适合留存的内容**（回来看、存下来、能分享）
- 每天要看的流：Skill 更新、每日一题、热榜。养成“早上打开”的习惯。
- 值得存进书架的常青内容：算法和面试指南、选购攻略、Skill 使用教程。存下来就是留存。
- 订阅源清单（OPML）：每个主题一份，比如“AI 与 Skill”“面试与算法”，正好是小红书和群里的见面礼。
- 每周一篇汇总：“本周 Skill 更新”，可以直接做小红书栏目。

**针对什么用户会到网站**
- 核心：做 AI 产品和开发的人（Skill 更新、AI 热榜、官方博客），优先级最高。
- 求职的学生和程序员（算法、八股、招聘、每日一题）。
- 爱用订阅、爱存资料的人（原本的读者）。
- 留学申请者：季节性、目前内容弱，先不针对。
- 找便宜的人：来得快走得也快，不针对。

### 2.4 建议的第一批（都是实测能读的）

放进“发现订阅”（`registry/curated.json`），新增 4 个兴趣分组（`registry/catalog_taxonomy.json`）：**AI 工具与 Skill / 求职面试 / 留学出国 / 优惠购物**。

- **AI 工具与 Skill（6）**：Claude Code 更新、OpenAI Codex 更新、Anthropic 新闻、Anthropic 工程博客、OpenAI 新闻、awesome-agent-skills 更新（标注“清单更新”）。
- **求职面试（6）**：LeetCode 每日一题（中）、Hello 算法、JavaGuide、V2EX 酷工作、Hacker News 招聘（Who is hiring）、Pragmatic Engineer。
- **留学出国（4）**：Inside Higher Ed、QS 大学资讯、PrepScholar、University Affairs（都标“英文”）。
- **优惠购物（4）**：Slickdeals、DealNews、Hip2Save、Wirecutter。

另有：热榜的“购物”栏用 `registry/hot.json` 放 Slickdeals、DealNews、Hip2Save 三个（现在这栏是空的）。

共约 20 个源、3 个热榜、4 个分组。电鸭和牛客**不放进去**（读不到，读者点订阅会失败）。

### 2.5 要用户决定：电鸭、牛客和其它国内站怎么办

| 做法 | 说明 | 代价 |
|---|---|---|
| A. 先不放，等以后 | 现在用上面能读到的来源 | 无 |
| B. 另起一个国内读得到的 RSSHub | 在香港或国内的小服务器上跑一个 RSSHub（Docker），我们的服务改成从它读；一次解锁电鸭、牛客、什么值得买、36氪、少数派、豆瓣等 | 要有一台服务器（每月几十元）；要改代码：现在代码规定 RSSHub 必须是本站自己的 `/rsshub`（防止被利用），要加一个“受信任的远程 RSSHub”并带密钥；要你部署和配环境变量 |
| C. 把电鸭、牛客原样放进去 | 读者点订阅会看到“读不到” | 体验差，不建议 |

我的建议：先做 A（第一批）；B 单独立项，等你决定要不要服务器。B 一旦做成，中文的面试、留学、折扣内容才算真正补上。

### 分工

| 任务 | 负责 | 分支 / worktree | 会改的文件 | 不许碰 |
|---|---|---|---|---|
| 第一批订阅源、4 个分组、3 个热榜 | claude | shelf-directory `claude/sources-batch2` · `E:\Ztree\wt\claude-sources-batch2-sd` | `registry/curated.json`、`registry/catalog_taxonomy.json`、`registry/hot.json`（新）、测试、README | Codex 的书源和图书文件、`api/`、各脚本代码 |
| 页面是否要改（分组名、新分组显示） | claude | my-archive `claude/sources-batch2`（只有要改才开） | `index.html` | 翻译词典单行 |

### 接口约定

- 没有新接口。`curated.json` 用现有字段（`id`、`name`、`feed`、`home`、`lang`、`zh`、`tags`、`grp`）；`hot.json` 用现有格式 `{"platforms":[{id,name,col:"shopping",feed,...}]}`。
- 先确认：页面的兴趣分组是不是完全跟着目录走（`catalog/index.json` 的 `interests`），不用改页面。

### 验收

- 每个新源在更新服务上订阅成功（逐个用 `discover` 验，注意别碰限流）。
- 目录重新生成后，4 个新分组各有源，数量和上表一致，`s_catalog` 和 `test_catalog` 通过。
- 热榜“购物”栏有 3 个榜单且能打开。
- 订阅源清单（OPML）可以加两份：“AI 与 Skill”“面试与算法”，作为小红书见面礼。
- 预览：本地演示目录 + 页面“发现订阅”里看到新分组。

### 风险和要避开的冲突点

- 国内站读不到是节点问题，不是我们的路由写错；不要为了“能订”去绕过站点的限制。
- GitHub 提交源的标题难读，只放到“发现订阅”，不放进“精选文章”。
- 订阅源的稳定性会变（有的会停更、改地址），每周的 Pool 会再验一次。
- 目录文件（`docs/`）是生成的，和机器人提交冲突时按上次的做法处理。
- 部署要用户自己做（推送、`vercel --prod`、跑 Pool 和 Daily）。

## 3. 进度

### claude

- 11-16 实测并写本规划，没有改代码。

## 4. 合并记录

- 合并顺序：
- 合并后的测试结果：
- 删除的分支和 worktree：
