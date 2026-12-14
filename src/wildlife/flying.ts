import * as THREE from 'three'
import { clamp, randomFrom, smooth } from '../noise.ts'
import type { Vessel } from '../sailing.ts'
import type { Encounter, WaterDepth } from './types.ts'

const { sin, cos } = Math
const swim = .42 // Submerged approach and dive on either side of each glide.

interface Flight {
  x: number; z: number; dx: number; dz: number; speed: number
  start: number; duration: number; size: number; phase: number
}

// Anchor each successive wave to the expected bow position. Once startled,
// the school keeps its own course even if the player turns away.
function plan(boat: Vessel, rand: () => number, depth: WaterDepth) {
  const speed = clamp(Math.hypot(boat.vx,boat.vz),7,10.4)
  const fx = sin(boat.yaw), fz = -cos(boat.yaw)
  const count = 14 + Math.floor(rand()*9)
  const school: Flight[] = []
  for(let i=0; i<count*2 && school.length<count; i++) {
    const start = swim + .74*(i%4) + rand()*.36
    const along = speed*start + 5 + rand()*5
    const side = i%8 < 4 ? 1 : -1
    const across = side*(.65 + rand()*2.6)
    const x = boat.x + fx*along - fz*across, z = boat.z + fz*along + fx*across
    if(school.some(p => Math.hypot(p.x-x,p.z-z) < 1.1)) continue
    const yaw = boat.yaw + side*(.28 + rand()*.48)
    const dx = sin(yaw), dz = -cos(yaw)
    const v = Math.max(9,speed+.4) + rand()*2.8, duration = 1.14 + rand()*.57
    // Sample both water crossings exactly, plus the approach, glide and dive.
    if(depth(x,z)<3 || depth(x+dx*v*duration,z+dz*v*duration)<3) continue
    const steps = Math.ceil(v*(duration+2*swim)/.8)
    let clear = true
    for(let j=0; j<=steps; j++) {
      const s = v*((duration+2*swim)*j/steps - swim)
      if(depth(x+dx*s,z+dz*s)<3) { clear = false; break }
    }
    if(clear) school.push({ x,z,dx,dz,speed:v,start,duration,size:.78+.23*rand(),phase:rand()*Math.PI*2 })
  }
  return school
}

// Local +X points at the nose. The broad pectorals fold aft in the water.
function fishShape() {
  const points: {x:number; y:number; z:number; tint:THREE.Color; fin:boolean}[] = []
  const faces: number[] = []
  function vertex(x: number, y: number, z: number, color: number, fin=false) {
    return points.push({x,y,z,tint:new THREE.Color(color),fin}) - 1
  }
  const colors = [0x28659c,0x67c1e3,0xf7ffff,0xd1edff,0xc4d8e1,0xd1edff,0xf7ffff,0x67c1e3]
  for(const [x,h,w] of [[-.36,.03,.019],[-.18,.075,.062],[.09,.108,.102],[.31,.093,.086],[.43,.048,.05],[.48,0,0]]) {
    const start = points.length
    for(let i=0; i<8; i++) {
      const a = i*Math.PI/4
      const v = vertex(x,h*cos(a),w*sin(a),colors[i])
      const n = start+(i+1)%8
      if(start) faces.push(v-8,n-8,n,v-8,n,v)
    }
  }
  for(const side of [-1,1]) {
    const root = vertex(.21,.022,.072*side,0xffffff,true)
    const edge = vertex(.09,.068,.31*side,0xdfffff,true)
    const tip = vertex(-.17,.101,.49*side,0xffffff,true)
    const rear = vertex(-.22,.074,.39*side,0x5394cc,true)
    const inner = vertex(-.084,.025,.055*side,0x467aba,true)
    faces.push(root,edge,inner,edge,rear,inner,edge,tip,rear)
    const tail = vertex(-.32,0,0,0x4884af)
    const fork = vertex(-.405,0,0,0xcdecff)
    const lobe = vertex(side>0 ? -.49 : -.56,.15*side,0,0x78cced)
    faces.push(tail,fork,lobe)
    const eye = vertex(.31,.032,.084*side,0x08284a)
    faces.push(eye,vertex(.355,.03,.079*side,0x08284a),vertex(.32,.064,.071*side,0x08284a))
  }
  return { points,faces }
}

function createSchool(group: THREE.Group, count: number) {
  const { points,faces } = fishShape()
  const geometry = new THREE.BufferGeometry()
  const pos = new THREE.BufferAttribute(new Float32Array(count*points.length*3),3).setUsage(THREE.DynamicDrawUsage)
  const color = pos.clone()
  geometry.setAttribute('position',pos)
  geometry.setAttribute('color',color)
  geometry.setIndex(Array.from({length:count}, (_,i) => faces.map(v => v+i*points.length)).flat())
  const mesh = new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({ vertexColors:true, side:THREE.DoubleSide }))
  mesh.frustumCulled = false
  group.add(mesh)
  let active = 0
  function pose(p: Flight, t: number) {
    const remaining = p.duration-t
    const size = p.size*smooth(-swim,-.22,Math.min(t,remaining))
    if(!size) return
    // Reduced effective gravity from fin lift. Pitch follows the trajectory tangent.
    const height = 3.1*t*remaining, pitch = Math.atan(3.1*(remaining-t)/p.speed)
    const spread = smooth(-.03,.21,Math.min(t,remaining))
    const bank = .38*sin(t*5+p.phase)
    const cb = cos(bank), sb = sin(bank), cp = cos(pitch), sp = sin(pitch)
    const glint = spread * smooth(.78,1,cos(t*10+p.phase))
    const x = p.x+p.dx*p.speed*t, z = p.z+p.dz*p.speed*t
    for(const v of points) {
      const folded = v.fin ? (1-spread)*Math.abs(v.z) : 0
      const f = v.x - folded*.65
      const beat = sin(t*34+p.phase+v.x*6)*smooth(-.12,-.56,v.x)*(.13-.09*spread)
      const w = v.z*(v.fin ? .18+.82*spread : 1) + beat
      const up = v.y*cb - w*sb, side = v.y*sb + w*cb
      const s = f*cp-up*sp
      pos.setXYZ(active,x+size*(s*p.dx-side*p.dz),height+size*(f*sp+up*cp),z+size*(s*p.dz+side*p.dx))
      const flash = glint*(v.fin ? .95 : .54)
      color.setXYZ(active++,v.tint.r+flash,v.tint.g+flash,v.tint.b+flash)
    }
  }
  function finish() {
    mesh.visible = active>0
    geometry.setDrawRange(0,active/points.length*faces.length)
    pos.needsUpdate = color.needsUpdate = true
    active = 0
  }
  return { pose,finish }
}

