import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { wechatServer } from '../server/wechat-server.mjs'

const publicUrl = 'https://static.theirises.cn/life-is-like-a-boat/'
const origin = new URL(publicUrl).origin
const response = { appId:'wx-test', nonceStr:'abc', timestamp:1700000000, signature:'a'.repeat(40) }

async function fixture(t, signUrl) {
  const pages = []
  const server = wechatServer({
    publicUrl, signUrl, sign:async url => { pages.push(url); return response },
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(()=>new Promise(resolve=>server.close(resolve)))
  const base = 'http://127.0.0.1:' + server.address().port
  function post(url, opts = {}) {
    return fetch(base + (opts.path ?? '/life-is-like-a-boat/api/wechat/sign'), {
      method:'POST', headers:{origin, 'Content-Type':'application/json;charset=UTF-8', ...opts.headers},
      body:opts.raw ?? JSON.stringify({url}),
    })
  }
  return {pages, base, post}
}

test('only signs exact game pages and preserves the full original WeChat query', async t=>{
  const {pages, post} = await fixture(t)
  const valid = [publicUrl, publicUrl+'index.html?from=timeline&x=%2F&x=+&isappinstalled=0']
  for (const url of valid) {
    const r = await post(url)
    assert.equal(r.status,200)
    assert.equal(r.headers.get('cache-control'),'no-store')
    assert.deepEqual(await r.json(),response)
  }
  for (const url of [null,'https://example.org/',publicUrl+'../',publicUrl+'#bad',publicUrl+'wechat/index.html',
    publicUrl.replace('.cn/','.cn.example/'),publicUrl.replace('https:','http:')]) {
    assert.equal((await post(url)).status,403)
  }
  assert.equal((await post(publicUrl,{headers:{origin:'https://example.org'}})).status,403)
  assert.equal((await post(publicUrl,{path:'/'})).status,404)
  assert.equal((await post(publicUrl,{raw:'{'})).status,400)
  assert.equal((await post(publicUrl,{headers:{'Content-Type':'text/plain'}})).status,415)
  assert.equal((await post(publicUrl+'?'+ 'a'.repeat(9000))).status,413)
  assert.deepEqual(pages,valid)
})

test('a separate signing host permits preflight only for the game site', async t=>{
  const {pages, post, base} = await fixture(t,'https://blog.theirises.cn/api/wechat/sign')
  const path = '/api/wechat/sign'
  const endpoint = base+path
  const options = await fetch(endpoint,{method:'OPTIONS',headers:{
    origin,'Access-Control-Request-Method':'POST','Access-Control-Request-Headers':'content-type',
  }})
  assert.equal(options.status,204)
  assert.equal(options.headers.get('access-control-allow-origin'),origin)
  assert.equal(options.headers.get('access-control-allow-methods'),'POST')
  assert.equal(options.headers.get('access-control-allow-headers').toLowerCase(),'content-type')
  assert.equal(options.headers.get('access-control-allow-credentials'),null)
  assert.deepEqual(pages,[])
  const result = await post(publicUrl,{path})
  assert.deepEqual(await result.json(),response)
  assert.equal(result.headers.get('access-control-allow-origin'),origin)
  assert.equal(result.headers.get('access-control-allow-credentials'),null)
  assert.equal((await post(publicUrl,{path,headers:{origin:'https://example.org'}})).status,403)
  assert.equal((await fetch(endpoint,{method:'OPTIONS',headers:{origin:'https://example.org'}})).status,403)
  assert.equal((await fetch(endpoint)).status,405)
  assert.deepEqual(pages,[publicUrl])
})
