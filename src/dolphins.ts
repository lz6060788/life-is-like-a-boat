import * as THREE from 'three'
import { clamp, lerp, randomFrom, smooth } from './noise.ts'
import type { Vessel } from './sailing.ts'
import type { Encounter, WaterDepth, WildlifeSound } from './wildlife/types.ts'

const { sin, cos } = Math
const tau = 2 * Math.PI

type Point = [number, number, number]
type Track = { x: number, z: number, dx: number, dz: number, speed: number }

// +X towards the rostrum. A narrower tail stock blends into horizontal flukes.
function dolphinShape() {
  const positions: number[] = [], colors: number[] = [], faces: number[] = []
  const back = new THREE.Color(0x4b7189), flank = new THREE.Color(0x95bbca)
  const belly = new THREE.Color(0xffeed9), tint = new THREE.Color()
  function vertex([x,y,z]: Point, color: THREE.Color) {
    colors.push(color.r,color.g,color.b)
    positions.push(x,y,z)
    return positions.length / 3 - 1
  }
  const sections = [
    // x, centre height, vertical and lateral radii
    [-1.39,-.045,.03,.042], [-1.15,-.032,.09,.061], [-.88,0,.132,.088],
    [-.6,.006,.185,.152], [-.27,.018,.252,.218], [.08,.016,.31,.267],
    [.46,.011,.326,.273], [.78,.02,.276,.237], [.98,.04,.218,.19],
    [1.095,.022,.155,.142], [1.148,-.025,.085,.103],
    [1.36,-.032,.061,.072], [1.46,-.02,.045,.056], [1.5,-.014,.012,.022],
  ]
  const sides = 14
  for(const [x,y,h,w] of sections) {
    const start = positions.length / 3
    for(let i=0;i<sides;i++) {
      const a = tau*i/sides, u = cos(a)
      tint.copy(flank).lerp(back,smooth(-.04,.83,u)).lerp(belly,smooth(-.12,-.68,u))
      const v = vertex([x,y+h*u,w*sin(a)],tint)
      const n = start + (i+1)%sides
      if(start) faces.push(v-sides,n-sides,n, v-sides,n,v)
    }
  }
  const end = positions.length/3 - sides
  for(let i=1;i<sides-1;i++) faces.push(0,i+1,i, end,end+i,end+i+1)

  function fin(ridge: Point, edge: Point[], color: THREE.Color) {
    const center = vertex(ridge,color)
    edge.forEach((p,i) => {
      const v = vertex(p,tint.copy(color).multiplyScalar(.84))
      faces.push(center,v,center+1+(i+1)%edge.length)
    })
  }
  for(const side of [-1,1]) {
    fin([-.095,.415,.053*side],[
      [.215,.267,0], [.027,.441,0], [-.154,.594,0], [-.358,.661,0],
      [-.233,.52,0], [-.204,.383,0], [-.39,.211,0],
    ],back)
    fin([.316,-.179,.388*side],[
      [.61,-.073,.183*side], [.478,-.139,.392*side], [.217,-.251,.579*side],
      [.018,-.316,.629*side], [.20,-.235,.441*side], [.278,-.109,.183*side],
    ],flank)
    fin([-1.363,.008,.203*side],[
      [-1.14,-.032,0], [-1.23,-.038,.233*side], [-1.386,-.053,.426*side],
      [-1.60,-.092,.523*side], [-1.484,-.062,.322*side],
      [-1.45,-.056,.103*side], [-1.403,-.06,0],
    ],back)
    fin([.927,.027,.218*side],[
      [.877,.022,.215*side], [.919,.058,.209*side], [.971,.024,.194*side],
      [.933,-.007,.208*side],
    ],new THREE.Color(0x142b37))
  }
  return { positions, colors, faces }
}

