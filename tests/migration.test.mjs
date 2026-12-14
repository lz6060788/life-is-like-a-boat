import { test } from 'node:test'
import assert from 'node:assert/strict'
import { launch } from '../src/sailing.ts'
import { placesAt } from '../src/places.ts'
import { depthSampler } from '../src/wildlife/habitat.ts'
import { createMigration } from '../src/wildlife/migration.ts'

const boat = { ...launch(),x:0,z:-63,yaw:-.95 }

test('a migration requires deep water across the whole formation', () => {
  const narrow = (_,z) => Math.abs(z-boat.z)<9 ? 13 : 2
  assert.equal(createMigration(boat,15,narrow),null)
  assert.equal(createMigration(boat,15,()=>8),null)
})

test('three whales cross in separate lanes, breathe in turn and dive away', () => {
  const area = []
  for (let i=-2;i<=2;i++) for (let j=-2;j<=2;j++) area.push(...placesAt(i,j))
  const depth = depthSampler(area)
  let t = 0
  const sounds = []
  const pod = createMigration(boat,15,depth,(cue,x,z)=>sounds.push({cue,t,x,z}))
  const whales = pod.body.children
  assert.equal(whales.length,3)
  for (let frame=1;frame<=500;frame++) {
    t = frame/20
    const alive = pod.update(.05,boat,depth)
    if (frame===100) assert.ok(whales[0].position.y < -4)
    if (frame===248) assert.ok(whales.every(w=>w.visible && w.position.y>-4))
    for (const [i,w] of whales.entries()) {
      if (!w.visible) continue
      assert.ok(depth(w.position.x,w.position.z)>9.5)
      for (const mate of whales.slice(i+1)) {
        if (!mate.visible) continue
        const gap = Math.hypot(w.position.x-mate.position.x,w.position.z-mate.position.z)
        assert.ok(gap>7*(w.scale.x+mate.scale.x))
      }
    }
    if (!alive) break
  }
  assert.ok(t>24 && t<25)
  assert.ok([...whales,...pod.effects.children].every(g=>!g.visible))
  for (const kind of ['breath','fluke']) {
    const calls = sounds.filter(s=>s.cue===kind)
    assert.equal(calls.length,3)
    assert.ok(calls.every(s=>Math.hypot(s.x-boat.x,s.z-boat.z)<30))
    for (let i=1;i<3;i++) assert.ok(calls[i].t-calls[i-1].t>3.2)
  }
})
