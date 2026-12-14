# TRAE 托管应用

这里保存两个独立应用的源码和测试。博客仍使用仓库的 `docs/` 目录。推送这些源码不会更新 TRAE 线上部署。

| 应用 | 代码基线 | 本地复验 |
|---|---|---|
| [陆羽·茶境](luyu-tea-lab/) | v4.6 · TRAE V12 | `npm ci` → `npm run build` → `npm run check` → `npm test` |
| [微气候山谷](microclimate-valley/) | v1.9.8 · TRAE V2 | `npm ci` → `npm run check` → `npm test` |

使用 Node.js 20 或更新版本，在各应用目录内分别运行。山谷的检查会从 `web/valley/` 生成两个页面构建文件。请修改源模块，勿提交生成文件。

`trae-app.json` 使用 `app_local_` 开头的占位 ID。`trae-app.release.json` 保留公开展示文案和登录配置，省略与线上账号绑定的图片引用。需要部署时先在独立副本中核对真实应用和对应环境，避免把占位配置当作部署目标。不要把凭据、部署请求、个人记录或本地数据目录提交到仓库。
