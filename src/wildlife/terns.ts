import * as THREE from 'three'
import type { Daylight } from '../daylight.ts'
import type { Point } from '../archipelago.ts'
import { clamp, lerp, randomFrom, smooth } from '../noise.ts'
import type { Vessel } from '../sailing.ts'
import type { Encounter, WaterDepth } from './types.ts'

const { cos,sin,atan2,hypot,PI } = Math
const tau = PI*2

// Local X points along the bill. Articulate the long primaries separately
// from the upper wing so that the wrist leads on the upstroke.
export function ternShape() {
  const nodes: {x:number,y:number,z:number,wing:boolean,color:THREE.Color}[] = []
  const faces: number[] = []
  function vertex(x:number,y:number,z:number,tint:number,wing=false) {
    return nodes.push({x,y,z,wing,color:new THREE.Color(tint)})-1
  }
  const white = 0xfffdf3, pearl = 0xd7e4ec, ink = 0x223144
  const stations = [
    [-.37,.02,.024,.046],[-.13,.01,.103,.106],[.09,0,.126,.13],[.2,.01,.112,.1],
    [.273,.053,.107,.094],[.352,.062,.078,.072],[.385,.053,.032,.046],
  ]
  for (const [x,y,h,w] of stations) {
    const start = nodes.length
    for (let j=0;j<10;j++) {
      const a = j*tau/10
      const color = x>.21 && cos(a)>.11 ? ink : cos(a)<-.2 ? pearl : white
      const i = vertex(x,y+cos(a)*h,sin(a)*w,color)
      const n = start+(j+1)%10
      if(start) faces.push(i-10,n-10,n,i-10,n,i)
    }
  }
  const bill = vertex(.54,.046,0,0xf57627)
  const base = nodes.length
  for(let i=0;i<6;i++) {
    const p = vertex(.36,.056+.038*cos(i*PI/3),.047*sin(i*PI/3),0xff962a)
    faces.push(bill,p,base+(i+1)%6)
  }
  for (const s of [-1,1]) {
    const tail = vertex(-.19,.026,0,pearl)
    const end = vertex(-.62,.08,s*.205,white)
    const flank = vertex(-.265,.018,s*.079,white)
    const fork = vertex(-.414,.042,0,white)
    faces.push(tail,flank,fork,flank,end,fork)
    const eye = vertex(.329,.067,s*.084,0x131e28)
    for(let i=0;i<6;i++) {
      const a = i*PI/3
      const p = vertex(.329+.018*cos(a),.067+.021*sin(a),s*.081,ink)
      faces.push(eye,p,eye+1+(i+1)%6)
    }
    // Span, leading edge, trailing edge, camber, upper surface.
    const wing = [
      [.06,.155,-.19,.039,white],[.24,.19,-.19,.072,white],[.49,.207,-.085,.086,pearl],
      [.675,.136,-.113,.052,white],[.825,.028,-.17,.019,pearl],
      [.953,-.103,-.226,-.009,ink],[1.06,-.252,-.252,-.04,ink],
    ]
    for(const [i,[span,front,back,up,tint]] of wing.entries()) {
      const a = vertex(front,up,s*span,tint,true)
      vertex(lerp(front,back,.46),up+.16*(front-back),s*span,tint,true)
      vertex(back,up-.025,s*span,span>.8 ? ink : 0xbecedb,true)
      if(i) for(let j=a;j<a+2;j++) faces.push(j-3,j-2,j,j,j-2,j+1)
    }
  }
  return { nodes,faces }
}