// Opaque droplets and a translucent foam pass share the same world-space
// crossing times. Water compositing reads foam coverage from inverse alpha.
function createSpray(group: THREE.Group) {
  const rand = randomFrom(791)
  const particles = Array.from({length:24}, () => {
    const a = rand()*tau, v = .55 + 1.65*rand()
    return { x:cos(a)*v, z:sin(a)*v, up:1.1+3*rand(), delay:rand()*.25, size:.026+.047*rand() }
  })
  const droplet = new THREE.OctahedronGeometry(1)
  const template = droplet.getAttribute('position')
  // At most four wakes, plus takeoff and landing for each dolphin.
  const capacity = 12
  const spray = new THREE.BufferGeometry()
  const pos = new THREE.BufferAttribute(new Float32Array(capacity*particles.length*template.count*3),3)
  spray.setAttribute('position',pos)
  const mist = new THREE.Mesh(spray,new THREE.MeshBasicMaterial({ color:0xe3ffff }))
  const rings = new THREE.BufferGeometry()
  const corners = new THREE.BufferAttribute(new Float32Array(capacity*12),3)
  const uv = new THREE.BufferAttribute(new Float32Array(capacity*12),3)
  const index: number[] = []
  for(let j=0;j<capacity*4;j+=4) index.push(j,j+1,j+2,j+2,j+1,j+3)
  rings.setAttribute('position',corners)
  rings.setAttribute('wash',uv)
  rings.setIndex(index)
  const ripples = new THREE.Mesh(rings,new THREE.ShaderMaterial({
    side:THREE.DoubleSide, transparent:true, depthWrite:false,
    blending:THREE.CustomBlending, blendSrc:THREE.ZeroFactor, blendDst:THREE.OneFactor,
    blendSrcAlpha:THREE.ZeroFactor, blendDstAlpha:THREE.OneMinusSrcAlphaFactor,
    vertexShader:`
      attribute vec3 wash;
      varying vec3 v;
      void main(){
        v = wash;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec3 v;
      void main(){
        float t = v.z;
        float fizz = sin(v.x*17.+t*4.)*cos(v.y*24.) + .65*cos(v.x*27.+v.y*13.);
        if(t<0.){
          float behind = -v.x;
          float rim = abs(v.y) - .18 - .22*behind + .042*fizz;
          float line = exp(-abs(rim)*20.) + .20*exp(-abs(rim+.12)*9.);
          float fade = smoothstep(-.08,.36,behind)*(1.-smoothstep(.4,2.5,behind));
          gl_FragColor = vec4(1.,1.,1.,line*fade*min(1.,-t)*(.68+.18*fizz));
          return;
        }
        float ring = length(v.xy * vec2(.81,1.)) + .042*fizz;
        float edge = ring - .16 - t*.87;
        float front = exp(-abs(edge)*17.) + .49*exp(-abs(edge+.23)*19.);
        float churn = (1.-smoothstep(.08,.8,ring))*(.62 + .29*fizz);
        float alpha = min(.93,front + churn)*smoothstep(0.,.16,t)*(1.-smoothstep(.22,1.6,t));
        gl_FragColor = vec4(1.,1.,1.,alpha);
      }`,
  }))
  mist.frustumCulled = ripples.frustumCulled = false
  group.add(mist,ripples)
  let drops = 0, quads = 0
  function patch(p: Track, start: number, end: number, width: number, opacityOrAge: number) {
    for(let j=0;j<4;j++){
      const s = j%2 ? end : start, w = j<2 ? -width : width
      corners.setXYZ(quads*4+j,p.x+s*p.dx-w*p.dz,.117,p.z+s*p.dz+w*p.dx)
      uv.setXYZ(quads*4+j,s,w,opacityOrAge)
    }
    quads++
  }
  function crossing(p: Track, age: number, entry: boolean) {
    patch(p,-2.4,2.4,1.98,age)
    for(const part of particles) {
      const t = age - part.delay
      const y = t*(part.up*(entry ? 1 : .73) - 4.905*t)
      if(t<0 || y<.05) continue
      const s = (part.delay-.11)*p.speed + t*(part.x+1.6)
      const w = part.z*t
      const x = p.x+s*p.dx-w*p.dz, z = p.z+s*p.dz+w*p.dx
      const r = part.size*(1-.75*t)
      for(let k=0;k<template.count;k++) pos.setXYZ(drops++,x+r*template.getX(k),y+1.36*r*template.getY(k),z+r*template.getZ(k))
    }
  }
  function finish() {
    pos.needsUpdate = corners.needsUpdate = uv.needsUpdate = true
    spray.setDrawRange(0,drops)
    rings.setDrawRange(0,quads*6)
    mist.visible = drops>0
    ripples.visible = quads>0
    drops = quads = 0
  }
  return { crossing,patch,finish }
}

