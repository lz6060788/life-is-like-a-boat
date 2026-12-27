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

test('seasonal palettes can be changed without moving the sun clock or releasing a held time', () => {
  for (const preset of [null,'day','night']) {
    const sky = new Daylight(preset)
    const original = new Daylight(preset)
    sky.christmas = true
    sky.advance(0)
    assert.notDeepEqual(sky.light.sky,original.light.sky)
    assert.deepEqual(sky.phases,original.phases)
    sky.advance(30)
    original.advance(30)
    sky.christmas = false
    sky.advance(0)
    assert.deepEqual(sky,original)
  }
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

test('sunset keeps cool skylight and fades directly into moonlight without a return to midday', () => {
  const sky = new Daylight('sunset')
  const moon = new Daylight('night')
  assert.deepEqual(sky.phases.toArray(),[0,1,0])
  const { key, sky:ambient } = sky.light
  assert.ok(key.r>key.g && key.g>key.b)
  assert.ok(ambient.b>ambient.g && ambient.g>ambient.r)
  const lastSun = key.clone()
  let previous = 0
  for (let i=1;i<=120;i++) {
    sky.hold(times.sunset+i/60)
    const { y:dusk, z:night } = sky.phases
    assert.ok(night>=previous && Math.abs(night+dusk-1)<1e-6)
    const expected = lastSun.clone().lerp(moon.light.key,night)
    assert.ok(Math.abs(key.r-expected.r)+Math.abs(key.g-expected.g)+Math.abs(key.b-expected.b)<1e-6)
    previous = night
  }
  assert.equal(previous,1)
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
