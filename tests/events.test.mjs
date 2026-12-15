import test from 'node:test'
import assert from 'node:assert/strict'
import { createEvents, eventIds, events, sampleEvent, strength } from '../src/events.ts'
import { randomFrom } from '../src/noise.ts'
import { launch } from '../src/sailing.ts'
import { worldPlaces } from '../src/places.ts'
import { banks } from '../src/wonders/banks.ts'
import { depthSampler } from '../src/wildlife/habitat.ts'
import { createPageant } from '../src/wildlife/pageant.ts'
import { Daylight } from '../src/daylight.ts'

const depth=depthSampler([...worldPlaces,...banks])
const boat={...launch(),x:-185,z:-82}
test('animal events require room and their batches are released after the last pass',()=>{
  const cast=createPageant(), light=new Daylight('day')
  for(const id of ['breach','baitball','flight','vent','phantom']) {
    light.hold(events[id].light==='moon'?22:12)
    const p=sampleEvent(id)
    assert.ok(events[id].area(p,depth,0))
    if(id==='breach'||id==='baitball') assert.equal(events[id].area(p,()=>1,0),false)
    let disposed=false
    const scene=cast(p,boat,light)
    scene.traverse(m=>{
      if(!m.isMesh) return
      m.geometry.addEventListener('dispose',()=>{disposed=true})
      assert.ok(m.geometry.attributes.position.array.every(Number.isFinite))
      if(m.isInstancedMesh) assert.ok(m.instanceMatrix.array.every(Number.isFinite))
    })
    const later=cast({...p,age:p.age+1},boat,light)
    assert.equal(later,scene)
    assert.equal(cast(undefined,boat,light),null)
    assert.ok(disposed)
    assert.equal(scene.children.length,2)
  }
})
test('events respect pause, darkness, approach clearance, resets and the wildlife slot',()=>{
  const e=createEvents(depth,randomFrom(104))
  for(const id of eventIds) {
    const spec=events[id], p=sampleEvent(id)
    assert.ok(spec.area(p,depth,0),id)
    assert.ok(depth(p.x,p.z+.15*spec.span)>1.3,id)
    const night=Number(spec.light==='moon')
    assert.equal(p.age,0,id)
    const middle={...p,age:spec.seconds/2}
    assert.equal(strength(middle,night),1,id)
    if(spec.light!=='any') assert.equal(strength(middle,1-night),0,id)
    assert.equal(strength({...p,age:0},night),0)
    assert.equal(strength({...p,age:spec.seconds},night),0)
    e.reset(id)
    e.update(0,boat,night,false)
    assert.deepEqual(e.current,p)
    e.update(spec.seconds/2,boat,night,false)
    assert.deepEqual(e.current,middle)
    e.update(spec.seconds/2,boat,night,false)
    assert.equal(e.current,undefined)
    assert.ok(e.reserved)
    e.reset()
    for(let k=0;k<500;k++) e.update(1,boat,night,true)
    assert.ok(!e.reserved)
  }
})

test('at least two thirds of a long sailing day stays free of new events, with no back-to-back repeats',()=>{
  const seen=new Set()
  for(const id of eventIds) {
    const e=createEvents(depth,randomFrom(655))
    const vessel={...launch(),...sampleEvent(id)}
    let end=-Infinity,last,count=0,active=0
    for(let t=0;t<14400;t++) {
      const before=e.current
      e.update(1,vessel,Number(t%720>430),false)
      if(before&&!e.current) end=t
      if(e.current) {
        active++
        if(!before) {
          assert.notEqual(e.current.id,last)
          assert.ok(t-end>=76)
          last=e.current.id
          seen.add(last)
          count++
        }
      }
    }
    assert.ok(count>=10)
    assert.ok(active/14400<1/3,active/14400)
  }
  assert.deepEqual(seen,new Set(eventIds))
})
