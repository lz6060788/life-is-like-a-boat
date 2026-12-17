// Optional real-proxy test. No Docker, DNS changes, public network or credentials.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { once } from 'node:events'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { request } from 'node:https'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { setTimeout as wait } from 'node:timers/promises'

const host = 'static.theirises.cn'
const origin = 'https://' + host
const path = '/life-is-like-a-boat/api/wechat/sign'
const body = JSON.stringify({url:origin+'/life-is-like-a-boat/index.html?from=timeline&x=%2b&x=1+2'})
const template = await readFile(new URL('../server/traefik/wechat-sign.yml',import.meta.url),'utf8')

async function listen(server) {
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  return '127.0.0.1:' + server.address().port
}

async function gateway(t,token) {
  const dir = await mkdtemp(join(tmpdir(),'fuzhou-gateway-'))
  const calls = []
  const blog = createServer(async (req,res)=>{
    if (req.headers.host==='canary.example') {
      res.writeHead(204)
      return res.end()
    }
    let data = ''
    for await (const chunk of req) data += chunk
    calls.push({path:req.url,headers:req.headers,data})
    res.writeHead(200,{'X-Wechat-Sign-Token':'must-not-reach-client'})
    res.end('{}')
  })
  const backend = await listen(blog)
  let proc
  let logs = ''
  t.after(async ()=>{
    if (proc?.pid && proc.exitCode===null && proc.signalCode===null) {
      const done = once(proc,'exit')
      proc.kill()
      await done
    }
    blog.close()
    await rm(dir,{recursive:true,force:true,maxRetries:3})
    assert.doesNotMatch(logs,/\bERR\b|\bFTL\b/)
  })
  assert.ok(template.includes('http://blog:3000'))
  const file = join(dir,'sign.yml')
  await writeFile(file,template.replace('http://blog:3000','http://'+backend))
  // An unrelated router in the same directory must survive a missing token.
  await writeFile(join(dir,'canary.yml'),JSON.stringify({http:{
    routers:{canary:{rule:'Host(`canary.example`)',service:'canary',tls:{}}},
    services:{canary:{loadBalancer:{servers:[{url:'http://'+backend}]}}},
  }}))
  const probe = createServer()
  const address = await listen(probe)
  const {port} = probe.address()
  await new Promise(resolve=>probe.close(resolve))
  proc = spawn(process.env.TRAEFIK_BIN || 'traefik',[
    '--entrypoints.websecure.address='+address, '--providers.file.directory='+dir,
    '--global.checknewversion=false','--global.sendanonymoususage=false',
  ],{cwd:dir, windowsHide:true, env:{
    PATH:process.env.PATH, SystemRoot:process.env.SystemRoot, WECHAT_SIGN_INTERNAL_TOKEN:token,
  }})
  proc.stdout.on('data',chunk=>{logs+=chunk})
  proc.stderr.on('data',chunk=>{logs+=chunk})
  await once(proc,'spawn')

  function send(method='POST',route=path,hostname=host) {
    return new Promise((resolve,reject)=>{
      const req = request({
        hostname:'127.0.0.1',port,method,path:route,servername:hostname,
        rejectUnauthorized:false, // Ephemeral loopback certificate only.
        agent:false, headers:{
          host:hostname,origin,'Content-Type':'application/json',
          'X-Wechat-Sign-Token':'client-forgery',cookie:'private',authorization:'private',
        },
      },res=>{res.resume();resolve(res)})
      req.on('error',reject)
      req.setTimeout(3000,()=>req.destroy(new Error('proxy timeout')))
      req.end(method==='POST' ? body : undefined)
    })
  }
  for (let i=0; i<80 && proc.exitCode===null; i++) {
    try {
      if ((await send('GET','/','canary.example')).statusCode===204) return {backend,calls,send}
    } catch { /* Wait for Traefik to listen. */ }
    await wait(100)
  }
  throw new Error('Traefik failed to start')
}

test('Traefik rewrites only the game POST and replaces untrusted credentials',async t=>{
  const token = randomBytes(32).toString('hex')
  const {backend,calls,send} = await gateway(t,token)
  for (const args of [['GET'],['OPTIONS'],['POST',path+'/'],['POST','/api/wechat/sign'],['POST',path,'other.example']]) {
    assert.equal((await send(...args)).statusCode,404)
  }
  const res = await send()
  assert.equal(res.statusCode,200)
  assert.equal(res.headers['cache-control'],'no-store')
  assert.equal(res.headers['x-wechat-sign-token'],undefined)
  assert.equal(calls.length,1)
  const [call] = calls
  assert.equal(call.path,'/api/wechat/sign')
  assert.equal(call.data,body)
  assert.equal(call.headers.host,backend)
  assert.equal(call.headers.origin,origin)
  assert.equal(call.headers['x-wechat-sign-token'],token)
  assert.equal(call.headers.cookie,undefined)
  assert.equal(call.headers.authorization,undefined)
})

test('the gateway leaves the route disabled with absent or short credentials',async t=>{
  for (const token of [undefined,'x'.repeat(31)]) {
    const {calls,send} = await gateway(t,token)
    assert.equal((await send()).statusCode,404)
    assert.equal(calls.length,0)
  }
})
