import { test } from 'node:test'
import assert from 'node:assert/strict'
import { worldPlaces } from '../src/places.ts'
import { limitPoint, seaEdgeDistance, seaLevel, seaRadius } from '../src/sea-bounds.ts'
import { launch, sail } from '../src/sailing.ts'

const speed = boat => Math.hypot(boat.vx, boat.vz)
const forward = { thrust: 1 }
function drive(boat, duration, input, islands = [], fps = 60) {
  const controls = { thrust: 0, turn: 0, brake: false, ...input }
  for (let i = 0; i < duration * fps; i++) sail(boat, controls, islands, 1 / fps)
}

test('the sea boundary preserves bearings and uses the same metric on all approaches', () => {
  const origin = { x: 0, z: 0 }
  assert.deepEqual(limitPoint(origin),origin)
  assert.ok(Number.isFinite(seaEdgeDistance(origin)))
  for (let i=0; i<24; i++) {
    const a = i * Math.PI / 12
    const x = seaRadius.x*Math.cos(a), z = seaRadius.z*Math.sin(a)
    const edge = limitPoint({x:x*3,z:z*3})
    assert.ok(Math.hypot(edge.x-x,edge.z-z)<1e-9)
    const f = 1 - 20 / Math.hypot(x,z)
    const p = {x:x*f,z:z*f}
    assert.deepEqual(limitPoint(p),p)
    assert.ok(Math.abs(seaEdgeDistance(p)-20)<1e-9)
    assert.ok(seaEdgeDistance({x:x*2,z:z*2})<0)
  }
})

test('outbound sailing eases to a stop without bouncing or trapping the stern', () => {
  for (const fps of [20,60,144]) {
    const b = { ...launch(), x:0,z:24-seaRadius.z,yaw:0,vz:-10.4 }
    let lowest = b.z, previous = speed(b)
    for (let i=0;i<fps*10;i++) {
      drive(b,1/fps,forward,[],fps)
      assert.ok(b.z<=lowest && b.z>=-seaRadius.z)
      assert.ok(speed(b)<=previous+1e-9 && previous-speed(b)<6/fps)
      previous = speed(b)
      lowest = b.z
    }
    assert.ok(seaEdgeDistance(b)<.02 && speed(b)<.02)
    drive(b,2,{thrust:-1},[],fps)
    assert.ok(b.vz>3 && seaEdgeDistance(b)>3)
  }
})

test('the current preserves a tangent course and contains diagonal approaches', () => {
  const b = { ...launch(), x:seaRadius.x,z:0,yaw:0,vz:-10.4 }
  drive(b,1,forward)
  assert.ok(b.z<-10 && speed(b)>10 && seaLevel(b)<=1+1e-12)
  drive(b,1,{...forward,turn:-1})
  assert.ok(b.vx < -4 && seaEdgeDistance(b)>2)
  for (const sign of [-1,1]) {
    const boat = { ...launch(), x:0,z:0,yaw:sign*Math.PI/4 }
    drive(boat,35,forward)
    assert.ok(seaLevel(boat)>.85)
    for (let i=0;i<100;i++) {
      drive(boat,.2,forward)
      assert.ok(seaLevel(boat)<=1+1e-12)
    }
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
