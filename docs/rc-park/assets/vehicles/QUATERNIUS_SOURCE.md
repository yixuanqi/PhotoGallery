# 候选 B · Quaternius Pickup Truck

作者为 Quaternius，原始发布名为 **Pickup Truck**。作品页面明确标记 Public Domain (CC0)。GLB 使用公开项目中按同一作者、同一作品页和 CC0 署名的副本。源文件的嵌入式 `Zombie_Atlas.png`、3 个材质和 6,432 个三角面与独立来源记录吻合。源文件和适配版均可随项目分发，署名在此保留。[原始发布](https://poly.pizza/m/qn4grQgHm8) · [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) · [固定版本资源](https://github.com/krishnasaigaruda/stormfallIO-Season2/blob/5f06777d0a4dea8e250a162c0e2e97d56f844d9b/assets/models/s2/car_pickup.glb) · [同版本署名](https://github.com/krishnasaigaruda/stormfallIO-Season2/blob/5f06777d0a4dea8e250a162c0e2e97d56f844d9b/README.md) · [独立来源记录](https://github.com/bultodepapas/OpenRCsimulator/blob/main/docs/research/scenery-investigations/01-prop-asset-sources.md)

| 文件 | 校验值 |
| --- | --- |
| `source-quaternius-pickup.glb` | SHA-256 `9d6b2e33af0d37bf42b2e7af850949f4efd0ddbb9a88077812d152d8b4c1c3eb` |
| 原始 Git blob | `17344bbffaadfbb401b3d763125ae236bc169735` |
| `vehicle.glb` | SHA-256 `498ff3c35285f90dc5ea8b3b101e3d60c59b010d7c2aa18198454b94193acf39` |

## 适配改动

- 保留原始驾驶室、挡风玻璃、低开放后斗、轮毂与立体胎块几何，以及 6,432 个三角面。替换蓝色漆面为橙色车头、浅象牙色车顶和青绿后斗，保持玻璃、深色后斗内侧、轮胎与轮毂的源纹理。调整材质粗糙度、金属度和尾灯颜色。
- 把原始后轴网格拆为左右两个轮子，四轮各自重置轴心，导出 `Body`、`WheelFL`、`WheelFR`、`WheelRL` 和 `WheelRR`。文件单位为米，+Y 向上、+Z 向前。轮节点原点在轮心，滚动轴为 X。
- 以原车轮半径 58 mm、轮距 270 mm 和轴距 290 mm 对齐外观，胎宽约 39 mm，车壳长约 483 mm。为原始胎块增大的转向包络收窄车壳下部前侧轮拱，保持驾驶室、引擎盖上缘和后斗轮廓。车辆动力学参数由现有控制器提供。
- `geometry-check.json` 记录名义静载轮心处的车壳和轮胎三角面检查。左右前轮在 0° 和约 ±22.9° 均无交叉，后轮零转角无交叉。检验范围为静载位置的轮拱净空。单轮压缩和满行程净空 `NOT RUN`。

重建命令 `blender --background --python selection/candidate-b/adapt.py`。适配记录使用 Blender 5.1.2。

## B 车外观修订

在选型 B 的 CC0 GLB 上编辑。新增几何由本项目生成，没有引入外部模型或贴图。`selection/candidate-b/vehicle.glb` 为改装底模。上一轮外观可从 `RC_Park_Playtest_B_Ground.zip` 提取，模型 SHA-256 为 `d54c1802fdaa5cc0ae0c49c91c7586f18fe83a24a76420c344fe44b18aeac0f8`。R012 版 SHA-256 为 `a51edd7d1f4a8b49030fb6b32deb2ccfafa2bf37d3f6c7eb1b83dc92e5b669fd`。

- 车头采用分层格栅、独立灯罩、护杠和拖车耳。重新塑出轮拱，使轮眉包住轮胎肩部，增加侧裙、后视镜及后斗护边。浅顶、橙色车头和青绿开放后斗沿用参考图配色。
- `ChassisDetail` 节点新增底盘托盘、两根纵梁、横梁、前护板、轮腔内衬和传动壳体。节点只包含渲染网格。可见控制臂和减振件由运行时跟随轮悬架姿态。
- 保留每轮 956 个原始轮胎三角形的拓扑和四个轮节点的安装中心。轮面重做暖炭色胎块、五辐轮圈和紧固件。最大宽度 39 mm，名义半径 58 mm。
- 对比脚本只在浏览器检查场景切换 GLB 或机位。近景按同一物理姿态拍摄，车辆水平占比约 520 px。远景用工程内置 B 机位，固定同一车位并分别转向车头及车尾。远端方向可读性属于画面观察，玩家辨认实验 `NOT RUN`。

### R3 原厂胎肩

R3 版 `assets/vehicles/quaternius-pickup-b.glb` SHA-256 为 `39fcbe589b667e98908bad1e2fa1e2d1a8de9bf81171be1a4f0a754706493c4e`。原胎块最外圈仅宽约 18.97 mm，横滚时与 39 mm 名义圆柱的支撑点偏离。将原胎块及外侧胎肩沿轮轴拓宽，外圈宽 31 mm，重算受影响面的法线。保留轮毂、径向坐标、纹理、轮心、轮距、碰撞半径和选装胎。尺寸是游戏内的几何配合，未做实车标定。

从工程根目录用 Python、NumPy 和 Pillow 重建。

```powershell
python rc-park/tests/refine-b-art.py rc-park/selection/candidate-b/vehicle.glb rc-park/assets/vehicles/quaternius-pickup-b.glb
```
