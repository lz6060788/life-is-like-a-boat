import { prepareWechat } from './wechat'
import { isWechatDebug } from './wechat-diagnostics'
import './wechat-diagnostics.css'

const debug = isWechatDebug(location.href)
void prepareWechat(window)

// Keep diagnostics usable even when the WebView cannot launch WebGL.
if (!debug) void import('./main')

// Opening an old #wxdebug link on the active page only changes its fragment.
window.addEventListener('hashchange', () => {
  if (isWechatDebug(location.href) !== debug) location.reload()
})
