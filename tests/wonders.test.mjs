import { test } from 'node:test'
import assert from 'node:assert/strict'
import { banks, faultX, wonders } from '../src/wonders/banks.ts'
import { regionAt, worldPlaces } from '../src/places.ts'
import { depthSampler } from '../src/wildlife/habitat.ts'
import { sailingLimit } from '../src/sea-bounds.ts'
import { waterfall } from '../src/wonders/falls.ts'
import { buildReefArt } from '../src/wonders/reef-art.ts'

function reefArt(bank) {
  const work=buildReefArt(bank)
  let part=work.next()
  if(bank.key==='atlantis') assert.ok(!part.done,'split construction across streaming frames')
  while(!part.done) part=work.next()
  return part.value
}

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

test('the whole city lies in the open ocean inside the sailing limits',()=>{
  const city=banks.find(b=>b.key==='atlantis')
  assert.ok(Math.abs(city.x)+city.radius<sailingLimit.x)
  assert.ok(Math.abs(city.z)+city.radius<sailingLimit.z)
  for(const place of worldPlaces) {
    // Even the square tiles containing the surrounding shallows are far away.
    const dx=Math.max(0,Math.abs(city.x-place.x)-place.radius)
    const dz=Math.max(0,Math.abs(city.z-place.z)-place.radius)
    assert.ok(Math.hypot(dx,dz)>city.radius+90,place.label)
  }
  for(const other of banks) if(other!==city) {
    assert.ok(Math.hypot(city.x-other.x,city.z-other.z)>city.radius+other.radius+25,other.key)
  }
  assert.equal(depthSampler([...worldPlaces,...banks])(325,158),13)
})

test('the city and whale have room on the seabed at sailing scale',()=>{
  for(const [key,minWidth] of [['atlantis',90],['whalefall',42]]) {
    const bank=banks.find(b=>b.key===key)
    const root=reefArt(bank)
    let width=0, length=0
    root.traverse(m=>{
      if(!m.isMesh || m.isInstancedMesh) return
      m.geometry.computeBoundingBox()
      const {max,min}=m.geometry.boundingBox
      width=Math.max(width,max.x-min.x)
      length=Math.max(length,max.z-min.z)
      assert.ok(max.y<-.35)
      const pos=m.geometry.attributes.position
      if(key==='atlantis') {
        assert.ok(max.y < -2.6)
        assert.ok(m.geometry.attributes.normal.array.every(Number.isFinite))
        for(let i=0;i<pos.count;i++) {
          const x=pos.getX(i),z=pos.getZ(i)
          assert.ok(Math.hypot(x,z)<bank.radius-5)
          assert.ok(bank.height(x,z)<-8,'keep the streets below the shoal band')
        }
      } else {
        for(let i=0;i<pos.count;i+=19) assert.ok(bank.height(pos.getX(i),pos.getZ(i))>-4,key)
      }
    })
    assert.ok(width>=minWidth,key)
    if(key==='atlantis') assert.ok(length>=90)
  }
})

test('the sunken city straddles a deep rift and retired reefs return to open sea',()=>{
  const city=banks.find(b=>b.key==='atlantis')
  const depth=depthSampler([...worldPlaces,...banks])
  for(const [x,z] of [[-322,41],[-279,176]]) assert.ok(depth(x,z)>12)
  for(let z=-34;z<=31;z++) {
    const across=dx=>depth(city.x+faultX(z)+dx,city.z+z)
    assert.ok(across(0)>Math.max(across(-7),across(7))+1.7)
  }
  for(let a=0;a<Math.PI*2;a+=.12) {
    const sample=r=>depth(city.x+r*Math.cos(a),city.z+r*Math.sin(a))
    for(let r=0;r<=54;r++) assert.ok(sample(r)>8)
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
