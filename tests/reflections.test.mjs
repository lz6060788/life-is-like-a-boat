import test from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Scene, Texture } from 'three'
import { createBoat } from '../src/boat.ts'
import { createBeach } from '../src/beach.ts'
import { createLighthouse } from '../src/lighthouse.ts'
import { createStilts } from '../src/stilts.ts'
import { createReflections } from '../src/reflections.ts'

function setup() {
  const scene = new Scene()
  const camera = new PerspectiveCamera(29,1,1,800)
  camera.position.set(0,45,44)
  camera.lookAt(0,0,0)
  camera.updateMatrixWorld()
  const batch = createReflections(new Texture(),new Texture(),new Texture())
  function render(night) {
    scene.updateMatrixWorld()
    batch.update(scene,camera,0,false,night)
    return batch.mesh.geometry.instanceCount
  }
  return { scene, camera, render, lamps:batch.mesh.geometry.attributes.lamp }
}

test('the stern reflection follows boat scale, position and yaw, then fades with its lamp', () => {
  const {scene,render,lamps} = setup()
  const boat = createBoat()
  scene.add(boat.root)
  boat.root.position.set(5,0,12)
  boat.root.scale.setScalar(1.16)
  boat.animate(0,0,0,1)
  assert.equal(render(1),1)
  const offset = lamps.getZ(0)-12, full = lamps.getW(0)
  assert.ok(offset>2 && full>0)
  boat.root.rotation.y = Math.PI/2
  boat.animate(0,0,0,.4)
  assert.equal(render(.4),1)
  assert.ok(Math.abs(lamps.getX(0)-5-offset)<1e-5)
  assert.equal(lamps.getZ(0),12)
  assert.ok(lamps.getW(0)>0 && lamps.getW(0)<full)
  boat.animate(0,0,0,0)
  assert.equal(render(0),0)
})

test('the rotating beacon changes the reflected light and unloaded lamps leave no trails', () => {
  const {scene,render,lamps} = setup()
  const beacon = createLighthouse(), village = createStilts()
  scene.add(beacon,village)
  village.position.x = 70
  village.userData.update(0,1)
  beacon.userData.update(0,1)
  assert.equal(render(1),5)
  const bright = lamps.getW(0)
  beacon.userData.update(Math.PI/(2*.83),1)
  assert.equal(render(1),5)
  assert.ok(lamps.getW(0)<bright*.5)
  scene.remove(beacon)
  assert.equal(render(1),4)
  assert.ok(lamps.getX(0)>60)
  village.visible = false
  assert.equal(render(1),0)
})

test('the beach fire and pier lamps follow paused time changes', () => {
  const {scene,render} = setup()
  const beach = createBeach((x,z)=>-.16*z+.01*x)
  scene.add(beach)
  const fire = beach.children.find(child=>child.userData.update)
  assert.equal(fire.visible,false)
  beach.userData.update(8,1)
  assert.equal(render(1),2)
  assert.equal(fire.visible,true)
  const {geometry,material} = fire.children[0]
  assert.ok(material.uniforms.power.value>0)
  assert.ok(geometry.index.array.every(i=>i<geometry.attributes.position.count))
  beach.userData.update(8,0)
  assert.equal(render(0),0)
  assert.equal(fire.visible,false)
  assert.equal(material.uniforms.power.value,0)
})
