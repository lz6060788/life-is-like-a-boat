import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import config from '../vite.config.ts'

const source = readFileSync('index.html','utf8')

test('browsers can use a real first image, a baseline JPEG and opaque PNG icons',()=>{
  const title = source.match(/<title>([^<]+)<\/title>/)[1]
  assert.ok(source.includes('property="og:title" content="'+title+'"'))
  const poster = source.match(/<img src="([^"]+)"/)
  assert.ok(poster.index < source.indexOf('<canvas'))
  assert.ok(source.includes('property="og:image" content="'+poster[1]+'"'))
  const jpeg = readFileSync('public/'+poster[1])
  const frame = jpeg.indexOf(Buffer.from([0xff,0xc0]))
  assert.ok(frame>0 && jpeg.length<32768)
  assert.equal(jpeg.readUInt16BE(frame+5),320)
  assert.equal(jpeg.readUInt16BE(frame+7),320)
  for (const size of [48,192]) {
    const icon = 'wechat/sail-'+size+'.png'
    assert.ok(source.includes('href="./'+icon+'"'))
    const png = readFileSync('public/'+icon)
    assert.equal(png.readUInt32BE(16),size)
    assert.equal(png.readUInt32BE(20),size)
    assert.ok([2,3].includes(png[25]) && !png.includes('tRNS') && png.length<32768)
  }
})

test('the game and share sheet reference the same title, description and local images', () => {
  const folder = 'public/wechat/'
  const sheet = readFileSync(folder+'index.html','utf8')
  const copy = readFileSync(folder+'copy.txt','utf8')
  for (const [, text] of source.matchAll(/<meta property="og:(?:title|description)" content="([^"]+)"/g)) {
    assert.ok(sheet.replace(/<\/?span>/g,'').includes(text) && copy.includes(text),text)
  }
  const downloads = new Set(Array.from(sheet.matchAll(/href="([^"]+)" download/g),m=>m[1]))
  assert.ok(sheet.includes('href="copy.txt"'))
  for (const [, name] of sheet.matchAll(/<img src="([^"]+)"/g)) {
    assert.ok(downloads.has(name) && copy.includes(name),name)
    const image = readFileSync(folder+name)
    assert.equal(image.readUInt16BE(0),0xffd8,name)
    assert.equal(image.readUInt16BE(image.length-2),0xffd9,name)
  }
  for (const [, id] of sheet.matchAll(/data-copy="([^"]+)"/g)) assert.ok(sheet.includes('id="'+id+'"'),id)
})

test('previews stay relative and configured share URLs keep the deployment subdirectory', () => {
  const previous = process.env.VITE_PUBLIC_URL
  const signer = process.env.VITE_WECHAT_SIGN_URL
  try {
    const plugin = config({mode:'test'}).plugins.find(p=>p.name==='share-url')
    process.env.VITE_WECHAT_SIGN_URL = ''
    process.env.VITE_PUBLIC_URL = ''
    assert.equal(plugin.transformIndexHtml(source),source)
    process.env.VITE_PUBLIC_URL = 'https://example.org/games/boat'
    const { html, tags } = plugin.transformIndexHtml(source)
    const preview = 'https://example.org/games/boat/wechat/share-320.jpg'
    assert.ok(html.includes('content="'+preview+'"'))
    assert.ok(html.includes('rel="image_src" href="'+preview+'"'))
    assert.ok(html.includes('<img src="'+preview+'"'))
    assert.equal(tags.find(t=>t.attrs.rel==='canonical').attrs.href,'https://example.org/games/boat/')
    assert.deepEqual(tags[0].attrs,{property:'og:url',content:'https://example.org/games/boat/'})
    assert.equal(tags[1].attrs.content,'https://example.org/games/boat/api/wechat/sign')
    process.env.VITE_WECHAT_SIGN_URL = 'https://api.example.org/sign'
    assert.equal(plugin.transformIndexHtml(source).tags[1].attrs.content,'https://api.example.org/sign')
    process.env.VITE_WECHAT_SIGN_URL += '?secret=invalid'
    assert.throws(()=>plugin.transformIndexHtml(source),/VITE_WECHAT_SIGN_URL/)
    process.env.VITE_PUBLIC_URL = 'https://example.org/?token=private'
    assert.throws(()=>plugin.transformIndexHtml(source),/VITE_PUBLIC_URL/)
  } finally {
    if (previous===undefined) delete process.env.VITE_PUBLIC_URL
    else process.env.VITE_PUBLIC_URL=previous
    if (signer===undefined) delete process.env.VITE_WECHAT_SIGN_URL
    else process.env.VITE_WECHAT_SIGN_URL=signer
  }
})
