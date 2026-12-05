# Adsterra Native Banner 本地预览

- 用户任务：修复前台广告版位；原先要求在本地看到真实广告后合并。2026-12-05 用户改为先合并到 master，以便后续线上测试。本轮不推送、不部署。
- 分支：`codex/adsterra-preview`；仅修改前台 `index.html`、本记录与 `HANDOFF.md`。不修改服务端、广告账户或其他 agent 的 worktree。
- 接口：沿用用户提供的单个 Native Banner 脚本和容器 ID。页面只创建一处容器、加载一次脚本；桌面与手机均在内容流中占完整一行，加载失败时移除空广告卡片。
- 验收：前台语法与函数重名检查；本地真实脚本在桌面和手机各显示广告，布局不溢出、不遮挡操作，切换尺寸和重绘后无重复容器或脚本，且无异常跳转。
- 合并门槛：2026-12-05 用户明确要求在真实广告尚未显示时合并到本地 `master`，以便线上测试；保留脚本 403 与异常跳转的已知限制。

## 2026-12-04 本地验证

- 已修改：单个 Native Banner 容器进入内容流第 8 条后，横跨整行；只加载一次用户提供的脚本。脚本加载失败时移除空卡片。2026-12-05 保留 AdSense 页头验证脚本，以免影响用户正在进行的重新申请；原 AdSense 广告位已由 Adsterra 替换。
- 已测试：`python devtools/e2e/syntax_check.py` 通过；`python devtools/e2e/dup_funcs.py index.html` 报告 1032 个函数、无重名；`build_index.py --keep-dates --seo` 通过。
- 未通过真实广告验收：`http://127.0.0.1:8900/discover/` 在本地有一个脚本和一个容器，但广告未填充。原始代码单独放在 `dist/native-test.html` 后，Chrome 和内置浏览器仍未填充；Chrome `script.onerror` 触发。本机 HTTP 请求同一脚本返回 Cloudflare 403（空响应）。这不能单独证明是域名限制、IP、代理还是广告平台拦截。
- 当前状态：2026-12-05 用户要求先合并，以便线上测试。真实广告、桌面/手机外观和异常跳转仍待线上验收。

## 2026-12-05 合并记录

- Codex：在 `codex/adsterra-preview` 提交 `5716e51`，保留 AdSense 页头验证脚本；`syntax_check.py`、`dup_funcs.py` 和 `git diff --check` 通过。
- 本地 `master` 从 `ee9a001` 快进合并到 `5716e51`。主目录现有未提交文件未纳入合并。未推送、未部署；线上脚本加载与广告展示尚待验证。
