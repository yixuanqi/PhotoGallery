# 赤沙悬墨
《赤沙悬墨》是一款以水墨表现赤砂荒野的俯视角动作探索游戏。当前网页体验为模块化重构后的版本。
- [在线体验](https://yixuanqi.github.io/PhotoGallery/ink-lab/)
- WASD 游历，按住 Ctrl 下蹲静步，Shift 疾跑，Tab 打开舆图，Esc 打开设置。完整操作说明见游戏页面。
- 项目使用浏览器原生 JavaScript 模块、Canvas 2D 和 Web Audio，没有外部依赖。源码按职责拆分在 `src/` 下：`core`、`physics`、`terrain`、`world`、`combat`、`render`、`audio`、`narrative`、`runtime`，入口为 `src/main.js`。
- 使用 HTTP 服务打开 `index.html`，从仓库根目录运行 `python -m http.server 8080 --directory docs` 后访问 `http://localhost:8080/ink-lab/`。
