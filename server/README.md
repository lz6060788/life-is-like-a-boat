# 浮舟的微信原生分享

微信内打开游戏时，网页在后台加载微信 JS-SDK 并为当前地址申请签名。微信校验通过后，网页提前设置「分享到朋友圈」和「发送给朋友」两种内容。转发目标为 [游戏首页](https://static.theirises.cn/life-is-like-a-boat/)，不向下一位玩家传递查询参数、航行进度或渔获。

## 生产环境

```text
微信浏览器  →  POST /life-is-like-a-boat/api/wechat/sign （游戏站点 HTTPS）
Traefik    →  POST http://blog:3000/api/wechat/sign    （traefik-net）
博客服务    →  微信接口获取并缓存票据
```

浏览器仅提交 `{"url":"页面原始地址，去掉 # 及其后面的内容"}`。网关保留 `Origin`、请求体和查询参数的原始编码，改写签名接口路径，使用上游 `Host: blog:3000`。网关去掉 Cookie 和 Authorization，覆盖写入服务密钥头 `X-Wechat-Sign-Token`。博客校验该密钥和签名页面，只返回 `appId`、`timestamp`、`nonceStr` 和 `signature`。无需开启 CORS，也无需运行浮舟自带的 Node 签名进程。

1. 在具备网页分享权限的服务号后台，将 `static.theirises.cn` 设为 JS 接口安全域名并完成验证。确认博客服务访问微信的出口 IP 已加入公众号白名单。参考[微信 JS-SDK 文档](https://developers.weixin.qq.com/doc/service/guide/h5/jssdk.html)。
2. 确认静态站的 HTTPS 请求能到达 Traefik 的 `websecure` 入口，已有证书覆盖该域名。Traefik 与博客容器都需加入 `traefik-net`，并能通过服务名 `blog` 访问 3000 端口。博客公网入口应排除签名路径。若前面有 CDN，将游戏签名路径的 POST 原样回源，关闭缓存和首页回退。
3. 在服务器生成一次随机密钥，例如 `openssl rand -hex 32`，用密钥管理工具把同一个值作为运行时环境变量 `WECHAT_SIGN_INTERNAL_TOKEN` 注入 Traefik 和博客，至少 32 个字符。公众号凭据只配置在博客。不要向静态构建环境传入密钥，不要写入仓库、访问日志或公开网关管理面板。
4. 将 [wechat-sign.yml](traefik/wechat-sign.yml) 挂载到 Traefik 的[动态配置目录](https://doc.traefik.io/traefik/reference/routing-configuration/other-providers/file/)，保留其他路由。若尚未启用文件提供程序，挂载该目录并在 Traefik 启动配置中加入 `--providers.file.directory=/etc/traefik/dynamic`（路径与挂载位置一致）。环境变量变化时需重建对应容器。密钥为空或过短时网关不注册签名路由。请求头处理见 [Headers 中间件](https://doc.traefik.io/traefik/reference/routing-configuration/http/middlewares/headers/)。
5. 在项目根目录运行 `npm ci` 和 `npm run build`，只将 **`dist/` 里的内容** 部署到游戏目录，刷新首页缓存。构建只需 `.env.production` 中的 `VITE_PUBLIC_URL`，旧的 `VITE_WECHAT_SIGN_URL` 已移除。更换游戏域名或目录时，同时更新网关规则、博客允许签名的页面和微信后台设置。

## 验收

本机如有 Traefik，可运行 `node --test scripts/test-wechat-gateway.mjs`。可通过 `TRAEFIK_BIN` 指定可执行文件。测试仅使用回环地址、临时密钥和模拟博客，验证路由、请求头覆盖、原文转发及缺失密钥时的隔离。

部署后从游戏站点请求签名，客户端无需填写服务密钥。

```sh
curl --fail-with-body 'https://static.theirises.cn/life-is-like-a-boat/api/wechat/sign' \
  -H 'Origin: https://static.theirises.cn' \
  -H 'Content-Type: application/json' \
  --data '{"url":"https://static.theirises.cn/life-is-like-a-boat/?from=timeline&isappinstalled=0"}'
```

应返回四个签名字段和 `Cache-Control: no-store`。返回 HTML 或 404 时检查网关是否读取密钥、路由优先级与 CDN 回源。遇到 401 或 403 时核对两端的服务密钥、原始 Origin 和游戏地址。遇到 502 时先检查容器网络和博客日志，再检查公众号配置与微信出口网络。

最后用微信分别打开首页和带参数的链接，点右上角的「分享到朋友圈」与「发送给朋友」查看预览，检查下列内容后取消即可。

- 朋友圈显示「浮舟｜借你一条船，去海上吹吹风」和白帆缩略图，链接指向游戏首页。微信朋友圈接口没有独立摘要字段。
- 发送给朋友的卡片还应包含「从月牙环礁出发，停船钓鱼，追着晚霞去看灯塔。天黑以后，回头看看船尾的蓝光。」
- 若微信校验失败，检查安全域名、服务器时间和签名原文。网页传入当前完整 URL，保留参数顺序和编码，去掉 `#` 及其后面的部分。不要让代理重新拼接 URL。若配置了内容安全策略，需要允许脚本源 `https://res.wx.qq.com` 和同源连接 `connect-src 'self'`。

调整文案时修改 `index.html` 的 `og:title`、`og:description`，并同步备用宣传材料。替换缩略图时更新 `public/wechat/thumb.jpg`。

## 可选的独立部署

没有博客服务的环境可单独运行仓库的签名进程。准备 Node.js 22.17 或更新的 22.x / 24.x，保留 `server/`、`package.json` 和 `.env.production`，在服务端注入 `WECHAT_APP_ID` 和 `WECHAT_APP_SECRET`，运行 `npm run wechat:serve`。默认监听 `127.0.0.1:8787`，可用 `WECHAT_PORT` 修改端口。该模式使用完整的游戏路径，勿同时启用上面的博客转发规则。以下为同机 Nginx 配置。

```nginx
location = /life-is-like-a-boat/api/wechat/sign {
    client_max_body_size 8k;
    proxy_pass http://127.0.0.1:8787;
    proxy_cache off;
    proxy_read_timeout 15s;
}
```
