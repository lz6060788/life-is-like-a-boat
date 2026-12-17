import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { once } from 'node:events'
import { createHash } from 'node:crypto'
import { parseEnv } from 'node:util'
import { prepareWechat } from '../src/wechat.ts'
import { wechatServer } from '../server/wechat-server.mjs'
import { createWechatSigner } from '../server/wechat-ticket.mjs'
import config from '../vite.config.ts'

const source = readFileSync('index.html','utf8')
const root = 'https://static.theirises.cn/life-is-like-a-boat/'
// Exercise the checked-in production defaults independent of local overrides.
const production = parseEnv(readFileSync('.env.production','utf8'))
process.env.VITE_PUBLIC_URL = production.VITE_PUBLIC_URL
process.env.VITE_WECHAT_SIGN_URL = production.VITE_WECHAT_SIGN_URL
const endpoint = 'https://blog.theirises.cn/api/wechat/sign'
const entry = root+'index.html?from=timeline&name=%E8%88%9F&x=1+2&x=%2b'
const launch = entry+'#harbour'

function game() {
  const plugin = config({mode:'production'}).plugins.find(p=>p.name==='share-url')
  const {html,tags} = plugin.transformIndexHtml(source)
  const meta = new Map()
  for (const [,attr,content] of html.matchAll(/<meta ((?:property|name)="[^"]+") content="([^"]+)"/g)) {
    meta.set('meta['+attr+']',{content})
  }
  for (const {attrs} of tags) {
    const field = attrs.name ? 'name' : 'property'
    meta.set('meta['+field+'="'+attrs[field]+'"]',attrs)
  }
  const calls = [], sdk = {
    config(options) { calls.push(['config',options]) },
    error(run) { this.reject=run },
    ready(run) { this.activate=run },
    updateTimelineShareData(data) { calls.push(['timeline',data]) },
    updateAppMessageShareData(data) { calls.push(['chat',data]) },
  }
  const page = {
    navigator:{userAgent:'Mozilla/5.0 MicroMessenger/8.0'},
    location:{href:launch},
    document:{
      title:'浮舟', querySelector:selector=>meta.get(selector),
      createElement:()=>({}),
      head:{append(script) {
        calls.push(['script',script.src])
        page.wx=sdk
        script.onload()
      }},
    },
    async fetch(url) { calls.push(['fetch',url]); return Response.json({}, {status:503}) },
  }
  return {page,calls,sdk}
}

test('WeChat signs the real entry before registering a clean timeline and chat share', async t=>{
  const upstream = []
  const sign = createWechatSigner({
    appId:'wx-test',appSecret:'test-secret',
    async fetchImpl(url) {
      upstream.push(url)
      return Response.json(upstream.length===1 ? {access_token:'test-token',expires_in:7200} :
        {ticket:'test-ticket',expires_in:7200,errcode:0})
    },
  })
  const server = wechatServer({publicUrl:root,signUrl:endpoint,sign})
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(()=>new Promise(resolve=>server.close(resolve)))
  const {page,calls,sdk} = game()
  let request
  let allowOrigin
  page.fetch = async (url, options) => {
    request={url,options}
    const local = 'http://127.0.0.1:'+server.address().port+new URL(url).pathname
    const result = await fetch(local,{...options,headers:{...options.headers,origin:new URL(root).origin}})
    allowOrigin = result.headers.get('access-control-allow-origin')
    return result
  }
  await prepareWechat(page)
  assert.equal(request.url,endpoint)
  assert.equal(allowOrigin,new URL(root).origin)
  assert.equal(request.options.method,'POST')
  assert.equal(request.options.mode,'cors')
  assert.equal(request.options.credentials,'omit')
  assert.equal(request.options.redirect,'error')
  assert.deepEqual(request.options.headers,{'Content-Type':'application/json'})
  assert.deepEqual(JSON.parse(request.options.body),{url:entry})
  assert.equal(upstream.length,2)
  assert.deepEqual(calls[0],['script','https://res.wx.qq.com/open/js/jweixin-1.6.0.js'])
  assert.equal(calls.length,2)
  const [,args] = calls[1]
  assert.equal(args.debug,false)
  assert.equal(args.appId,'wx-test')
  assert.deepEqual(args.jsApiList,['updateTimelineShareData','updateAppMessageShareData'])
  const input = 'jsapi_ticket=test-ticket&noncestr='+args.nonceStr+'&timestamp='+args.timestamp+'&url='+entry
  assert.equal(args.signature,createHash('sha1').update(input).digest('hex'))
  sdk.activate()
  assert.deepEqual(calls.map(([type])=>type),['script','config','timeline','chat'])
  const timeline = calls[2][1], chat = calls[3][1]
  assert.equal(timeline.title,'浮舟｜借你一条船，去海上吹吹风')
  assert.equal(page.document.title,timeline.title)
  assert.equal(timeline.link,root)
  assert.equal(timeline.imgUrl,root+'wechat/share-320.jpg')
  assert.ok(!('desc' in timeline))
  assert.equal(chat.link,root)
  assert.equal(chat.title,timeline.title)
  assert.equal(chat.imgUrl,timeline.imgUrl)
  assert.match(chat.desc,/月牙环礁/)
  assert.doesNotMatch(JSON.stringify(calls), /test-ticket|test-secret|test-token|from=timeline/)
})

test('a configured signer changes only the request destination', async t=>{
  t.mock.method(console,'warn',()=>{})
  const alternate = 'https://sign.example.org/wx'
  process.env.VITE_WECHAT_SIGN_URL = alternate
  t.after(()=>{process.env.VITE_WECHAT_SIGN_URL=production.VITE_WECHAT_SIGN_URL})
  const {page,calls} = game()
  page.location.href=root
  await prepareWechat(page)
  assert.deepEqual(calls.find(([type])=>type==='fetch'),['fetch',alternate])
  assert.equal(page.document.querySelector('meta[property="og:url"]').content,root)
})

test('other browsers and unofficial copies never send page URLs or load the SDK', async ()=>{
  for (const [userAgent,href] of [['Safari',root],['MicroMessenger','file:///sail.html'],
    ['MicroMessenger','https://other.example.org/'],['MicroMessenger',root+'unrelated']]) {
    const {page,calls} = game()
    page.location.href=href
    page.navigator.userAgent=userAgent
    await prepareWechat(page)
    assert.deepEqual(calls,[])
  }
})

test('signature and CDN failures leave the title available without any wx.config call', async t=>{
  const warn = t.mock.method(console,'warn',()=>{})
  for (const failure of ['http','data','sdk']) {
    const {page,calls} = game()
    page.location.href=root
    if (failure==='data') page.fetch=async()=>Response.json({appId:'x'})
    if (failure==='sdk') page.document.head.append=script=>script.onerror()
    await prepareWechat(page)
    assert.match(page.document.title,/浮舟｜/)
    assert.ok(calls.every(([type])=>type==='fetch' || type==='script'))
  }
  assert.equal(warn.mock.callCount(),3)
})

function diagnosticGame() {
  const fixture = game()
  const {page} = fixture
  page.location.href = root+'?wxdebug=1&private=player-data'
  const nodes = []
  const output = {body:{get textContent(){return nodes.map(n=>n.textContent).join(' ')}}}
  const list = {append(...row){nodes.push(...row)}}
  page.document.createElement = ()=>({querySelector:tag=>tag==='dl' ? list : {}})
  page.document.body = {replaceChildren(panel){output.panel=panel}}
  page.fetch = async ()=>Response.json({
    appId:'test-app-id',timestamp:1700000000,nonceStr:'private-nonce',signature:'a'.repeat(40),
  })
  return {...fixture,output}
}

test('debug view separates config denial from ready and hides all private data',async t=>{
  const warn = t.mock.method(console,'warn',()=>{})
  const {page,sdk,calls,output} = diagnosticGame()
  await prepareWechat(page)
  assert.equal(output.panel.className,'wx-report')
  assert.match(output.body.textContent,/已收到签名/)
  sdk.reject({errMsg:'config:invalid signature private-nonce',signature:'a'.repeat(40)})
  sdk.activate()
  assert.match(output.body.textContent,/微信校验.*invalid signature/)
  assert.deepEqual(calls.map(([type])=>type),['script','config'])
  assert.doesNotMatch(output.body.textContent+JSON.stringify(warn.mock.calls[0].arguments),
    /private-nonce|player-data|test-app-id|a{40}/)
})

test('debugging the canonical URL via hash distinguishes the timeline and chat callbacks',async t=>{
  t.mock.method(console,'warn',()=>{})
  const {page,sdk,calls,output} = diagnosticGame()
  page.location.href = root+'#wxdebug'
  const fetch = page.fetch
  let signed
  page.fetch = (url,options)=>{signed=JSON.parse(options.body).url; return fetch()}
  await prepareWechat(page)
  assert.equal(signed,root)
  sdk.activate()
  calls[2][1].fail({errMsg:'updateTimelineShareData:fail permission denied'})
  calls[3][1].success()
  assert.match(output.body.textContent,/朋友圈.*permission denied/)
  assert.match(output.body.textContent,/好友.*微信已接受分享配置/)
  assert.equal(calls[2][1].link,root)
})

test('the diagnostic view is opt-in and reports signer failures without echoing responses',async t=>{
  t.mock.method(console,'warn',()=>{})
  const {page,output} = diagnosticGame()
  page.location.href=root
  await prepareWechat(page)
  assert.equal(output.panel,undefined)
  page.location.href=root+'?wxdebug=1'
  page.fetch=async()=>Response.json({error:'private-data'},{status:403})
  await prepareWechat(page)
  assert.match(output.body.textContent,/网页签名.*403/)
  assert.doesNotMatch(output.body.textContent,/private-data/)
})

test('an external browser shows the full debug page without loading WeChat or signing',async ()=>{
  const {page,calls,output} = diagnosticGame()
  page.navigator.userAgent='Safari'
  await prepareWechat(page)
  assert.equal(page.document.title,'浮舟 · 微信分享诊断')
  assert.equal(output.panel.className,'wx-report')
  assert.match(output.body.textContent,/请在手机微信内打开/)
  assert.deepEqual(calls,[])
})
