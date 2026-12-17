import { createHash, randomBytes } from 'node:crypto'

const api = 'https://api.weixin.qq.com/cgi-bin/'

// Create once per official account, so requests share both caches.
export function createWechatSigner({appId, appSecret, fetchImpl = globalThis.fetch, now = Date.now}) {
  if (!appId || !appSecret) throw new Error('Missing WeChat configuration')
  let token, ticket, pending

  async function request(path, options) {
    try {
      const response = await fetchImpl(api + path, {
        ...options, redirect:'error', signal:AbortSignal.timeout(3000),
      })
      if (response.ok) return await response.json()
    } catch {
      // Fetch and JSON errors may contain the credential URL or response text.
    }
    throw new Error('WeChat request failed')
  }

  function credential(data, field, started) {
    const value = data?.[field], ttl = data?.expires_in
    if (Number.isInteger(data?.errcode) && data.errcode !== 0) {
      throw new Error(`WeChat ${field} error ${data.errcode}`)
    }
    if (typeof value !== 'string' || !value || !Number.isSafeInteger(ttl) || ttl <= 0) {
      throw new Error(`Invalid WeChat ${field} response`)
    }
    // stable_token can report just the remaining lifetime of an existing token.
    return {value, until:started + (ttl - Math.min(120, ttl * .1)) * 1000}
  }

  async function refreshTicket(retry = true) {
    if (!token || token.until <= now()) {
      const started = now()
      const data = await request('stable_token', {
        method:'POST', headers:{'Content-Type':'application/json'},
        body:JSON.stringify({grant_type:'client_credential', appid:appId, secret:appSecret, force_refresh:false}),
      })
      token = credential(data, 'access_token', started)
    }
    const started = now()
    const query = new URLSearchParams({access_token:token.value, type:'jsapi'})
    const data = await request('ticket/getticket?' + query)
    if ([40001, 40014, 42001].includes(data?.errcode)) {
      token = undefined
      if (retry) return refreshTicket(false)
    }
    ticket = credential(data, 'ticket', started)
  }

  // The caller checks the site and path. Preserve the exact URL and query bytes.
  return async function sign(url) {
    if (!ticket || ticket.until <= now()) {
      pending ??= refreshTicket().finally(() => { pending = undefined })
      await pending
    }
    const timestamp = Math.floor(now() / 1000)
    const nonceStr = randomBytes(16).toString('hex')
    const text = `jsapi_ticket=${ticket.value}&noncestr=${nonceStr}&timestamp=${timestamp}&url=${url}`
    const signature = createHash('sha1').update(text).digest('hex')
    return {appId, timestamp, nonceStr, signature}
  }
}
