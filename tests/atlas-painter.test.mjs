import test from 'node:test'
import assert from 'node:assert/strict'
import { createAtlasPainter } from '../src/atlas-painter.ts'
import { worldPlaces } from '../src/places.ts'
import { launch } from '../src/sailing.ts'

// Record real projection and terrain work without a DOM or a WebGL context.
function drawingSurface(t) {
  let pending, images=0
  const noop=()=>{}
  const ctx={
    createImageData(w,h) { images++;return {data:new Uint8ClampedArray(w*h*4)} },
    createRadialGradient:()=>({addColorStop:noop}), measureText:s=>({width:s.length*12}),
    putImageData:noop,createPattern:noop,setTransform:noop,fillRect:noop,save:noop,restore:noop,
    translate:noop,rotate:noop,scale:noop,beginPath:noop,moveTo:noop,lineTo:noop,stroke:noop,
    drawImage:noop,fill:noop,fillText:noop,strokeText:noop,arc:noop,ellipse:noop,setLineDash:noop,
  }
  const surface={clientWidth:680,clientHeight:425,getContext:()=>ctx}
  const shims={
    document:{createElement:()=>({getContext:()=>ctx})},
    window:{devicePixelRatio:2}, Path2D:class {},
    requestAnimationFrame(fn) { assert.equal(pending,undefined); pending=fn;return 1 },
    cancelAnimationFrame() { pending=undefined },
  }
  for (const [key,value] of Object.entries(shims)) {
    assert.ok(!(key in globalThis))
    globalThis[key]=value
    t.after(()=>delete globalThis[key])
  }
  return {
    surface, images:()=>images,
    flush() {
      let frames=0
      while (pending) {
        assert.ok(++frames<300)
        const callback=pending
        pending=undefined
        callback()
      }
    },
  }
}

test('atlas uses CSS-space hit tests, discards stale views and reuses sampled coastlines',t=>{
  const {surface,flush,images}=drawingSurface(t)
  const painter=createAtlasPainter(surface)
  const boat=launch()
  painter.draw({x:0,z:0,scale:1.6},boat)
  assert.equal(surface.width,1360)
  assert.equal(surface.height,850)
  assert.equal(painter.pick(340,212.5).label,'月牙环礁')
  assert.equal(painter.pick(340-42*1.6,212.5-11*1.6).label,'礁岩灯塔')
  assert.equal(painter.pick(96,388),undefined)
  const p=worldPlaces.find(p=>p.key==='spires')
  const view={x:p.x,z:p.z,scale:1.65}
  painter.draw(view,boat)
  flush()
  const tileCount=images()
  assert.deepEqual(painter.pick(340,212.5),{x:p.x,z:p.z,label:'三峰石林'})
  painter.draw({...view,x:p.x+1},boat)
  flush()
  assert.equal(images(),tileCount)
  painter.draw({...view,scale:8},boat)
  surface.hidden=true
  const atClose=images()
  flush()
  assert.equal(images(),atClose)
})