function splashes(group: THREE.Group, rand: () => number) {
  const hits: (Point & { at:number })[] = []
  const drops = Array.from({length:18},() => {
    const a = rand()*tau, r = .48+rand()*1.25
    return { dx:r*cos(a),dz:r*sin(a),vy:1.6+2.14*rand(),delay:.11*rand(),size:.025+.041*rand() }
  })
  // Dive times are separated by at least half a second.
  const spray = new THREE.InstancedMesh(new THREE.OctahedronGeometry(),
    new THREE.MeshBasicMaterial({color:0xe2faff}),4*drops.length)
  const matrix = new THREE.Matrix4()
  spray.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  const geo = new THREE.BufferGeometry()
  const p = new THREE.BufferAttribute(new Float32Array(4*4*3),3)
  const uv = p.clone()
  geo.setAttribute('position',p)
  geo.setAttribute('ring',uv)
  geo.setIndex([0,4,8,12].flatMap(i => [i,i+1,i+2,i+2,i+1,i+3]))
  const rings = new THREE.Mesh(geo,new THREE.ShaderMaterial({
    side:THREE.DoubleSide,forceSinglePass:true,transparent:true,depthWrite:false,
    blending:THREE.CustomBlending,blendSrc:THREE.ZeroFactor,blendDst:THREE.OneFactor,
    blendSrcAlpha:THREE.ZeroFactor,blendDstAlpha:THREE.OneMinusSrcAlphaFactor,
    vertexShader:`
      attribute vec3 ring;
      varying vec3 v;
      void main(){
        v = ring;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec3 v;
      void main(){
        float t = v.z;
        float fleck = sin(21.*v.x-4.*t)*cos(16.*v.y+2.*t)+.43*sin(34.*(v.x+v.y));
        float r = length(v.xy) + .035*fleck;
        float d = r-.16-.97*t;
        float rim = exp(-17.*abs(d))+.4*exp(-21.*abs(d+.23));
        float bubbles = (1.-smoothstep(.08,.58,r))*(1.-smoothstep(0.,.86,t));
        float a = smoothstep(0.,.075,t)*(1.-smoothstep(.19,1.37,t));
        gl_FragColor = vec4(1.,1.,1.,a*min(.96,(rim+bubbles)*(.83+.25*fleck)));
      }`,
  }))
  spray.frustumCulled = rings.frustumCulled = false
  group.add(spray,rings)
  function draw(t:number) {
    while(hits.length && t-hits[0].at>1.37) hits.shift()
    spray.count = 0
    for(const [i,hit] of hits.entries()) {
      const age = t-hit.at
      for(let j=0;j<4;j++) {
        const x = j%2 ? 1.78 : -1.78, z = j<2 ? 1.78 : -1.78
        p.setXYZ(4*i+j,hit.x+x,.1,hit.z+z)
        uv.setXYZ(4*i+j,x,z,age)
      }
      for(const d of drops) {
        const s = age-d.delay, y = s*(d.vy-4.905*s)
        if(s<0 || y<.015) continue
        const size = d.size*(1-s)
        matrix.makeScale(size,size*1.52,size).setPosition(hit.x+s*d.dx,y,hit.z+s*d.dz)
        spray.setMatrixAt(spray.count++,matrix)
      }
    }
    spray.visible = spray.instanceMatrix.needsUpdate = spray.count>0
    geo.setDrawRange(0,hits.length*6)
    rings.visible = p.needsUpdate = uv.needsUpdate = hits.length>0
  }
  return { hits,draw }
}

