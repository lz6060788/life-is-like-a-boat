import { test } from 'node:test'
import assert from 'node:assert/strict'
import { launch } from '../src/sailing.ts'
import { placesAt } from '../src/places.ts'
import { depthSampler } from '../src/wildlife/habitat.ts'
import { createChase } from '../src/wildlife/chase.ts'

const boat = {...launch(),x:0,z:-63,yaw:-.95}
const depth = depthSampler([...placesAt(0,0),...placesAt(0,-1)])

test('a mahi-mahi splits the school twice and silver fish regroup between passes', () => {
  assert.equal(createChase(boat,12,()=>3),null)
  const calls = []
  const chase = createChase(boat,12,depth,(kind,x,z)=>calls.push({kind,x,z}))
  const [mahi,school] = chase.body.children
  const p = school.geometry.attributes.position
  let sprays = 0
  for (let i=1;i<=295;i++) {
    const alive = chase.update(.05,boat,depth)
    if (i===295) assert.equal(alive,false)
    if (i===80 || i===210) {
      assert.ok(chase.effects.visible && chase.effects.children.some(o=>o.isInstancedMesh && o.count>0))
      sprays++
    }
    // Measure width across the predator's heading at the two crossings
    // and just before the second chase.
    if (i!==80 && i!==180 && i!==210) continue
    let left = 0, right = 0, width = 0
    const {y} = mahi.rotation
    for (let k=0;k<p.count;k++) {
      assert.ok(p.getY(k)<0)
      const across = p.getZ(k)*Math.cos(y)+p.getX(k)*Math.sin(y)
      width += Math.abs(across)
      if (across< -1.3) left++
      if (across>1.3) right++
    }
    if (i===180) assert.ok(width/p.count<1.2)
    else assert.ok(Math.min(left,right)>.35*p.count && width/p.count>2.6)
  }
  assert.equal(sprays,2)
  assert.deepEqual(calls.map(c=>c.kind),['splash','splash'])
  for (const c of calls) assert.ok(Math.hypot(c.x-boat.x,c.z-boat.z)>7)
})

test('the predator dives under a boat that blocks the crossing', () => {
  const calls = []
  const chase = createChase(boat,12,depth,kind=>calls.push(kind))
  const blocking = {...boat,x:chase.body.position.x,z:chase.body.position.z}
  for (let i=0;i<290;i++) {
    chase.update(.05,blocking,depth)
    if (i===76 || i===206) assert.ok(chase.body.children[0].position.y< -1.5)
    assert.equal(chase.effects.visible,false)
  }
  assert.deepEqual(calls,[])
})
