# 铝铝顺 · 三维门型设计

在浏览器中选择门型、表面材质、玻璃和五金，预览开合效果与样板间场景。[线上三维设计页](https://lls.shuoyue.cloud/3d/)

## 本机预览

在仓库根目录运行以下命令，然后用支持 WebGL 的浏览器打开 [本机预览](http://127.0.0.1:8080/)。

```powershell
python -m http.server 8080 --bind 127.0.0.1
```

页面通过 ES 模块和相对路径加载模型与贴图。线上部署时将仓库中的网页文件、`assets/` 和 `vendor/` 放在站点的 `/3d/` 路径下，并保留目录结构。

## 文件位置

| 功能 | 文件 |
|---|---|
| 网页入口和交互 | `index.html`、`app.js`、`style.css` |
| 门型布局、开启方式和运动 | `layout.js`、`opening-config.js`、`motion-controls.js` |
| 木纹、玻璃、五金和表面效果 | `finishes.js`、`glass.js`、`hardware.js`、`surface-rendering.js` |
| 样板间和模型 | `showroom.js`、`assets/` |
| 渲染库与许可 | `vendor/` 下的 Three.js 及其许可证，`assets/` 各子目录中的素材授权与清单 |

`web3d-visit.js` 仅在正式域名的 `/3d/` 页面启用访问统计。统计接口由官网项目提供。

## 许可证

本项目的原创代码使用 [MIT 许可证](LICENSE)。Three.js 沿用其[原许可证](vendor/THREE-LICENSE.txt)。材质、贴图和模型的作者与许可分别见 [木纹](assets/finishes-wood/LICENSE.txt)、[样板间](assets/showroom-polyhaven/manifest.json) 和 [家具](assets/kenney-furniture/LICENSE.txt) 随附说明。
