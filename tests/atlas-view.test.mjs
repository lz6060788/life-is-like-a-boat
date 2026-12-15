import test from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Vector3 } from 'three'
import { seaRadius, sailingLimit } from '../src/sea-bounds.ts'
import { anchored, bounds, cameraFocus, cameraPose, constrainView, followPose, project } from '../src/atlas-view.ts'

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

test('pan, zoom and coordinate jumps stop at all four edges, with centred chart padding',()=>{
  for (const [w,h] of viewports) for (const detail of [true,false]) {
    const [min,max] = bounds(w,h,detail)
    for (const scale of [min,Math.sqrt(min*max),max]) {
      for (const i of [-1,1]) for (const j of [-1,1]) {
        const view = constrainView({x:i*1e5,z:j*1e5,scale},w,h,detail)
        const corner = project(view,w,h,detail,i>0?w:0,j>0?h:0)
        if (!detail && w/scale>2*seaRadius.x) close(view.x,0)
        else assert.ok(Math.abs(corner.x)<seaRadius.x+1e-7)
        if (!detail && h/scale>2*seaRadius.z) close(view.z,0)
        else close(corner.z,j*seaRadius.z)
      }
    }
  }
})

test('at the sailing limits all sea rays stay inside the map and the hull stays in view',()=>{
  for (const [w,h] of viewports) for (const zoom of [.29,1,1.68]) {
    const aspect=w/h, {pitch,distance}=followPose(zoom,aspect)
    for (const i of [-1,1]) for (const j of [-1,1]) {
      const boat={x:i*sailingLimit.x,z:j*sailingLimit.z}
      const center=cameraFocus(boat,aspect,pitch,distance)
      const camera=new PerspectiveCamera(29,aspect,1,distance*3)
      camera.position.set(center.x,distance*Math.sin(pitch),center.z+distance*Math.cos(pitch))
      camera.lookAt(center.x,0,center.z)
      camera.updateMatrixWorld()
      for (const u of [-1,1]) for (const v of [-1,1]) {
        const ray=new Vector3(u,v,.5).unproject(camera).sub(camera.position)
        const p=camera.position.clone().addScaledVector(ray,-camera.position.y/ray.y)
        assert.ok(Math.abs(p.x)<=seaRadius.x+1e-7 && Math.abs(p.z)<=seaRadius.z+1e-7)
        for (const y of [0,5]) {
          const clip=new Vector3(boat.x+u*2.6,y,boat.z+v*2.6).project(camera)
          assert.ok(Math.abs(clip.x)<1 && Math.abs(clip.y)<1)
        }
      }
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
