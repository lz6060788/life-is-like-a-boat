import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Box3, Vector3 } from 'three'
import { worldPlaces } from '../src/places.ts'
import { createBasalt } from '../src/basalt.ts'
import { createReef } from '../src/reef.ts'
import { createRuins } from '../src/ruins.ts'
import { createWindmill } from '../src/windmill.ts'
import { createShipwreck } from '../src/shipwreck.ts'

test('landmarks stand on their own islands and stay below the shadow ceiling',()=>{
  const v = new Vector3()
  for (const [key,build] of [
    ['windmill',createWindmill],['wreck',createShipwreck],['ruins',createRuins],['caldera',createBasalt],
  ]) {
    const site = worldPlaces.find(p=>p.key===key)
    const root = build(site)
    if (key==='windmill') {
      const sails=root.children[1], start=sails.rotation.z
      root.userData.update(2,1)
      assert.notEqual(sails.rotation.z,start)
    }
    root.updateMatrixWorld()
    const box = new Box3().setFromObject(root)
    assert.ok(box.max.y<15 && box.max.y>2,key)
    root.traverse(m=>{
      if (!m.isMesh) return
      const pos=m.geometry.attributes.position
      for (let i=0;i<pos.count;i++) {
        v.fromBufferAttribute(pos,i).applyMatrix4(m.matrixWorld)
        assert.ok(Number.isFinite(v.y) && site.coast(v.x,v.z)<0,key)
      }
    })
  }
})

test('the table coral garden stays submerged and uses only valid vertex indices',()=>{
  const p=worldPlaces.find(p=>p.key==='gardens')
  const patches=[]
  const mesh=createReef(p.seed,p.radius,p.height,patches,true).children[0]
  const pos=mesh.geometry.attributes.position
  assert.ok(pos.count>20000 && patches.length>0)
  assert.ok(mesh.geometry.index.array.every(i=>i<pos.count))
  for (let i=0;i<pos.count;i++) assert.ok(pos.getY(i)<0)
})
