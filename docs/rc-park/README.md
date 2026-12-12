# 周末玩车 · 松溪拉力

[进入 SS01 风旗上山](https://yixuanqi.github.io/PhotoGallery/rc-park/)　·　[返回公园](https://yixuanqi.github.io/PhotoGallery/rc-park/?mode=park)　·　[训练模式](https://yixuanqi.github.io/PhotoGallery/rc-park/?mode=training)

驾驶松溪 01 依次通过十道旗门。第一组连续弯先向左，再向右切回土路。黄沙弯入口提前减速，沿山脊驶向方格旗。

| 操作 | 键鼠 |
| --- | --- |
| 发车 | 按下再松开空格 |
| 油门、半油门 | W、Shift + W |
| 转向 | A / D |
| 制动、减速或倒车 | 空格、S |
| 环视、调距 | 按住鼠标左键拖动、滚轮 |
| 重新发车 | R |
| 暂停、声音选项 | H |
| 退出赛段 | 关闭菜单后按 Esc，或在菜单中选择退出赛段 |

在公园按 M 选地图，按 G 打开 3D 车库。自由探索、训练和慢爬挑战仍可使用。拉力赛使用独立车辆配置，不会消耗车库轮胎或改写训练成绩。

## 2026-12-12 · R8.0 M1.3 相机定稿

沿用试玩确认的连续转向参数。追尾保持 50° 视场，减弱快速反打时的镜头摆动。持续绕圈时，镜头会逐渐停转并跟车平移，可能看到车侧或车头。车辆回直后恢复追尾。感到不适时请按 H 暂停并停止体验。

本次固定的是游戏内镜头表现。已做输入、相机、整车及四轮轨迹回归，尚未完成群体舒适性试验。独立相机模块不在本次发布范围内。

- 定稿依据为 RC_Park_R803_Turns.zip，SHA-256 为 `d3194030f9cc7e8bd06ef9d721bfdc2e0df7b1acd02792f2d05b8a2b075e69ae`。
- [水平追尾控制](./src/rally/chase-motion.js) SHA-256 为 `6595773c84ceb89c1d2e54fd435c2101684436a9616e9f3164c5691d714e9ec6`。
- 网页版在入口和退出赛段时指定模式。使用支持 WebGL 2 和 WebAssembly 的桌面浏览器，通过 HTTPS 或本地 HTTP 打开。

[运行时与车辆依赖](./vendor/THIRD_PARTY.md) · [车模来源](./assets/vehicles/QUATERNIUS_SOURCE.md) · [场景来源](./assets/park/SOURCES.md) · [音效说明](./assets/audio/SOURCES.md)
