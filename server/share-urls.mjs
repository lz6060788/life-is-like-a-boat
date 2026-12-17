// Shared by the static build and the signature service. Only public addresses
// are passed to Vite. The two endpoints can use different HTTPS origins.
export function shareUrls(publicUrl, signUrl) {
  function check(url, key) {
    if (url.protocol !== 'https:' || url.username || url.password || /[?#]/.test(url.href)) {
      throw new Error(key + ' 应是 HTTPS 地址，不能包含凭据、查询参数或片段')
    }
    return url
  }
  const site = check(new URL(publicUrl), 'VITE_PUBLIC_URL')
  if (!site.pathname.endsWith('/')) site.pathname += '/'
  const endpoint = check(new URL(signUrl || 'api/wechat/sign', site), 'VITE_WECHAT_SIGN_URL')
  return { site, endpoint }
}
