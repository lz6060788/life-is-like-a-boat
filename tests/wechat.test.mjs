import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import config from '../vite.config.ts'

const source = readFileSync('index.html','utf8')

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
    // An obsolete build setting must never send the page URL to a third party.
    process.env.VITE_WECHAT_SIGN_URL = 'https://api.example.org/sign'
    process.env.VITE_PUBLIC_URL = ''
    assert.equal(plugin.transformIndexHtml(source),source)
    process.env.VITE_PUBLIC_URL = 'https://example.org/games/boat'
    const { html, tags } = plugin.transformIndexHtml(source)
    assert.ok(html.includes('content="https://example.org/games/boat/wechat/thumb.jpg"'))
    assert.deepEqual(tags[0].attrs,{property:'og:url',content:'https://example.org/games/boat/'})
    assert.deepEqual(tags[1].attrs,{name:'wechat-sign-url',content:'/games/boat/api/wechat/sign'})
    process.env.VITE_PUBLIC_URL = 'https://example.org/'
    assert.equal(plugin.transformIndexHtml(source).tags[1].attrs.content,'/api/wechat/sign')
    process.env.VITE_PUBLIC_URL = 'https://example.org//other.example.org/'
    assert.throws(()=>plugin.transformIndexHtml(source),/VITE_PUBLIC_URL/)
    process.env.VITE_PUBLIC_URL = 'https://example.org/?token=private'
    assert.throws(()=>plugin.transformIndexHtml(source),/VITE_PUBLIC_URL/)
  } finally {
    if (previous===undefined) delete process.env.VITE_PUBLIC_URL
    else process.env.VITE_PUBLIC_URL=previous
    if (signer===undefined) delete process.env.VITE_WECHAT_SIGN_URL
    else process.env.VITE_WECHAT_SIGN_URL=signer
  }
})
