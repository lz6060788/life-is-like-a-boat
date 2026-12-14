import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cellSize, islandAt } from '../src/archipelago.ts'
import { launch, sail } from '../src/sailing.ts'

const speed = boat => Math.hypot(boat.vx, boat.vz)
const forward = { thrust: 1 }
function drive(boat, duration, input, islands = [], fps = 60) {
  const controls = { thrust: 0, turn: 0, brake: false, ...input }
  for (let i = 0; i < duration * fps; i++) sail(boat, controls, islands, 1 / fps)
}

test('revisiting distant cells in a different order reproduces their geography', () => {
  function sample(i, j) {
    const island = islandAt(i, j)
    if (!island) return null
    const { coast, height, ...details } = island
    const terrain = []
    for (let x = -island.radius; x < island.radius; x += 3) {
      const z = x / 2
      const d = coast(x, z), y = height(x, z)
      assert.ok(Number.isFinite(d) && Number.isFinite(y))
      assert.ok(d * y <= 0, 'land must be above the waterline')
      terrain.push([d, y])
    }
    return { ...details, terrain }
  }
  const cells = Array.from({ length: 41 }, (_, i) => [17 * (i - 20), -39 * (i - 20)])
  const visited = cells.map(([i,j]) => sample(i,j))
  assert.ok(visited.includes(null), 'leave some stretches of open ocean')
  const islands = visited.filter(Boolean)
  assert.ok(islands.some(isle => isle.x < -100 * cellSize))
  assert.ok(islands.some(isle => isle.x > 100 * cellSize))
  assert.ok(new Set(islands.map(isle => isle.radius)).size > 2)
  assert.deepEqual(cells.reverse().map(([i,j]) => sample(i,j)), visited.reverse())
})

test('a southerly heading from spawn clears the lagoon without touching land', () => {
  const home = islandAt(0, 0)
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
const offshore = { x: -8 * cellSize, z: 7 * cellSize, radius: 40, coast: () => 20, rocks: [] }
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
