// Only the gateway knows the upstream address. The browser always posts
// under the game's deployment directory, including on index.html visits.
export function shareUrls(publicUrl) {
  const site = new URL(publicUrl)
  if (site.protocol !== 'https:' || site.username || site.password ||
      /[?#]/.test(site.href) || site.pathname.startsWith('//')) {
    throw new Error('VITE_PUBLIC_URL 应是 HTTPS 地址，不能包含凭据、查询参数、片段或以双斜线开头的路径')
  }
  if (!site.pathname.endsWith('/')) site.pathname += '/'
  return { site, signPath: site.pathname + 'api/wechat/sign' }
}
