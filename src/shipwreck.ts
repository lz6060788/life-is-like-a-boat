import * as THREE from 'three'
import type { Island } from './archipelago.ts'

const v = (x: number, y: number, z: number) => new THREE.Vector3(x,y,z)
const oak = 0x573329, cord = 0x593e30, fibre = 0xe7bc7c, iron = 0x3f4643
const planks = [0x915535,0xb47243,0x925634,0xc48a58,0x436f68,0xcc985c]

// Station positions along the keel, half-beam, sheer and surviving courses
// on each side. The missing boards expose the frames through the middle.
const frames = [
  [-4.52,.87,2.15,6,6], [-3.85,1.18,1.99,6,6], [-3.1,1.34,1.82,6,5],
  [-2.34,1.46,1.69,4,2], [-1.52,1.49,1.62,5,1], [-.76,1.51,1.58,3,1],
  [0,1.51,1.56,2,0], [.78,1.47,1.57,1,1], [1.59,1.38,1.62,4,2],
  [2.37,1.24,1.71,6,4], [3.17,.97,1.84,6,6], [3.92,.57,1.99,6,6],
  [4.69,.045,2.21,0,0],
]

export function createShipwreck(isle: Island): THREE.Group {
  // Batch the heeled hull and the loose cargo into one shadow caster.
  const vertices: number[] = [], colors: number[] = []
  const tint = new THREE.Color(), point = new THREE.Vector3()
  const pose = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(.235,.105,0,'YXZ'))
    .setPosition(0,isle.height(0,0)-.31,-.14)
  function vertex(p: THREE.Vector3) {
    point.copy(p).applyMatrix4(pose)
    vertices.push(point.x,point.y,point.z)
    colors.push(tint.r,tint.g,tint.b)
  }
  function face(a: THREE.Vector3,b: THREE.Vector3,c: THREE.Vector3,d: THREE.Vector3,color: number) {
    tint.setHex(color)
    if (!a.equals(b)) { vertex(a); vertex(b); vertex(c) }
    vertex(a); vertex(c); vertex(d)
  }
  const box = new THREE.BoxGeometry(), pole = new THREE.CylinderGeometry(1,1,1,7)
  const up = v(0,1,0), rotation = new THREE.Quaternion(), p = new THREE.Vector3()
  function beam(a: THREE.Vector3,b: THREE.Vector3,r: number,color: number,depth?: number) {
    const axis = b.clone().sub(a)
    const size = v(depth ? 2*r : r,axis.length(),depth ?? r)
    rotation.setFromUnitVectors(up,axis.normalize())
    const center = a.clone().lerp(b,.5)
    const shape = depth ? box : pole
    const pos = shape.getAttribute('position'), index = shape.index!
    tint.setHex(color)
    for (let i=0;i<index.count;i++) {
      vertex(p.fromBufferAttribute(pos,index.getX(i)).multiply(size).applyQuaternion(rotation).add(center))
    }
  }
  function stay(a: THREE.Vector3,b: THREE.Vector3,sag: number) {
    let prev = a
    for (let i=1;i<=8;i++) {
      const t = i/8, next = a.clone().lerp(b,t)
      next.y -= 4*t*(1-t)*sag
      beam(prev,next,.021,cord)
      prev = next
    }
  }

  function hull(i: number,side: number,t: number) {
    const [x,w,h] = frames[i]
    return v(x*(.9+.1*t),h*t,side*w*(1-(1-t)**3))
  }
  for (let i=0;i<frames.length;i++) {
    const [x,w,h,port,starboard] = frames[i]
    for (const side of [-1,1]) {
      const n = side<0 ? port : starboard
      const rib = (t: number) => hull(i,side*.935,t)
      const top = i>2 && i<10 ? .69+.35*Math.abs(Math.sin(4*i+side)) : 1
      for (const [a,b] of [[0,.28],[.28,.59],[.59,top]]) {
        beam(rib(a),rib(b),.082,oak,.15)
      }
      if (i>2 && i<10) beam(rib(top),rib(top+.045),.078,0xd2965d,.146)
      for (let row=0;row<n;row++) {
        const a=row/6, b=(row+1)/6-.009
        const color = row<4 && (i+row)%4===0 ? 0x704330 : planks[row]
        face(hull(i,side,a),hull(i+1,side,a),hull(i+1,side,b),hull(i,side,b),color)
      }
      if (n===6) beam(hull(i,side,1),hull(i+1,side,1),.071,oak)
    }
    if (i<3 || i>=10) {
      beam(v(x,h-.14,-w*.94),v(x,h-.14,w*.94),.072,oak)
      if (i===frames.length-1) continue
      const deck = (t: number) => v(x,h-.064,w*t)
      const end = (t: number) => {
        const [xx,ww,hh] = frames[i+1]
        return v(xx,hh-.064,ww*t)
      }
      for (let j=-4;j<4;j++) {
        if (i===2 && (j===-1 || j===2)) continue
        const a=j*.235, b=a+.222
        face(deck(a),end(a),end(b),deck(b),planks[(j+4)%4])
      }
    }
  }
  for (let j=0;j<6;j++) {
    const a=j/6, b=(j+1)/6-.008
    face(hull(0,-1,a),hull(0,1,a),hull(0,1,b),hull(0,-1,b),planks[j])
  }
  beam(hull(0,-1,1),hull(0,1,1),.08,oak)
  beam(v(4.18,-.12,0),v(4.74,2.42,0),.115,oak)
  beam(v(3.49,1.78,0),v(5.78,2.81,0),.084,0x96552f)

  // A snapped mast, hanging yard and scraps of striped sail. Each torn strip
  // shares its upper edge with the yard but has its own ragged lower edge.
  const mast = (t: number) => v(.62-.89*t,.08+4.76*t,-.64*t)
  beam(mast(0),mast(1),.139,oak)
  for (const side of [-1,1]) {
    beam(mast(.98),mast(side<0 ? 1.11 : 1.06).add(v(side*.098,0,0)),.061,0xc98a4f)
  }
  const yard = (t: number) => mast(.785).add(v((t-.5)*4.08,(t-.5)*.94,.1+(t-.5)*.41))
  beam(yard(0),yard(1),.089,0x83472e)
  for (const t of [.73,.77,.81,.91]) beam(mast(t),mast(t+.025),.155,fibre)
  for (const t of [.05,.92]) stay(mast(.95),yard(t),.145)
  stay(mast(.92),v(5.67,2.76,0),.58)
  stay(mast(.91),hull(0,-1,1),.31)
  const fringe = [.66,.77,.46,.68,.31,.2,.13,.4,.33,.77,.92,.68,.51,.29,.45,.38]
  function sail(u: number,t: number) {
    return yard(u).add(v(.35*t,-2.53*t,1.72*t+.32*Math.sin(Math.PI*t)+.063*t*Math.cos(49*u)))
  }
  const strips = fringe.length-1
  for (let i=0;i<strips;i++) {
    const a=i/strips, b=(i+.97)/strips
    const color = i%5<2 ? 0xc85638 : 0xffe1aa
    const left = (k: number) => sail(a,k*fringe[i]/4)
    const right = (k: number) => sail(b,k*fringe[i+1]/4)
    for (let j=0;j<4;j++) {
      face(left(j),right(j),right(j+1),left(j+1),color)
    }
  }

  function crate(x: number,z: number,angle: number,r: number) {
    pose.makeRotationY(angle).setPosition(x,isle.height(x,z)+r*.67,z)
    beam(v(0,-r,0),v(0,r,0),r,0x9e603b,2*r)
    for (const s of [-1,1]) {
      beam(v(-r,r,r*s),v(r,r,r*s),.038,oak)
      beam(v(r*s,r,-r),v(r*s,r,r),.038,oak)
      beam(v(-r*s,r,-r),v(r*s,r,r),.033,0xe8af67)
      for (const t of [-1,1]) beam(v(r*s,-r,r*t),v(r*s,r,r*t),.042,oak)
    }
  }
  crate(-5.28,.53,.37,.35)
  crate(-4.86,1.39,-.17,.27)
  crate(4.69,-1.03,-.54,.26)
  for (const [x,z,angle,length] of [[-5.19,-1,.62,1.34],[3.88,1.44,-.23,1.83],[5.19,1.09,.61,.92]]) {
    pose.makeRotationY(angle).setPosition(x,isle.height(x,z),z)
    beam(v(0,-.06,0),v(0,.085,0),length/2,0xb27446,.19)
    beam(v(.32*length,-.06,0),v(.32*length,.089,0),.047,iron,.2)
  }
  box.dispose()
  pole.dispose()
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3))
  geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3))
  geo.computeVertexNormals()
  const mesh = new THREE.Mesh(geo,new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide}))
  mesh.castShadow = mesh.receiveShadow = true
  const group = new THREE.Group()
  group.add(mesh)
  return group
}
