import * as THREE from 'three'
import type { Island } from './archipelago.ts'
import { seasonalLights } from './christmas-lights.ts'
import { lanterns } from './lanterns.ts'
import { randomFrom } from './noise.ts'

const vec = (x: number, y: number, z: number) => new THREE.Vector3(x,y,z)
const up = vec(0,1,0)
const cube = new THREE.BoxGeometry()
const corners = cube.index!, boxPoints = cube.getAttribute('position')
const pebble = new THREE.IcosahedronGeometry().getAttribute('position')
const grain = new THREE.OctahedronGeometry().getAttribute('position')
const pole = (sides: number) => new THREE.CylinderGeometry(1,1,1,sides)
const poles = {4:pole(4),6:pole(6),8:pole(8),12:pole(12),20:pole(20)}
const oak = 0x724736, walnut = 0x482f2a, linen = 0xffedc2, glass = 0x224656

// The mill and hillside share one mesh. Only the four sails and hub turn.
function batch(panes: number[]) {
  const vertices: number[] = [], colors: number[] = []
  const color = new THREE.Color(), vertex = new THREE.Vector3()
  let current = -1
  function put(p: THREE.Vector3, tint: number) {
    if (tint === glass) {
      panes.push(p.x,p.y,p.z)
      return
    }
    vertices.push(p.x,p.y,p.z)
    if (tint!==current) {
      color.setHex(tint)
      current = tint
    }
    colors.push(color.r,color.g,color.b)
  }
  function face(tint: number, a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d?: THREE.Vector3) {
    put(a,tint); put(b,tint); put(c,tint)
    if (d) { put(a,tint); put(c,tint); put(d,tint) }
  }
  function box(p: THREE.Vector3, w: number, h: number, d: number, tint: number, angle = 0) {
    const rotation = new THREE.Quaternion().setFromAxisAngle(up,angle)
    for (let i=0;i<corners.count;i++) {
      const j = corners.getX(i)
      put(vertex.set(boxPoints.getX(j)*w,boxPoints.getY(j)*h,boxPoints.getZ(j)*d).applyQuaternion(rotation).add(p),tint)
    }
  }
  function tuft(p: THREE.Vector3, r: number, h: number, tint: number) {
    const shape = r<.15 ? grain : pebble
    for (let i=0;i<shape.count;i++) {
      put(vertex.set(shape.getX(i)*r,shape.getY(i)*h,shape.getZ(i)*r).add(p),tint)
    }
  }
  function beam(a: THREE.Vector3, b: THREE.Vector3, r: number, tint: number, top = r, sides: keyof typeof poles = 6) {
    const axis = b.clone().sub(a)
    const length = axis.length()
    const rotation = new THREE.Quaternion().setFromUnitVectors(up,axis.normalize())
    const shape = poles[sides]
    const points = shape.getAttribute('position')
    const center = a.clone().lerp(b,.5)
    for (let i=0;i<shape.index!.count;i++) {
      const j = shape.index!.getX(i), y = points.getY(j), radius = y>0 ? top : r
      put(vertex.set(points.getX(j)*radius,y*length,points.getZ(j)*radius).applyQuaternion(rotation).add(center),tint)
    }
  }
  function mesh() {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3))
    geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3))
    geometry.computeVertexNormals()
    const result = new THREE.Mesh(geometry,new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide}))
    result.castShadow = result.receiveShadow = true
    return result
  }
  return { box, face, beam, tuft, mesh }
}

