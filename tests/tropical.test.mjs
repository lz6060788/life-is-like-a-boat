import { test } from 'node:test'
import assert from 'node:assert/strict'
import { launch } from '../src/sailing.ts'
import { worldPlaces as area } from '../src/places.ts'
import { depthSampler } from '../src/wildlife/habitat.ts'
import { createTropical } from '../src/wildlife/tropical.ts'

const center = {x:3,z:7.7}
const depth = depthSampler(area)
const seed = 31

test('reef fish stay on shallow shelves, fading out at the streaming boundary', () => {
  for (const bed of [0,1,13]) assert.equal(createTropical(center,seed,()=>bed),null)
  const school = createTropical(center,seed,depth)
  const mesh = school.body.children[0]
  const p = mesh.geometry.attributes.position
  const boat = launch()
  for (let i=0;i<900;i++) {
    assert.ok(school.update(.05,boat,depth))
    if (i%50) continue
    for (let j=0;j<p.count;j++) {
      const y = p.getY(j)
      assert.ok(y<0 && y>-depth(p.getX(j),p.getZ(j)))
    }
  }
  assert.equal(mesh.material.opacity,1)
  boat.x = center.x+44
  boat.z = center.z
  assert.ok(school.update(.05,boat,depth))
  assert.ok(mesh.material.opacity>0 && mesh.material.opacity<1)
  boat.x += 7
  assert.equal(school.update(.05,boat,depth),false)
  assert.equal(mesh.material.opacity,0)
})

test('resident fish make room around a hull and return when it leaves', () => {
  function nearest(approach) {
    const school = createTropical(center,seed,depth)
    const p = school.body.children[0].geometry.attributes.position
    const samples = []
    for (let frame=1;frame<=240;frame++) {
      const boat = approach && frame<=100 ? {...launch(),...center} : launch()
      school.update(.05,boat,depth)
      if (frame!==100 && frame!==240) continue
      let gap = Infinity
      for (let i=0;i<p.count;i++) gap = Math.min(gap,Math.hypot(p.getX(i)-center.x,p.getZ(i)-center.z))
      samples.push(gap)
    }
    return samples
  }
  const [clear] = nearest(false)
  const [parted,returned] = nearest(true)
  assert.ok(parted>clear+.8 && returned<parted-.8)
})
