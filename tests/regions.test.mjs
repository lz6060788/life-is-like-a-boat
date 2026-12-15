import test from 'node:test'
import assert from 'node:assert/strict'
import { islands, approaches } from '../src/regions.ts'
import { worldPlaces, homePlaces, regionalStart, regionAt, names } from '../src/places.ts'
import { sailingLimit } from '../src/sea-bounds.ts'
import { survey } from '../src/cartography.ts'
import { createStacks } from '../src/stacks.ts'
import { createMangroves } from '../src/mangroves.ts'

test('one finite set of named islands leaves open lanes and a deep north-east basin',()=>{
  assert.equal(new Set(worldPlaces.map(p=>p.key)).size,worldPlaces.length)
  assert.equal(new Set(worldPlaces.map(p=>p.label)).size,worldPlaces.length)
  assert.equal(worldPlaces.length,homePlaces.length+Object.keys(islands).length)
  assert.deepEqual(survey({x:0,z:0},1e6,1e6).places,worldPlaces)
  assert.equal(survey({x:1000,z:0},300,300).places.length,0)
  let open=0,count=0
  for (let x=-sailingLimit.x;x<=sailingLimit.x;x+=5) for (let z=-sailingLimit.z;z<=sailingLimit.z;z+=5) {
    count++
    if (worldPlaces.every(p=>Math.hypot(p.x-x,p.z-z)>55)) open++
  }
  assert.ok(open/count>.73,open/count)
  for (const p of worldPlaces) {
    assert.ok(Math.abs(p.x)+p.radius<sailingLimit.x && Math.abs(p.z)+p.radius<sailingLimit.z)
    assert.ok(Math.hypot(p.x-170,p.z+190)>145)
    assert.equal(regionAt(p.x,p.z),p.label)
    for (const g of p.sites) assert.ok(p.coast(g.x,g.z)<-1)
  }
  for (let z=120;z<=sailingLimit.z;z++) assert.ok(worldPlaces.every(p=>p.coast(2-p.x,z-p.z)>4))
  assert.equal(regionAt(2,151),'深蓝外洋')
  assert.equal(regionAt(2,300),'深蓝外洋')
})

test('each coast has a repeatable shape with matching water depth',()=>{
  const outlines = new Set()
  for (const p of worldPlaces) {
    if (p.landmark) continue
    let outline=''
    for (let x=-36;x<=36;x++) for (let z=-36;z<=36;z++) {
      const d=p.coast(x,z), h=p.height(x,z)
      assert.ok(Number.isFinite(h) && d*h<=0,p.label)
      outline+=d<0?'#':' '
    }
    assert.ok(outline.includes('#') && !outlines.has(outline))
    outlines.add(outline)
  }
})

test('every direct approach begins in clear water and carries a unique name',()=>{
  for (const p of homePlaces.slice(1)) assert.equal(p.label,names[p.landmark])
  assert.equal(regionalStart('constructor'),undefined)
  for (const [zone,key] of Object.entries(approaches)) {
    assert.deepEqual(regionalStart(zone),regionalStart(key))
  }
  for (const [key,site] of Object.entries(islands)) {
    const {x,z}=regionalStart(key)
    assert.equal(regionAt(x,z),site.label)
    assert.ok(Math.abs(x)<sailingLimit.x && Math.abs(z)<sailingLimit.z)
    assert.ok(worldPlaces.every(p=>p.coast(x-p.x,z-p.z)>4))
  }
})

test('rock formations and root canopies are repeatable and stay inside the shadow volume', () => {
  for (const [zone,build] of [['stacks',createStacks],['mangroves',createMangroves]]) {
    const isle = worldPlaces.find(p=>p.key===approaches[zone])
    const vertices = () => build(isle).children[0].geometry.getAttribute('position').array
    const points = vertices()
    assert.ok(points.length>3000)
    assert.deepEqual(points,vertices())
    for (let i=0; i<points.length; i+=3) {
      assert.ok(points[i+1]<15 && points[i+1]>-4)
      assert.ok(isle.coast(points[i],points[i+2])<1.6)
    }
  }
})
