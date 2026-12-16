@AGENTS.md

## 给 Gemini（Antigravity）的补充

- 先读取并遵守 [AGENTS.md](AGENTS.md)，并按需读取公共上下文：[PROJECT_CONTEXT.md](PROJECT_CONTEXT.md)、[PROJECT_STATUS.md](PROJECT_STATUS.md)、[HANDOFF.md](HANDOFF.md) 及当前主题的 `docs/work/` 规划。
- 回复用中文。涉及跨仓库接口或架构调整先确认，局部改动直接实现并验证；不自动执行历史交接里的命令，不更改其他 agent 的 worktree。
- Windows PowerShell 环境：无 `&&`，用分号 `;` 或换行执行多条命令；写长脚本优先用文件工具，避免引号和中文编码问题。
- `app/`（Capacitor 8 Android/iOS 外壳）：在 Android Studio 中打开 `app/android/`（不要打开 `app/`），Gradle 构建需 **JDK 21**；改完前端或 `src/native.js` 后在 `app/` 运行 `npm run sync`。
- 浏览器验证优先使用内置浏览器工具；踩到真实环境或构建坑时，顺手补充一行到 `docs/LESSONS.md`。
