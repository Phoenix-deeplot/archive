# 已验证经验与踩坑记录（my-archive）

> 只记录实际验证过的真坑与最小解法；未验证的猜测不写入本文件。

## 前端与 `index.html`

- **禁止重名函数**：`index.html` 是一个大函数包裹的单文件脚本，重名函数会静默覆盖后者；每次修改后必须跑 `dup_funcs.py` 和 `syntax_check.py`。
- **翻译词典冲突热点**：`index.html` 中的翻译词典是超长单行，多个 Agent 并行开发时不要同时修改同一行词典。
- **直连源不可提交为公开源**：电鸭（`svc.eleduck.com`）与 Stack Exchange 由浏览器跨域直连，不经过 `shelf-directory`，因此不能走“提交为公开源”流程。

## 协作与 Git

- **`master` 目录只用于合并**：日常开发必须在独立 worktree 中进行，提交时用 `git add <具体文件>`，禁止 `git add .` 混入未跟踪文件（如 `converted/`、`vendor/pdfjs/`）。
- **测试端口隔离**：多 Agent 并行跑本地服务/浏览器测试时避开冲突端口（Claude `8800–8899 / 9440–9449`，Codex `8900–8999 / 9450–9459`）。

## 移动端（`app/` Capacitor 8）

- **Android Studio 打开目录**：必须打开 `app/android/`，不能打开外层 `app/`，否则无法识别 Gradle 模块（Run Configuration 的 Module 选 `android.app` / `app`）。
- **JDK 版本要求**：AGP 8.13.0 + Gradle 8.14.3 + Capacitor 8 必须使用 **JDK 21**；若 Android Studio 默认 JBR 不可用，需在 Gradle 设置中显式指向本机 JDK 21。
- **原生修改必须写进脚本**：`app/android/` 与 `app/ios/` 不入库，每次 `cap add` / `cap sync` 会重建；权限（如 `FOREGROUND_SERVICE_MEDIA_PLAYBACK`、`WAKE_LOCK`）必须写在 `app/scripts/configure_native.mjs` 中。
