// Only display known SDK reasons. Replies may also contain signed URLs or identifiers.
const reasons = [
  'invalid url domain', 'invalid signature', 'invalid appid', 'permission denied',
  'no permission', 'function not exist', 'the permission value is offline verifying',
  'the permission value is offline', 'access denied', 'not support', 'auth deny', 'cancel',
]

export function wechatReason(result?:{errMsg?:string; err_msg?:string}) {
  const msg = String(result?.errMsg || result?.err_msg || '').toLowerCase()
  return reasons.find(reason=>msg.includes(reason)) || '微信未提供可识别的错误原因'
}

type Step = '页面' | 'JS-SDK' | '网页签名' | '微信校验' | '朋友圈' | '好友'

export function isWechatDebug(href:string) {
  const url = new URL(href)
  return url.searchParams.get('wxdebug') === '1' || url.hash === '#wxdebug'
}

export function wechatReport(page:Window) {
  if (!isWechatDebug(page.location.href)) return
  const doc = page.document
  doc.title = '浮舟 · 微信分享诊断'
  const panel = doc.createElement('main')
  panel.className = 'wx-report'
  panel.innerHTML = `
    <header><img src="./wechat/share-320.jpg" width="66" height="66" alt="">
      <div><small>浮舟 · Life is Like a Boat</small><h1>微信分享诊断</h1></div>
    </header>
    <dl aria-live="polite"></dl>
    <p>这里显示微信返回的配置结果。无需实际发表朋友圈。</p>
    <nav><button type="button">重新检测</button><a href="./">返回游戏</a></nav>`
  panel.querySelector('button')!.onclick = () => page.location.reload()
  doc.body.replaceChildren(panel)
  const list = panel.querySelector('dl')!
  const lines = new Map<Step,HTMLElement>()
  return (step:Step,status:string)=>{
    let value = lines.get(step)
    if (!value) {
      const label = doc.createElement('dt')
      label.textContent = step
      value = doc.createElement('dd')
      list.append(label,value)
      lines.set(step,value)
    }
    value.textContent = status
    value.className = /失败|超时|无效|不符|缺少/.test(status) ? 'error' : ''
  }
}
