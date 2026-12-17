// This entry runs before the game. No SDK or signing request is needed in
// ordinary browsers, local previews, or the single-file edition.
type Signature = { appId:string; timestamp:number; nonceStr:string; signature:string }
type Share = { title:string; link:string; imgUrl:string; fail:()=>void }
type Wechat = {
  config(data:Signature & {debug:boolean; jsApiList:string[]}):void
  ready(run:()=>void):void
  error(run:()=>void):void
  updateTimelineShareData(data:Share):void
  updateAppMessageShareData(data:Share & {desc:string}):void
}
type Page = Window & { wx?:Wechat }

function loadSdk(page:Page) {
  if (page.wx) return Promise.resolve(page.wx)
  return new Promise<Wechat>((resolve, reject) => {
    const script = page.document.createElement('script')
    script.src = 'https://res.wx.qq.com/open/js/jweixin-1.6.0.js'
    script.async = true
    script.referrerPolicy = 'no-referrer'
    script.onload = () => page.wx ? resolve(page.wx) : reject()
    script.onerror = () => reject()
    page.document.head.append(script)
  })
}

async function sign(page:Page, endpoint:string, url:string):Promise<Signature> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 13000)
  try {
    const res = await page.fetch(endpoint, {
      method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({url}),
      mode:'same-origin', credentials:'omit', cache:'no-store', redirect:'error', signal:controller.signal,
    })
    if (!res.ok) throw new Error('No signature')
    const {appId,timestamp,nonceStr,signature} = await res.json()
    if (!appId || !Number.isInteger(timestamp) || !nonceStr || !/^[a-f0-9]{40}$/i.test(signature)) {
      throw new Error('Invalid signature data')
    }
    return {appId,timestamp,nonceStr,signature}
  } finally {
    clearTimeout(timer)
  }
}

export async function prepareWechat(page:Page) {
  if (!/MicroMessenger/i.test(page.navigator.userAgent)) return
  const doc = page.document
  const meta = (selector:string) => doc.querySelector<HTMLMetaElement>('meta[' + selector + ']')?.content
  const title = meta('property="og:title"') || doc.title
  doc.title = title
  const endpoint = meta('name="wechat-sign-url"')
  const link = meta('property="og:url"')
  const imgUrl = meta('property="og:image"')
  if (!endpoint?.startsWith('/') || endpoint.startsWith('//') || !link || !imgUrl) return

  // WeChat signs the exact launch URL without its fragment. Share a clean
  // canonical game URL instead of forwarding analytics or session parameters.
  const url = page.location.href.split('#')[0]
  const path = url.split('?')[0]
  if (path !== link && path !== link + 'index.html') return
  const desc = meta('property="og:description"') || ''
  try {
    const [wx, signature] = await Promise.all([loadSdk(page),sign(page,endpoint,url)])
    wx.config({...signature,debug:false,jsApiList:['updateTimelineShareData','updateAppMessageShareData']})
    wx.error(() => console.warn('微信分享签名校验失败，请检查安全域名、签名网址和服务器时间。'))
    wx.ready(() => {
      wx.updateTimelineShareData({title,link,imgUrl,fail:()=>console.warn('微信朋友圈分享配置失败。')})
      wx.updateAppMessageShareData({title,desc,link,imgUrl,fail:()=>console.warn('微信好友分享配置失败。')})
    })
  } catch {
    console.warn('微信分享初始化未完成，请检查 JS-SDK 和签名服务。')
  }
}

if (typeof window !== 'undefined') void prepareWechat(window)
