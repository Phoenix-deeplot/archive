# EPUB 本地电子书：实验版（2026-11-19）

状态：规划中

这是一个**实验**，不是正式功能。目的是用你自己的书回答一个问题：EPUB 转成现在的网页阅读版，效果够不够用。不够就停（像站点学习器那样），够再谈转正。

## 1. 任务清单（用户）

- [ ] 添加文件时支持 EPUB，转成现有的网页阅读版。只做 EPUB、只做“添加文件”、只要文字加封面。
- [ ] 你拿自己的 5–10 本书试，决定留还是停。

## 2. 规划（Claude）

### 通过和停止的标准（试完由你定）

- 通过：你的书里至少 8 成能打开；打开的每一本，书名、作者、封面对；目录和书的章节一致；正文没有乱码、空章、混进来的样式文字；字号/主题/分页可用；全文搜索能搜到书里的词；记得住阅读位置。
- 停止：多数书打不开、转出来是乱的，或某一类常见问题（DRM、长篇超限）占了大头又没有便宜的办法。
- 每本书的结果记在“进度”里的结果表，不凭印象。

### 范围

做：
- 入口：添加对话框里的“添加文件”（选择或拖入）收 `.epub`。只在“本机”模式（书存在这个浏览器里）。
- 转换：EPUB 2 / 3，在浏览器里做，不上传。读 `container.xml` → OPF（书名、作者、语言、简介、封面、阅读顺序）→ 目录（EPUB 3 的 nav，EPUB 2 的 NCX，都没有就用各章标题）→ 每章 XHTML 清洗后合成一页。
- 保存：沿用 PDF 转换的那组字段：原文件 `data`、阅读版 `convBody`、目录 `toc`、各章文字 `ftext`（全文搜索用）、`conv`。
- 封面：缩成小图（宽不超过 360）。
- 阅读：沿用现有阅读器（目录面板、字号和主题、分页、书签、进度）。

不做（实验版）：
- 连接文件夹里的 EPUB（`scanFolder` 不收）。
- “本站服务器”和“已连接文件夹”模式下添加 EPUB：提示“EPUB 目前只能放在这个浏览器里”。
- MOBI、AZW3、FB2、CBZ、DJVU。
- 正文里的图片（换成它的说明文字）、书自带的字体和样式、竖排。
- 服务端转换（`convert.py`）：那会把书放到公开站上。
- 同步和备份（见接口约定）。

### 做法

全在 `index.html`，新代码放在 PDF 转换（`pc*`）那一段旁边，函数名统一用 `ep` 前缀。已有的可复用：`zipOpen`（zip 读取）、DOMPurify、`pcFields` 的字段形状、`textStats` / 摘要 / 关键词、阅读器。

- 新函数：`epParse`（OPF、目录、阅读顺序）、`epClean`（清洗 + 章内链接改写）、`epConvert`（总入口，返回和 `pcConvert` 同形的结果）、`epRun`（像 `pcRun`，存回 IndexedDB）。
- 要改的已有函数，越少越好：`takeFiles`（多接 `.epub`）、`metaFile`（epub 分支：只读 OPF 取书名和作者）、`convAvail` / `convReady` / `urlFor` / `openReader` 里“只认 pdf”的判断（也认 epub）、添加对话框的 `accept`。
- **不把 epub 放进 `TYPES`**。这样连接文件夹、服务器模式、备份、账号同步都不会误收它。
- 改完页面：`python -X utf8 devtools/e2e/syntax_check.py index.html`、`python -X utf8 devtools/e2e/dup_funcs.py index.html`。

### 规则

- **DRM**：`META-INF/encryption.xml` 里除了字体混淆（`http://www.idpf.org/2008/embedding`、`http://ns.adobe.com/pdf/enc#RC`）以外还有别的加密，或有 `rights.xml` / `sinf.xml`，就算有版权保护：不转换、不保存，提示“这本书有版权保护，打不开”。不去破解。
- **体积**：文件不超过 30 MB（现有本机上限）。转换后的正文上限放宽到 12 MB（PDF 的 4 MB 装不下长篇中文小说）。超过的书不转换，提示原因，并把它的字数记进结果表；不静默截断。
- **图片**：只留封面。正文图片换成说明文字（没有就省略）。
- **清洗**：全部走 DOMPurify，去掉 script、style、link、iframe、事件属性和外部资源；章与章之间的链接改成页内锚点；外部链接新窗口打开并加 `noopener`。
- **失败**：任何一步出错，这本书不进书架，提示是哪一步、为什么；不留半成品。
- **固定版式**（绘本、杂志）：不转，提示“这本书是固定版式，转成文字没有意义”。
- 在同一页里放整本书可能偏重，所以实验里要量：最长那本的打开时间和滚动是否卡。

