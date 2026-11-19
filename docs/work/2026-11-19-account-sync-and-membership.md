# 自动同步与会员状态展示（2026-11-19）

状态：待合并

## 1. 任务清单（用户）

- [x] 登录用户开启同步后，书架与偏好设置自动保存到加密同步空间。
- [x] 修改配置后自动同步；退出登录前等待一次同步完成，失败时留在登录状态并显示原因。
- [x] 个人空间展示会员星标徽章与会员到期日；永久会员显示永久有效。

## 2. 规划（Codex）

### 分工

| 任务 | 负责 | 分支 / worktree | 会改的文件 | 不许碰 |
|---|---|---|---|---|
| 偏好设置同步与退出前同步 | Codex | `codex/account-sync-member-expiry` · `_account-sync-member-expiry` | `index.html` | 主工作区未提交文件 |
| 会员徽章与到期日 | Codex | 同上 | `index.html` | 会员权限计算及服务端字段 |
| 登录后无恢复码的跨设备同步 | Codex | `codex/account-sync-member-expiry` + shelf-directory `codex/account-session-sync` | `index.html`、隐私与使用说明；`syncapi.py`、迁移 `012`、依赖和 README | 主工作区未提交文件 |

### 接口约定

- 沿用现有 `/api/sync`、AES-GCM 加密载荷和同步合并格式；增加账号自动恢复接口行为及数据库字段迁移。
- 同步偏好仅限阅读设置、语言、主题、卡片/列表视图、排序；本机目录句柄、登录凭据和大文件仍不上传。
- 登录后无需恢复码；账号数据库保存由 `AUTH_SECRET` 派生密钥包装的同步密钥。服务器可在验证账号后恢复该密钥，因此不再宣称端到端加密。
- 会员到期日读取登录接口现有 `premium_until` 字段；无到期日的付费/管理员会员显示永久有效。

### 验收

- 手动检查登录后首次启用同步、已有账号恢复、修改偏好后同步状态更新、退出前同步成功/失败行为。
- 手动检查付费会员/永久管理员/普通会员/访客在中英文和移动端个人空间的显示。
- 预览端口：8945；不部署、不合并。

### 端口

- Codex：8900–8999、9450–9459；本任务预览使用 8945。

### 风险和要避开的冲突点

- `index.html` 是单文件应用；保持改动局限在同步、账户资料和相关样式。
- 不同步大文件内容；PDF 等仍按现有同步规则处理。
- 同步失败时取消本次退出，避免用户误以为数据已保存。

## 3. 进度

### Codex

- [x] 建立隔离分支并核对主工作区现有未提交改动。
- [x] 完成账号自动同步与会员状态展示；旧设备登录时自动迁移可用的旧同步空间。
- [x] 交付本地预览和变更摘要。

## 4. 合并记录

- 合并顺序：待用户决定。
- 合并后的检查结果：未合并；完成静态语法与差异检查，尚未做双设备运行验证。
- 删除的分支和 worktree：未删除。

## 5. 需求调整：账号登录后自动恢复同步（2026-11-19）

用户要求跨设备只需登录同一账号，不再输入或保存恢复码。为此新增服务端密钥包装；同步数据仍在浏览器使用 AES-GCM 加密，但服务端能够在验证账号后恢复同步密钥，因此必须撤回“服务端绝对无法读取同步内容 / 端到端加密”的承诺。

| 仓库 | 分支 / worktree | 文件范围 |
|---|---|---|
| my-archive | `codex/account-sync-member-expiry` · `_account-sync-member-expiry` | `index.html`、`privacy.html`、`privacy-en.html`、中英文使用指南、`README.md`、本规划 |
| shelf-directory | `codex/account-session-sync` · `_shelf-directory-account-session-sync` | `syncapi.py`、`migrations/012_account_sync_key_wrap.sql`、`requirements.txt`、`README.md` |

### 接口与数据约定

- `account_link` 收到当前 vault 的 code 后，核对 code、vault id、Redis 认证值一致，再将 code 使用 `AUTH_SECRET` 派生密钥通过 Fernet 加密并存入 `accounts.user_sync_vaults.wrapped_code`。
- `account_vault` 只对有效登录会话返回已绑定 vault 的自动恢复密钥；密文不会写入 Redis，也不会写入应用日志。两个账号不得静默共用本机书架。
- 运行迁移 `012_account_sync_key_wrap.sql`；不新增环境变量，但共用账号数据库的运行环境必须使用相同且稳定的 `AUTH_SECRET`（至少 32 字符）。轮换 `AUTH_SECRET` 前要重包装数据库中的密钥。
- 新账号在首次登录后自动创建并关联同步空间。旧版账号在仍保留本机 code 的设备登录时自动升级；若旧 code 只存在于丢失的恢复码中，服务端无法从旧密文恢复，必须说明旧数据不能迁移，不得静默覆盖。

### 验收重点

- 首次登录自动建立并同步；第二台设备登录同一账号后自动获得同步空间。
- 旧版设备保留本机 code 时自动升级；其他账号或不同 vault 冲突时保留本机数据并停止同步。
- 邮箱隐私说明、中英文使用指南、README 与 UI 不再声称端到端加密或要求用户保存恢复码。
- 不合并、不推送、不部署；迁移由用户在合并上线前执行。

### 当前预览与部署要求

- my-archive 本地预览：`http://127.0.0.1:8945/?previewRole=paid`。
- 上线前先对账号 Postgres 执行 shelf-directory 的 `migrations/012_account_sync_key_wrap.sql`，并确认共享该账号数据库的服务端配置一致且稳定的 `AUTH_SECRET`（至少 32 字符）；还需要原有 Redis 同步配置。
- 新账号登录后自动建立同步空间。旧匿名空间必须在仍有本地密钥的设备上登录一次才能升级；已丢失密钥的旧空间无法自动迁移。
