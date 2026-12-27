import test from 'node:test'
import assert from 'node:assert/strict'
import { Box3, PerspectiveCamera, Texture } from 'three'
import { createBoat } from '../src/boat.ts'
import { createChristmasHarbor } from '../src/christmas.ts'
import { createBeach } from '../src/beach.ts'
import { createGroves } from '../src/groves.ts'
import { makeHome, makeIsland } from '../src/archipelago.ts'
import { createWindmill } from '../src/windmill.ts'
import { createLighthouse } from '../src/lighthouse.ts'
import { createStilts } from '../src/stilts.ts'
import { createSnow } from '../src/snow.ts'
import { followPose } from '../src/atlas-view.ts'

test('switching back restores the original boat and reuses the festive rig on the next visit', () => {
  const boat = createBoat()
  function visible() {
    boat.animate(3, 6, .35, 1)
    const meshes = new Map()
    boat.root.traverseVisible(m => {
      if (!m.isMesh) return
      meshes.set(m.uuid, { geometry: m.geometry.uuid, material: m.material.uuid, map: m.material.map?.uuid })
    })
    return meshes
  }
  const original = visible()
  boat.setChristmas(true)
  const festive = visible()
  assert.ok(festive.size > original.size)
  for (const [id, mesh] of original) assert.equal(festive.get(id).geometry, mesh.geometry)
  assert.ok([...original].some(([id, mesh]) =>
    festive.get(id).map && festive.get(id).material !== mesh.material))

  for (const enabled of [true, false, false, true, false]) {
    boat.setChristmas(enabled)
    assert.deepEqual(visible(), enabled ? festive : original)
  }
})

test('the Christmas harbor stays inside the shadow volume and its lights brighten at night', () => {
  const { group, update, sleigh } = createChristmasHarbor()
  const bounds = new Box3().setFromObject(group)
  assert.ok(bounds.max.y > 2 && bounds.max.y < 15)
  group.traverse(m => {
    if (!m.isMesh) return
    const { attributes, index } = m.geometry
    assert.ok(attributes.position.array.every(Number.isFinite))
    if (index) assert.ok(index.array.every(i => i < attributes.position.count))
  })
  const glow = group.children.find(m => m.userData.reflections?.length)
  update(4, 0)
  const daylight = glow.material.uniforms.strength.value
  update(4, 1)
  assert.ok(glow.visible && glow.material.uniforms.strength.value > daylight)
  const launch = sleigh.clone()
  update(10, 1)
  assert.ok(sleigh.distanceTo(launch) > 10)
  group.visible = false
  update(11, 1)
  group.visible = true
  update(300, 1)
  assert.deepEqual(sleigh,launch)
})

test('landmark lights follow the clock, disappear in summer and reuse their bulbs', () => {
  const cape = makeIsland('windmill')
  const bare = cape.sites.find(s => !s.palms)
  for (const group of [createLighthouse(), createStilts(), createWindmill(cape),
    createGroves([bare], cape.height, true)]) {
    function strands() {
      const lights = []
      group.traverseVisible(m => {
        if (m.geometry?.attributes.bulb) lights.push(m)
      })
      return lights
    }
    assert.equal(strands().length,0)
    group.userData.setChristmas(true)
    group.userData.update(11,.8)
    const winter = strands()
    assert.ok(winter.length)
    for (const m of winter) {
      assert.equal(m.material.uniforms.clock.value,11)
      assert.equal(m.material.uniforms.night.value,.8)
    }
    group.userData.setChristmas(false)
    group.userData.update(15,0)
    assert.equal(strands().length,0)
    group.userData.setChristmas(true)
    assert.deepEqual(strands().map(m=>m.uuid),winter.map(m=>m.uuid))
  }
})

test('returning to the same season reuses the trees and beach furniture', () => {
  const home = makeHome()
  const beach = createBeach((x,z) => home.height(x + home.pier.x, z + home.pier.z))
  const groves = createGroves(home.sites, home.height)
  for (const group of [groves, beach]) {
    const visible = () => group.children.filter(m => m.visible).map(m => m.uuid)
    const summer = visible()
    group.userData.setChristmas(true)
    const winter = visible(), count = group.children.length
    assert.notDeepEqual(winter, summer)
    group.userData.setChristmas(false)
    assert.deepEqual(visible(), summer)
    group.userData.setChristmas(true)
    assert.deepEqual(visible(), winter)
    assert.equal(group.children.length, count)
  }
})

test('zooming offshore keeps the snow field aligned after hours of wind', () => {
  const camera = new PerspectiveCamera(29, 16 / 9, 1, 800)
  const motion = {matches: false}
  const snow = createSnow(new Texture(), new Texture(), motion)
  const {offset, field, clock} = snow.mesh.material.uniforms
  function frame(x, zoom, time) {
    const {pitch, distance} = followPose(zoom, camera.aspect)
    camera.position.set(x, Math.sin(pitch)*distance, -218 + Math.cos(pitch)*distance)
    camera.lookAt(x, 0, -218)
    camera.updateMatrixWorld()
    snow.update(camera, time, 1, false, 720)
    return offset.value.clone()
  }
  frame(350, 1, 0)
  const windy = frame(350, 1, 7200)
  assert.ok(windy.length() > 0)
  const close = frame(350, .3, 7200)
  assert.ok(close.distanceTo(windy) < 1e-10)
  assert.ok(Math.abs(frame(351, .3, 7200).x - close.x + 1 / field.value.z) < 1e-10)
  const count = snow.mesh.geometry.drawRange.count
  motion.matches = true
  frame(351, .3, 7201)
  assert.ok(snow.mesh.geometry.drawRange.count < count)
  assert.equal(clock.value, 7200.32)
})
