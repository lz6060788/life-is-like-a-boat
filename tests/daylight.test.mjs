import test from 'node:test'
import assert from 'node:assert/strict'
import { Daylight, daySeconds, times } from '../src/daylight.ts'
import { createLighthouse } from '../src/lighthouse.ts'
import { createStilts } from '../src/stilts.ts'

test('time can be held, paused, resumed across midnight and cycled back to noon', () => {
  const sky = new Daylight('invalid')
  assert.equal(sky.hour,12)
  assert.equal(sky.phases.length(),0)
  sky.advance(daySeconds)
  assert.equal(sky.hour,12)
  sky.hold(times.night)
  sky.advance(120)
  assert.equal(sky.hour,22)
  assert.equal(sky.phases.z,1)
  sky.automatic = true
  sky.advance(0)
  assert.equal(sky.hour,22)
  sky.advance(120)
  assert.equal(sky.hour,2)
  sky.advance(300)
  assert.equal(sky.hour,12)
})

test('the sun crosses the island without abrupt changes of light direction', () => {
  const sky = new Daylight('dawn')
  assert.ok(sky.light.axis.x>0 && sky.phases.x>.99)
  sky.hold(times.sunset)
  assert.ok(sky.light.axis.x<0 && sky.phases.y>.99)
  sky.hold(0)
  const last = sky.light.axis.clone()
  for (let i=1;i<=1440;i++) {
    sky.hold(i/60%24)
    const {axis} = sky.light
    assert.ok(axis.y>.3 && Math.abs(axis.length()-1)<1e-6)
    assert.ok(last.distanceTo(axis)<.04)
    last.copy(axis)
  }
})

test('glass and harbour lights follow the night factor and can return to daylight', () => {
  for (const create of [createLighthouse,createStilts]) {
    const group = create()
    const glass = group.children.find(o=>o.material?.emissive?.getHex()===0xffb565)
    const halos = group.children.find(o=>o.material?.uniforms?.strength)
    assert.ok(glass.geometry.attributes.position.count>0)
    for (const n of [0,1,0]) {
      group.userData.update(8,n)
      assert.equal(halos.visible,n===1)
      assert.equal(glass.material.emissiveIntensity>0,n===1)
    }
  }
})
