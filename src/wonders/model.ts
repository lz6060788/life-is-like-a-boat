import * as THREE from 'three'
import { submergedY } from './banks.ts'

export const V = THREE.Vector3

// Bake local transforms and vertex colours into one faceted mesh per site.
// Work in metres until the last step so footings follow the physical bed.
export function sculpture() {
  const vertices:number[] = [], colors:number[] = []
  const tint = new THREE.Color()
  function add(shape:THREE.BufferGeometry,color:number) {
    tint.setHex(color)
    const p = shape.getAttribute('position')
    const index = shape.getIndex()
    for (let j=0;j<(index?.count ?? p.count);j++) {
      const i = index ? index.getX(j) : j
      vertices.push(p.getX(i),submergedY(p.getY(i)),p.getZ(i))
      colors.push(tint.r,tint.g,tint.b)
    }
    shape.dispose()
  }
  function pebble(p:THREE.Vector3,x:number,y:number,z:number,color:number,spin=0) {
    add(new THREE.DodecahedronGeometry().scale(x,y,z).rotateY(spin).translate(p.x,p.y,p.z),color)
  }
  function rod(a:THREE.Vector3,b:THREE.Vector3,r:number,s:number,color:number,n=7) {
    const top = new V().subVectors(b,a)
    const tube = new THREE.CylinderGeometry(s,r,top.length(),n)
    tube.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new V(0,1,0),top.normalize()))
    const mid = a.clone().lerp(b,.5)
    add(tube.translate(mid.x,mid.y,mid.z),color)
  }
  function mesh() {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3))
    g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3))
    g.computeVertexNormals()
    const m = new THREE.Mesh(g,new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide}))
    m.receiveShadow=true
    return m
  }
  return { add,pebble,rod,mesh }
}

// Reusable for the little moving highlights in a spring, spindrift or a school.
export function motes(count:number,hex:number,shape:THREE.BufferGeometry=new THREE.IcosahedronGeometry(1)) {
  const mesh = new THREE.InstancedMesh(shape,new THREE.MeshBasicMaterial({color:hex}),count)
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  mesh.frustumCulled=false
  const obj = new THREE.Object3D()
  return {mesh, animate(time:number,pose:(o:THREE.Object3D,i:number,t:number)=>void) {
    for (let i=0;i<count;i++) {
      pose(obj,i,time)
      obj.updateMatrix()
      mesh.setMatrixAt(i,obj.matrix)
    }
    mesh.instanceMatrix.needsUpdate=true
  }}
}
