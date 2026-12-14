import * as THREE from 'three'
import type { Point } from '../archipelago.ts'
import { clamp, lerp, randomFrom, smooth } from '../noise.ts'
import type { Vessel } from '../sailing.ts'
import type { Encounter, WaterDepth } from './types.ts'

const { sin, cos, hypot, PI } = Math
const tau = 2*PI
const ink = 0x162045, pearl = 0xfffbd5, gold = 0xffc523

// Short, deep-bodied reef fish with broad bands visible from above. Each
// pair of rings owns its colours, so the stripes keep their crisp edges.
function reefFish(bands: number[], fin: number, build: number) {
  const vertices: { x:number; y:number; z:number; tint:THREE.Color; bend:number }[] = []
  const indices: number[] = []
  function point(x:number,y:number,z:number,color:number) {
    const tint = new THREE.Color(color).multiplyScalar(1.15+1.4*y)
    return vertices.push({ x,y,z,tint,bend:.165*smooth(.05,-.68,x) })-1
  }
  const rings = [[-.42,.055,.047],[-.29,.142,.105],[-.18,.213,.148],
    [.018,.25,.176],[.156,.217,.162],[.26,.155,.112],[.401,.038,.026]]
  for (const [i,tint] of bands.entries()) {
    const start = vertices.length
    for (const [x,h,w] of [rings[i],rings[i+1]]) {
      for (let j=0; j<8; j++) {
        const a = j*tau/8
        point(x,h*build*cos(a),w*sin(a),tint)
      }
    }
    for (let j=0; j<8; j++) {
      const a = start+j, b = start+(j+1)%8
      indices.push(a,b,b+8,a,b+8,a+8)
    }
  }
  const tail = point(-.36,0,0,fin), notch = point(-.552,0,0,fin)
  indices.push(point(-.24,.13,0,fin),point(.14,.18,0,fin),point(-.14,.335,0,fin))
  for (const side of [-1,1]) {
    indices.push(tail,notch,point(-.68,side*.197,.04*side,fin))
    indices.push(point(.14,.045,side*.129,fin),point(-.164,-.026,side*.301,fin),
      point(-.097,-.081,side*.141,fin))
    // The eyes sit on the upward-facing facets.
    indices.push(point(.227,.102,side*.083,ink),point(.306,.064,side*.077,ink),
      point(.261,.068,side*.118,ink))
  }
  return { vertices, indices }
}

const shapes = [
  reefFish([0xff7515,pearl,0xff571b,pearl,0xff6515,0xff9e20], 0xff6422, .94),
  reefFish([ink,0x1760fa,0x3677ff,ink,0x13c9f7,0x244dff], gold, 1),
  reefFish([0xff911c,gold,ink,gold,ink,0xffdf39], 0xffcb00, 1.1),
]

interface TropicalFish extends Point {
  shape:typeof shapes[number]; homeX:number; homeZ:number
  r:number; spin:number; phase:number; yaw:number
  speed:number; beat:number; level:number; size:number
}

