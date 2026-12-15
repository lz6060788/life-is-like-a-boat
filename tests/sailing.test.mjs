import { test } from 'node:test'
import assert from 'node:assert/strict'
import { worldPlaces } from '../src/places.ts'
import { sailingLimit, seaRadius } from '../src/sea-bounds.ts'
import { launch, sail } from '../src/sailing.ts'

const speed = boat => Math.hypot(boat.vx, boat.vz)
const forward = { thrust: 1 }
function drive(boat, duration, input, islands = [], fps = 60) {
  const controls = { thrust: 0, turn: 0, brake: false, ...input }
  for (let i = 0; i < duration * fps; i++) sail(boat, controls, islands, 1 / fps)
}

test('the boat keeps its speed up to the hard limit, then reverses immediately', () => {
  assert.equal(seaRadius.x - sailingLimit.x, 40)
  assert.equal(seaRadius.z - sailingLimit.z, 40)
  for (const fps of [20,60,144]) {
    const b = { ...launch(), x:0,z:11-sailingLimit.z,yaw:0,vz:-10.4 }
    drive(b,1,forward,[],fps)
    assert.ok(Math.abs(b.z + sailingLimit.z - .6)<1e-8)
    assert.equal(b.vz,-10.4)
    drive(b,2,forward,[],fps)
    assert.equal(b.z,-sailingLimit.z)
    assert.equal(b.vz,0)
    drive(b,1/fps,{thrust:-1},[],fps)
    assert.ok(b.vz>0 && b.z>-sailingLimit.z)
  }
})

test('glancing against an edge preserves the velocity along it', () => {
  const b = { ...launch(), x:sailingLimit.x,z:0,yaw:Math.PI/4,vx:6,vz:-6 }
  drive(b,1/120,forward,[],120)
  assert.equal(b.x,sailingLimit.x)
  assert.equal(b.vx,0)
  assert.ok(b.vz<=-6 && b.z<=-.05)
  drive(b,2,{...forward,turn:-1})
  assert.ok(b.x<sailingLimit.x-2 && b.vx<-4)
})

test('each corner holds both axes and the boat can back away', () => {
  for (const sx of [-1,1]) for (const sz of [-1,1]) {
    const x = sx * sailingLimit.x, z = sz * sailingLimit.z
    const b = { ...launch(), x:x-2*sx,z:z-2*sz,yaw:Math.atan2(sx,-sz) }
    drive(b,4,forward)
    assert.equal(b.x,x)
    assert.equal(b.z,z)
    assert.equal(speed(b),0)
    drive(b,2,{thrust:-1})
    assert.ok(Math.abs(b.x)<sailingLimit.x-2 && Math.abs(b.z)<sailingLimit.z-2)
  }
})

test('a southerly heading from spawn clears the lagoon without touching land', () => {
  const home = worldPlaces[0]
  const b = { ...launch(), yaw: Math.PI }
  for (let i = 0; i < 30 * 10 && b.z < home.radius; i++) {
    drive(b, 1/30, forward, [home], 30)
    assert.ok(home.coast(b.x - home.x, b.z - home.z) > 0)
  }
  assert.ok(b.z >= home.radius)
  assert.ok(Math.abs(b.x - launch().x) < .1)
})

test('the boat accelerates, coasts, brakes faster than coasting and can reverse', () => {
  const b = { ...launch(), yaw: 0 }
  drive(b, .5, forward)
  const early = speed(b)
  drive(b, 2, forward)
  const cruising = speed(b)
  assert.ok(early > 0 && early < cruising)
  const braking = { ...b }
  drive(b, 1, {})
  assert.ok(speed(b) > 0 && speed(b) < cruising)
  drive(braking, 1, { brake: true })
  assert.ok(speed(braking) < .1 && braking.z > b.z)
  drive(braking, 2, { thrust: -1 })
  assert.ok(braking.vz > 0)
})

test('turning moves the boat in an arc and is consistent across frame rates', () => {
  function trace(fps) {
    const b = { ...launch(), yaw: 0 }
    drive(b, 2, forward, [], fps)
    const start = { ...b }
    drive(b, 1, { ...forward, turn: 1 }, [], fps)
    assert.ok(b.x > start.x && b.z < start.z && b.spin > 0)
    drive(b, 1, {}, [], fps)
    assert.ok(Math.abs(b.spin) < .01)
    return b
  }
  const reference = trace(60)
  for (const fps of [20, 30, 120, 144]) {
    const b = trace(fps)
    assert.ok(Math.hypot(b.x - reference.x, b.z - reference.z) < .2)
    assert.ok(Math.abs(b.yaw - reference.yaw) < .01)
  }
})

// A translated island catches collisions accidentally computed in world space.
const offshore = { x: -180, z: 155, radius: 40, coast: () => 20, rocks: [] }
for (const [name, feature] of [
  ['shore', { coast: (_, z) => z }],
  ['rock', { rocks: [{ x: 0, z: 0, radius: 1 }] }],
  ['pier', { pier: { x: 0, z: 0 } }],
]) {
  test('hull stops short of a ' + name + ' and can back away', () => {
    const island = { ...offshore, ...feature }
    const b = { ...launch(), x: island.x, z: island.z + 16, yaw: 0 }
    drive(b, 4, forward, [island], 20)
    assert.ok(b.z > island.z && b.z < island.z + 10)
    assert.ok(speed(b) < .1)
    const stopped = b.z
    drive(b, 2, { thrust: -1 }, [island], 20)
    assert.ok(b.z > stopped + 1)
  })
}