const rippleLife = 1.18

function createSplashes(group: THREE.Group, school: Flight[], rand: () => number) {
  const crossings = school.flatMap(p => [0,p.duration].map(t => ({
    x:p.x+p.dx*p.speed*t, z:p.z+p.dz*p.speed*t, start:p.start+t,
    dx:p.dx, dz:p.dz, power:t ? 1 : .76,
  })))
  const vertices: number[] = [], wash: number[] = [], faces: number[] = []
  for(const hit of crossings) {
    const i = vertices.length/3
    for(const u of [-1.5,1.5]) for(const v of [-1.5,1.5]) {
      vertices.push(hit.x+u,.12,hit.z+v)
      wash.push(u,v,hit.start)
    }
    faces.push(i,i+1,i+2,i+1,i+2,i+3)
  }
  const rings = new THREE.BufferGeometry()
  rings.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3))
  rings.setAttribute('wash',new THREE.Float32BufferAttribute(wash,3))
  rings.setIndex(faces)
  const time = { value:0 }
  // Preserve scene RGB. As in the boat wake, alpha is the unfoamed fraction.
  const ripples = new THREE.Mesh(rings,new THREE.ShaderMaterial({
    uniforms:{ time }, transparent:true, depthWrite:false, side:THREE.DoubleSide, forceSinglePass:true,
    blending:THREE.CustomBlending, blendSrc:THREE.ZeroFactor, blendDst:THREE.OneFactor,
    blendSrcAlpha:THREE.ZeroFactor, blendDstAlpha:THREE.OneMinusSrcAlphaFactor,
    vertexShader:`
      attribute vec3 wash;
      uniform float time;
      varying vec3 v;
      void main(){
        v = vec3(wash.xy,(time-wash.z)/${rippleLife});
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec3 v;
      void main(){
        float age = v.z;
        if(age<0. || age>1.) discard;
        float noise = sin(17.*v.x+6.*age)*cos(20.*v.y);
        float r = length(v.xy)+.034*noise;
        float d = r-.13-1.08*age;
        float rims = exp(-abs(d)*16.)+.45*exp(-abs(d+.22)*22.);
        float bubbles = (1.-smoothstep(.05,.51,r))*(.67+.33*noise)*(1.-age);
        float fade = smoothstep(0.,.065,age)*(1.-smoothstep(.22,1.,age));
        gl_FragColor = vec4(1.,1.,1.,min(.94,rims+bubbles)*fade);
      }`,
  }))
  const drops = Array.from({length:8}, () => ({
    along:rand()*2.3, side:rand()*3-1.5, up:1.8+rand()*1.65, delay:rand()*.082, size:.034+rand()*.035,
  }))
  const template = new THREE.OctahedronGeometry().getAttribute('position')
  const spray = new THREE.BufferGeometry()
  const pos = new THREE.BufferAttribute(new Float32Array(school.length*drops.length*template.count*3),3)
  spray.setAttribute('position',pos.setUsage(THREE.DynamicDrawUsage))
  const mist = new THREE.Mesh(spray,new THREE.MeshBasicMaterial({ color:0xeaffff }))
  mist.frustumCulled = false
  group.add(mist,ripples)
  return (elapsed: number) => {
    time.value = elapsed
    let n = 0
    for(const hit of crossings) {
      const age = elapsed-hit.start
      if(age<0 || age>.8) continue
      for(const drop of drops) {
        const t = age-drop.delay, h = t*(drop.up*hit.power-4.905*t)
        if(h<.04) continue
        const x = hit.x+t*(drop.along*hit.dx-drop.side*hit.dz)
        const z = hit.z+t*(drop.along*hit.dz+drop.side*hit.dx)
        const r = drop.size*(1-t)
        for(let k=0; k<template.count; k++) {
          pos.setXYZ(n++,x+r*template.getX(k),h+1.6*r*template.getY(k),z+r*template.getZ(k))
        }
      }
    }
    mist.visible = n>0
    pos.needsUpdate = true
    spray.setDrawRange(0,n)
  }
}

export function createFlyingFish(boat: Vessel, seed: number, depth: WaterDepth): Encounter | null {
  const rand = randomFrom(seed)
  const school = plan(boat,rand,depth)
  if(school.length<14) return null
  const body = new THREE.Group(), effects = new THREE.Group()
  const fish = createSchool(body,school.length)
  const spray = createSplashes(effects,school,rand)
  const end = Math.max(...school.map(p => p.start+p.duration))+rippleLife
  let elapsed = 0
  function update(dt: number) {
    elapsed += dt
    for(const p of school) fish.pose(p,elapsed-p.start)
    fish.finish()
    spray(elapsed)
    return elapsed<end
  }
  update(0)
  return { body,effects,update }
}