export function createTropical(center:Point, seed:number, depth:WaterDepth):Encounter | null {
  const bed = depth(center.x,center.z)
  if (bed<1.25 || bed>4.6) return null
  const rand = randomFrom(seed)
  // Arrange small families along the reef contour, each with its own orbit.
  const gx = depth(center.x+.8,center.z)-depth(center.x-.8,center.z)
  const gz = depth(center.x,center.z+.8)-depth(center.x,center.z-.8)
  const angle = hypot(gx,gz)>.12 ? Math.atan2(gx,-gz) : rand()*PI
  const fish:TropicalFish[] = []
  for (const [k,shape] of shapes.entries()) {
    const homeX = center.x+(k-1)*3.65*cos(angle), homeZ = center.z+(k-1)*3.65*sin(angle)
    const phase = rand()*tau, spin = (k===1 ? -1 : 1)*(.47+.15*rand())
    const count = 5+Math.floor(3*rand())
    let added = 0
    for (let attempt=0; attempt<50 && added<count; attempt++) {
      const lag = (rand()-.5)*3.2, r = 1.04+1.55*rand(), a = phase+lag
      const x = homeX+r*cos(a), z = homeZ+r*sin(a)
      const water = depth(x,z)
      if (water<1.3 || water>5 || fish.some(p=>hypot(x-p.x,z-p.z)<1)) continue
      fish.push({x,z,homeX,homeZ,shape,r,spin,phase:a,yaw:a+Math.sign(spin)*PI/2,
        speed:.75,beat:rand()*tau,level:.48+.23*rand(),size:.87+.28*rand()})
      added++
    }
  }
  if (fish.length<8) return null
  const body = new THREE.Group(), effects = new THREE.Group()
  const geometry = new THREE.BufferGeometry()
  const faces:number[] = [], colors:number[] = []
  for (const f of fish) {
    const first = colors.length/3
    for (const i of f.shape.indices) faces.push(first+i)
    for (const { tint } of f.shape.vertices) colors.push(tint.r,tint.g,tint.b)
  }
  const positions = new THREE.BufferAttribute(new Float32Array(colors.length),3).setUsage(THREE.DynamicDrawUsage)
  geometry.setIndex(faces)
  geometry.setAttribute('position',positions)
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3))
  const material = new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide,
    transparent:true,forceSinglePass:true,opacity:0})
  const mesh = new THREE.Mesh(geometry,material)
  mesh.frustumCulled = false
  body.add(mesh)

  let time = 0
  function update(dt:number,boat:Vessel,depth:WaterDepth) {
    time += dt
    const range = hypot(boat.x-center.x,boat.z-center.z)
    material.opacity = smooth(0,1.25,time)*smooth(50,36,range)
    if (range>=50) return false
    const speed2 = boat.vx**2+boat.vz**2
    let i = 0
    for (const f of fish) {
      const a = f.phase+time*f.spin
      const r = f.r+.32*sin(time*.94+f.phase)
      let dx = f.homeX+r*cos(a)-f.x-f.spin*r*sin(a)
      let dz = f.homeZ+r*sin(a)-f.z+f.spin*r*cos(a)
      // Steer away from the predicted path of the hull, then ease home.
      const rx = f.x-boat.x, rz = f.z-boat.z
      const ahead = clamp((rx*boat.vx+rz*boat.vz)/(speed2+.01),0,.72)
      const bx = rx-ahead*boat.vx, bz = rz-ahead*boat.vz
      const gap = hypot(bx,bz), alarm = smooth(4.8,1.15,gap)
      const force = 7.1*alarm/Math.max(.01,gap)
      dx += bx*force
      dz += bz*force
      for (const other of fish) {
        const x = f.x-other.x, z = f.z-other.z
        const d2 = x*x+z*z
        if (!d2 || d2>1.45) continue
        const repel = (1.45-d2)*2.5/Math.sqrt(d2)
        dx += x*repel
        dz += z*repel
      }
      const ux = cos(f.yaw), uz = sin(f.yaw)
      const water = depth(f.x+.93*ux,f.z+.93*uz)
      if (water<1.24 || water>5.5) {
        dx = center.x-f.x
        dz = center.z-f.z
      }
      const delta = Math.atan2(dz,dx)-f.yaw
      const limit = 3.4+6*alarm
      const turn = clamp(4.8*Math.atan2(sin(delta),cos(delta)),-limit,limit)
      f.yaw += dt*turn
      f.speed = lerp(f.speed,clamp(hypot(dx,dz),.36,1.47+3*alarm),1-Math.exp(-6*dt))
      const u = cos(f.yaw), v = sin(f.yaw)
      const x = f.x+dt*u*f.speed, z = f.z+dt*v*f.speed
      const floor = depth(x,z)
      if (floor>1.21 && floor<5.6) { f.x = x; f.z = z }
      f.beat += dt*(8+5*f.speed)
      const sway = sin(f.beat)
      const roll = .075*sway+clamp(turn*.13,-.46,.46)
      const c = cos(roll), s = sin(roll)
      const y = -.09*cos(a*3)-f.level-.22*alarm
      for (const p of f.shape.vertices) {
        const side = c*p.z-s*p.y+p.bend*sway
        positions.setXYZ(i++,f.x+f.size*(u*p.x-v*side),y+f.size*(s*p.z+c*p.y),
          f.z+f.size*(v*p.x+u*side))
      }
    }
    positions.needsUpdate = true
    return true
  }
  return { body,effects,update }
}
