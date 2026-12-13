# 陆羽 · 茶境 v4.6

[进入茶室](https://yixuanqi.github.io/PhotoGallery/luyu-tea-lab/) · [智能泡茶机数字样机](https://yixuanqi.github.io/PhotoGallery/luyu/)

在三维茶桌上试泡明前龙井、祁门红茶和茉莉银针。按「笺」查看模拟的萃取与风味，保留叶底可以继续冲泡。风味画像用于比较模拟条件，不能作为实物检测结果。

## 操作

建议使用支持 WebGL 的桌面浏览器。左键拖动茶具，右键环视，滚轮或 Q、E 控制倾倒，W、S 调节提举高度。轻点茶罐可换茶。按右上角的问号查看说明。

## 本地预览与测试

在仓库根目录运行 `python3 -m http.server 8080 --directory docs`，再打开 [本地茶桌](http://127.0.0.1:8080/luyu-tea-lab/)。

已安装仓库测试依赖 playwright-core 和 Chrome 后，运行下列命令检查桌面和触屏入口。

```sh
CHROME_BIN="$(command -v google-chrome || command -v chromium)" node scripts/smoke-luyu-tea-lab.mjs
```

## 发布

原始页面来自 `luyu-tea-lab-v4.6.html`。发布版将 Three.js 的模块导入改为相对路径，避免首次加载依赖外部 CDN。保留 `vendor/` 目录和[上游 r160 模块](https://github.com/mrdoob/three.js/blob/r160/build/three.module.min.js)的 [MIT 许可](vendor/three-LICENSE.txt)。页面无需编译或后台服务。