export function createWindmill(isle: Island): THREE.Group {
  const root = new THREE.Group()
  const rand = randomFrom(isle.seed+93)
  const lights = lanterns(glass)
  const fixed = batch(lights.panes), rotor = batch(lights.panes)
  const base = isle.height(0,0), yaw = -.38
  root.position.y = base
  root.rotation.y = yaw
  const polar = (a:number,r:number,y:number) => vec(r*Math.sin(a),y,r*Math.cos(a))
  function ground(a:number,r:number) {
    const p = polar(a+yaw,r,0)
    return polar(a,r,isle.height(p.x,p.z)-base)
  }

  // Whitewashed taper, stone plinth and overlapping courses of terracotta.
  const tier = (y:number,h:number,r:number,s:number,tint:number) =>
    fixed.beam(vec(0,y,0),vec(0,y+h,0),r,tint,s,20)
  tier(-.76,1.19,2.11,2.04,0xa68b71)
  tier(.43,.14,2.07,2.07,0xf2d3a6)
  tier(.57,5.47,1.97,1.39,0xfff4d9)
  tier(5.87,.22,1.48,1.76,oak)
  tier(6.09,.11,1.87,1.87,walnut)
  for (let i=0;i<7;i++) {
    const r = 1.87-i*.24
    tier(6.2+i*.254,.273,r,r-.29,[0xcd4e33,0xe25f3f,0xd65232][i%3])
  }
  tier(7.94,.17,.22,.15,walnut)
  fixed.tuft(vec(0,8.2,0),.19,.19,0xeaa13c)

  const door = .64
  fixed.box(polar(door,1.91,1.17),1.12,1.89,.31,oak,door)
  fixed.box(polar(door,2.06,1.16),.9,1.79,.052,0x257777,door)
  fixed.box(polar(door,2.04,2.15),1.31,.12,.5,walnut,door)
  fixed.tuft(polar(door+.14,2.12,1.12),.075,.075,0xe5a136)
  for (const [a,y] of [[-.91,1.72],[1.89,1.72],[-1.48,4.33],[.74,4.33],[2.65,4.33]]) {
    const r = 1.97-(y-.57)*.106
    fixed.box(polar(a,r,y),.63,.94,.18,walnut,a)
    fixed.box(polar(a,r+.093,y),.49,.8,.04,glass,a)
    fixed.box(polar(a,r+.13,y),.55,.056,.047,linen,a)
    fixed.box(polar(a,r+.13,y),.048,.81,.047,linen,a)
    fixed.box(polar(a,r+.097,y-.48),.87,.11,.32,0xe3b571,a)
    for (const side of [-1,1]) fixed.box(polar(a+side*.45/r,r+.049,y),.23,.89,.09,0x368783,a)
    lights.light(polar(a,r+.17,y),1.42,.4)
  }
  for (let i=0;i<13;i++) {
    const a = door+.08*Math.sin(i*.39), r = 2.21+.385*i
    const stone = ground(a,r)
    stone.y += i===0 ? -.045 : -.192
    fixed.box(stone,1.22-.03*i,.53,.39,i%3 ? 0xe7ce9e : 0xd3b695,a-.09*rand())
  }

  // Fence rails, wheat and poppies follow the slope independently of the plinth.
  const posts: THREE.Vector3[] = []
  for (const [start,end] of [[-1.94,.26],[1.04,2.33]]) {
    const count = Math.ceil(6*(end-start)/1.36)
    let last: THREE.Vector3 | undefined
    for (let i=0;i<=count;i++) {
      const post = ground(start+(end-start)*i/count,6.26+.09*Math.sin(i))
      posts.push(post)
      fixed.box(post.clone().addScaledVector(up,.29),.13,1.02,.13,oak)
      fixed.box(post.clone().addScaledVector(up,.79),.15,.085,.15,linen)
      if (last) for (const h of [.31,.65]) {
        fixed.beam(last.clone().addScaledVector(up,h),post.clone().addScaledVector(up,h),.063,0xe6cb99,.063,4)
      }
      last = post
    }
    for (let row=0;row<8;row++) {
      const r = 3.15+row*.38
      for (let a=start+.04;a<end-.04;a+=.14/r) {
        const p = ground(a,r+rand()*.18)
        const tip = p.clone().add(vec(.1+rand()*.08,.45+rand()*.25,rand()*.12))
        const straw = [0xcb912d,0xebab3e,0xf7c356,0xe9a435][Math.floor(rand()*4)]
        for (const side of [vec(.136,0,0),vec(0,0,.136)]) {
          fixed.face(straw,p.clone().sub(side),tip,p.clone().add(side))
        }
        fixed.tuft(tip,.061,.144,rand()<.5 ? 0xffdc74 : 0xf5bd46)
      }
    }
  }
  for (const [a,r] of [[-2,3.4],[-1.46,6.67],[-.63,6.6],[.15,2.54],[.36,4.62],[.93,5.84],[1.29,2.5],[2.16,6.5]]) {
    for (let i=0;i<27;i++) {
      const p = ground(a+(rand()-.5)*1.53/r,r+(rand()-.5)*.72)
      const h = .13+.22*rand()
      fixed.tuft(p,.17+rand()*.17,h*1.19,rand()<.5 ? 0x689037 : 0x85ad40)
      if (i%2) fixed.tuft(p.addScaledVector(up,h),.111,.076,i%3 ? 0xff5632 : linen)
    }
  }

  // Ribs carry a slightly bowed linen sail, with a red stripe by each tip.
  const tilt = -.17
  const hub = vec(0,5.83,2.47)
  const axis = vec(0,-Math.sin(tilt),Math.cos(tilt))
  fixed.beam(hub.clone().addScaledVector(axis,-1.52),hub,.18,walnut)
  root.add(fixed.mesh())
  for (let i=0;i<4;i++) {
    const a = i*Math.PI/2
    const point = (u:number,v:number,z:number) =>
      vec(u*Math.cos(a)-v*Math.sin(a),u*Math.sin(a)+v*Math.cos(a),z)
    rotor.beam(point(0,0,0),point(0,4.84,0),.12,oak,.066,8)
    const rib = (j:number,f:number) => point((.57+j*.053)*f,1.2+j*.45,-.17*f+.08*Math.sin(f*Math.PI))
    for (let j=0;j<=8;j++) {
      rotor.beam(rib(j,-.14),rib(j,1.09),.041,oak)
      if (!j) continue
      rotor.beam(rib(j-1,1),rib(j,1),.032,oak)
      for (const f of [0,.5]) {
        rotor.face(j===7 ? 0xde5437 : linen,rib(j-1,f),rib(j-1,f+.5),rib(j,f+.5),rib(j,f))
      }
    }
  }
  rotor.beam(vec(0,0,-.21),vec(0,0,.21),.37,walnut,.33,12)
  rotor.beam(vec(0,0,.21),vec(0,0,.32),.236,0xefaf4d,.16,12)
  const sails = rotor.mesh()
  sails.position.copy(hub)
  sails.rotation.x = tilt
  root.add(sails)
  const illuminate = lights.install(root)
  // A fixed strand follows the eaves and fence. The other turns with the sails.
  const trim = seasonalLights(root, bulbs => {
    posts.forEach((p,i) => bulbs.add(p.clone().addScaledVector(up,.94),.21,i))
    for (let i=0;i<16;i++) bulbs.add(polar(i*Math.PI/8,1.91,6.11),.15,2*i+1)
    bulbs.add(vec(0,8.39,0),.31,2)
  })
  const blades = seasonalLights(sails, bulbs => {
    bulbs.add(vec(0,0,.37),.24,1)
    for (let i=0;i<4;i++) {
      const a = i*Math.PI/2
      for (let j=0;j<5;j++) {
        const r = 1.2+j*.9
        bulbs.add(vec(-r*Math.sin(a),r*Math.cos(a),.11),j===4 ? .21 : .145,j===4 ? 0 : 2*j+1)
      }
    }
  })
  root.userData.setChristmas = (enabled:boolean) => {
    trim.setChristmas(enabled)
    blades.setChristmas(enabled)
  }
  root.userData.update = (t:number,night=0) => {
    sails.rotation.z = .72-.39*t-.065*Math.sin(.58*t)
    illuminate(night)
    trim.update(t,night)
    blades.update(t,night)
  }
  root.userData.update(0)
  return root
}
