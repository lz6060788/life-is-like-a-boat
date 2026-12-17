import assert from 'node:assert/strict'
import test from 'node:test'
import { createWechatSigner } from '../server/wechat-ticket.mjs'

const page = 'https://example.org/boat/?z=1&name=%e8%88%9f&a=hello+world&z=2'
const token = {access_token:'test+token/1', expires_in:7200}
const ticket = {ticket:'test-ticket', errcode:0, expires_in:600}

function mock(...responses) {
  const calls = []
  let ms = 1700000000999
  const sign = createWechatSigner({
    appId:'test-app', appSecret:'test-secret', now:()=>ms,
    async fetchImpl(url, options) {
      calls.push({url, options})
      const result = responses.shift()
      if (result instanceof Error) throw result
      return Response.json(result)
    },
  })
  return {sign, calls, advance:seconds=>{ ms += seconds * 1000 }}
}

test('concurrent requests share ticket retrieval and sign the original URL with separate nonces', async () => {
  const {sign, calls} = mock(token, ticket)
  const [first, second] = await Promise.all([sign(page), sign(page)])
  assert.equal(calls.length, 2)
  assert.equal(calls[0].url, 'https://api.weixin.qq.com/cgi-bin/stable_token')
  assert.equal(calls[0].options.method, 'POST')
  assert.deepEqual(JSON.parse(calls[0].options.body), {
    grant_type:'client_credential', appid:'test-app', secret:'test-secret', force_refresh:false,
  })
  assert.equal(calls[1].url, 'https://api.weixin.qq.com/cgi-bin/ticket/getticket?access_token=test%2Btoken%2F1&type=jsapi')
  assert.ok(calls.every(c=>c.options.signal instanceof AbortSignal && c.options.redirect==='error'))
  assert.notEqual(first.nonceStr, second.nonceStr)
  const fields = {url:page, timestamp:1700000000, noncestr:first.nonceStr, jsapi_ticket:ticket.ticket}
  const text = Object.keys(fields).sort().map(k=>k+'='+fields[k]).join('&')
  const digest = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(text))
  assert.deepEqual(first, {appId:'test-app', nonceStr:first.nonceStr, timestamp:fields.timestamp,
    signature:Buffer.from(digest).toString('hex')})
})

test('refresh tickets and stable tokens independently before their returned lifetimes end', async () => {
  const {sign, calls, advance} = mock(token, ticket, ticket, token, ticket)
  await sign(page)
  advance(300)
  await sign(page)
  assert.equal(calls.length, 2)
  advance(295)
  await Promise.all([sign(page), sign(page)])
  assert.equal(calls.length, 3)
  advance(6595)
  await sign(page)
  assert.equal(calls.length, 5)
})

test('a rejected token is retried once, then the next attempt can recover', async () => {
  const expired = {errcode:42001, errmsg:'test-secret'}
  const {sign, calls} = mock(token, expired, token, expired, token, ticket)
  await assert.rejects(sign(page), {message:'WeChat ticket error 42001'})
  assert.equal(calls.length, 4)
  await sign(page)
  assert.equal(calls.length, 6)
})

test('upstream errors omit secrets, and failed requests are not cached', async () => {
  const {sign} = mock(new Error('test-secret'), token, {...ticket, expires_in:0}, ticket)
  await assert.rejects(sign(page), {message:'WeChat request failed'})
  await assert.rejects(sign(page), {message:'Invalid WeChat ticket response'})
  assert.ok((await sign(page)).signature)
})
