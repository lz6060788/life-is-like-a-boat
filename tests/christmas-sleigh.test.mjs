import test from 'node:test'
import assert from 'node:assert/strict'
import { Box3, PerspectiveCamera, Vector3 } from 'three'
import { followPose } from '../src/atlas-view.ts'
import { createChristmasSleigh } from '../src/christmas-sleigh.ts'

test('the sleigh stays below the shadow ceiling and circles clear of the lagoon', () => {
  const {group, update} = createChristmasSleigh()
  const bounds = new Box3()
  for (let t=0; t<42; t+=.25) {
    update(t, t/42)
    group.updateMatrixWorld()
    group.traverse(part => {
      if (part.isInstancedMesh) part.computeBoundingBox()
    })
    bounds.setFromObject(group)
    assert.ok(bounds.min.y > 4 && bounds.max.y < 15)
    assert.ok(bounds.distanceToPoint(new Vector3(0, 8, 0)) > 14)
  }
})

test('the opening pass is in the foreground, clear of the boat and bottom controls', () => {
  const {group, update} = createChristmasSleigh()
  update(3.4, 1)
  group.updateMatrixWorld()
  for (const aspect of [16/9, 390/844]) {
    const camera = new PerspectiveCamera(29, aspect, 1, 800)
    const {pitch,distance} = followPose(1, aspect)
    camera.position.set(0, Math.sin(pitch)*distance, 3.6+Math.cos(pitch)*distance)
    camera.lookAt(0,0,3.6)
    camera.updateMatrixWorld()
    const point = new Vector3(), screen = new Box3()
    group.traverse(m => {
      if (!m.isMesh || m.isInstancedMesh) return
      const positions = m.geometry.attributes.position
      for (let i=0;i<positions.count;i++) {
        screen.expandByPoint(point.fromBufferAttribute(positions,i).applyMatrix4(m.matrixWorld).project(camera))
      }
    })
    assert.ok(screen.min.x > -1 && screen.max.x < 1)
    assert.ok(screen.min.y > -.78 && screen.max.y < -.14)
  }
})
