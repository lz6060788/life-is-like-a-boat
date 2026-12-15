import { test } from 'node:test'
import assert from 'node:assert/strict'
import { banks, wonders } from '../src/wonders/banks.ts'
import { regionAt, worldPlaces } from '../src/places.ts'
import { depthSampler } from '../src/wildlife/habitat.ts'
import { waterfall } from '../src/wonders/falls.ts'
import { reefArt } from '../src/wonders/reef-art.ts'

test('the new shelves submerge completely, vanish before tile edges and leave deep routes',()=>{
  const depth=depthSampler([...worldPlaces,...banks])
  let visible=0
  for (const bank of banks) {
    const {x,z,radius:r,height}=bank
    assert.ok(!worldPlaces.includes(bank))
    for(let i=-r;i<=r;i++) for(let j=-r;j<=r;j++) {
      const d=-height(i,j)
      assert.ok(Number.isFinite(d)&&d>1.2,bank.key)
      if(Math.hypot(i,j)>=r-1) assert.ok(d>10.3,bank.key)
      if(d<8.3) {
        visible++
        assert.ok(depth(x+i,z+j)<=d)
      }
    }
  }
  assert.ok(visible<.016*800*600,visible)
  for(const w of wonders) {
    assert.ok(depth(w.boat.x,w.boat.z)>1.5,w.key)
    assert.equal(regionAt(w.boat.x,w.boat.z),w.label)
  }
})

test('the court and whale have room on the seabed at sailing scale',()=>{
  for(const [key,minWidth] of [['temple',36],['whalefall',42]]) {
    const bank=banks.find(b=>b.key===key)
    const root=reefArt(bank)
    let width=0
    root.traverse(m=>{
      if(!m.isMesh || m.isInstancedMesh) return
      m.geometry.computeBoundingBox()
      const {max,min}=m.geometry.boundingBox
      width=Math.max(width,max.x-min.x)
      assert.ok(max.y<-.35)
      const pos=m.geometry.attributes.position
      for(let i=0;i<pos.count;i+=19) assert.ok(bank.height(pos.getX(i),pos.getZ(i))>-4,key)
    })
    assert.ok(width>=minWidth,key)
  }
})

test('all local effects animate with finite transforms and the skeleton stays underwater',()=>{
  const falls=waterfall()
  for(const root of [falls,...banks.map(reefArt)]) {
    for(const t of [0,.5,11,63]) root.userData.update?.(t,t%2)
    root.traverse(m=>{
      if (!m.isMesh) return
      assert.ok(m.geometry.attributes.position.array.every(Number.isFinite))
      if(m.isInstancedMesh) assert.ok(m.instanceMatrix.array.every(Number.isFinite))
      else if(root!==falls) {
        m.geometry.computeBoundingBox()
        assert.ok(m.geometry.boundingBox.max.y<0)
      }
    })
  }
})