### 分工

| 任务 | 负责 | 分支 / worktree | 会改的文件 | 不许碰 |
|---|---|---|---|---|
| EPUB 转换、保存、阅读 | claude | `claude/epub-books` · `E:\Ztree\wt\claude-epub-books` | `index.html`（新增 `ep*` 函数；上面列的几处小改；翻译词典末尾追加约 8 条 `ep*` 提示）、`devtools/e2e/epub_fixture.py`、`devtools/e2e/tests/s_epub.js`、`devtools/e2e/run_all.ps1`（加入新测试） | `shelf-directory`、`sw.js`、账号同步代码、`vendor/`、`library/`、`converted/`、README 和使用指南（合并前再写） |
| 无 | codex | — | — | — |

### 接口约定

- 没有服务端接口，不碰 `shelf-directory`。
- 本地条目新增 `type:'epub'`；字段与 PDF 转换的结果同形：`data`（原文件 Blob）、`convBody`（字符串）、`toc`、`ftext`、`conv:{id:'local', ok, u:'part', n, c}`、`author`、`lang`、`summary`、`keywords`、`minutes`、封面小图。
- **与 Codex 的账号同步的交界**：接收端 `syncRecord` 只收 `html / md / txt / pdf / link`，所以别的设备不会收下 epub 条目。实验版要确认发送端也不推送 epub 条目和它的正文，并让备份导出排除 epub（备份按类型取扩展名，epub 会被误写成 `.html`）。这两处现在不改；如果要改 Codex 的同步或备份代码，先写在这里，等 Codex 同意。
- 同步和备份是否支持 EPUB，转正时再定。
- 翻译词典是超长单行，容易冲突。我只在末尾追加 `ep*` 键；Codex 的分支如果也往词典里加词，由后合并的一方处理冲突。

### 验收

- 自动测试：
  - `devtools/e2e/epub_fixture.py`：用 Python 生成最小 EPUB 样本——EPUB 2 加 NCX、EPUB 3 加 nav、没有目录的、带 DRM 声明的、只有字体混淆的、中文多章的、超过正文上限的、固定版式的。
  - `devtools/e2e/tests/s_epub.js`：用 `DOM.setFileInputFiles` 给 `#fileInput` 加文件。检查：条目出现且书名/作者/封面对；阅读器里有目录和正文；全文搜索命中；DRM 样本被拒并给出提示、不进书架；超限和固定版式样本给出提示；章内链接能跳；清洗掉了 script 和外部资源。
  - 其余测试不退步。快测里有 6 个测试共 11 行失败，在 `master`（`804f52e`）上就有，不算本项造成；对比以“失败行的集合不变”为准。
- 你的验收（真书）：我给预览地址，你点“添加”→“添加文件”→选你的 EPUB。每本书的结果我记进下面的结果表，你看着表决定留还是停。
- 本项不部署、不合并，合并要你说“合并”。

### 端口

- claude：8820（演示）、8840–8843、8850、9444 / 9445。

### 风险和要避开的冲突点

- 体积和速度：长篇小说一页放下，可能打开慢、滚动卡；这是实验要量的第一项。
- 常见 EPUB 的毛病：章节文件很大、章内嵌 `<style>` 或 `<svg>`、目录和阅读顺序对不上、同一个章节被拆成几十个文件。样本里各放一份。
- 脚注（EPUB 3 的 `epub:type="noteref"`）按页内锚点处理，先不做弹出。
- 封面显示：卡片能不能直接显示 `data:` 地址的小图，要在实验里确认；不行就换成生成式封面加书名。
- `DecompressionStream` 要 Chrome 80+、Safari 16.4+、Firefox 113+（`zipOpen` 已经依赖它）；不支持的浏览器给提示。
- `index.html` 与 Codex 同改一个文件：我的新代码集中在 `pc*` 段旁边，已有函数只做小改。

## 3. 进度

### claude

（还没开工，等你确认规划。）

结果表（试书时填）：

| 书 | 大小 | 打开 | 书名/作者/封面 | 目录 | 正文 | 备注 |
|---|---|---|---|---|---|---|

### codex

## 4. 合并记录

- 合并顺序：
- 合并后的测试结果：
- 删除的分支和 worktree：
