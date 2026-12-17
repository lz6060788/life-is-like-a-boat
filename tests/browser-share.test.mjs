import assert from 'node:assert/strict'
import test from 'node:test'
import { createShare } from '../src/share.ts'

const url = 'https://static.theirises.cn/life-is-like-a-boat/'
const title = '浮舟｜借你一条船，去海上吹吹风'
function fixture(navigator,href = url+'?from=private#harbour',canonical = url) {
  const button = {}, copy = {}, status = {}, caption = {}
  const address = {select(){this.selected=true},focus(){this.focused=true}}
  const panel = {
    open:false, showModal(){this.open=true},close(){this.open=false},
    querySelector(selector){return selector==='strong'?caption:status},
  }
  const fields = {'#share':button,'#share-panel':panel,'#share-copy':copy,'#share-url':address,
    'meta[property="og:url"]':canonical?{content:canonical}:null}
  const page = {document:{title,querySelector:s=>fields[s]},navigator,location:{href}}
  let clears=0
  const ui = createShare(page,()=>{clears++})
  return {button,copy,status,address,caption,panel,ui,get clears(){return clears}}
}

test('the toolbar opens the share sheet in the tap and only passes the public URL and title', async()=>{
  let resolve
  const calls=[]
  const fixtureUI=fixture({
    canShare(data){calls.push(data);return true},
    share(data){calls.push(data);return new Promise(done=>{resolve=done})},
  })
  const {button,panel,ui}=fixtureUI
  const task=button.onclick()
  assert.deepEqual(calls,[{title,url},{title,url}])
  assert.ok(ui.active)
  await button.onclick()
  assert.equal(fixtureUI.clears,1)
  resolve()
  await task
  assert.ok(!ui.active && !panel.open)
})

test('cancelling native share does not open another dialog',async()=>{
  const {button,panel,ui}=fixture({async share(){throw new DOMException('Cancelled','AbortError')}})
  await button.onclick()
  assert.ok(!panel.open && !ui.active)
})

test('unsupported or blocked sharing presents a copyable canonical link',async()=>{
  for (const nav of [{},{canShare:()=>false,share:()=>{}},{share(){throw new DOMException('Denied','NotAllowedError')}}]) {
    let copied
    const {button,panel,address,caption,ui,copy,status}=fixture({...nav,clipboard:{writeText(s){copied=s}}})
    await button.onclick()
    assert.ok(panel.open && ui.active)
    assert.equal(address.value,url)
    assert.equal(caption.textContent,title)
    await copy.onclick()
    assert.equal(copied,url)
    assert.match(status.textContent,/已复制/)
    panel.onclick({target:panel})
    assert.ok(!ui.active)
  }
})

test('missing clipboard access selects the address and unconfigured offline copies stay private',async()=>{
  const {button,copy,address,status}=fixture({})
  await button.onclick()
  await copy.onclick()
  assert.ok(address.selected && address.focused)
  assert.match(status.textContent,/已选中/)
  assert.equal(fixture({},'file:///folder/sail.html',null).button.hidden,true)
})
