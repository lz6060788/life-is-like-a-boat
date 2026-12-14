import test from 'node:test'
import assert from 'node:assert/strict'
import { Scene, Texture } from 'three'
import { Daylight, times } from '../src/daylight.ts'
import { launch } from '../src/sailing.ts'
import { createWake } from '../src/wake.ts'
import { createWildlife, previewAt } from '../src/wildlife/index.ts'

test('changing light while paused reveals jelly halos without moving the bells', () => {
  const boat = launch()
  const animals = createWildlife(new Scene(),[],previewAt(boat,'jellies'),13)
  const sky = new Daylight('day')
  for (let i=0;i<120;i++) animals.update(.05,boat,sky)
  const [bells,halo] = animals.swimmers.getObjectByName('jellies').children
  const position = bells.geometry.attributes.position
  const version = position.version
  assert.equal(halo.visible,false)
  assert.equal(bells.material.uniforms.night.value,0)
  sky.hold(times.night)
  animals.update(0,boat,sky)
  assert.equal(position.version,version)
  assert.equal(halo.visible,true)
  assert.equal(bells.material.uniforms.night.value,1)
  const colour = halo.instanceColor.array.slice()
  assert.ok(colour.some(c=>c>0))
  for (let i=0;i<6;i++) animals.update(.05,boat,sky)
  assert.notDeepEqual(halo.instanceColor.array,colour)
  sky.hold(times.day)
  animals.update(0,boat,sky)
  assert.equal(halo.visible,false)
  let disposed = false
  halo.addEventListener('dispose',()=>{ disposed = true })
  animals.reset()
  assert.ok(disposed)
})

test('a night wake changes with daylight and disappears after stopping', () => {
  const map = new Texture()
  const wake = createWake(map)
  const b = { ...launch(), x:0, z:0, yaw:0, vx:0, vz:-7 }
  for (let i=0;i<45;i++) {
    b.z -= .35
    wake.update(b,i*.05,1)
  }
  const {mesh} = wake
  assert.equal(mesh.visible,true)
  assert.equal(mesh.material.uniforms.glow.value,1)
  wake.update(b,2.2,0)
  assert.equal(mesh.material.uniforms.glow.value,0)
  assert.equal(mesh.visible,true)
  b.vz = 0
  wake.update(b,2.25,1)
  assert.equal(mesh.visible,true)
  for (let i=46;i<=106;i++) wake.update(b,i*.05,1)
  assert.equal(mesh.visible,false)
  wake.reset()
  mesh.geometry.dispose()
  mesh.material.dispose()
  map.dispose()
})
