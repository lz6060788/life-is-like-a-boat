# 浮舟的微信原生分享

微信内打开游戏时，网页在后台加载微信 JS-SDK 并为当前地址申请签名。微信校验通过后，网页提前设置「分享到朋友圈」和「发送给朋友」两种内容。转发目标为 [游戏首页](https://static.theirises.cn/life-is-like-a-boat/)，不向下一位玩家传递查询参数、航行进度或渔获。

## 生产配置

微信浏览器直接向[博客签名接口](https://blog.theirises.cn/api/wechat/sign)发送跨域请求。游戏站点只提供静态文件，无需改动网关或运行额外的签名进程。正式构建默认读取项目根目录的 `.env.production`。

```dotenv
VITE_PUBLIC_URL=https://static.theirises.cn/life-is-like-a-boat/
VITE_WECHAT_SIGN_URL=https://blog.theirises.cn/api/wechat/sign
```

- 页面在微信内使用 `POST` 发送 `application/json`，请求体只有 `{"url":"当前网页地址"}`，保留原始查询串并去掉片段。签名范围为游戏首页和 `index.html`。没有 Cookie、令牌或自定义鉴权头。
- 签名服务需允许来自 `https://static.theirises.cn` 的 CORS 预检和实际请求。预检允许 `POST` 与 `Content-Type`，响应中的 `Access-Control-Allow-Origin` 应与游戏来源一致。签名服务校验页面、获取并缓存微信票据，返回 `appId`、`timestamp`、`nonceStr`、`signature`。公众号凭据只配置在签名服务端。
- 若要换用其他接口，在构建环境覆盖 `VITE_WECHAT_SIGN_URL` 并重新构建。使用不含凭据、查询或片段的 HTTPS 地址。其他项目复用该接口时需在服务端加入对应的来源和签名页面，并核对公众号 JS 接口安全域名。

## 上线与验收

1. 在具备网页分享权限的服务号后台，将 `static.theirises.cn` 设为 JS 接口安全域名并完成验证。确认博客服务访问微信的出口 IP 已加入公众号白名单。参考[微信 JS-SDK 文档](https://developers.weixin.qq.com/doc/service/guide/h5/jssdk.html)。
2. 在项目根目录运行 `npm ci` 和 `npm run build`。检查 `dist/index.html` 中的 `wechat-sign-url` 是否指向配置的 HTTPS 接口，再将 **`dist/` 里的内容** 部署到游戏目录并刷新首页缓存。
3. 部署签名服务后，可以用下面的请求分别检查跨域预检和签名结果。

```sh
curl -i -X OPTIONS 'https://blog.theirises.cn/api/wechat/sign' \
  -H 'Origin: https://static.theirises.cn' \
  -H 'Access-Control-Request-Method: POST' \
  -H 'Access-Control-Request-Headers: content-type'

curl -i 'https://blog.theirises.cn/api/wechat/sign' \
  -H 'Origin: https://static.theirises.cn' \
  -H 'Content-Type: application/json' \
  --data '{"url":"https://static.theirises.cn/life-is-like-a-boat/?from=timeline&isappinstalled=0"}'
```

预检应返回 204，POST 应返回 200 和四个签名字段。若浏览器拦截跨域请求，检查两次响应的 CORS 头。遇到 403 时核对 Origin、签名页面和尾斜杠。获取票据失败时检查博客日志、公众号配置与出口网络。

最后用微信分别打开首页和带参数的链接，点右上角的「分享到朋友圈」与「发送给朋友」查看预览，检查下列内容后取消即可。

- 朋友圈显示「浮舟｜借你一条船，去海上吹吹风」和白帆缩略图，链接指向游戏首页。微信朋友圈接口没有独立摘要字段。
- 发送给朋友的卡片还应包含「从月牙环礁出发，停船钓鱼，追着晚霞去看灯塔。天黑以后，回头看看船尾的蓝光。」
- 若微信校验失败，检查安全域名、服务器时间和签名原文。网页传入当前完整 URL，保留参数顺序和编码，去掉 `#` 及其后面的部分。不要让代理重新拼接 URL。若配置了内容安全策略，需要允许脚本源 `https://res.wx.qq.com`，并在 `connect-src` 中允许 `https://blog.theirises.cn`。

调整文案时同步修改 `index.html` 的标题、`og:title`、`og:description` 及备用宣传材料。替换 `public/wechat/thumb.jpg` 后运行 `node scripts/share-assets.mjs` 导出预览图和 PNG 图标。部署时一并上传 `dist/wechat/`，检查新图片返回 200 和正确的图片类型，并刷新静态缓存。

## 微信内排查

部署后，在手机微信里打开[微信分享诊断](https://static.theirises.cn/life-is-like-a-boat/?wxdebug=1)。页面标题为「浮舟 · 微信分享诊断」，此模式不启动 3D 游戏。普通浏览器会显示微信内打开的提示，不会发起签名请求。如果仍看到游戏，检查线上首页是否更新，并确认加载了包含 `wxdebug` 的脚本。部署时先上传 `assets/`，再更新 `index.html` 并刷新首页缓存。

也可用 [#wxdebug](https://static.theirises.cn/life-is-like-a-boat/#wxdebug) 验证不带查询参数的首页。片段不会进入签名。两种模式的分享链接都指向干净的游戏首页。无需实际发表朋友圈。

| 诊断结果 | 应检查的环节 |
| --- | --- |
| 网页签名显示 HTTP 错误或网络错误 | 博客签名接口、跨域响应头、页面白名单 |
| 微信校验显示 invalid url domain | 签名所用公众号的 JS 接口安全域名是否覆盖游戏站点 |
| 微信校验显示 invalid signature | 当前地址与签名原文、票据来源、时间戳 |
| 朋友圈显示 permission denied | 在对应账号后台核对微信认证状态和 JS-SDK 分享接口权限，参考[微信官方权限表](https://developers.weixin.qq.com/doc/service/guide/h5/jssdk.html) |
| 朋友圈显示微信已接受分享配置 | 表示设置回调成功，最终预览仍需在微信菜单中确认。可对比好友分享和不同设备的预览 |

## 可选的独立签名服务

使用其他部署环境时，也可运行仓库的 Node.js 签名服务。准备 Node.js 22.17 或更新的 22.x / 24.x，保留 `server/`、`package.json` 和 `.env.production`，在服务端注入 `WECHAT_APP_ID` 和 `WECHAT_APP_SECRET`，运行 `npm run wechat:serve`。默认监听 `127.0.0.1:8787`，可用 `WECHAT_PORT` 修改端口。让 HTTPS 入口将签名路径原样转发到此进程。构建和服务端的 `VITE_PUBLIC_URL`、`VITE_WECHAT_SIGN_URL` 应保持一致，后者决定监听路径。两端都将 `VITE_WECHAT_SIGN_URL` 显式设为空字符串时，签名路径将相对于游戏目录解析为 `api/wechat/sign`。
