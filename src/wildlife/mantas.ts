import * as THREE from 'three'
import { clamp, lerp, randomFrom, smooth } from '../noise.ts'
import type { Vessel } from '../sailing.ts'
import type { Encounter, WaterDepth } from './types.ts'

const { abs, cos, sin, PI } = Math

// Local +X faces forward. Sections across the disc run from the rolled
// leading edge to a thin, scalloped trailing edge and back along the belly.
function mantaShape() {
  const points: { x: number; y: number; z: number; arm: number }[] = []
  const colors: number[] = [], faces: number[] = []
  const blue = new THREE.Color(0x103349), ink = new THREE.Color(0x061629)
  const silver = new THREE.Color(0xe3efd8), edge = new THREE.Color(0x598f96)
  const tint = new THREE.Color()
  function vertex(x: number, y: number, z: number, color: THREE.Color) {
    colors.push(color.r,color.g,color.b)
    return points.push({ x,y,z, arm: Math.max(0,abs(z)-.57) })-1
  }
  function join(start: number, count: number) {
    for (let i=0;i<count;i++) {
      const a = start+i, b = start+(i+1)%count
      faces.push(a-count,b-count,b, a-count,b,a)
    }
  }
  // Span, nose, trailing edge, thickness, ivory shoulder patch intensity.
  const sections = [
    [0,1.21,-1.51,.32,0], [.2,1.22,-1.45,.31,0], [.38,1.23,-1.38,.29,.93],
    [.59,1.2,-1.26,.24,1], [.77,1.07,-1.08,.18,.9], [.98,.93,-.91,.14,.1],
    [1.21,.81,-.77,.12,0], [1.57,.63,-.64,.1,0], [1.94,.39,-.54,.085,0],
    [2.3,.16,-.49,.07,0], [2.59,-.09,-.51,.05,0], [2.83,-.31,-.57,.039,0],
    [3.04,-.58,-.71,.022,0], [3.15,-.8,-.81,.008,0],
  ]
  for (const side of [-1,1]) {
    for (const [z,front,rear,h,patch] of sections) {
      const start = points.length
      for (let j=0;j<18;j++) {
        const a = j*PI/9, chord = .5-.5*cos(a)
        const x = lerp(front,rear,chord)
        const y = h*(sin(a) + .25*sin(PI*chord)) + .055*(1-chord)
        if (j>9) tint.copy(silver).lerp(edge,smooth(2.25,3.2,z))
        else {
          const stripe = smooth(.018,.092,chord) * smooth(.46-.19*z,.29-.17*z,chord)
          tint.copy(blue).lerp(ink,.74*chord+.14*sin(z*5))
            .lerp(edge,(1-smooth(0,.07,chord))*.88 + .23*smooth(2.4,3,z))
            .lerp(silver,patch*stripe)
        }
        vertex(x,y,z*side,tint)
      }
      if (z) join(start,18)
    }
  }

  // Small axial rings form the cephalic lobes, eyes, and tapering whip tail.
  function tube(rows: number[][], color: THREE.Color, lower: THREE.Color) {
    const first = points.length
    for (const [x,y,z,ry,rz] of rows) {
      const start = points.length
      for (let j=0;j<8;j++) {
        const a = j*PI/4
        vertex(x,y+ry*cos(a),z+rz*sin(a),cos(a)<-.1 ? lower : color)
      }
      if (start!==first) join(start,8)
    }
  }
  for (const s of [-1,1]) {
    tube([[1,.02,s*.51,.14,.17], [1.31,.015,s*.55,.125,.145], [1.55,.08,s*.5,.091,.116],
      [1.71,.15,s*.38,.07,.084], [1.78,.17,s*.32,0,0]],blue,silver)
    tube([[.91,.078,s*.69,0,0], [1.06,.105,s*.716,.09,.103], [1.18,.115,s*.707,0,0]],ink,blue)
  }
  tube([[-1.23,0,0,.096,.12], [-1.61,.025,0,.072,.07], [-1.98,0,0,.05,.05],
    [-2.47,-.085,0,.044,.043], [-3,-.14,0,.033,.034], [-3.56,-.21,0,.023,.023],
    [-3.95,-.32,0,.008,.008]],ink,blue)
  const fin = vertex(-1.29,.52,0,blue)
  for (const s of [-1,1]) faces.push(fin,vertex(-.62,.24,s*.055,ink),vertex(-1.42,.08,0,ink))
  return { points,colors,faces }
}
const shape = mantaShape()

function pathFor(boat: Vessel, depth: WaterDepth, rand: () => number, speed: number, duration: number) {
  const cx = boat.x + boat.vx*5.8, cz = boat.z + boat.vz*5.8
  if (depth(cx,cz)<=5) return null
  const moving = Math.hypot(boat.vx,boat.vz) > 1
  const heading = moving ? Math.atan2(boat.vx,-boat.vz) : rand()*PI*2
  const offset = .66+rand()*.53
  // Check all lanes, including wings, tails and the small S-bend. On a
  // submerged shelf the shallowest sample limits the whole group's dive.
  for (let i=0; i<10; i++) {
    const yaw = heading + (offset+Math.floor(i/2)*.58)*(i%2 ? -1 : 1)
    const fx = sin(yaw), fz = -cos(yaw)
    let floor = 13
    for (let a=-speed*6-21; a<=speed*(duration-6)+5 && floor>5; a+=2) {
      for (let b=-18;b<=18;b+=2) {
        floor = Math.min(floor,depth(cx+fx*a-fz*b,cz+fz*a+fx*b))
        if (floor<=5) break
      }
    }
    if (floor>5) return { cx,cz,fx,fz,floor }
  }
  return null
}

