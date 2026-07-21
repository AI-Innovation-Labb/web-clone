# 授权的静态资产镜像

这项能力用于 authorized static asset mirror：在 `faithful-migration` 模式下，为用户拥有或明确授权的、可完整下载的静态部署捕获同源资产。它不适用于 `branded-recreation`，也不授予复制、重新分发或绕过访问控制的权利。

资产镜像只是采集方法。它不会自动证明页面、交互、网络行为或运行时效果精确或等效。任何此类声明必须经过 measured browser acceptance（浏览器验收）：使用相同视口、状态、滚动位置、动效阶段、媒体时间和设备缩放，运行来源派生容差的视觉比较，并检查网络、console、交互和可访问性证据。

## 适用边界

仅在以下条件全部成立时使用：

- 用户拥有目标或提供了明确的镜像与部署授权；
- 部署是可下载的静态构建，动态业务数据和私有 API 不在镜像范围内；
- `robots.txt` 允许目标路径，且不需要认证、反爬绕过或其他访问控制规避；
- HTML、脚本、样式、图片、二进制资源和字体分别有可记录的复用权利；
- 第三方服务、分析标识、凭据和生产表单会被移除、替换或明确列为外部依赖。

若任一条件不成立，停止镜像并把原因写入 `docs/web-clone/authorization.md` 和最终验收报告。

## 为什么使用浏览器捕获

静态部署可能在滚动或交互时动态请求 `.buf`、`.sog`、`.riv`、`.wasm`、字体、图片或视频。只扫描 HTML 或 bundle 可能漏掉这些可观察请求。浏览器捕获用于建立实际请求清单，并不把响应内容转换为可自由复用的材料。

```bash
node "<skill-dir>/scripts/mirror-site.mjs" \
  --url "https://<authorized-site>/" \
  --out "<project>/docs/web-clone/mirror"
```

产物：

- `<out>/site/`：按来源路径保存的同源资产；
- `<out>/mirror-manifest.json`：robots 决策、请求证据和下载结果；
- `<out>/own-asset-urls.txt`：同源资产路径清单；
- `<out>/third-party.json`：第三方 host 和需单独处理的 webfont CSS。

## 手工收尾

1. 删除或替换分析、像素、beacon、生产表单端点和来源组织标识。
2. 为每个第三方 CDN、视频、地图、聊天或 API 记录所有者、用途、许可、离线行为和替换方案。
3. 自托管字体前必须确认覆盖目标部署的明确 **self-hosting rights**。若许可证不允许自托管，只能使用目标域名已批准的 **approved hosted kit** 或 **licensed replacement**。
4. 不得因为浏览器可下载字体、视频或其他资源就推定具有重新托管或分发许可。
5. 从 `site/` 作为 web 根目录运行本地服务，并检查根相对路径、CSP、MIME 类型、失败资源和第三方请求。

## 验证与声明

按 [acceptance.md](acceptance.md) 完成 measured browser acceptance。至少包括：

- 原站与镜像在精确视口和相同状态下的配对截图；
- 来源重复捕获建立的视觉容差和逐状态 diff；
- 导航、菜单、表单 mock、滚动和媒体交互；
- console、失败资产、意外原站请求、凭据和分析标识；
- 键盘、减少动效、响应式和可访问性检查。

在这些证据完成前，将镜像状态写为 `partial`、`approximate` 或 `not-run`。历史项目的测量结果和授权都不能作为新目标的精确性或许可先例。
