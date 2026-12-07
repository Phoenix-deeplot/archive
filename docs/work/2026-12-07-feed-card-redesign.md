# 2026-12-07 信息流所见即所得卡片流与播放/过滤重设计

- **日期**：2026-12-07
- **分支**：`feed-card-redesign`（基于 `master@548b5a8`）
- **Worktree**：`E:\Ztree\wt\feed-card-redesign`
- **预览端口**：`8722`（本地对比主分支 `8720`）
- **状态**：已确认方案，开发中

## 1. 目标与范围

1. **过滤不可播榜单快照 & 净化精选文章**：
   - 在非 `/hot/` 视图（`/discover/`、`/picks/articles/`、全部浏览等）排除不可直接播放的音乐/播客榜单快照（`hot-qqmusic`、`hot-netease`、`hot-apple-pod-cn` 及无音频且无合法 `embedOf` 的外链榜单项），避免伪装成文章进阅读器。
   - 在 `/picks/articles/` 严格只展示文章/笔记/PDF/工具网页类条目，排除 `audio` / `music` / `video` / `book`。
2. **修复音频与音乐点击交互**：
   - 有直接音频流（`di.audio`）的播客与音乐卡片：点击直接播放并打开全屏播放器视图（`#plDlg` / 含封面与 Show Notes 入口），绝不误打开 `#reader` 文章模式。
   - 支持嵌入播放的音乐页（`music.163.com/song|playlist`、`open.spotify.com`）：识别为 `kind-music` 并打开嵌入播放器。
3. **5 种所见即所得（WYSIWYG）多态卡片**：
   - **播客卡片（`kind-audio`）**：电台封面 + 时长角标 + 3 行精选简介 + `▶ 立即收听` 快捷按钮（不遮挡阅读点击区域，保持 `.card.xcard` / `.xmeta` / `.card-title` / `data-did` 语义完整）。
   - **音乐卡片（`kind-music`）**：方形唱片视觉 + 黑胶徽标 + 底部渐变歌名/来源 + 播放标识。
   - **视频卡片（`kind-video`）**：16:9 宽屏海报 + 磨砂播放按钮 + 时长/热度角标 + 标题/来源。
   - **有图图文卡片（`kind-article`/`kind-note` + `it.image`）**：小红书风格大图封面 + 粗体两行标题 + 两行精华摘要 + 来源/点赞。
   - **无图文字卡片（`kind-article`/`kind-note`/`kind-web` 无图）**：彻底取消假装饰色块图；按主题智能区分：
     - **新闻/时事/商业（`world` / `biz` / `fun`）**：突出展示 3–4 行编辑摘要导语（“发生了什么”）。
     - **科技/开发/学习（`tech` / `learn` / `work`）**：清爽大标题 + 关键词芯片 + 1–2 行精炼导语。
     - **纯排名/热度短榜**：紧凑热点卡布局。
4. **桌面瀑布流 & 移动端单列大卡体验试验（方案 A）**：
   - **桌面端（`>= 981px`）**：3 列自适应多态卡片瀑布流（兼顾 `beforeend` 追加加载不发生列跳动，并与 `.infeed-ad` 原生/卡片广告兼容）。
   - **移动端（`<= 620px`）**：默认**单列大卡流**（一屏约 1.8–2 张大卡，内容一目了然），右上角提供轻量 **「大卡 / 双列」** 切换按钮（记忆于 `LS` `mobileCardMode`）；每张卡片支持**左滑忽略**及轻量 **`✕ 不感兴趣` 跳过按钮**（调用 `statVote(did, -1)` 并平滑移出卡片）。

## 2. 改动文件与边界

- **允许修改**：
  - `docs/work/2026-12-07-feed-card-redesign.md`
  - `index.html`（仅限卡片样式、目录过滤/分流/渲染逻辑、播放器打开联动、移动端切换与左滑逻辑）
- **禁止改动**：
  - `E:\Ztree\my-archive` 主工作区（保留作合并用）
  - 未跟踪文件（`converted/`、`vendor/` 等）
  - 不推送、不部署

## 3. 验收检查

1. `python -X utf8 devtools/e2e/dup_funcs.py` 通过（无重名函数）
2. `python -X utf8 devtools/e2e/syntax_check.py` 通过（JS 语法合法）
3. `git diff --check` 无空白错误
4. 回归浏览器结构检查与预览实测（端口 `8722`）：
   - `/discover/`、` /picks/articles/` 不出现 `hot-qqmusic` / `hot-netease` / `hot-apple-pod-cn`
   - `/picks/articles/` 仅含图文/文章/笔记类条目；`s_sections.js` 核心约束（最多 6 张推荐 + `更多文章` + 笔记数统计一致）保持成立
   - 点击播客卡片直接进入音频播放与 `#plDlg` 视图，不打开 `#reader`
   - 桌面端（1280×900）3 列多态卡片正常展示，广告卡片正常嵌合不遮挡
   - 移动端（390×844）默认单列大卡，可切换 `大卡/双列`，左滑或点击跳过按钮移除卡片并记录负反馈