export function createMantas(boat: Vessel, seed: number, depth: WaterDepth): Encounter | null {
  const rand = randomFrom(seed)
  const speed = 2.3+.55*rand(), duration = 18+3*rand()
  const path = pathFor(boat,depth,rand,speed,duration)
  if (!path) return null
  const { cx,cz,fx,fz,floor } = path
  const sign = rand()<.5 ? 1 : -1
  const group = [[0,0],[5.6,-5.35],[7.9,5.6],[11.8,-10.4],[14.2,.7]]
    .slice(0,3+Math.floor(3*rand())).map(([lag,lane],i) => ({
      lag: lag + rand()*.55, lane: sign*(lane+rand()*.6-.3),
      size: i ? .74+.22*rand() : 1, phase: rand()*PI*2, rate: 1.61+.38*rand(), dive: 0,
    }))
  const body = new THREE.Group(), effects = new THREE.Group()
  const geometry = new THREE.BufferGeometry()
  const n = shape.points.length
  const pos = new THREE.BufferAttribute(new Float32Array(n*group.length*3),3).setUsage(THREE.DynamicDrawUsage)
  geometry.setAttribute('position',pos)
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(group.flatMap(() => shape.colors),3))
  geometry.setIndex(group.flatMap((_,i) => shape.faces.map(j => i*n+j)))
  const material = new THREE.MeshLambertMaterial({
    vertexColors:true, flatShading:true, side:THREE.DoubleSide, transparent:true, forceSinglePass:true,
  })
  const mesh = new THREE.Mesh(geometry,material)
  mesh.frustumCulled = false
  body.add(mesh)
  let time = 0
  function update(dt: number, boat: Vessel) {
    time += dt
    const t = time
    const diveDepth = 2.25+1.45*smooth(.25,5,Math.hypot(boat.vx,boat.vz))
    material.opacity = smooth(0,2.3,t)*smooth(duration,duration-2.4,t)
    group.forEach((ray,i) => {
      const phase = ray.phase+t*ray.rate
      const along = (t-6)*speed - ray.lag
      const curve = along*.14
      const side = ray.lane + 2.4*sign + 2.1*sin(curve) + .36*cos(.49*t+ray.phase)
      const x = cx + fx*along - fz*side, z = cz + fz*along + fx*side
      const angle = Math.atan(.294*cos(curve) - .07*sin(.49*t+ray.phase))
      const dx = fx*cos(angle)-fz*sin(angle), dz = fz*cos(angle)+fx*sin(angle)
      const bank = -.075*sin(curve)+.037*sin(.63*phase)

      // Predict the closest approach to the keel over the coming second.
      const rx = boat.x-x, rz = boat.z-z
      const vx = boat.vx-speed*dx, vz = boat.vz-speed*dz
      const lead = clamp(-(rx*vx+rz*vz)/(vx*vx+vz*vz+.001),0,1.12)
      const alert = smooth(4.83,1.35,Math.hypot(rx+lead*vx,rz+lead*vz))
      ray.dive = lerp(ray.dive,alert,1-Math.exp(-dt*(alert>ray.dive ? 4.5 : .9)))
      const enter = smooth(0,3.7+i*.25,t), leave = smooth(duration-4.7+i*.25,duration,t)
      const cruise = 1.39+.11*sin(phase*.85) + .11*(i%2)
      const pitch = .16*(1-enter-leave) + .045*cos(phase-.4)
      const wingRoom = ray.size*(1.23+3.15*abs(bank)+.81*abs(pitch))
      const y = -Math.min(floor-1.8,Math.max(wingRoom,cruise)+ray.dive*diveDepth+9*(1-enter+leave))

      for (let j=0;j<n;j++) {
        const v = shape.points[j]
        // The wave reaches the tips and trailing edges last. Bend around
        // the shoulder while conserving the length of the outboard wing.
        const bend = .43*sin(phase-.63*v.arm+.49*v.x)*smooth(0,1.5,v.arm)
        const tail = smooth(-1.27,-3.95,v.x)
        const w = v.z - Math.sign(v.z)*v.arm*(1-Math.sqrt(1-bend*bend))
          + tail*.28*sin(phase*.71+v.x*1.16)
        const h = v.y + v.arm*bend + bank*w + pitch*v.x
        const k = n*i+j
        pos.setXYZ(k,x+ray.size*(v.x*dx-w*dz),y+ray.size*h,z+ray.size*(v.x*dz+w*dx))
      }
    })
    pos.needsUpdate = true
    return t<duration
  }
  update(0,boat)
  geometry.computeVertexNormals()
  return { body,effects,update }
}
