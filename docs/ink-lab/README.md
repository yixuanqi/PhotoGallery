# 赤沙悬墨 · 孤刀入关

[在线试玩](https://yixuanqi.github.io/PhotoGallery/ink-lab/) · [星海索引](https://yixuanqi.github.io/PhotoGallery/galaxy/)

**v1.0.0 · PC 横屏试玩**

从丹霞孤台出发，穿过磁矿裂谷，登上天穹雷坛，挑战九霄伏雷君。一路上有 21 处营火可以歇脚。击败特定首领后，可在营火的「试剑台」再战，胜负不改变主线进度。终局的选择将展开不同的水墨画卷。

## 键鼠操作

- 按空格可跳过序幕。按 Enter 进入或继续江湖，Esc 收卷、返回或打开暂停菜单。
- WASD 移动，Shift 疾跑，Z 切换潜行，空格垫步。
- J 连斩，L 弹反，长按 K 蓄力拔刀。
- Tab 查看舆图，B 打开图鉴，E 与场景互动或在营火处歇脚存记。

进度保存在当前浏览器。请在同一设备、浏览器和站点续玩。此版本可读取 v40e 和 v0.43.0 存记，首次改写前会备份旧档。若遇到损坏提示，请先取消重开，避免清空进度。

## 本地运行

项目使用原生 JavaScript 模块、Canvas 2D 和 Web Audio。入口为 `index.html`，运行代码从 `src/main.js` 加载。Windows 下可在仓库根目录运行以下命令。

```powershell
py -3 -m http.server 8080 --bind 127.0.0.1 --directory docs
```

在浏览器打开 [本地试玩](http://127.0.0.1:8080/ink-lab/)。公开目录只包含入口、运行源码和本说明，开发测试桥与自动化工具均不随站点发布。
