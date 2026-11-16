# 邮箱登录与账户权限（2026-11-16）

状态：待配置邮件环境并验收

## 1. 任务清单（用户）

- [x] 实现权限控制与邮箱验证码注册/登录。
- [x] 个人账户支持首次设置昵称和之后修改昵称。
- [x] 游客、登录用户、未来付费用户的权限边界清楚；当前先不接支付、邀请码或积分。

## 2. 规划（Codex）

### 分工

| 任务 | 负责 | 分支 / worktree | 会改的文件 | 不许碰 |
|---|---|---|---|---|
| 登录入口、验证码表单、账户昵称、订阅上限与同步入口 | Codex | `codex/account-auth-ui` · `E:\Ztree\wt\codex-account-auth-ui`，基于 `codex/account-center` | `index.html`、`privacy.html`、`privacy-en.html` | 现有书架/发现布局、`manifest.js`、`manifest.json` |
| 邮箱验证码、会话、权限、数据库迁移及单一 API 路由 | Codex | `codex/account-auth-service` · `E:\Ztree\wt\codex-account-auth-service` | `api/router.py`、`api_routes/auth.py`、`authapi.py`、`syncapi.py`、`migrations/010_account_auth.sql`、`.env.example`、迁移说明 | `ops` 与 `library` 表、现有匿名同步空间的数据和加密格式、admin API |

### 权限约定

- 游客：可浏览、阅读、本地收藏；订阅数量沿用现有 30 个上限；不能新建云同步空间。
- 邮箱验证用户：可同步加密书架；订阅数量不设客户端上限；云同步沿用当前 12,000,000 字符配额。已有同步码继续可用。
- 付费、邀请码、积分：本次仅留出账户角色/能力扩展点，不开通收费、积分赠送或邀请码流程。
- 昵称用于账户资料；当前仅在个人空间显示，不公开邮箱。若以后用于公开互动，会再明确展示范围。

### 接口约定

- 新增 `GET/POST /api/auth`，沿用现有 `/api/router` 单 Serverless Function 入口。
- `GET action=me` 返回登录用户资料与能力；POST actions 为 `send_code`、`verify`、`update_nickname`、`logout`。
- 邮箱验证码 6 位、10 分钟过期、最多 5 次验证；按邮箱和来源 IP 限速；数据库只存验证码 HMAC，不存明文验证码。
- 登录态使用 `HttpOnly; Secure; SameSite=Lax` Cookie；仅允许配置的站点来源并开启 credentials CORS。会话只存 token 哈希。
- 首次验证成功但未提供昵称时返回 `needs_nickname`，验证码保留至过期，设置昵称后再完成注册。
- 邮件先接 Resend REST API；`RESEND_API_KEY`、`AUTH_EMAIL_FROM`、`AUTH_SECRET` 均由部署环境配置，密钥不进仓库。未配置时接口明确返回未配置。
- 同步接口仅要求“创建新同步空间”的 push 有已验证账户会话；使用已有同步码的 pull/push/恢复保持兼容，避免丢数据。

### 验收

- 登录页支持发验证码、首次注册时设置昵称、既有账户验证码登录、修改昵称和退出。
- 浏览器刷新后能通过 `me` 恢复会话；游客订阅上限 30，登录后不受此上限拦截。
- 游客不能创建新的云同步空间；登录用户可以；旧同步码仍可恢复。
- 页面提示邮箱服务、数据库或 CORS 未配置的具体原因；验证码、会话 token 不进入日志或响应。
- 隐私政策中英文说明邮箱、昵称、验证码、会话和邮件服务用途。
- 前端内联脚本做语法检查；本地页面预览使用 `8951`。真实邮件需要 Resend 环境变量和已验证发件域名。

### 风险和要避开的冲突点

- `index.html` 是大型单文件；只在账户中心、同步调用与订阅额度位置小范围编辑。
- 不修改现有 manifest 用户改动，不把验证码或会话密钥保存在 localStorage。
- 已有匿名同步码视为用户数据，不能因权限升级失效。
- 数据库迁移只新增 `accounts` schema，不清理或修改 `ops` / `library`。

## 3. 进度

### Codex

- [x] 检查当前账户中心、邮件配置现状、数据库连接与同步接口。
- [x] 编写后端与迁移。
- [x] 接入账户 UI、昵称和权限边界。
- [x] 提供本地预览和部署配置清单；真实验证码发送需配置 Resend 与数据库迁移。

## 4. 合并记录

- 合并顺序：
- 合并后的检查结果：
- 删除的分支和 worktree：
