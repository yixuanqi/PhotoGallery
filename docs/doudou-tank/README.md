# 豆豆号，等等我！

一辆玩具车、三只小黄鸭、三段过河的路。朝木牌指的方向走，听见身后安静下来，就回头看看小鸭停在哪里。

- 项目 ID 为 `doudou-tank`，类型为交互式网页游戏。此分支处于本地测试阶段。
- [仓库](https://github.com/yixuanqi/PhotoGallery) 内的入口为 `docs/doudou-tank/index.html`。保留[原 Pages 地址](https://yixuanqi.github.io/PhotoGallery/doudou-tank/)，本地分支不会改变线上内容。
- [旧版实验室](lab.html) 保留原来的相机、调参、巡航和辅助线，仍依赖原 CDN。已知问题见 [DEVELOPMENT_PLAN](DEVELOPMENT_PLAN.md)。
- 游戏使用原生 ES 模块、WebGL、Three.js r128、Web Audio 和 localStorage。运行资源随游戏提供，三维模型与贴图在本地生成。无需打包。

## 本地运行

在本目录使用 Node.js 22 或更高版本和 Chrome。首次安装只为浏览器测试及本地预览工具提供依赖。

```sh
npm ci
npm start
```

访问 [本地预览](http://127.0.0.1:4173/PhotoGallery/doudou-tank/)。也可以通过任意静态 HTTP 服务器提供本目录。直接双击 HTML 可能受到浏览器模块加载限制。

| 场合 | 电脑 | 触屏 |
| --- | --- | --- |
| 驾驶 | W / ↑ 前进，S / ↓ 倒车，A / ← 左转，D / → 右转 | 向想去的方向拖动左半屏，水平向左拉可倒车 |
| 吹泡泡 | F、J 或点击泡泡 | 轻点泡泡按钮 |
| 停车 | 松开按键 | 松开手指 |
| 呼唤 | 空格 | 点击右下角鸭哨 |
| 回安全点 | R | 暂停后选择回安全点 |
| 暂停和继续 | Esc 或右上角 | 右上角暂停，再点继续 |

键盘以车头为准。单按 A 或 D 可以原地掉头，按住 W 再轻按 A 或 D 可以边走边转。吹泡泡不改变车头方向。看见远处的弧形小石印，可以从草地绕过障碍，也可以回头走刚才错过的小路。进入窄桥时有对正辅助，给鸭子留出通道。

每过一个路障并驶出安全距离都会保存。回头探索会保留最远安全点，绕开的草捆和风车门也仍在原地。暂停可重试本关或回封面。通过前一关后，封面会出现已解锁章节。继续从最近一次安全节点开始。进度仅保存在当前浏览器、设备和站点来源内，禁用存储时只在本次页面内有效。

## 开发与验收

场景自检运行 `npm run check`，依次执行逻辑与检测器测试、三维接触和视线检查、驾驶与绕行、音频检查、四种视口的 Chrome 通关回归。单独复测桥边穿模可用 `npm run contacts`。输出保存在 `test-results/`。验收步骤见 [Agent 自检](AGENTS.md)。

- [玩法](GAME_DESIGN.md) · [关卡与解法](LEVEL_DESIGN.md) · [美术方向](ART_DIRECTION.md)
- [架构](ARCHITECTURE.md) · [开发与旧版审查](DEVELOPMENT_PLAN.md)
- [复测步骤](TEST_PLAN.md) · [实测报告及已知限制](TEST_REPORT.md) · [截图和测量记录](../../evidence/doudou-tank)

2026-12-12 在本地开发分支上从原版 `ebf5959` 开始重构。原版可从该提交恢复，或直接访问独立归档。Pages 使用 `docs/` 下的静态文件。项目元数据由 [公共目录](../projects.json) 提供，未改变路径和星海坐标。Three.js 许可随 [本地副本](assets/THREE-LICENSE.txt) 分发。
