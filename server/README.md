# 浮舟的微信原生分享

微信内打开游戏时，网页在后台加载微信 JS-SDK 并为当前地址申请签名。微信校验通过后，网页提前设置「分享到朋友圈」和「发送给朋友」两种内容。转发目标为 [游戏首页](https://static.theirises.cn/life-is-like-a-boat/)，不向下一位玩家传递查询参数、航行进度或渔获。

## 上线

1. 在具备网页分享接口权限的微信服务号后台，将 `static.theirises.cn` 设为 JS 接口安全域名，按提示完成域名验证。确认签名服务访问微信时的公网出口 IP 在公众号的 IP 白名单内。可参考[微信 JS-SDK 文档](https://developers.weixin.qq.com/doc/service/guide/h5/jssdk.html)。
2. 源码部署时在项目根目录运行 `npm ci` 和 `npm run build`。如已有预构建包，可跳过构建。将 **仅 `dist/` 里的内容** 放在 `https://static.theirises.cn/life-is-like-a-boat/`，更新缓存的首页。确保 `wechat/thumb.jpg` 可以直接访问。
3. 在独立于静态目录的服务端目录放置 `server/`、`package.json` 和 `.env.production`。服务只依赖 Node.js 内置模块，支持 Node.js 22.17 或更新的 22.x / 24.x。由主机的密钥管理或进程管理器注入 `WECHAT_APP_ID` 和 `WECHAT_APP_SECRET`。也可在服务端的项目根目录放置只对服务账户可读的 `.env.wechat.local`，每行一个变量。该文件已被 Git 忽略。密钥不能放进任何 `VITE_` 变量或静态目录。
4. 从服务端项目根目录运行 `npm run wechat:serve`，用进程管理器保持服务运行。默认监听 `127.0.0.1:8787`，可通过 `WECHAT_PORT` 改端口。一个进程按微信返回的有效期缓存 token 与 ticket，重启后首次请求重新获取。多实例部署请共用同一个签名服务。
5. 让静态站的 HTTPS 入口把下列路径原样转给签名服务，允许 POST，关闭这条路由的 CDN 缓存和静态站首页回退。可在入口加请求限流。Nginx 与签名服务在同一台主机时，将下面的 location 加入已有的 `server` 块。不要在 `proxy_pass` 地址末尾加斜杠。

```nginx
location = /life-is-like-a-boat/api/wechat/sign {
    client_max_body_size 8k;
    proxy_pass http://127.0.0.1:8787;
    proxy_cache off;
    proxy_read_timeout 15s;
}
```

若静态域名只支持对象存储，可以将签名服务单独放在可运行 Node 的主机上。给它配置独立 HTTPS 入口，在构建端和服务端同时设置相同的 `VITE_WECHAT_SIGN_URL` 完整地址，并相应修改上面的 location 路径。重新构建静态页并重启签名服务。接口仅对 `VITE_PUBLIC_URL` 指定的游戏来源开放跨域，不需要 Cookie。更换游戏域名或目录时，两端也要同步更新 `VITE_PUBLIC_URL`，并重新核对 JS 接口安全域名。

## 验收

先从公网检查正式地址。以下命令只请求签名，不会发送消息。

```sh
curl --fail-with-body 'https://static.theirises.cn/life-is-like-a-boat/api/wechat/sign' \
  -H 'Content-Type: application/json' \
  --data '{"url":"https://static.theirises.cn/life-is-like-a-boat/?from=timeline&isappinstalled=0"}'
```

应收到仅含 `appId`、`timestamp`、`nonceStr` 和 `signature` 的 JSON。返回 HTML 或 404 通常表示请求落到了静态站。403 表示请求的站点或页面不匹配。502 表示向微信获取票据失败，查看服务端记录的错误码，核对公众号凭据、出口 IP 和网络。失败后 5 秒内再次请求会返回 503。

最后用微信分别打开首页和带参数的链接，点右上角的「分享到朋友圈」与「发送给朋友」查看预览，检查下列内容后取消即可。

- 朋友圈显示「浮舟｜借你一条船，去海上吹吹风」和白帆缩略图，链接指向游戏首页。微信朋友圈接口没有独立摘要字段。
- 发送给朋友的卡片还应包含「从月牙环礁出发，停船钓鱼，追着晚霞去看灯塔。天黑以后，回头看看船尾的蓝光。」
- 若微信校验失败，检查安全域名、服务器时间和签名原文。网页传入当前完整 URL，保留参数顺序和编码，去掉 `#` 及其后面的部分。不要让代理重新拼接 URL。若配置了内容安全策略，需要允许脚本源 `https://res.wx.qq.com` 和签名服务的连接地址。

调整文案时修改 `index.html` 的 `og:title`、`og:description`，并同步备用宣传材料。替换缩略图时更新 `public/wechat/thumb.jpg`。
