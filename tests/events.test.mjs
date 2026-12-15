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

test('the three whales travel separately, with two different jumps and a surface dive',()=>{
  const cast=createPageant(), light=new Daylight('day')
  light.hold(12)
  const p=sampleEvent('breach')
  function at(age) {
    const scene=cast({...p,age},boat,light)
    const animals=scene.children.find(o=>o.isGroup).children.filter(o=>!o.isInstancedMesh)
    assert.equal(animals.length,3)
    assert.equal(new Set(animals.map(a=>a.geometry)).size,3)
    return animals.map(a=>a.position.clone())
  }
  const high=at(8.5), low=at(12.3)
  assert.ok(high[0].y>3.5 && high[1].y<0 && high[2].y<0)
  assert.ok(low[0].y<0 && low[1].y>1 && low[1].y<2 && low[2].y<0)
  assert.ok(high[0].distanceTo(high[2])>15 && low[1].distanceTo(low[2])>15)
  assert.ok(at(events.breach.seconds).every(a=>a.y<-10))
  assert.deepEqual(at(8.5),high)
})

test('sardine columns gather from open sea and separate before diving out of sight',()=>{
  const cast=createPageant(), light=new Daylight('day')
  light.hold(12)
  function sample(age) {
    const scene=cast({...sampleEvent('baitball'),age},boat,light)
    const group=scene.children.find(o=>o.isGroup)
    const fish=group.children[0], data=fish.instanceMatrix.array
    let visible=0, sum=0
    for(let i=0;i<fish.count;i++) {
      const k=i*16
      assert.ok(data[k+13]<0)
      if(data[k+13]<-6) continue
      visible++
      sum+=Math.hypot(data[k+12],data[k+14])
    }
    return {visible,radius:sum/Math.max(visible,1)}
  }
  assert.equal(sample(0).visible,0)
  const early=sample(4), middle=sample(15), late=sample(28)
  assert.ok(middle.visible>1000)
  assert.ok(early.radius>2*middle.radius && late.radius>2*middle.radius)
  assert.ok(sample(30).visible<late.visible)
  assert.equal(sample(events.baitball.seconds).visible,0)
  assert.deepEqual(sample(15),middle)
})

test('the geyser boils, erupts, falls back, then clears after a smaller burst',()=>{
  const cast=createPageant(), p=sampleEvent('vent'), light=new Daylight('day')
  light.hold(12)
  function height(age) {
    const scene=cast({...p,age},boat,light)
    const root=scene.children.find(o=>o.isGroup)
    const jet=root.children.find(m=>m.geometry.attributes.flow)
    if(!jet.visible) return 0
    const g=jet.geometry
    let top=0
    for(let i=0;i<g.drawRange.count;i++) top=Math.max(top,g.attributes.position.getY(g.index.getX(i)))
    return top
  }
  assert.equal(height(2),0)
  assert.ok(height(5)>0 && height(5)<2)
  const peak=height(9.3)
  assert.ok(peak>10 && peak<13)
  assert.equal(height(13.7),0)
  assert.ok(height(15.3)>4 && height(15.3)<peak)
  assert.equal(height(21),0)
  assert.equal(height(9.3),peak)
})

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

test('the ghost follows a continuous course and dissolves near a passing boat',()=>{
  const cast=createPageant(), p=sampleEvent('phantom'), light=new Daylight('night')
  light.hold(22)
  function view(age,hull=boat) {
    const scene=cast({...p,age},hull,light)
    const ship=scene.children.find(o=>o.isGroup).children[0]
    return {visible:ship.visible,position:ship.position.clone()}
  }
  const entry=view(0), middle=view(18.5), exit=view(37)
  assert.ok(!entry.visible && middle.visible && !exit.visible)
  assert.ok(entry.position.x<middle.position.x && middle.position.x<exit.position.x)
  const near={x:p.x+middle.position.x,z:p.z+middle.position.z}
  assert.ok(!view(18.5,near).visible)
  assert.deepEqual(view(18.5),middle)
})
