# 车辆与运行时依赖

| 本地文件 | 来源与版本 | 许可与用途 |
| --- | --- | --- |
| `playcanvas.min.js` | PlayCanvas Engine 2.19.7，构建头修订 `c25d1b7`。取自[含原始发布构建的固定镜像](https://github.com/shining1311/Gaussian-Splatter-Effects-Renderer/blob/23b0c790c77a2ce828aaa73967ca28fcbd65b960/web/playcanvas.min.js)，对应[官方源码](https://github.com/playcanvas/engine/tree/v2.19.7)。 | MIT，见 `LICENSE.PlayCanvas` |
| `ammo.wasm.js`、`ammo.wasm.wasm` | [PlayCanvas Engine 2.19.7 自带的 Ammo WASM](https://github.com/playcanvas/engine/tree/v2.19.7/examples/assets/wasm/ammo)，固定到官方提交 `c25d1b79603c87f120d2b242ecd64bef4a1ea61e`。 | zlib，见 `LICENSE.Ammo`。Bullet WASM 运行时。 |
| `kenney-vehicle-truck.glb`、`kenney-vehicle-truck-rc.glb` | Kenney 的 [Toy Car Kit 1.2](https://kenney.nl/assets/toy-car-kit) 原版 Pickup，来自[固定镜像](https://github.com/Papyszoo/CC0-Public-Domain-Models/blob/6eff5b79357bff6bf9b578f7a50b29d8cb42ed74/packs/kenney-toy-car-kit/models/vehicle_truck/vehicle_truck.glb)。 | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)。本地衍生版修改车身调色，保留橙色车头、浅色车顶、青绿色尾部与独立轮胎节点。 |

## 文件校验

| 文件 | SHA-256 |
| --- | --- |
| `playcanvas.min.js` | `5f5112fa42d4ae7baec8f921b39537ca1696e145011c20500a96ff7b478834b4` |
| `ammo.wasm.js` | `9b765569bce6993e781cd95d548c3711b119f355b512b25722e86a27d6ea8857` |
| `ammo.wasm.wasm` | `a73b547ed4289aa174bf3424b14b3cb8addc7fe708cd2636d306b72880d6ad13` |
| `kenney-vehicle-truck.glb` | `57c3255c7c52f17bf8d3c1c5b073a98c8fdac8fc72e5ca63c22f175b626e4dbf` |
| `kenney-vehicle-truck-rc.glb` | `6fae22b493f635ffb542462aa8f4aaab9e3a3015b2d8b9ad72cb0ba22e63b58e` |

车辆物理移植自 [PlayCanvas Engine 1.34.0 Vehicle Physics 示例](https://github.com/playcanvas/engine/blob/v1.34.0/examples/physics/vehicle.html) 的 [vehicle.js](https://github.com/playcanvas/engine/blob/v1.34.0/examples/assets/scripts/physics/vehicle.js)。沿用 Bullet 射线轮、后轮施加驱动力、前轮舵角、复合底盘与逐帧同步车轮变换。练习车修改了尺寸、控制、制动和画面资产，数值用于本轮键盘练习。
