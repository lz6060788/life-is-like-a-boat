import { createServer } from 'node:http'
import { pathToFileURL } from 'node:url'
import { createWechatSigner } from './wechat-ticket.mjs'
import { shareUrls } from './share-urls.mjs'

const maxBytes = 8192

// This service receives game URLs, never the player's catches or other game state.
export function wechatServer({ publicUrl, signUrl, sign }) {
  const {site, endpoint} = shareUrls(publicUrl, signUrl)
  const pages = [site.href, new URL('index.html', site).href]
  let retryAt = 0
  function allowed(url) {
    // Exact comparison avoids path normalization. Keep query order, escaping
    // and any WeChat-added parameters byte-for-byte in the signing string.
    return typeof url === 'string' && !/[\s#\\\x00-\x1f\x7f]/.test(url) &&
      pages.includes(url.split('?', 1)[0])
  }

  return createServer({requestTimeout:15000, headersTimeout:10000}, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    function reply(status, payload) {
      res.writeHead(status)
      res.end(JSON.stringify(payload))
    }
    if (req.url !== endpoint.pathname) return reply(404, {error:'not_found'})
    if (req.headers.origin && req.headers.origin !== site.origin) {
      return reply(403, {error:'origin_rejected'})
    }
    if (endpoint.origin !== site.origin) {
      res.setHeader('Access-Control-Allow-Origin', site.origin)
      res.setHeader('Access-Control-Allow-Methods', 'POST')
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type')
      if (req.method === 'OPTIONS') return reply(204)
    }
    if (req.method !== 'POST') return reply(405, {error:'post_required'})
    if (req.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json') {
      return reply(415, {error:'json_required'})
    }
    if (Number(req.headers['content-length']) > maxBytes) return reply(413, {error:'too_large'})
    let url
    try {
      let size = 0
      const chunks = []
      for await (const chunk of req) {
        size += chunk.length
        if (size > maxBytes) return reply(413, {error:'too_large'})
        chunks.push(chunk)
      }
      url = JSON.parse(Buffer.concat(chunks).toString('utf8'))?.url
    } catch {
      return reply(400, {error:'invalid_body'})
    }
    if (!allowed(url)) return reply(403, {error:'page_rejected'})
    if (Date.now() < retryAt) return reply(503, {error:'signature_unavailable'})
    try {
      return reply(200, await sign(url))
    } catch (error) {
      // A WeChat numeric error code is useful to the operator. Never log the
      // request body, the user's query, the secret, or the upstream URL.
      if (Date.now() >= retryAt) {
        retryAt = Date.now() + 5000
        const code = /^WeChat (access_token|ticket) error (-?\d+)$/.exec(error?.message)
        console.error('WeChat signature unavailable', code?.[2] ?? '')
      }
      reply(502, {error:'signature_unavailable'})
    }
  })
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { VITE_PUBLIC_URL:publicUrl, VITE_WECHAT_SIGN_URL:signUrl,
    WECHAT_APP_ID:appId, WECHAT_APP_SECRET:appSecret, WECHAT_PORT:port = '8787' } = process.env
  if (!publicUrl || !appId || !appSecret) {
    throw new Error('Set VITE_PUBLIC_URL, WECHAT_APP_ID and WECHAT_APP_SECRET on the server')
  }
  const server = wechatServer({ publicUrl, signUrl, sign:createWechatSigner({appId, appSecret}) })
  server.listen(Number(port), '127.0.0.1', () => {
    console.log('WeChat signature service listening on 127.0.0.1:' + server.address().port)
  })
}
