# 可重复验收

## 环境与命令

从 `docs/doudou-tank/` 运行以下命令。依赖固定在 package-lock.json。浏览器脚本优先读取 `CHROME_BIN`，其次查找常见 Chrome、Edge、Chromium 路径。所有服务只监听本机回环地址。脚本使用独立、临时的浏览器资料。

```sh
npm ci
npm test
npm run smoke
npm run browser
npm run cadence
npm run soak
node tests/platform.cjs
node tests/baseline.cjs
```

在仓库根目录另跑以下检查。

```sh
node scripts/validate-project-catalog.mjs
node scripts/check-galaxy-arrival.mjs
```

复测文件默认写到已忽略的 `test-results/`，可通过 `DOUDOU_EVIDENCE` 切换。只将选定截图和量化数据归档到仓库根的 `evidence/doudou-tank/`。单独复测竖屏可用 `node tests/play.cjs 390`。长跑和帧率对照需要数分钟，请等待进程退出。

## 测试矩阵

| 编号 | 输入及断言 | 实现 |
| --- | --- | --- |
| 01 | 原 Pages 子路径加载。模块、样式、Three.js、图标均成功且来自本地 | play、platform |
| 02 | 正常路径无控制台错误、页面异常或失败请求。缺失 WebGL 时明确报错 | play、platform |
| 03 | 持续按键和拖动均产生位移，释放后速度归零 | smoke、play |
| 04 | 第一关压低弹簧板，第二关两次压桥，第三关下坡搭桥 | chapters、prototype |
| 05 | 第一关冲过头后倒车。第二关直冲、吹哨、R、过早离开出口、重新压低。第三关尝试直行受阻 | chapters、prototype |
| 06 | 高差过大时鸭子等待，桥心安全，车背高度和队列间隔正确 | prototype、invariants、chapters |
| 07 | 从新档出发连续完成三关，看到回礼后回封面并重开已解锁关卡 | play |
| 08 | 暂停后重试、回安全点，切换关卡不沿用上次输入 | smoke、chapters |
| 09 | Esc 和触屏暂停后关卡时间静止，恢复后推进 | chapters |
| 10 | 桥心、沟底刷新后点继续，检查落点。坏档和拒绝存储时可重新开始 | play、platform、invariants |
| 11 | Chrome 按 30、60、120 Hz 的时间戳驱动游戏循环。比较鸭群停止位置、速度、解锁、结局 | cadence |
| 12 | 桌面 1920×1080、1366×768，触屏 390×844、844×390。检查控件与角色中心投影，额外以 DPR 2 旋转 | smoke、play、platform |
| 13 | 预热全桥，24 次前进、吹哨、倒车、复位，按墙钟时间检查至少两分钟连续渲染与资源计数 | soak |
| 14 | 观察真实 Web Audio 播放节点的样本时长、峰值和运行状态。普通入口不暴露测试读取函数 | platform |
| 15 | 旧页以同版本本地 Three.js 替换 CDN 响应。测面板交叠、启动与重置差异、巡航轨迹和 W 加 4 错误 | baseline |

关卡回归只用键盘、可见按钮和 Chrome 输入协议的触摸事件。读取函数只用来决定松手时机及断言。不同帧率用例替换回调时间戳，不写关卡数据。浏览器无存储和无 WebGL 用例仅针对降级路径。逻辑测试额外覆盖 210 条可复现随机操作序列，以及错误尝试后的继续通关。

## 人工观察

每个重要阶段将旧版与新版同屏对照。检查主角轮廓、鸭脚接触点、接缝高度、弹簧、移动木板和固定台的差异。检查纵横屏各自的队尾位置，尤其注意车已过桥、鸭还在出发岸时的构图。暂停再回到游戏，观察镜头有没有跳出关卡。

## 下一轮真人试玩

不介绍解法，请首次接触的玩家边玩边讲看到的变化。先记录第一次停车、第一次回头、是否主动吹哨和是否注意到桥心可以休息。第三关只问怎样让大家走到房子门前。记录首次发现旁路的时刻、需要提示的位置、对驾驶惯性的感受，以及会不会想重看最后一幕。真机另查拇指遮挡、安全区、外放音量、发热和电量。
