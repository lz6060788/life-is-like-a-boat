import test from 'node:test'
import assert from 'node:assert/strict'
import { DirectionalLight, PerspectiveCamera, Vector3 } from 'three'
import { fitSun } from '../src/sun.ts'
import { Daylight, times } from '../src/daylight.ts'
import { placesAt } from '../src/places.ts'
import { launch, sail } from '../src/sailing.ts'

test('no visible seabed reaches the four square boundaries of a tile', () => {
  // Even the palest possible noise in the ocean shader reaches blue by 8.3 / .81.
  const blueDepth = 8.3 / .81
  for (let i = -5; i <= 5; i++) for (let j = -5; j <= 5; j++) {
    for (const place of placesAt(i,j)) {
      const r = place.radius - .5
      for (let v = -r; v <= r; v += .5) {
        for (const edge of [-r,r]) {
          assert.ok(place.height(v,edge) < -blueDepth, place.key + ' Z edge')
          assert.ok(place.height(edge,v) < -blueDepth, place.key + ' X edge')
        }
      }
    }
  }
})

function setupCamera(sun, x, z, aspect, zoom, axis) {
  const camera = new PerspectiveCamera(29, aspect, 1, 1000)
  const distance = Math.max(57.6, Math.min(105, 89/aspect))*zoom / (2*Math.tan(29*Math.PI/360))
  const pitch = zoom < .5 ? .72 : zoom > 1 ? .98 : .859
  camera.position.set(x, Math.sin(pitch)*distance, z+Math.cos(pitch)*distance)
  camera.lookAt(x,0,z)
  const range = fitSun(sun,camera,axis)
  sun.updateMatrixWorld()
  sun.target.updateMatrixWorld()
  sun.shadow.updateMatrices(sun)
  return {camera,range}
}

test('shadows cover the viewport, from reef floor to tower, while moving and zooming', () => {
  const sun = new DirectionalLight()
  for (const moment of Object.keys(times)) {
    const {axis} = new Daylight(moment).light
    checkCoverage(sun,axis)
  }
})

function checkCoverage(sun,axis) {
  for (const aspect of [390/844, 1319/1025, 16/9, 21/9]) {
    for (const zoom of [.29,1,1.68]) {
      for (const [x,z] of [[0,3.6],[-42,4],[68,14],[-730.6,1103.8]]) {
        const { camera, range } = setupCamera(sun,x,z,aspect,zoom,axis)
        for (const u of [-1,1]) for (const v of [-1,1]) {
          const ray = new Vector3(u,v,.5).unproject(camera).sub(camera.position)
          for (const y of [-5,0,12]) {
            const p = camera.position.clone().addScaledVector(ray, (y-camera.position.y)/ray.y)
            assert.ok(Math.hypot(p.x - x, p.z - z) <= range + 1e-5)
            const clip = p.project(sun.shadow.camera)
            assert.ok([clip.x, clip.y, clip.z].every(c => Math.abs(c) < 1), 'shadow clipped')
          }
        }
      }
    }
  }
}

test('a camera pan moves a fixed point by whole shadow texels', () => {
  const sun = new DirectionalLight()
  sun.shadow.mapSize.setScalar(3072)
  const samples = [-42,-41.951,-41.003, -40.286].map(x => {
    setupCamera(sun,x,4,16/9,1)
    return new Vector3(20,1,-7).project(sun.shadow.camera).multiplyScalar(1536)
  })
  for (const p of samples.slice(1)) {
    const delta = p.sub(samples[0])
    for (const v of [delta.x,delta.y]) assert.ok(Math.abs(v - Math.round(v)) < 1e-6)
  }
})

test('the south passage stays clear from spawn to the far side of the arch', () => {
  const places = placesAt(0,0)
  const b = { ...launch(), yaw: Math.PI }
  for (let i=0; i<600; i++) sail(b, {thrust:1,turn:0,brake:false}, places, 1/60)
  const arch = places.find(p => p.landmark === 'arch')
  assert.ok(b.z > arch.z + 12)
  assert.ok(Math.abs(b.x - arch.x) < .2)
})

test('boat stops against hard structures, while dolphins leave the water open', () => {
  for (const place of placesAt(0,0)) {
    if (!place.landmark) continue
    const x = place.x + (place.landmark === 'arch' ? 7 : 0)
    const b = { ...launch(), x, z:place.z+15, yaw:0 }
    for (let i=0; i<300; i++) sail(b, {thrust:1,turn:0,brake:false}, [place], 1/60)
    if (place.landmark === 'dolphins') assert.ok(b.z < place.z-15)
    else assert.ok(b.z > place.z, place.landmark)
  }
})
