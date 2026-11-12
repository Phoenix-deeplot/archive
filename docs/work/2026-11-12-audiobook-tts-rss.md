# 有声书、TTS 与音频 RSS（2026-11-12）

状态：实现中（用户已确认）

## 1. 任务清单（用户）

- [ ] 扩展现有有声书：支持识别和预览可公开访问的有声书链接。
- [ ] 增加不同类型的可听内容，包含中文、英文有声书，以及非成人向 ASMR、助眠与英语听力节目。
- [ ] 支持将有授权的电子书按章节转成语音，并生成可供播客客户端订阅的 RSS。
- [ ] 在通用“添加 → 订阅”中添加公开中文有声书节目，添加后作为订阅显示在“我的书架”。
- [ ] 在“推荐订阅”增加喜马拉雅、荔枝 FM 等中文有声书/故事节目，并在 shelf-directory 公共空间收录相同的可更新 feed。
- [ ] 移除有声书页面单独的链接解析/添加表单，避免与通用订阅流程重复。
- [ ] 保留现有阅读进度、章节顺序和播放器，不复制或镜像无权再分发的音频。

## 2. 规划（Codex）

### 现状与边界

- my-archive 已有“精选图书 → 有声书”和章节续听 UI。
- shelf-directory 已有 `GET /api/listen?books=1&lang=zh|en` 与 `GET /api/listen?book=<id>`；当前目录已有中文条目和 LibriVox 英文公版书目。本任务在此基础上扩展，不重做播放器或复制已有书目。
- ASMR 是音频节目/助眠内容，不归类成有声书；分别放入播客/助眠类型，页面入口与卡片上标明类型和语言。
- TTS 采用本地批处理脚本，不在 Vercel 的请求里生成长音频。普通 RSS/播客订阅保留原音频地址；没有公开 RSS 的单个音频链接只能作为单条内容，不能伪装成持续更新订阅。

### 分工

| 任务 | 负责 | 分支 / worktree（用户确认后创建） | 会改的文件 | 不许碰 |
|---|---|---|---|---|
| 有声书目录页、通用添加入口的推荐节目 | Codex | `codex/audiobook-tts-rss` · `E:\Ztree\wt\codex-audiobook-tts-rss-my-archive` | my-archive：`index.html`、`recommended.json` | `manifest.js`、`manifest.json` 及其他未列文件 |
| 有声书 API、订阅解析与公共目录节目源 | Codex | `codex/audiobook-tts-rss` · `E:\Ztree\wt\codex-audiobook-tts-rss-shelf-directory` | shelf-directory：`audiobooks.py`、`stories.py`、`listen.py`、`feedresolver.py`、`feedapi.py`、`registry/shelves.json`、`registry/curated.json`、`registry/catalog_taxonomy.json`、`registry/snapshots/` 中本轮新源快照、`docs/catalog/catalog.json`、`docs/catalog/index.json`、`docs/directory.json`、`docs/feed/`、`docs/index.html`、`docs/shelves.opml`、其他相关 registry、`devtools/build_audiobook_rss.py`、配套文档 | 数据库结构、Vercel 路由数量、线上环境变量、音频代理/镜像、未列文件 |

### 接入内容与解析规则

1. 保持现有两个有声书 API 的响应兼容。公开 RSS/Atom 节目统一通过普通“添加 → 订阅”解析并进入用户自己的书架；订阅卡片按音频 enclosure 显示播放控件。书架有声书页只浏览现有精选书目和播放章节，不提供单独的添加/解析框。
2. 外链优先支持公开 HTTPS RSS/Atom、Apple/pod.link 节目链接，以及 LibriVox 书页/RSS。登录、付费墙、私有 Cookie、被平台封锁的链接明确说明原因；单个 MP3/音频链接不能提供自动更新。
3. 播客/节目目录增加单独的 ASMR/助眠类别。首批候选源：中文“40dB 的 ASMR-助眠”（Podcast ID 1770052057）和英文“ASMR by GentleWhispering”或“Sleep Podcast by Slow”。实现时逐个确认 RSS 可读、音频 enclosure 可达、更新/语言/内容适合；不通过验证的候选不进入目录。
4. 继续使用现有 LibriVox 英文公版书目；新增书目必须逐条确认语言、章节顺序、音频可播放和权利信息。避免把“标题公版”误当成“任何录音均可再分发”。

