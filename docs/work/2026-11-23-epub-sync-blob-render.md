# EPUB 跨设备同步后显示 Blob 对象（2026-11-23）

状态：规划中

## 1. 任务清单（用户）

- [ ] 修复同步后的书籍内容显示为“[object Blob]”且无法阅读。

## 2. 规划（Codex）

### 分工

| 任务 | 负责 | 分支 / worktree | 会改的文件 | 不许碰 |
|---|---|---|---|---|
| EPUB 恢复与阅读回退修复 | Codex | 确认后创建 codex/epub-sync-blob · E:\Ztree\wt\codex-epub-sync-blob | index.html | shelf-directory API、数据库/R2 配置、用户 IndexedDB 内容、converted/、vendor/ |

本任务只改 my-archive 前端；不改变同步接口、数据库结构或对象存储格式。

### 接口约定

- 继续使用现有 /api/sync 文件接口与 cloudFile 元数据。
- 恢复后的 PDF/EPUB 先校验文件大小及已有 SHA-1 指纹；校验失败时保留原书架条目并报告错误，不写入损坏的文件。
- EPUB 转换不可用或失败时，不把 Blob 转成字符串显示；保留 Blob，并向用户显示可理解的失败状态。转换成功时保存现有的 EPUB 阅读字段。

### 验收

- 同步并恢复 EPUB 后可显示章节内容。
- EPUB 转换失败时不会出现“[object Blob]”，原始文件数据仍保留且有明确提示。
- PDF、文本书籍、普通文章和现有账号同步流程无回归。
- 先做代码静态检查；确认后用独立测试书在两个浏览器验证，不覆盖用户书籍。

### 端口

- 本任务不新增服务或端口。

### 风险和要避开的冲突点

- index.html 是单文件大页面，改动仅限同步恢复和阅读器 EPUB 回退路径。
- 不清理缓存、localStorage、IndexedDB，也不重新上传或覆盖用户的 R2 文件。

## 3. 进度

### Codex

- 已定位可能路径：同步恢复将 EPUB Blob 写入 IndexedDB；若转换字段缺失，阅读器的普通文本兜底可能把 Blob 字符串化为“[object Blob]”。
- 等待用户确认规划后再创建 worktree 和改代码。

## 4. 合并记录

- 合并顺序：未开始。
- 合并后的测试结果：未开始。
- 删除的分支和 worktree：未开始。