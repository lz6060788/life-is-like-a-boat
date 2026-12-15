import test from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Vector3 } from 'three'
import { seaRadius } from '../src/sea-bounds.ts'
import { anchored, bounds, cameraPose, project } from '../src/atlas-view.ts'

const viewports = [[1440,900],[320,980],[980,320],[390,844],[320,320],[2560,540]]
const close = (actual,expected) =>
  assert.ok(Math.abs(actual-expected)<1e-7,actual+' differs from '+expected)

test('the atlas keeps the span limits through rotation and narrow layouts', () => {
  for (const [w,h] of viewports) for (const detail of [true,false]) {
    const [min,max] = bounds(w,h,detail)
    if (detail) close(Math.max(w,h)/min,220)
    else {
      assert.ok(2*seaRadius.x*min<=w)
      assert.ok(2*seaRadius.z*min<=h)
    }
    close(Math.min(w,h)/max,detail ? 14 : 48)
    const view = { x:-450.2,z:103.7,scale:min }
    assert.deepEqual(project(view,w,h,detail,w/2,h/2),{ x:view.x,z:view.z })
    const east = project(view,w,h,detail,w/2+1,h/2)
    close(east.x-view.x,1/min)
    close(east.z,view.z)
    assert.ok(project(view,w,h,detail,w/2,0).z<view.z)
    assert.ok(project(view,w,h,detail,w/2,h).z>view.z)
  }
  for (const [w,h] of [[0,0],[10,1800],[3000,20]]) {
    const [min,max] = bounds(w,h,true)
    assert.ok(min>0 && min<=max)
  }
})

test('dragging and wheel or pinch zoom hold the same chart point, even at either limit', () => {
  for (const [w,h] of viewports) for (const detail of [true,false]) {
    const [min,max] = bounds(w,h,detail)
    let view = { x:-1738.5,z:884.8,scale:Math.sqrt(min*max) }
    const anchor = project(view,w,h,detail,.28*w,.33*h)
    for (const [u,v,scale] of [[.7,.8,view.scale],[0,0,max*5],[1,1,min*.01],[.1,.85,max*.55]]) {
      view = anchored(view,w,h,detail,anchor,w*u,h*v,scale)
      close(view.scale,Math.max(min,Math.min(max,scale)))
      const result = project(view,w,h,detail,w*u,h*v)
      close(result.x,anchor.x)
      close(result.z,anchor.z)
    }
  }
})

test('3D picks agree with Three.js at every corner and include the entire coastal height range', () => {
  for (const [w,h] of viewports) {
    const [min,max] = bounds(w,h,true)
    for (const scale of [min,Math.sqrt(min*max),max]) {
      const view = { x:1333,z:-917.5,scale }
      const {pitch,distance,near,far} = cameraPose(view,w,h)
      const camera = new PerspectiveCamera(29,w/h,near,far)
      camera.position.set(view.x,distance*Math.sin(pitch),view.z+distance*Math.cos(pitch))
      camera.lookAt(view.x,0,view.z)
      camera.updateMatrixWorld()
      for (const u of [-1,-.3,0,1]) for (const v of [-1,0,.75,1]) {
        const ray = new Vector3(u,v,.5).unproject(camera).sub(camera.position)
        for (const y of [-10.3,0,15]) {
          const point = camera.position.clone().addScaledVector(ray,(y-camera.position.y)/ray.y)
          if (y===0) {
            const pick = project(view,w,h,true,w*(1+u)/2,h*(1-v)/2)
            close(pick.x,point.x)
            close(pick.z,point.z)
          }
          assert.ok(Math.abs(point.project(camera).z)<1,'coast clipped')
        }
      }
    }
  }
})