### 电子书转语音与 RSS

- 新增独立 CLI：输入用户有权处理的 EPUB/TXT/Markdown/HTML；按 EPUB 章节或可靠标题拆分，生成逐章音频、封面/元数据模板与 RSS 2.0。
- TTS 后端使用可替换适配层，先评估本地 Kokoro 等模型的中文/英文质量、运行资源和模型/音色许可；具体模型在实现前做小样比对，不把模型或大型依赖放入线上 Serverless Function。
- 生成器接收输出目录和公开音频基础 URL；没有公开 HTTPS 音频地址时，只生成本地试听包，不标记为可公开订阅。首版不接入 R2/S3、不上传任何音频，也不需要新数据库表或线上密钥。
- 输出的 RSS 包含稳定 GUID、章节标题、发布时间、唯一 enclosure URL、MIME 类型与文件长度。媒体托管端需支持 HEAD/Range，外部 RSS 才能可靠播放/拖动。

### 接口约定

- 保留：`GET /api/listen?books=1&lang=zh|en` → `{ok, styles, books}`。
- 保留：`GET /api/listen?book=<id>` → `{ok, book, chapters:[{n,title,audio,dur}]}`。
- 不新增 `book_url` 路由。Ximalaya/Lizhi 的公开 feed 由现有 `/api/feed` discover/update 流程处理；普通订阅和有声书推荐共用这一接口。
- 推荐节目同步维护在 my-archive `recommended.json` 与 shelf-directory `registry/shelves.json`；只有 feed 地址、来源说明和公共目录元数据，不镜像音频。更新型节目标为动态，已完结书目注明全集/完结，不暗示会持续更新。
- ASMR/助眠复用现有播客节目接口与 registry；只添加经过验证的 feed，不改公共目录的数据库模型。
- CLI 只写本地文件，不开放匿名生成接口。任何后续云端托管需另行配置对象存储并单独确认。

### 验收

- 前端能在现有精选图书有声书页展示已有书目；支持的 LibriVox URL 可以展开章节、试听、续听。
- ASMR/助眠与有声书显示为不同类型；中英文来源语言清晰，外链源失败时显示原站跳转。
- TTS CLI 能对一份公版或用户自有 EPUB/TXT 生成分章音频及 RSS；无公开音频 URL 时不产生看似可发布的外链 feed。
- 已提供本地预览供用户检查；本轮没有部署线上服务。合并后需另行执行正式部署。

### 风险和要避开的冲突点

- 长书 TTS 的耗时和存储成本高，须分章、可续跑，并在输出前展示预计章节数/音频时长；首版本地生成。
- 书籍文本权利和录音权利分别核实。外部 ASMR/有声书按原 feed 播放，不下载、代理或再托管。
- 音源可能区域限制、删除或限流；每个目录条目必须能降级到原站，服务端只缓存元数据，不缓存音频。
- my-archive 主仓库当前有用户暂存改动 `manifest.js`、`manifest.json`；计划提交和未来实现都不得夹带或覆盖它们。

## 3. 进度

### Codex

- [x] 盘点现有有声书/播客接口与 registry。
- [x] 核对 LibriVox API、播客 RSS 技术要求和 ASMR 候选来源。
- [x] 计划已获用户确认。
- [x] 用户确认开始后，在两个独立 worktree 开发。
- [x] 在推荐订阅中加入中文有声书节目；移除有声书页单独解析入口。

## 4. 合并记录

- my-archive：实现提交 4298b5c；先同步 master 的合并提交 8af6181，再 fast-forward 合入 master。
- shelf-directory：实现提交 5896087；同步 master 的合并提交 48a88fe；目录构建提交 5905e4c，随后 fast-forward 合入 master。
- my-archive 验收：s_audiobook 浏览器测试 32 项通过；syntax_check.py 通过；重复函数检查为 0。
- shelf-directory 验收：feed API、feed resolver、listen 和 catalog 测试共 152 项通过；目录构建包含 1,436 条内容、57 个节目，每个新增/更新音频节目有 50 条不同条目。
- 线上部署：未执行。
- 分支已删除，Git worktree 记录已清理；shelf-directory 留有受 Windows 文件占用的空目录，未强制删除。