export function createDolphins(boat: Vessel, seed: number, duration: number, depth: WaterDepth, sound?: WildlifeSound): Encounter {
  const body = new THREE.Group(), effects = new THREE.Group()
  const rand = randomFrom(seed)
  const fx = sin(boat.yaw), fz = -cos(boat.yaw)
  const side = rand()<.5 ? -1 : 1
  const approach = 3.2
  const pod = Array.from({length:rand()<.5 ? 3 : 4}, (_,i) => {
    // Approach from the quarters, preferring the deeper side of a channel.
    const sign = i%2 ? -side : side
    const behind = 6 + i*2, offset = 14 + 4*rand()
    const x = boat.x-fx*behind, z = boat.z-fz*behind
    const lane = depth(x-fz*offset*sign,z+fx*offset*sign)>5 ? sign : -sign
    return {
      x:x-fz*offset*lane, z:z+fx*offset*lane, dx:fx, dz:fz, speed:7, y:-11,
      lane, size:.9+.2*rand(), phase:tau*rand(),
      peak:approach+.48+i*1.27, height:1.05+.7*rand(), jumps:0,
      dive:Infinity, blocked:false, diveY:0, roll:0,
    }
  })
  const shape = dolphinShape()
  const n = shape.positions.length / 3
  const geometry = new THREE.BufferGeometry()
  const pos = new THREE.BufferAttribute(new Float32Array(pod.length*n*3),3)
  geometry.setAttribute('position',pos)
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(pod.flatMap(() => shape.colors),3))
  geometry.setIndex(pod.flatMap((_,i) => shape.faces.map(v => v+n*i)))
  const mesh = new THREE.Mesh(geometry,new THREE.MeshLambertMaterial({
    vertexColors:true, flatShading:true, side:THREE.DoubleSide,
  }))
  mesh.frustumCulled = false
  body.add(mesh)
  const spray = createSpray(effects)
  const splashes: (Track & { time:number, entry:boolean })[] = []
  const interval = 5.1+.65*rand()
  let time = 0, idle = 0, leave = approach+duration
  let outward = 0

  function update(dt: number, boat: Vessel, depth: WaterDepth) {
    const fx = sin(boat.yaw), fz = -cos(boat.yaw)
    const speed = Math.hypot(boat.vx,boat.vz)
    idle = speed<1 ? idle+dt : 0
    if(idle>1.3) leave = Math.min(leave,time+6.2)
    if(time<leave && time+dt>=leave) outward = boat.yaw + side*1.18
    time += dt

    pod.forEach((p,i) => {
      if(time-p.dive>2.4) return
      const rx = p.x-boat.x, rz = p.z-boat.z
      const r = Math.max(.1,Math.hypot(rx,rz))
      const a = time*1.32+p.phase
      const lead = (i<2 ? 4.3 : -.9)+1.86*sin(a)
      const lateral = p.lane*((i<2 ? 3.45 : 5.8)+.93*cos(a*.68))
      const tx = lead*fx-lateral*fz, tz = lead*fz+lateral*fx
      // Steer toward a moving bow wave. At low speed the same swimmers
      // follow a tangent and gradually settle on different orbital radii.
      const orbit = smooth(3.1,.75,speed)
      const radial = (6.2+i*.99-r)*1.6
      const tangent = side*(6.4+i*.76)
      let vx = boat.vx+lerp((tx-rx)*1.55-tz*boat.spin*.75,(rx*radial-rz*tangent)/r,orbit)
      let vz = boat.vz+lerp((tz-rz)*1.55+tx*boat.spin*.75,(rz*radial+rx*tangent)/r,orbit)
      if(time>=leave) {
        if(!Number.isFinite(p.dive)) {
          // Finish a leap already in progress or make a last staggered leap.
          if(Math.abs(p.peak-time)>1.12) p.peak = time+1.13+i*.44
          p.dive = Math.max(time,p.peak+.75)
        }
        const angle = outward+(i-1.5)*.29
        vx = 10*sin(angle)
        vz = -10*cos(angle)
      }
      // Start turning away earlier when the hull is closing quickly.
      const closing = ((boat.vx-p.dx*p.speed)*rx+(boat.vz-p.dz*p.speed)*rz)/r
      const repel = smooth(5.4,2.5,r-.26*clamp(closing,0,12))*16/r
      vx += rx*repel
      vz += rz*repel
      for(const other of pod) {
        if(other===p || other.blocked || p.blocked) continue
        const x = p.x-other.x, z = p.z-other.z
        const gap = Math.hypot(x,z), push = 4*smooth(3.5,.8,gap)
        vx += x*push
        vz += z*push
        // Maintain clearance even mid-turn, when heading is rate limited.
        const drift = dt*10*smooth(2.7,.8,gap)
        p.x += x*drift
        p.z += z*drift
      }
      // Integrate a bounded turn rate rather than pinning the group to the hull.
      const maxTurn = dt*lerp(6,.75,smooth(-.3,.1,p.y)*smooth(3.3,5,r))
      const turn = clamp(Math.atan2(p.dx*vz-p.dz*vx,p.dx*vx+p.dz*vz),-maxTurn,maxTurn)
      const heading = Math.atan2(p.dz,p.dx)+turn
      if(!p.blocked) {
        p.dx = cos(heading)
        p.dz = sin(heading)
        p.speed = lerp(p.speed,clamp(Math.hypot(vx,vz),3,14),1-Math.exp(-4*dt))
        // Leave enough room to decelerate and dive before a reef or pier.
        for(let d=0;d<3+p.speed*1.06;d+=1.6) {
          if(depth(p.x+d*p.dx,p.z+d*p.dz)<4) {
            p.blocked = true
            p.dive = Math.min(time,p.dive)
            p.diveY = p.y<0 ? p.y : -1.2
            if(p.y<0) p.peak = -Infinity
            break
          }
        }
      }
      if(p.blocked) p.speed *= Math.exp(-dt*3.6)
      p.x += p.dx*p.speed*dt
      p.z += p.dz*p.speed*dt

      if(time<leave && !p.blocked && time>p.peak+1.1) {
        p.peak = approach+.24+i*1.27+interval*(++p.jumps)+.48*rand()
        p.height = .94+rand()*.93
      }

      const size = p.size, swim = 1.98*time + 2*i
      const cruise = p.blocked ? p.diveY : -1.15+.35*sin(swim)-10*smooth(approach,.1,time)
      const submerged = cruise-11*smooth(0,1.88,time-p.dive)
      const arc = p.height-4.905*(time-p.peak)**2
      const blend = clamp((arc-submerged+.83)/1.66)
      const y = submerged + .83*blend*blend+Math.max(0,arc-submerged-.83)
      if((p.y<0)!==(y<0)) {
        // Keep foam at the actual crossing, even if boat and swimmers turn.
        const back = dt*y/(y-p.y)
        if (y<0) sound?.('splash',p.x-p.dx*p.speed*back,p.z-p.dz*p.speed*back)
        splashes.push({ x:p.x-p.dx*p.speed*back, z:p.z-p.dz*p.speed*back,
          dx:p.dx, dz:p.dz, speed:p.speed, time:time-back, entry:y<0 })
      }
      const wake = smooth(-1.53,-.32,y)*(1-smooth(0,.63,y))
      if(wake>.01) spray.patch(p,-2.52,.12,.91,-wake)
      const pitch = Math.atan2(y-p.y,dt*Math.max(p.speed,2))
      p.y = y
      const cp = cos(pitch), sp = sin(pitch)
      p.roll = lerp(p.roll,turn*.045/Math.max(dt,.005),1-Math.exp(-8*dt))
      const bank = -.12 + .17*sin(swim*.81) + p.roll
      const cb = cos(bank), sb = sin(bank)
      for(let j=0;j<n;j++) {
        const x = shape.positions[3*j], v = shape.positions[3*j+1], w = shape.positions[3*j+2]
        const flex = smooth(-.13,-1.51,x)
        const beat = sin(time*8.3+i*1.7+x*1.8)*flex*(.39-.32*blend)
        const arch = .155*x*x*blend
        const up = v*cb-w*sb+beat-arch, side = v*sb+w*cb
        const s = x*cp-up*sp
        pos.setXYZ(n*i+j,p.x+size*(s*p.dx-side*p.dz),y+size*(x*sp+up*cp),p.z+size*(s*p.dz+side*p.dx))
      }
    })
    while(splashes.length && time-splashes[0].time>1.6) splashes.shift()
    for(const s of splashes) spray.crossing(s,time-s.time,s.entry)
    pos.needsUpdate = true
    spray.finish()
    return splashes.length>0 || pod.some(p=>time-p.dive<=2.4)
  }
  update(0,boat,depth)
  geometry.computeVertexNormals()
  return { body, effects, update }
}
