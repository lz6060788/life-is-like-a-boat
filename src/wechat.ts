// This entry runs before the game. No SDK or signing request is needed in
// ordinary browsers, local previews, or the single-file edition.
import { wechatReason, wechatReport } from './wechat-diagnostics.ts'

type Signature = { appId:string; timestamp:number; nonceStr:string; signature:string }
type Failure = (result?:{errMsg?:string; err_msg?:string})=>void
type Share = { title:string; link:string; imgUrl:string; success:()=>void; fail:Failure }
type Wechat = {
  config(data:Signature & {debug:boolean; jsApiList:string[]}):void
  ready(run:()=>void):void
  error(run:Failure):void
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

async function sign(page:Page, endpoint:string, url:string, report:ReturnType<typeof wechatReport>):Promise<Signature> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 13000)
  let failure = '网络或跨域请求失败'
  try {
    const res = await page.fetch(endpoint, {
      method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({url}),
      mode:'cors', credentials:'omit', cache:'no-store', redirect:'error', signal:controller.signal,
    })
    failure = res.ok ? '返回字段无效' : 'HTTP '+res.status+'，请求失败'
    if (!res.ok) throw new Error('No signature')
    const {appId,timestamp,nonceStr,signature} = await res.json()
    if (!appId || !Number.isInteger(timestamp) || !nonceStr || !/^[a-f0-9]{40}$/i.test(signature)) {
      throw new Error('Invalid signature data')
    }
    report?.('网页签名','已收到签名')
    return {appId,timestamp,nonceStr,signature}
  } catch (error) {
    report?.('网页签名',controller.signal.aborted ? '请求超时' : failure)
    throw error
  } finally {
    clearTimeout(timer)
  }
}

export async function prepareWechat(page:Page) {
  const report = wechatReport(page)
  if (!/MicroMessenger/i.test(page.navigator.userAgent)) {
    return report?.('页面','请在手机微信内打开本页，普通浏览器不调用微信接口。')
  }
  const doc = page.document
  const meta = (selector:string) => doc.querySelector<HTMLMetaElement>('meta[' + selector + ']')?.content
  const title = meta('property="og:title"') || doc.title
  if (!report) doc.title = title
  const endpoint = meta('name="wechat-sign-url"')
  const link = meta('property="og:url"')
  const imgUrl = meta('property="og:image"')
  if (!endpoint || !link || !imgUrl) return report?.('页面','缺少分享配置')

  // WeChat signs the exact launch URL without its fragment. Share a clean
  // canonical game URL instead of forwarding analytics or session parameters.
  const url = page.location.href.split('#')[0]
  const path = url.split('?')[0]
  if (path !== link && path !== link + 'index.html') return report?.('页面','当前地址与游戏入口不符')
  const desc = meta('property="og:description"') || ''
  report?.('页面','微信内打开，游戏入口匹配')
  report?.('JS-SDK','加载中')
  report?.('网页签名','请求中')
  try {
    const [wx, signature] = await Promise.all([
      loadSdk(page).then(sdk=>{report?.('JS-SDK','已加载');return sdk},error=>{
        report?.('JS-SDK','加载失败')
        throw error
      }),
      sign(page,endpoint,url,report),
    ])
    report?.('微信校验','等待 wx.ready')
    let rejected = false
    wx.config({...signature,debug:false,jsApiList:['updateTimelineShareData','updateAppMessageShareData']})
    wx.error(result => {
      rejected = true
      const reason = wechatReason(result)
      report?.('微信校验','失败 · '+reason)
      console.warn('微信分享校验失败',reason)
    })
    wx.ready(() => {
      // Some SDK versions drain ready callbacks even when pre-verification failed.
      if (rejected) return
      report?.('微信校验','已收到 wx.ready')
      const share = (channel:'朋友圈'|'好友'):Share => {
        report?.(channel,'等待设置结果')
        return {title,link,imgUrl,
          success:()=>report?.(channel,'微信已接受分享配置'),
          fail:result=>{
            const reason = wechatReason(result)
            report?.(channel,'失败 · '+reason)
            console.warn('微信'+channel+'分享配置失败',reason)
          },
        }
      }
      wx.updateTimelineShareData(share('朋友圈'))
      wx.updateAppMessageShareData({...share('好友'),desc})
    })
  } catch {
    report?.('页面','初始化未完成，请检查下方状态')
    console.warn('微信分享初始化未完成，请检查 JS-SDK 和签名服务。')
  }
}
