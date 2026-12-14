import * as THREE from 'three'
import type { Point } from '../archipelago.ts'
import { clamp, randomFrom, smooth } from '../noise.ts'
import type { Vessel } from '../sailing.ts'
import type { Encounter, WaterDepth } from './types.ts'

const { sin, cos, hypot } = Math

interface Fish extends Point {
  lag: number; r: number; speed: number; yaw: number
  size: number; beat: number; layer: number; side: number
}

// The back is blue, the flanks are silver. Turning fish catch the light in succession.
function baitfish() {
  const points: { x: number; y: number; z: number; tint: THREE.Color }[] = []
  const indices: number[] = []
  function point(x: number, y: number, z: number, tint: number) {
    return points.push({ x,y,z,tint: new THREE.Color(tint) })-1
  }
  const hues = [0x125075,0x5899b0,0xe7fcff,0xd8eded,0xd7faff,0x44839f]
  for (const [x,h,w] of [[-.30,.028,.028],[-.12,.105,.084],[.13,.13,.11],[.315,.084,.07],[.41,.012,.012]]) {
    const first = points.length
    for (let k=0; k<6; k++) {
      const a = k*Math.PI/3
      const i = point(x,h*cos(a),w*sin(a),hues[k])
      const j = first+(k+1)%6
      if (first) indices.push(i-6,i,j,i-6,j,j-6)
    }
  }
  const base = point(-.25,0,0,0x32728f)
  const notch = point(-.43,0,0,0x4a91a6)
  for (const side of [-1,1]) {
    indices.push(base,notch,point(-.54,.095*side,.085*side,0x92c8d6))
    indices.push(side>0 ? 13 : 17,side>0 ? 14 : 16,point(-.105,0,side*.18,0x94d7e0))
  }
  return { points, indices }
}
const shape = baitfish()

// Both cruising schools and tightly packed bait balls share one drawing batch.
export function fishBatch(count: number) {
  const geo = new THREE.BufferGeometry()
  const n = shape.points.length
  const positions = new THREE.BufferAttribute(new Float32Array(count*n*3),3).setUsage(THREE.DynamicDrawUsage)
  const colors = positions.clone()
  const indices: number[] = []
  for (let k=0; k<count; k++) for (const i of shape.indices) indices.push(k*n+i)
  geo.setIndex(indices)
  geo.setAttribute('position',positions)
  geo.setAttribute('color',colors)
  const material = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, transparent: true })
  material.forceSinglePass = true
  const mesh = new THREE.Mesh(geo,material)
  mesh.frustumCulled = false

  function pose(k: number, x: number, y: number, z: number, ux: number, uz: number,
    size: number, beat: number, glint: number) {
    for (let j=0; j<n; j++) {
      const v = shape.points[j]
      const side = v.z + beat*.103*smooth(.04,-.52,v.x)
      const i = n*k+j
      positions.setXYZ(i,x+(ux*v.x-uz*side)*size,y+v.y*size,z+(uz*v.x+ux*side)*size)
      const flash = glint*(v.y > 0 ? .94 : .52)
      colors.setXYZ(i, v.tint.r + flash, v.tint.g + flash, v.tint.b + flash)
    }
  }
  function finish(opacity: number) {
    mesh.visible = opacity > .01
    material.opacity = opacity
    positions.needsUpdate = colors.needsUpdate = true
  }
  return { mesh,pose,finish }
}

export function createShoal(center: Point, seed: number, depth: WaterDepth, initial = false): Encounter | null {
  const rand = randomFrom(seed)
  const phase = rand()*Math.PI*2, duration = 12 + rand()*5
  const fish: Fish[] = []
  const count = 42 + Math.floor(rand()*18)
  // Neighbours follow the same curved track with a small time lag and lateral drift.
  for (let k=0; k<count*5 && fish.length<count; k++) {
    const lag = (rand()-.5)*2.14
    const r = 3.05 + (rand()-.5)*3.36*Math.sqrt(1-(lag/1.08)**2)
    const a = phase + lag
    const x = center.x + r*cos(a), z = center.z + r*.8*sin(a)
    if (depth(x,z) < 1.32 || fish.some(f => hypot(f.x-x,f.z-z)<.49)) continue
    fish.push({ x,z, lag,r, speed: 1.25, yaw: Math.atan2(-sin(a),cos(a)*.8),
      size: .73 + rand()*.5, beat: rand()*6.28, layer: .42 + rand()*.55, side: 0 })
  }
  if (fish.length < 24) return null

  const body = new THREE.Group(), effects = new THREE.Group()
  const batch = fishBatch(fish.length)
  body.add(batch.mesh)
  let t = 0
  function update(dt: number, boat: Vessel, depth: WaterDepth) {
    t += dt
    if (t >= duration) return false
    const bx = sin(boat.yaw), bz = -cos(boat.yaw)
    const speed = Math.max(0,boat.vx*bx + boat.vz*bz)
    for (let k=0; k<fish.length; k++) {
      const f = fish[k]
      const a = phase + t*.45 + f.lag
      const r = f.r + .26*sin(a*2.5+f.beat)
      const dx = f.x-boat.x, dz = f.z-boat.z
      const across = dz*bx - dx*bz
      const ahead = dx*bx + dz*bz
      // Remember which side the fish chose until the stern passes. Fast boats
      // disturb the school farther ahead, leaving two streams along the hull.
      const dist = hypot(across, ahead-clamp(ahead,-1,1.8+.58*speed))
      const fear = smooth(5.6,1.5,dist)
      if (!fear) f.side = 0
      else if (!f.side) f.side = across < 0 ? -1 : 1
      const turn = f.side * fear * (5.8+speed*.35)
      let x = center.x + r*cos(a) - f.x - .66*r*sin(a) - bz*turn
      let z = center.z + .8*r*sin(a) - f.z + .53*r*cos(a) + bx*turn
      // Repel close neighbours, especially where both halves meet again.
      for (const other of fish) {
        const xs = f.x-other.x, zs = f.z-other.z
        const d2 = xs*xs + zs*zs
        if (d2 > .64 || !d2) continue
        const force = (.64-d2)*4 / Math.sqrt(d2)
        x += xs*force
        z += zs*force
      }
      const goal = Math.atan2(x,z)
      const delta = Math.atan2(sin(goal-f.yaw),cos(goal-f.yaw))
      f.yaw += clamp(delta,-dt*(3+fear*7),dt*(3+fear*7))
      f.speed += (clamp(hypot(x,z)*.72,.76,2.52+3.5*fear)-f.speed)*(1-Math.exp(-dt*7))
      const ux = sin(f.yaw), uz = cos(f.yaw)
      const step = dt*f.speed
      if (depth(f.x+ux*(step+.43), f.z+uz*(step+.43)) <= 1.17) {
        f.yaw = Math.atan2(center.x-f.x,center.z-f.z)
      }
      const nextX = f.x + step*sin(f.yaw), nextZ = f.z + step*cos(f.yaw)
      if (depth(nextX,nextZ)>1.17) {
        f.x = nextX
        f.z = nextZ
      }
      const y = -f.layer + .105*sin(t*2.57+f.beat) - .12*fear
      const beat = sin(t*19+f.beat)
      const glint = Math.pow(Math.max(0, cos(a*3.8 - t*4.2 + f.beat*.26)),7)
      batch.pose(k,f.x,y,f.z,ux,uz,f.size,beat,glint)
    }
    batch.finish((initial ? 1 : smooth(0,1.15,t)) * smooth(duration,duration-2.2,t))
    return true
  }
  return { body,effects,update }
}
