# 本地验收记录

## 2026-12-12 · 番外《风铃湾》

[从海湾出发](https://yixuanqi.github.io/PhotoGallery/doudou-tank/?bay)或从主线封面进入。在 `dba6ee6` 基础上新增一段可重复试玩的分路。六关主线和已有存档格式保留。

| Chrome 158 输入和路线 | 取景 | 结果记录 |
| --- | --- | --- |
| 1509×724 键盘，沿岸直行，重玩后从桥前折返，逆序找齐三串，吹哨结束合唱 | [岔路](../../evidence/doudou-tank/bay/fork-1509.jpg) · [沿岸到家](../../evidence/doudou-tank/bay/shore-end-1509.jpg) · [回头合唱](../../evidence/doudou-tank/bay/chorus-1509.jpg) | [键盘](../../evidence/doudou-tank/bay/run-1509.json) |
| 844×390 模拟触控，第一串后重新挑战，重新上坡，等合唱结束 | [第一串](../../evidence/doudou-tank/bay/chime-844.jpg) · [合唱](../../evidence/doudou-tank/bay/chorus-844.jpg) · [到家](../../evidence/doudou-tank/bay/detour-end-844.jpg) | [横屏](../../evidence/doudou-tank/bay/run-844.json) |
| 390×844 模拟触控，回安全点保留第一串，再响两串并从木桥回家 | [合唱](../../evidence/doudou-tank/bay/chorus-390.jpg) · [过桥](../../evidence/doudou-tank/bay/detour-bridge-390.jpg) · [封面](../../evidence/doudou-tank/bay/cover-390.jpg) | [竖屏](../../evidence/doudou-tank/bay/run-390.json) |

**分路与存档**　`npm run bay` 使用临时存档，主线停在第六关首次摆渡结束后。番外进入、重试、结算和退出后存档原文未改变，继续主线时仍有两只小鸭已经上岸。另行用键盘方向与油门逐步模拟[六种响铃顺序](../../evidence/doudou-tank/bay/orders.json)，各触发一次合唱，最终落点一致。用空档和[禁用存储与声音的窄屏](../../evidence/doudou-tank/bay/new-cover-320.jpg)核对直达、暂停、重试、回封面和刷新，见[入口记录](../../evidence/doudou-tank/bay/new-journey.json)。

**模型接触**　[52 条路线](../../evidence/doudou-tank/bay/contacts.json)共 140,162 步，失败步数、最长连续失败和被挡轮毂数均为 0。最大木板穿入 0.006684 出现在第三关托盘。番外沿岸和花坡两条路线共 5,168 步，独立测量两侧履带和 15,504 次鸭脚支撑。初测把倾斜齿块最低点和中心正下方的坡面比较，落在不同位置。改为每个顶点与同一位置的地形三角形比较，仍沿用穿入 0.01、离地 0.04 的限值。最大离地 0.035938 出现在花坡第 2,055 步。两条路线的最大穿入为 0.006646。

**主线回归**　设置 `DOUDOU_WORKERS=2` 执行 `npm run check`。[85 项逻辑测试](../../evidence/doudou-tank/bay/unit.txt)覆盖主线、两条番外路线、鸣铃、合唱中断与续播。核对[直行](../../evidence/doudou-tank/bay/steering.json)和[读档折返](../../evidence/doudou-tank/bay/explore.json)，未测到横滑，未清除的草捆在刷新后仍会挡住车辆。复核第一关回弹[第 424 步](../../evidence/doudou-tank/bay/exit-424.jpg)和[第 460 步](../../evidence/doudou-tank/bay/exit-460.jpg)，车轮、鸭群和桥尾清晰。[1366×768](../../evidence/doudou-tank/bay/main-1366.json)、[1920×1080](../../evidence/doudou-tank/bay/main-1920.json)、[390×844](../../evidence/doudou-tank/bay/main-390.json)、[844×390](../../evidence/doudou-tank/bay/main-844.json)均完成主线六关，浏览器未报错。

首次玩家是否会主动重玩、真机操作、外放听感和发热仍需[现场试玩](PLAYTEST.md)。

## 2026-12-12 · 六关桥前自由驾驶

在 Chrome 158 的临时存档中，从各关最后一道障碍后的安全点起步。键盘按 A 43 步，松开 60 步，再按 W 192 步。模拟触控从正向开始，朝右上拖动摇杆（36, −52）像素，保持 220 步。两者都在松开 60 步后取样，每步 1/120 秒。[旧版 839cb37](../../evidence/doudou-tank/approach/839cb37/drive.json) 的 18 次重放只有第六关的 3 次通过。[本轮 18 次](../../evidence/doudou-tank/approach/after/drive.json)全部通过。第四关键盘出发角度 +55.43°，旧版终点 −9.36°，本轮终点 +55.43°。横竖屏摇杆达到 +55.30°。

| 相同输入下的停车位置 | 旧版 | 本轮 |
| --- | --- | --- |
| 第一关 · 横屏摇杆 844×390 | [回正](../../evidence/doudou-tank/approach/839cb37/1-diagonal-844.jpg) | [斜行](../../evidence/doudou-tank/approach/after/1-diagonal-844.jpg) |
| 第四关 · 键盘 1509×724 | [回正](../../evidence/doudou-tank/approach/839cb37/4-diagonal-1509.jpg) | [斜行](../../evidence/doudou-tank/approach/after/4-diagonal-1509.jpg) |
| 第五关 · 竖屏摇杆 390×844 | [回正](../../evidence/doudou-tank/approach/839cb37/5-diagonal-390.jpg) | [斜行](../../evidence/doudou-tank/approach/after/5-diagonal-390.jpg) |

**模型与画面**　同样的 50 条路线在[旧版](../../evidence/doudou-tank/approach/839cb37/models.json)有 10 条斜行路线失败。[本轮](../../evidence/doudou-tank/approach/after/contacts.json)共 134,994 步，失败步数、最长连续失败和被挡轮毂数均为 0。最大穿入 0.006684 出现在托盘托举的第 576 步，最大离地 0.027897 出现在渡口键盘路线。12 条桥前斜行及倒车路线共 6,834 步，按目标方向行驶期间未测到强制偏转。六关 16 处绕路共 35,496 步，覆盖贴边、掉头、倒车和读档折返。复核第一关出口[第 424 步](../../evidence/doudou-tank/approach/after/exit-424.jpg)和[第 460 步](../../evidence/doudou-tank/approach/after/exit-460.jpg)，能看清板端回弹、车轮和鸭群。

**操控与机关**　[78 项逻辑检查](../../evidence/doudou-tank/approach/after/unit.txt)覆盖果园接板旁的草地支撑、莲塘坡口掉头、木箱侧面和折桥落下前的限位、水闸外吹泡泡，以及第四至六关贴近草地边界时转向脱困。[直行](../../evidence/doudou-tank/approach/after/steering.json)未测到横滑。[折返](../../evidence/doudou-tank/approach/after/explore.json)中，刷新后绕开的草捆仍在原地，倒车、掉头后能返回并清除草捆，再次刷新仍可直行。

**完整流程**　设置 `DOUDOU_WORKERS=2` 运行 `npm run check`。键盘使用 [1366×768](../../evidence/doudou-tank/approach/after/run-1366.json) 和 [1920×1080](../../evidence/doudou-tank/approach/after/run-1920.json)，模拟触控使用 [390×844](../../evidence/doudou-tank/approach/after/run-390.json) 和 [844×390](../../evidence/doudou-tank/approach/after/run-844.json)。四组均从新档走完六关，成功分批摆渡，最后三只小鸭全部上岸。浏览器错误列表为空。

**候选版补测**　另行执行 `npm run candidate` 中余下三项。

- `node tests/platform.cjs` 通过[转屏、声音、存档损坏、禁用存储和 WebGL 不可用检查](../../evidence/doudou-tank/approach/after/platform.json)。
- `npm run cadence` 用 [30、60、120 Hz 时间戳](../../evidence/doudou-tank/approach/after/cadence.json)分别走完六关，各关小鸭落点、安全点进度和解锁结果相同。这组数据用于比较游戏逻辑，不代表真机帧率。
- `npm run soak` 在 1366×768 下[连续运行 24 轮](../../evidence/doudou-tank/approach/after/soak.json)，耗时 124.72 秒。七次采样均为 120 份几何体和 14 张纹理，未记录浏览器错误。仍需[首次玩家与真机试玩](PLAYTEST.md)验证提示和长时间运行表现。

## 2026-12-12 · 第六关渡口前斜行

从 `4c3e804` 的第六关最后一捆草后出发，在鸭牌左侧把车头转向右上方。1509×724 窗口下只按 W 前进 1.6 秒，再松开 0.5 秒。[原版](../../evidence/doudou-tank/dock/before/drive.json)将车头从 55.4° 拉回 0°，Z 停在 −1.70。[修复后](../../evidence/doudou-tank/dock/after/drive.json)从（−17.02, −1.71）开到（−13.28, −7.13），朝向保持 55.4°。两种触控布局都能按摇杆方向开到树旁。

| 输入 | 起点 | 原版终点 | 修复后终点 |
| --- | --- | --- | --- |
| 键盘 1509×724 | [朝右上](../../evidence/doudou-tank/dock/after/start-1509.jpg) | [车头回正](../../evidence/doudou-tank/dock/before/diagonal-1509.jpg) | [保持斜行](../../evidence/doudou-tank/dock/after/diagonal-1509.jpg) |
| 摇杆 844×390 | [横屏](../../evidence/doudou-tank/dock/after/start-844.jpg) | [车头回正](../../evidence/doudou-tank/dock/before/diagonal-844.jpg) | [保持斜行](../../evidence/doudou-tank/dock/after/diagonal-844.jpg) |
| 摇杆 390×844 | [竖屏](../../evidence/doudou-tank/dock/after/start-390.jpg) | [车头回正](../../evidence/doudou-tank/dock/before/diagonal-390.jpg) | [保持斜行](../../evidence/doudou-tank/dock/after/diagonal-390.jpg) |

[原版模型重放](../../evidence/doudou-tank/dock/before/models.json)中 `dock-keys` 和 `dock-stick` 均未通过。[修复后 32 条路线](../../evidence/doudou-tank/dock/after/contacts.json)共 90,395 步，失败步数、最长连续失败和被挡轮毂数均为 0，最大穿入 0.006684，最大离地 0.027897。两条渡口路线各检查 1,190 步岸面接触，斜行时车头角度变化为 0，未穿入鸭牌或悬出岸线。复核第一关出口[第 424 步](../../evidence/doudou-tank/dock/after/exit-424.jpg)和[第 460 步](../../evidence/doudou-tank/dock/after/exit-460.jpg)，能看清桥尾回弹、车轮和鸭群。

[48 项逻辑测试](../../evidence/doudou-tank/dock/after/unit.txt)包括倒回渡口送鸭、贴岸掉头和在入口外尝试发船。[直行](../../evidence/doudou-tank/dock/after/steering.json)未测到横滑，[掉头折返](../../evidence/doudou-tank/dock/after/explore.json)在刷新后仍保留绕过的草捆。

设置 `DOUDOU_WORKERS=2`，在 Chrome 158 中执行 `npm run check`。[1366×768](../../evidence/doudou-tank/dock/after/run-1366.json) 和 [1920×1080](../../evidence/doudou-tank/dock/after/run-1920.json) 使用键盘，[390×844](../../evidence/doudou-tank/dock/after/run-390.json) 和 [844×390](../../evidence/doudou-tank/dock/after/run-844.json) 使用模拟触控。四个视口均从新档通关六关，浏览器错误列表为空。核对[首批登筏](../../evidence/doudou-tank/dock/after/pair-390.jpg)、首次摆渡后刷新存档和[最后载车](../../evidence/doudou-tank/dock/after/sailing-844.jpg)。未测试 iOS 或 Android 真机。

## 2026-12-12 · 六关旅程

基于 `main` 的 `f490a64`。环境为 Windows、Node 24.14.0、playwright-core 1.62.1 和 Chrome 158.0.8127.107。测试使用临时浏览器资料。以下是自动化重放结果，真机帧率、现场音量和首次玩家对提示的理解仍需[真人试玩](PLAYTEST.md)。

**机关和进度**　[44 项逻辑检查](../../evidence/doudou-tank/six/unit.txt)涵盖主路和支路、吹哨时机、木箱倒车保留、浮桥过高回落、两次摆渡、空筏返回和旧档升级。第三关旧终局从第四关出发，未完的旧档能保留原来的安全点。主旅程未完成时选关重玩不会覆盖原来的记录。

**独立模型检查**　[30 条路线](../../evidence/doudou-tank/six/contacts.json)共 86,581 个物理步，失败步数和连续失败步数均为 0。对有支撑面检查的路线，最大穿入 0.006684，最大离地 0.027198。车轮中心视线被测量物遮挡的最大数量为 0。检查了第一关出口的[第 424 步](../../evidence/doudou-tank/six/exit-424.jpg)和[第 460 步](../../evidence/doudou-tank/six/exit-460.jpg)，桥尾回升时仍能辨认履带和轮毂。

| 新机关 | 物理步 | 三只鸭的支撑采样 | 最大穿入 | 最大离地 | 非跳跃鸭脚最大偏差 |
| --- | ---: | ---: | ---: | ---: | ---: |
| 松鼠森林折桥 | 1,392 | 4,176 | 0.006216 | 0.026565 | 0.010217 |
| 水车溪谷浮桥 | 1,093 | 3,279 | 0.006347 | 0.027198 | 0.010216 |
| 芦苇渡口木筏 | 2,482 | 7,446 | 0.006268 | 0.026565 | 0.010217 |

**绕路卡停**　沿松鼠森林草捆外侧前进，原来的车身圆形范围让车在 X 约 −71.33 处[提前停住](../../evidence/doudou-tank/six/edges/before-past.jpg)。同样的按键改用随车旋转的履带和车背范围后，[通过草捆](../../evidence/doudou-tank/six/edges/after-past.jpg)并保存绕行状态。松鼠森林及芦苇渡口两条路线在[修复前](../../evidence/doudou-tank/six/edges/models-before.json)均失败，[修复后](../../evidence/doudou-tank/six/edges/models-after.json)共计 7,143 步，正反向均可通行，横向转车仍受阻挡，未检出穿透。草地最外侧遇到不可绕行的门也会显示提示。

**原有操作**　[直行记录](../../evidence/doudou-tank/six/steering.json)未测到横滑。[绕行和折返](../../evidence/doudou-tank/six/explore.json)在键盘和触摸下均能掉头，刷新后未清除的草捆仍会挡住回程。另查[花篱](../../evidence/doudou-tank/six/hedge/hedge.json)、[重玩存档](../../evidence/doudou-tank/six/saves/replay.json)、[野餐](../../evidence/doudou-tank/six/picnic/picnic.json)、[双指触屏](../../evidence/doudou-tank/six/touch/touch.json)及[滚动声](../../evidence/doudou-tank/six/rolling.json)。

**浏览器实玩**　设置 `DOUDOU_WORKERS=2` 后运行 `npm run check`，另外单独执行 `npm run models`，30 条模型路线与完整接触检查的测量结果一致。四个临时浏览器资料都用新档出发，经过第三关结算、第五关锁水后刷新、第六关首次摆渡后刷新，再完成第二次摆渡、载车、上岸、回封面和重新选关。下列记录各含六关实操、截图时的绘制数据和错误列表。

| 输入 | 浏览器记录 |
| --- | --- |
| WASD、方向键 | [1366×768](../../evidence/doudou-tank/six/run-1366.json) · [1920×1080](../../evidence/doudou-tank/six/run-1920.json) |
| Chrome 模拟触控 | [390×844](../../evidence/doudou-tank/six/run-390.json) · [844×390](../../evidence/doudou-tank/six/run-844.json) |

四窗口并行时曾因松手延迟错过第二关风车，第三关也出现回正超时。驾驶脚本改为根据停车位置修正方向，并在反向输入前确认已停转。最终两窗口并行完整通过，未改动命中和接触阈值。未复跑完整 `candidate`、多刷新率及长时间运行。

**画面核对**　[推箱](../../evidence/doudou-tank/six/acorn-844.jpg)和[放桥](../../evidence/doudou-tank/six/forest-390.jpg)能看清踏板。[低水位](../../evidence/doudou-tank/six/sluice-390.jpg)和[到绿线](../../evidence/doudou-tank/six/green-844.jpg)可从水尺、图标和提示确认状态。对照[两只先走](../../evidence/doudou-tank/six/raft-1366.jpg)、[最后一只](../../evidence/doudou-tank/six/solo-390.jpg)、[载车](../../evidence/doudou-tank/six/sailing-844.jpg)和[到家](../../evidence/doudou-tank/six/home-1366.jpg)，检查两岸构图、木筏与控制区。通关后查看[竖屏地图](../../evidence/doudou-tank/six/map-390.jpg)和[横屏地图](../../evidence/doudou-tank/six/map-844.jpg)。

## 三关版历史记录

2026-12-12 · Windows · Node 24.14.0 · playwright-core 1.62.1 · Chrome 158.0.8127.107，Headless 模式。WebGL 2 报告 ANGLE、Intel Arc 140V、Direct3D 11。测试服务只监听 127.0.0.1，使用 `/PhotoGallery/doudou-tank/`。使用独立测试资料，未部署或写入线上进度。

## 花篱前有空隙却开不过去

第一关清除草捆后沿 Z 约 −4.47 直行。[旧版 92e9853](../../evidence/doudou-tank/hedge/before/hedge.json) 总是在 X 约 −59.88 停下。碰撞圆以转身所需的半径判断直行，车身尚未接触花篱就被拦住。[旧版模型重放](../../evidence/doudou-tank/hedge/before/models.json)记录到 249 个卡停步，穿入量同时为零。现在用两个随车转动的矩形分别检查履带和近侧车背，花篱的位置和大小保持不变。

| 复现操作 | 修复前 | 修复后 |
| --- | --- | --- |
| 键盘 1366 × 768 | [卡在花篱左边](../../evidence/doudou-tank/hedge/before/alongside-1366.jpg) | [沿原路通过](../../evidence/doudou-tank/hedge/alongside-1366.jpg) |
| 模拟触摸 390 × 844 | [卡停](../../evidence/doudou-tank/hedge/before/alongside-390.jpg) | [通过](../../evidence/doudou-tank/hedge/alongside-390.jpg) |
| 模拟触摸 844 × 390 | [卡停](../../evidence/doudou-tank/hedge/before/alongside-844.jpg) | [通过](../../evidence/doudou-tank/hedge/alongside-844.jpg) |

[三个视口](../../evidence/doudou-tank/hedge/hedge.json)经过花篱时车速均为 4.4，驶离后保存路段 2。[模型接触](../../evidence/doudou-tank/hedge/contacts.json)共 19 条路线、53,107 步，全部通过。新增路线含往返与贴边转向，卡停步数和最大穿入量均为零。

另做两组边界抽查。第一组在[同一路段](../../evidence/doudou-tank/hedge/lanes.json)改变转弯后直行的时长，从 60 步到 110 步，触屏另留 49 步转向。每种输入中 Z 小于 −3.91 的 42 条路线，旧版通过 7 条，新版全部通过。其余 9 条仍有实体阻挡。第二组按 10° 间隔改变车头朝向和靠近花篱的方向，在两种花篱的碰撞边界上检查履带、齿块及车背共 177 个部件。[3,808 个姿态样本](../../evidence/doudou-tank/hedge/angles.json)均无穿入。这些抽查不涵盖任意角度或手机真机。

[32 项 Node 测试](../../evidence/doudou-tank/hedge/unit.txt)、模型与交互检查均通过。首次四视口并发回归中，第二关截图耗时导致倒车指令发出前已获胜。将截图移到第二次过桥后，保留提前倒车、回桥心和再次通关的断言。重跑 `npm run browser`，[1366](../../evidence/doudou-tank/hedge/run-1366.json)、[1920](../../evidence/doudou-tank/hedge/run-1920.json)、[390](../../evidence/doudou-tank/hedge/run-390.json)、[844](../../evidence/doudou-tank/hedge/run-844.json) 四种宽度均通过三关。

## 退桥、重玩与花丛野餐（3022d62）

基线 `dec7103`。本地 `npm run check` 通过。[28 项逻辑测试](../../evidence/doudou-tank/journey/unit.txt)和 [18 条场景路线](../../evidence/doudou-tank/journey/contacts.json)均通过。18 条路线共 50,595 个物理步，其中 5,880 步专查退桥和重新接近。不同路线的检查对象见[测试计划](TEST_PLAN.md)。

| 复现 | 旧逻辑 | 新版 |
| --- | --- | --- |
| 一关退桥后重新接近 | [退回草地](../../evidence/doudou-tank/journey/before/retreat-1.jpg)后仍标记到岸，重入后[独自过桥](../../evidence/doudou-tank/journey/before/reentry-11.jpg)。1,706 步失败 | [一只在对岸等](../../evidence/doudou-tank/journey/retreat-1-390.jpg)，另两只回队。[重入时](../../evidence/doudou-tank/journey/reentry-1.jpg)未压低木板就不能通过。0 步失败 |
| 二关退桥后重新接近 | [两只悬在草地上](../../evidence/doudou-tank/journey/before/retreat-2.jpg)，579 步失败 | [两只在桥心等候](../../evidence/doudou-tank/journey/retreat-2-844.jpg)，第三只跟车。0 步失败 |
| 沟底暂停后选第一关 | [选关即改写进度](../../evidence/doudou-tank/journey/before/replay.json) | [重试、刷新、同关重玩、完成重玩](../../evidence/doudou-tank/journey/saves/replay.json)都保留关卡 3、路段 8、安全点 1。[暂停页](../../evidence/doudou-tank/journey/saves/replay.jpg)说明如何继续 |

**退桥检测**　[旧逻辑对照](../../evidence/doudou-tank/journey/before/retreat.json)沿用新版检测器与脚部标记，加载旧的跟随、驾驶和镜头模块。同一操作下共采集 17,640 个鸭子位置，异常物理步从 2,285 降至 0。新版非跳跃时最低脚点最大绝对误差 0.02222。另扫 1,092 组操作，第一关 55 组已通关、491 组退回，其中 78 组分队。第二关 546 组退回，其中 366 组分队。已检查[回弹](../../evidence/doudou-tank/journey/exit-424.jpg)、[驶离](../../evidence/doudou-tank/journey/exit-460.jpg)和两关横竖屏画面。远离桥时相机会收回到车附近。

**旧档升级**　在同一浏览器资料、同一回环地址先加载旧版，用按键玩到安全点。保持本地存储不变，移除旧资源替换，刷新加载新版。[第一关绕路](../../evidence/doudou-tank/journey/saves/upgrade-explore.json)保留未打开的草捆，折返清障后再读档也正确。[第三关沟底](../../evidence/doudou-tank/journey/saves/dock-upgrade.json)升级后保持驻车，[重玩完成](../../evidence/doudou-tank/journey/saves/upgrade-replay.json)仍可回沟底。使用旧版的真实写入路径，全程没有直接设置通关或传送。

**野餐与触控**　[绕行前](../../evidence/doudou-tank/journey/before/picnic-1366.jpg)与[同位置新版](../../evidence/doudou-tank/journey/picnic/picnic-1366.jpg)对照。[三种尺寸的键盘重放](../../evidence/doudou-tank/journey/picnic/picnic.json)覆盖探头、集合、回应和折返。检查[竖屏](../../evidence/doudou-tank/journey/picnic/picnic-390.jpg)及[横屏](../../evidence/doudou-tank/journey/picnic/picnic-844.jpg)队尾与按钮。[双指重放](../../evidence/doudou-tank/journey/touch/touch.json)另用 Chrome 触摸事件核验斜向驾驶、同时吹泡泡或呼唤、转屏、后台暂停及再次读档。[混合输入对照](../../evidence/doudou-tank/journey/touch/compare.json)确认旋转释放捕获，取消触摸时仍保留按住的 W。

**整关与平台**　[1366×768](../../evidence/doudou-tank/journey/run-1366.json)和 [1920×1080](../../evidence/doudou-tank/journey/run-1920.json)用键盘，[390×844](../../evidence/doudou-tank/journey/run-390.json)和 [844×390](../../evidence/doudou-tank/journey/run-844.json)用触摸模拟。各自连续通过三关，每组 16 次取景，页面、资源和控制台错误均为 0。并行回归曾在花篱旁撞停，修正测试路线的换道目标后用两个窗口并行复测，游戏的碰撞和转向参数未放宽。接触与重玩脚本用修正后的路线再次通过。[平台回退](../../evidence/doudou-tank/journey/platform.json)、四视口冒烟和门户检查均通过。[连续运行](../../evidence/doudou-tank/journey/soak.json)24 轮共 120.96 秒，采样时几何体维持 120 个、纹理 14 张。

**节奏与入口**　[30、60、120 Hz 动画时钟](../../evidence/doudou-tank/journey/cadence.json)下，三关的终点、进度、解锁和安全点一致。60 Hz 时熟练路线分别在 32.8、46.6、58.0 模拟秒完成。目录校验通过 25 条记录。星海相机检查覆盖 6 种入口、1,200 次聚焦复位和 8 个异常状态。Windows 下调整测试服务的 Python 启动命令和截图路径后，星海浏览器检查通过 24 个星球和 12 条日志。

**未验证**　见[真实设备与试玩清单](PLAYTEST.md)。触屏模拟和受控时间重放不能说明真机热负载、外放听感或新手能否发现花径。

## 自由驾驶、折返与滚动声（dec7103 存档）

在分支 2e4ddb3 上迭代。本轮 `npm run check` 通过，包含 17 项 Node 测试、模型接触、键位、绕行、行驶声音与四视口整关测试。

- **驾驶**　[W 按键对照](../../evidence/doudou-tank/explore/steering.json)从第一关同一起点按住约 0.9 秒。[上一版](../../evidence/doudou-tank/explore/steering-2e4ddb3.jpg)车头向上转了 90°，[这一版](../../evidence/doudou-tank/explore/steering-current.jpg)保持初始方向向前行驶 3.01 个单位，Z 方向位移 0。另测原地整圈、带油门转弯、反向行驶和中途吹泡泡，保留 60,384 步混合摇杆测试。
- **回头探索**　[键盘重放](../../evidence/doudou-tank/explore/explore.json)从起点[绕到草捆后](../../evidence/doudou-tank/explore/explore-detour-1366.jpg)，驶过存档点并刷新，倒车在 X = −71.06 遇到仍在的草捆。掉头[开回来](../../evidence/doudou-tank/explore/explore-return-844.jpg)，再吹泡泡走近路，第二次刷新确认路已开放。1366×768 及 844×390 均成功。第二个视口显示触屏控件，绕路专项使用键盘，触控通关另行执行。
- **碰撞与视野**　[16 条路线](../../evidence/doudou-tank/explore/contacts.json)包括 10 条桥区、3 条主路与 3 条全绕行路线。共 44,715 个物理步，无阈值越界。六条草地路线中，受测履带、齿块和车背与沿途路障最大穿入量为 0。桥面最大接触深度 0.006684，近侧轮毂中心未被鸭道板挡住。复核了两处出口[回弹](../../evidence/doudou-tank/explore/exit-424.jpg)与[停车](../../evidence/doudou-tank/explore/exit-460.jpg)。第三关可绕的风车门远端柱帽曾遮住车轮，降低和内移后从[横屏](../../evidence/doudou-tank/explore/pinwheel-844.jpg)和[竖屏](../../evidence/doudou-tank/explore/pinwheel-390.jpg)重新核对。这两张为沿途输入重放在场景渲染器中的独立取景。
- **声音**　用 Chrome OfflineAudioContext 渲染 7.68 秒的相同动作，试听[旧版](../../evidence/doudou-tank/explore/rolling-before.wav)与[新版](../../evidence/doudou-tank/explore/rolling-after.wav)。[对照数据](../../evidence/doudou-tank/explore/rolling-compare.json)中匀速均方根振幅从 0.00811 降至 0.00376，约降低 6.7 dB。20 毫秒窗口内的响度波动指标从 57.9% 降至 24.8%。停车、暂停后的采样窗为零。[页面实测](../../evidence/doudou-tank/explore/rolling.json)覆盖前进、暂停、恢复、倒车、原地转向和鸭哨，4 个滚动声源均已释放。
- **整关**　[1920×1080 方向键](../../evidence/doudou-tank/explore/run-1920.json)、[1366×768 WASD](../../evidence/doudou-tank/explore/run-1366.json)、[390×844 竖屏触摸](../../evidence/doudou-tank/explore/run-390.json)、[844×390 横屏触摸](../../evidence/doudou-tank/explore/run-844.json)均从新档连续完成三关。每组记录 16 个画面取样，控制台、资源和页面错误数均为 0。只用页面输入改变进度。

仍需真人验证转向灵敏度、是否愿意主动折返、滚动声在外放和耳机上的听感。移动测试为 Chrome 模拟触控。碰撞检查仅覆盖指定路线与模型部件。本轮没有对最终版重复上一版的 30、60、120 Hz 全套时钟对照或两分钟长跑。

## 转向与沿途机关（2e4ddb3 存档）

本次保留三个过河谜题和 4.4 的最高车速。在桥前增加草捆、花篱、风车门和鸭掌踏板。开阔处可以原地转身，窄桥自动沿车道回正，第三关沟底由托盘带动车体。下表是 [Chrome 30 Hz 键盘路线](../../evidence/doudou-tank/trail/cadence.json)的模拟用时。旧数据取自[初版记录](../../evidence/doudou-tank/cadence.json)，比较前后时请使用含演出的两列。

| 关卡 | 新增障碍数 | 初版含演出 | 本次到桥前 | 本次达成胜利 | 本次含演出 |
| --- | ---: | ---: | ---: | ---: | ---: |
| 等一下，桥又抬起来了 | 4 | 9.29 秒 | 24.22 秒 | 31.79 秒 | 33.46 秒 |
| 桥要走两次 | 6 | 12.65 秒 | 33.77 秒 | 44.82 秒 | 46.49 秒 |
| 缺的那一块 | 7 | 14.16 秒 | 42.82 秒 | 54.91 秒 | 58.19 秒 |

- 从各版第一关起点按住 W 约 0.9 秒。[旧版](../../evidence/doudou-tank/trail/steering-5eab34b.jpg)可看见车头仍朝右。[新版](../../evidence/doudou-tank/trail/steering-current.jpg)已原地转向 90° 并开始向上行驶。[测量记录](../../evidence/doudou-tank/trail/steering.json)中垂直履带的最大速度从 约 3.38 降到 1e−9 以下。另测 60,384 个混合轴输入物理步，垂直履带的单步位移均在 1e−9 以内。
- `npm run check` 包含 15 项 Node 测试和 [13 条几何路线](../../evidence/doudou-tank/trail/contacts.json)。合计 24,470 步，失败步数为 0。三条沿途路线覆盖全部 17 处机关，受测履带、齿块、车背与路障的最大穿入量为 0。十条桥面路线最大接触深度 0.006682，低于 0.01。两处出口[回弹](../../evidence/doudou-tank/trail/exit-424.jpg)与[停车](../../evidence/doudou-tank/trail/exit-460.jpg)均未发现鸭道板遮住近侧轮毂中心。
- [1920×1080 方向键](../../evidence/doudou-tank/trail/run-1920.json)、[1366×768 WASD](../../evidence/doudou-tank/trail/run-1366.json)、[390×844 竖屏触摸](../../evidence/doudou-tank/trail/run-390.json)、[844×390 横屏触摸](../../evidence/doudou-tank/trail/run-844.json)从新档完成三关，各采集 16 个画面。无控制台、页面或资源错误。另测误吹鸭掌门、只转动一只风车、错过桥面、前后倒车、暂停、重试、过首障和桥区存档刷新。通关路径仅通过页面输入，未写入胜利状态。
- 初次并行模拟触摸时松手过晚，车越过跷跷板的入口受力区。测试加入停车后观察及按键或摇杆修正，保留原过桥条件。120 Hz 测试还发现切到第二关时，残余转角可令最后一节履带的距离大于路径长度约 1.78e−15，导致取点越界。用 1e−16 的里程复现同一异常，修正了闭合路径的取模接缝，并纳入 8 组固定输入检查。
- 修正后按 30、60、120 Hz 分别运行 `tests/cadence.cjs`，三次均完成三关，逐关比较三只鸭的终点、路段进度、检查点和解锁结果均相同。各关胜利用时的最大差值分别为 0.22、0.25、1.02 秒。脚本控制帧时间戳并根据状态发送按键，输入到达时机有差异，这些数字不能用来推算设备的实际帧率。
- [连续操作](../../evidence/doudou-tank/trail/soak.json)在履带接缝修正前于第一关桥区完成 24 轮前进、吹哨、倒车与复位。观测 120.98 秒，几何体 120 个、纹理 14 张，首尾相同。[平台检查](../../evidence/doudou-tank/trail/platform.json)覆盖横竖屏切换、损坏存档、禁止存储、无 WebGL 回退及音频播放。仓库项目目录和星海入口脚本通过。

已看过[吹泡泡](../../evidence/doudou-tank/trail/bubble-1366.jpg)、[绕行](../../evidence/doudou-tank/trail/turn-844.jpg)、[双风车](../../evidence/doudou-tank/trail/mill-1366.jpg)、[三只鸭踩踏板](../../evidence/doudou-tank/trail/call-390.jpg)、[沟底托盘](../../evidence/doudou-tank/trail/pull-844.jpg)和[车背过河](../../evidence/doudou-tank/trail/deck-844.jpg)。这些路线覆盖指定部件和取样时刻，未穷举全部输入、装饰物和轮缘局部遮挡。时长基于已知解法，不含首次观察和思考。移动端使用 Chrome 模拟触控，仍需真机和新玩家验证转向手感、连续机关是否重复、提示出现的时机以及后两关的节奏。

## 桥边穿模专项复测（5eab34b 存档）

用户报告第一关出口的木板盖住履带。初次验收在车已完全离开木板后拍照，且仅检查角色中心投影，因而漏掉回弹过程。按同一套输入在 Chrome 中测试开发分支的 36baf1d 和修复版。基线加载该提交的六个原始模块，额外只给被测网格加名称。两次都使用当前的检测器和阈值，保留[失败记录](../../evidence/doudou-tank/contacts/before-contacts.json)及[复测记录](../../evidence/doudou-tank/contacts/after-contacts.json)。

| 相同的 10 条路线 | 修复前 | 修复后 |
| --- | --- | --- |
| 报错路线数 | 10 | 0 |
| 违反至少一项判据的物理步数 | 6,273 / 11,987 | 0 / 11,987 |
| 车辆与受测木板的最大包围盒穿入量 | 0.160156 | 0.006613 |
| 至少一个视口被挡轮毂的步数 | 518 | 0 |
| 单一视口最多同时被挡的近侧轮毂中心 | 3 | 0 |

- [挡轮复现](../../evidence/doudou-tank/contacts/before-exit-424.jpg)与[修复后](../../evidence/doudou-tank/contacts/after-exit-424.jpg)采用 S 90 步、D 424 步、松开 180 步。此处近侧木板会挡住两个轮毂中心。该路线没有测到履带与鸭道实体相交。
- [车背与木板相交](../../evidence/doudou-tank/contacts/before-exit-460.jpg)与[修复后](../../evidence/doudou-tank/contacts/after-exit-460.jpg)只把 D 改为 460 步。另一路线 reverse 在原版测到履带齿块与鸭道穿入 0.095592。不能仅凭一张截图确定原操作属于哪一种。
- 前两关重新约束侧移和转角。第一关车道加宽，鸭板行程从 1.55 调至 1.2，接岸改为铰接，驶近出口时平滑抬高视角。三个关卡都在履带边缘及凸折点求承托高度，第三关消除坡面和托盘高度偏差。
- 修复后检测器未测到车体与鸭板相交。最大剩余值发生在第二关齿块与承重板，低于 0.01。3,200 个板心或托举采样中的最大最近接触间隙为 0.000176。共 11 项 Node 测试通过，包括 4 项检测器对照测试。
- `npm run check` 已完整通过。修复后又以[方向键](../../evidence/doudou-tank/contacts/run-1920.json)、[WASD](../../evidence/doudou-tank/contacts/run-1366.json)、[竖屏模拟触摸](../../evidence/doudou-tank/contacts/run-390.json)及[横屏模拟触摸](../../evidence/doudou-tank/contacts/run-844.json)完成三关，四组均无控制台或资源错误。对照了两个出口停车位置和[竖屏压板](../../evidence/doudou-tank/contacts/garden-390.jpg)、[横屏回弹](../../evidence/doudou-tank/contacts/raised-844.jpg)。此轮未复跑初版的长跑或帧率专项。
- 判据与复测步骤见 [测试计划](TEST_PLAN.md)。车背采用含圆角的保守包围盒，测量值为盒间分离距离。检测范围限于指定车辆部件、木板、视线和路线，未遍历花草、石壁、鸭脚、五金装饰或任意输入。视线检查不会覆盖只遮住轮缘的情况。

## 初版验收存档（36baf1d）

以下为修复前已完成的功能回归，保留当时的资源计数和报告。

| 浏览器视口 | 实际输入 | 三关结果 | 关键画面主渲染调用 | 证据 |
| --- | --- | --- | --- | --- |
| 1920×1080 | 方向键 | 3/3 | 184–210 | [记录](../../evidence/doudou-tank/run-1920.json) · [车背](../../evidence/doudou-tank/deck-1920.jpg) |
| 1366×768 | WASD | 3/3 | 184–210 | [记录](../../evidence/doudou-tank/run-1366.json) · [桥心](../../evidence/doudou-tank/island-1366.jpg) |
| 390×844 | 模拟触摸拖动与点按 | 3/3 | 163–199 | [记录](../../evidence/doudou-tank/run-390.json) · [沟底](../../evidence/doudou-tank/ditch-390.jpg) |
| 844×390 | 模拟触摸拖动与点按 | 3/3 | 194–209 | [记录](../../evidence/doudou-tank/run-844.json) · [暂停](../../evidence/doudou-tank/pause-844.jpg) |

每种视口都从空白浏览器上下文开始。验证 27 条本地资源路径，正常流程未记录控制台错误、未捕获异常或失败请求。按键或指针驱动，未写入胜利状态。每次行程覆盖过冲回退、错误出口、暂停继续、重新挑战、哨声、两处刷新恢复、结尾、返封面和选择已解锁关卡。每种视口抽取十个关键画面，角色中心投影都在视口内且没有落在可见控制按钮上。人工另查看了封面、竖屏、桥心、沟底、车背和回家截图。

- 7 项 Node 测试通过。种子固定的 210 条随机序列覆盖倒退、呼叫、重置和恢复通关，检查状态有限、队列间距和通行边界。
- [三档时间戳对照](../../evidence/doudou-tank/cadence.json)在 960×540 真实 Chrome 中使用键盘打完三关。30、60、120 Hz 三组的每只鸭最终横坐标完全相同，落地速度均为零，解锁顺序和旅程结局一致。输入采样在帧边界有差别，三关到达结算的模拟用时最大差约 0.15 秒。这项测试不能用来推断设备实际能维持 120 帧。
- [长跑记录](../../evidence/doudou-tank/soak.json)覆盖第一关预热后的 24 轮驾驶、呼叫、倒退和复位，持续 121 秒，渲染帧号由 328 增至 6503。各次采样均为 114 份几何体、14 张纹理。堆内存有波动，两分钟样本不足以排除长期泄漏。
- [平台回退](../../evidence/doudou-tank/platform.json)验证了设备像素比 2 时旋转、暂停恢复、损坏存档、拒绝存储和缺失 WebGL 时的提示。开场和哨声均提交到运行中的 AudioContext，样本时长为 0.66 和 1.02 秒。实际音量、音色和情绪效果需要听测。
- 项目登记校验通过，覆盖 25 条记录、21 个本地入口。星海校验通过，覆盖 24 个星球、10 篇手记、6 种入口、1200 次聚焦复位和 8 个异常状态。
- 原版 `lab.html` 与基线入口的 Git blob 均为 `ec3b64e11a639b52b9738556d1ebe18ad47e4e6c`。旧版巡航、交互异常、扭矩和 196 像素面板交叠已复现，见[旧版实测](../../evidence/doudou-tank/baseline.json)和[开发记录](DEVELOPMENT_PLAN.md)。

## 渲染与修正

旧版 1366×768 近景的一次主渲染采样为 854 次调用，正式版同分辨率第二关桥心为 194 次，第三关车背为 201 次。两者的场景、相机和可见内容不同。数字来自 Three.js 的 renderer.info.render，不能直接换算成性能提升百分比。新场景关键采样最多约 27 万个三角形，真实低端手机仍需实测。

| 发现 | 改动及复测 |
| --- | --- |
| 第一版桥面与地皮争用深度，石台过亮 | 下沉桥口草皮、错开沟壁石块、调整光源。检查压板、桥心与车背画面 |
| 窄屏队尾可能出画，镜头拉远后角色发白 | 按真实宽高比计算镜距，让雾起点跟随镜头。两种触摸视口重跑 |
| 队列倒退变挤，沟底横移车尾穿岸 | 更新后再次限制间距，收窄入沟偏航角，平地不采坡道高度。加入随机及定点测试 |
| 终点容差使最后一只鸭相差约 0.0024 单位，并可能残留步速 | 落脚时对齐节点和清零速度，三种时间戳重新通关后严格相等 |
| 首次长跑断言读取了被 R 重置的关卡时间 | 改用实际经过时间，加入提前遍历场景的预热，再跑完整 24 轮 |
| 帧率脚本曾在模块加载前发送 Enter | 等待封面按钮与 WebGL 帧就绪，再发实际按键 |

## 已知问题与未验证项

1. 原实验室作为原样归档，保留旧版故障和 CDN 依赖。正式游戏使用本地资源、独立求解和精简交互。
2. 浏览器模拟触屏不能替代 iOS Safari、Android 真机、低端 GPU、长时间热负载或系统静音模式测试。尚未做这些验证。
3. 横移、车身姿态和托举使用关卡专用近似，石壁会辅助对正，车背承载期间自动驻车。镜头优先保留全队，竖屏两岸分离时角色看起来会更小。
4. 本地存储不可用时进度只在本页保留。没有设备间同步。
5. 还没有真人无提示试玩数据。谜题能否自然看懂、难度是否合适、鸭子是否让人想等、最后一幕是否感人，都保留为待验证假设。