export function createTerns(center: Point, seed: number, onDive: (x:number,z:number)=>void): Encounter {
  const rand = randomFrom(seed)
  const body = new THREE.Group(), effects = new THREE.Group()
  const count = 6+Math.floor(4*rand())
  const phase = rand()*tau, direction = rand()<.5 ? -1 : 1
  const dives = count+3
  const flock = Array.from({length:count},(_,i) => {
    // Pick every other bird against the orbit so an incoming bird never aims
    // directly into the path of the one pulling up from the previous dive.
    const slot = (2*i)%count+(count%2===0 && i>=count/2 ? 1 : 0)
    const times = []
    for(let j=i;j<dives;j+=count) times.push(3.55+10*j/(dives-1)+rand()*.28)
    return {
      times, start:phase-direction*tau*slot/count, radius:5.8+rand()*4.2, height:5.42+rand()*1.34,
      sway:.73+rand()*.25, beat:rand()*tau, scale:.88+rand()*.2,
      entry:Math.min(2.7+rand()*.95,times[0]-1.54), leave:15.1+rand()*.95,
      offset:.3+rand()*1.53, bank:0, pitch:0, flap:14+rand()*4, escape:.85+rand()*.48,
    }
  })
  type Bird = typeof flock[number]

  // Vary angular speed within the bird's sector, keeping neighbours separated
  // throughout the orbit without locking their wingbeats or paths together.
  function bearing(b:Bird,t:number) {
    return b.start+direction*(t+.115*sin(b.sway*t+b.beat))
  }

  // Shift a short arc towards the centre of the bait ball while preserving
  // the tangent at impact. The bird continues across the fish as it pulls up.
  function flight(b:Bird,t:number) {
    const a = bearing(b,Math.max(t,b.entry))
    const approach = Math.max(0,b.entry-t)
    const rate = 1+.115*b.sway*cos(b.sway*b.entry+b.beat)
    const trail = direction*(rate*b.radius+2.66*approach)*approach
    let x = center.x+b.radius*cos(a)+sin(a)*trail
    let z = center.z+b.radius*sin(a)-cos(a)*trail
    let y = b.height+.48*cos(t*1.8+b.beat)+approach*1.87
    let fold = 0
    for(const at of b.times) {
      const dt = t-at
      if(Math.abs(dt)>1.53) continue
      const angle = bearing(b,at)
      // Lose altitude before cutting across the adjacent flight lane.
      const slide = (b.radius-b.offset)*.5*(1+cos(PI*clamp(dt/1.14,-1,1)))
      x -= cos(angle)*slide
      z -= sin(angle)*slide
      const u = (hypot(dt,.042)-.042)/(dt<0 ? 1.23 : 1.42)
      y = lerp(-.081,y,smooth(0,1,Math.sqrt(u)))
      fold = smooth(.81,.16,Math.abs(dt+.054))
    }
    return { x,y,z,fold }
  }

  function position(b:Bird,t:number) {
    if(t<=b.leave) return flight(b,t)
    // Leave along the current heading and peel away on a widening tangent.
    const p = flight(b,b.leave), q = flight(b,b.leave-.02)
    const dt = t-b.leave
    const heading = atan2(p.z-q.z,p.x-q.x)-direction*b.escape
    const glide = (1-Math.exp(-3.2*dt))/3.2
    const distance = (dt-glide)*14.5
    return {
      x:p.x+(p.x-q.x)*50*glide+distance*cos(heading),
      z:p.z+(p.z-q.z)*50*glide+distance*sin(heading),
      y:lerp(p.y,12.4,1-Math.exp(-.58*dt)), fold:p.fold*smooth(.35,0,dt),
    }
  }

  const { nodes,faces } = ternShape()
  const n = nodes.length, indices = flock.flatMap((_,i) => faces.map(k => k+i*n))
  function batch(shadow:boolean) {
    const geometry = new THREE.BufferGeometry()
    const pos = new THREE.BufferAttribute(new Float32Array(count*n*3),3).setUsage(THREE.DynamicDrawUsage)
    const color = new THREE.BufferAttribute(new Float32Array(count*n*4),4).setUsage(THREE.DynamicDrawUsage)
    geometry.setAttribute('position',pos)
    geometry.setAttribute('color',color)
    geometry.setIndex(indices)
    const opts = { side:THREE.DoubleSide,vertexColors:true,transparent:true,forceSinglePass:true,alphaTest:.001 }
    const mat = shadow ? new THREE.MeshBasicMaterial({...opts,depthFunc:THREE.LessDepth}) :
      new THREE.MeshLambertMaterial({...opts,flatShading:true,emissive:0x17191b})
    const mesh = new THREE.Mesh(geometry,mat)
    mesh.frustumCulled = false
    mesh.renderOrder = shadow ? 1 : 2
    body.add(mesh)
    return { pos,color }
  }
  const birds = batch(false), shadows = batch(true)
  const splash = splashes(effects,rand)
  let time = 0, scared = false
  function update(dt:number, boat:Vessel, depth:WaterDepth, daylight?:Daylight) {
    const axis = daylight?.light.axis
    const sx = axis ? axis.x/axis.y : .714, sz = axis ? axis.z/axis.y : -.524
    const previous = time
    time += dt
    // React slightly ahead of the bow when a fast boat enters the feeding area.
    if(!scared && Math.min(hypot(center.x-boat.x,center.z-boat.z),
      hypot(center.x-boat.x-.44*boat.vx,center.z-boat.z-.44*boat.vz)) < 5.1) {
      scared = true
      for(const b of flock) b.leave = Math.min(b.leave,previous+rand()*.13)
    }
    let alive = false
    for(const [i,b] of flock.entries()) {
      for(const at of b.times) {
        if(scared || at<=previous || at>time) continue
        const {x,z} = flight(b,at)
        if(depth(x,z)>.5) {
          splash.hits.push({ x,z,at })
          onDive(x,z)
        }
      }
      const p = position(b,time), a = position(b,time-.02), c = position(b,time+.02)
      const dx = c.x-a.x, dz = c.z-a.z
      const yaw = atan2(dz,dx), fx = cos(yaw), fz = sin(yaw)
      const turn = (fx*(c.z+a.z-2*p.z)-fz*(c.x+a.x-2*p.x))/.0004
      const bank = clamp(atan2(turn,9.8),-.68,.68)*(1-p.fold)
      b.bank = lerp(b.bank,bank,1-Math.exp(-dt*6))
      b.pitch = lerp(b.pitch,atan2(c.y-a.y,hypot(dx,dz)),1-Math.exp(-dt*22))
      const cp = cos(b.pitch), sp = sin(b.pitch), cb = cos(b.bank), sb = sin(b.bank)
      const left = time-b.leave
      const alpha = smooth(0,.82,time)*smooth(5.65,4.2,left)
      if(left<5.65) alive = true
      const beat = b.flap*time+b.beat
      const effort = Math.max(smooth(.12,.73,cos(time*2+b.beat)),smooth(-.1,.35,left))
      const amplitude = (.076+.54*effort)*(1-p.fold)
      const arm = .18+amplitude*sin(beat), tip = -.21+amplitude*1.15*sin(beat-1.02)
      const occlusion = alpha*clamp(.39-.023*p.y,.09,.37)*smooth(-.2,.66,p.y)
      for(let j=0;j<n;j++) {
        const v = nodes[j], k = i*n+j
        let { x,y,z } = v
        if(v.wing) {
          const span = Math.abs(z)-.06
          const inner = Math.min(.43,span), outer = span-inner
          const reach = inner*cos(arm)+outer*cos(tip)
          x -= reach*p.fold*.85
          y += inner*sin(arm)+outer*sin(tip)
          z = Math.sign(z)*(.06+reach*(1-.8*p.fold))
        }
        const up = y*cb-z*sb, side = y*sb+z*cb
        const along = x*cp-up*sp
        const wx = p.x+b.scale*(fx*along-fz*side), wz = p.z+b.scale*(fz*along+fx*side)
        const wy = p.y+b.scale*(x*sp+up*cp)
        birds.pos.setXYZ(k,wx,wy,wz)
        birds.color.setXYZW(k,v.color.r,v.color.g,v.color.b,alpha)
        shadows.pos.setXYZ(k,wx-sx*wy,-.055,wz-sz*wy)
        shadows.color.setXYZW(k,.003,.016,.036,occlusion)
      }
    }
    for(const batch of [birds,shadows]) batch.pos.needsUpdate = batch.color.needsUpdate = true
    splash.draw(time)
    return alive || splash.hits.length>0
  }
  return { body,effects,update }
}
