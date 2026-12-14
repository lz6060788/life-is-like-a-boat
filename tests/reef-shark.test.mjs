import { test } from 'node:test'
import assert from 'node:assert/strict'
import { placesAt } from '../src/places.ts'
import { launch } from '../src/sailing.ts'
import { depthSampler } from '../src/wildlife/habitat.ts'
import { createReefShark } from '../src/wildlife/reef-shark.ts'

const boat={...launch(),x:0,z:-63,yaw:-.95}
const area=[]
for(let i=-2;i<=2;i++) for(let j=-2;j<=2;j++) area.push(...placesAt(i,j))
const water=depthSampler(area)

function top(shark) {
  const p=shark.body.children[0].geometry.attributes.position
  let high=-Infinity
  for(let i=0;i<p.count;i++) high=Math.max(high,p.getY(i))
  return high
}

test('a blacktip breaks the surface twice, leaves a short V and disappears',()=>{
  assert.equal(createReefShark(boat,11,()=>4),null)
  const shark=createReefShark(boat,11,water)
  const wash=shark.effects.children[0]
  let up=false,passes=0,trail=false,alive=true
  for(let frame=1;frame<=1100 && alive;frame++) {
    alive=shark.update(1/60,boat,water)
    const y=top(shark)
    if(y>0 && !up) passes++
    up=y>0
    if(wash.visible) {
      if(!up) trail=true
      assert.ok(wash.geometry.drawRange.count<=wash.geometry.index.count)
    }
    if(frame===360) assert.ok(up && wash.visible && wash.geometry.drawRange.count>100)
  }
  assert.equal(passes,2)
  assert.ok(trail && !alive && !wash.visible)
  assert.ok(top(shark)<-2)
})

test('the shark dives when the boat crosses its path',()=>{
  const shark=createReefShark(boat,11,water)
  for(let i=0;i<120;i++) {
    const p=shark.body.children[0].geometry.attributes.position
    const near={...boat,x:p.getX(96),z:p.getZ(96)}
    shark.update(.05,i>50 ? near : boat,water)
  }
  assert.ok(top(shark)<-1)
  assert.equal(shark.effects.children[0].visible,false)
})
