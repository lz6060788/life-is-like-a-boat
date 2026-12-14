import * as THREE from 'three'
import type { Point } from '../archipelago.ts'
import type { Daylight } from '../daylight.ts'
import { clamp, lerp, randomFrom, smooth } from '../noise.ts'
import type { Vessel } from '../sailing.ts'
import type { Encounter, WaterDepth } from './types.ts'

const { cos,sin,hypot,PI } = Math
const tau = PI*2
const minFlock = 4

// A sunflower search follows narrow and uneven shelves without assuming that
// the nearest shore is straight. Both feet need clearance from the rocks.
function waders(center:Point, rand:()=>number, depth:WaterDepth) {
  const count = minFlock+Math.floor(4*rand()), offset = rand()*tau
  const sites: (Point & { bed:number })[] = []
  for(let i=0; i<226 && sites.length<count; i++) {
    const a = i*2.399963+offset, r = 7.1*Math.sqrt(i/225)
    const x = center.x+cos(a)*r, z = center.z+sin(a)*r
    const bed = depth(x,z)
    if(bed<.26 || bed>1.03) continue
    if(sites.some(p=>hypot(p.x-x,p.z-z)<1.83)) continue
    if(Math.min(depth(x+.45,z),depth(x-.45,z),depth(x,z+.45),depth(x,z-.45))<.09) continue
    sites.push({ x,z,bed })
  }
  return sites.map((p,i) => {
    const outward = Math.atan2(depth(p.x,p.z+1.4)-depth(p.x,p.z-1.4),
      depth(p.x+1.4,p.z)-depth(p.x-1.4,p.z))
    const facing = outward + (rand()<.5 ? -1 : 1)*(.64+.77*rand())
    return { ...p, facing, outward, size:.94+rand()*.13, beat:tau*rand(), phase:tau*rand(),
      period:.88+rand()*.37, delay:.17*i+.35*rand(), drinking:false, forage:0,
      flight:Infinity, heading:outward, step:-1, start:15.5+i*.49+rand()*.7 }
  })
}

function waterRings(effects:THREE.Group) {
  const marks: (Point & { t:number; power:number })[] = []
  const geo = new THREE.BufferGeometry()
  const pos = new THREE.BufferAttribute(new Float32Array(48*12),3)
  const uv = new THREE.BufferAttribute(new Float32Array(48*16),4)
  geo.setAttribute('position',pos)
  geo.setAttribute('ring',uv)
  geo.setIndex(Array.from({length:48},(_,i)=>i*4).flatMap(i=>[i,i+1,i+2,i+2,i+1,i+3]))
  const mesh = new THREE.Mesh(geo,new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,forceSinglePass:true,side:THREE.DoubleSide,
    blending:THREE.CustomBlending,blendSrc:THREE.ZeroFactor,blendDst:THREE.OneFactor,
    blendSrcAlpha:THREE.ZeroFactor,blendDstAlpha:THREE.OneMinusSrcAlphaFactor,
    vertexShader:`
      varying vec4 v;
      attribute vec4 ring;
      void main(){
        v = ring;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec4 v;
      void main(){
        float t = v.z, power = v.w;
        float r = length(v.xy) + .018*sin(v.x*29.+t*7.)*cos(v.y*24.);
        float edge = r-.064-t*(.4+.45*power);
        float front = exp(-abs(edge)*22.)+.45*exp(-abs(edge+.16)*28.);
        float fizz = (1.-smoothstep(.04,.29,r))*(1.-smoothstep(.1,.53,t))*power;
        gl_FragColor = vec4(1.,1.,1.,min(.91,front+fizz)*power*smoothstep(0.,.07,t)*(1.-smoothstep(.16,1.25,t)));
      }`,
  }))
  effects.add(mesh)
  mesh.frustumCulled = false
  function draw(t:number) {
    while(marks.length && (t-marks[0].t>1.25 || marks.length>48)) marks.shift()
    for(const [i,hit] of marks.entries()) for(let j=0;j<4;j++) {
      const x = j%2 ? 1.35 : -1.35, z = j<2 ? 1.35 : -1.35
      pos.setXYZ(i*4+j,hit.x+x,.086,hit.z+z)
      uv.setXYZW(i*4+j,x,z,t-hit.t,hit.power)
    }
    geo.setDrawRange(0,marks.length*6)
    mesh.visible = pos.needsUpdate = uv.needsUpdate = marks.length>0
  }
  return { draw,marks }
}

const blush = 0xffb6ad, rose = 0xff6782, red = 0xef3953, leg = 0xe87471
const cream = 0xffdfce, black = 0x202238
const palette = new Map([blush,rose,red,leg,cream,black,0xffc848].map(c=>[c,new THREE.Color(c)]))
type Section = [number,number,number,number,number,number] // x, y, z, height, width, colour

// Accelerate along the water for 1.53 seconds and keep the last speed aloft.
const travel = (s:number) => 3.05*clamp(s,0,1.53)**2 + 9.333*Math.max(0,s-1.53)

export function createFlamingos(center:Point, seed:number, depth:WaterDepth): Encounter | null {
  const flock = waders(center,randomFrom(seed),depth)
  if(flock.length<minFlock) return null
  const body = new THREE.Group(), effects = new THREE.Group(), rings = waterRings(effects)
  const indices: number[] = []
  const capacity = (60+56+64+2*(8+24+28))*flock.length
  function batch(shadow:boolean) {
    const geo = new THREE.BufferGeometry()
    const pos = new THREE.BufferAttribute(new Float32Array(capacity*3),3).setUsage(THREE.DynamicDrawUsage)
    const color = new THREE.BufferAttribute(new Float32Array(capacity*4),4).setUsage(THREE.DynamicDrawUsage)
    geo.setAttribute('position',pos)
    geo.setAttribute('color',color)
    const opts = { transparent:true,alphaTest:.001,side:THREE.DoubleSide,vertexColors:true,forceSinglePass:true }
    const mat = shadow ? new THREE.MeshBasicMaterial({...opts,depthFunc:THREE.LessDepth}) :
      new THREE.MeshLambertMaterial({...opts,flatShading:true,emissive:0x261718})
    const mesh = new THREE.Mesh(geo,mat)
    mesh.frustumCulled = false
    mesh.renderOrder = shadow ? 1 : 2
    body.add(mesh)
    return { geo,pos,color }
  }
  const birds = batch(false), shadows = batch(true)
  let time = 0, n = 0, building = true

  function pose(b:typeof flock[number],sx:number,sz:number) {
    const age = time-b.flight
    const run = clamp(age,0,1.53)
    const distance = travel(age)
    const lift = 10.4*(1-Math.exp(-.41*Math.max(0,age-1.21)))
    const fx = cos(b.heading), fz = sin(b.heading)
    const x = b.x+fx*distance, z = b.z+fz*distance
    const turn = Math.atan2(sin(b.heading-b.facing),cos(b.heading-b.facing))
    const facing = b.facing+turn*smooth(-.68,.23,age)+.14*sin(time*.91+b.phase)*smooth(.24,-.23,age)
    const u = cos(facing), v = sin(facing)
    const spreading = smooth(-.47,.43,age)
    const running = smooth(-.12,.37,age)*smooth(2.09,1.42,age)
    const stride = time*13.6+b.beat
    const size = b.size
    const standing = 1.28-.63*b.bed
    const baseline = lerp(standing,1.12,smooth(0,1,run))+lift+.026*sin(time*3+b.phase)+.086*running*Math.abs(sin(stride))
    const alpha = smooth(0,1.37,time-b.delay)*smooth(8.19,6.58,age)
    const shadow = alpha*clamp(.44-lift*.036,.065,.44)
    function vertex(px:number,py:number,pz:number,hex:number) {
      const X = x+size*(u*px-v*pz), Y = baseline+size*py, Z = z+size*(v*px+u*pz)
      const c = palette.get(hex)!
      birds.pos.setXYZ(n,X,Y,Z)
      birds.color.setXYZW(n,c.r,c.g,c.b,alpha)
      shadows.pos.setXYZ(n,X-sx*Y,-.052,Z-sz*Y)
      shadows.color.setXYZW(n,.004,.026,.036,shadow)
      return n++
    }
    // Build a tapered tube normal to the local tangent of each articulated part.
    function loft(rows:Section[],sides=8) {
      for(let i=0;i<rows.length;i++) {
        const [x,y,z,h,w,tint] = rows[i]
        const a = rows[Math.max(i-1,0)], c = rows[Math.min(i+1,rows.length-1)]
        const angle = Math.atan2(c[1]-a[1],c[0]-a[0])
        const start = n
        for(let j=0;j<sides;j++) {
          const dy = h*cos(tau*j/sides)
          const k = vertex(x-dy*sin(angle),y+dy*cos(angle),z+w*sin(tau*j/sides),tint)
          const next = start+(j+1)%sides
          if(building && i) indices.push(k-sides,next-sides,next,k-sides,next,k)
        }
      }
    }
    loft([[-.76,.131,0,.012,.046,rose],[-.53,.048,0,.112,.156,rose],
      [-.28,.025,0,.219,.222,blush],[.022,0,0,.249,.232,blush],
      [.26,.01,0,.172,.157,blush],[.41,.069,0,.032,.049,cream]],10)

    const forage = b.forage
    const reaching = smooth(-.37,1.39,age)
    const neck: Section[] = []
    let hx = .285, hy = .063
    const raised = [.61,1.42,1.94,1.91,1.02,.16]
    const lowered = [.08,-.53,-1.04,-1.51,-1.38,-.93]
    for(let i=0;i<7;i++) {
      const r = i===0 ? .119 : i===1 ? .079 : .059
      neck.push([hx,hy,0,r,r,i<3 ? rose : blush])
      if(i===6) break
      const dip = lowered[i]*clamp((standing/size-.12)/.92,.54,1.23)
      const pitch = lerp(lerp(raised[i]+.048*sin(time*1.6+i+b.beat),dip,forage),.116,reaching)
      hx += .23*cos(pitch)
      hy += .23*sin(pitch)
    }
    loft(neck)
    loft([[hx-.13,hy-.031,0,.045,.057,blush],[hx-.024,hy+.012,0,.143,.127,blush],
      [hx+.094,hy+.028,0,.115,.115,cream],[hx+.15,hy+.019,0,.074,.07,cream],
      [hx+.24,hy-.018,0,.079,.067,blush],[hx+.288,hy-.08,0,.064,.061,black],
      [hx+.302,hy-.18,0,.031,.033,black],[hx+.29,hy-.212,0,.006,.005,black]])
    if(forage>.955 && !b.drinking && alpha>.45) {
      rings.marks.push({x:x+size*(hx+.29)*u,z:z+size*(hx+.29)*v,t:time,power:.51})
    }
    b.drinking = forage>.955
    const stroke = time*10.7+b.beat
    for(const sign of [-1,1]) {
      const eye = vertex(hx+.057,hy+.05,sign*.131,black)
      for(let j=0;j<7;j++) {
        const a = tau*j/7
        const k = vertex(hx+.057+.03*cos(a),hy+.05+.029*sin(a),sign*.122,0xffc848)
        if(building) indices.push(eye,k,eye+1+(j+1)%7)
      }
      // Long legs flex at the hock, then streamline behind the tail.
      const step = running*sign*cos(stride), back = smooth(1.38,2.62,age)
      const legY = lerp((-baseline-b.bed*.56)/size,-1.15,running)
      const toeX = lerp(-.065+.42*step,-1.43,back)
      const toeY = lerp(legY+.37*running*Math.max(0,sign*sin(stride)),-.095,back)
      const kneeX = lerp(-.21+.2*step,-.73,back)
      const s = sign*.089
      loft([[-.06,-.115,s,.057,.05,rose],[kneeX,.5*toeY-.055,s,.034,.035,leg],
        [toeX,toeY,s,.029,.03,leg],[toeX+.17-.32*back,toeY+.006,s,.016,.047,red]],6)
      // The closed wing rests over the flank. Unfold coral coverts first,
      // with the black flight feathers pivoting at the wrist just afterwards.
      const arm = .21+.72*sin(stroke), tip = -.09+.84*sin(stroke-.94)
      const sections = [
        [0,.239,-.26,rose],[.26,.264,-.307,rose],[.57,.249,-.396,red],
        [.8,.25,-.347,red],[1.05,.173,-.312,red],[1.32,.043,-.307,black],[1.56,-.174,-.22,black],
      ]
      for(const [i,[span,front,rear,tint]] of sections.entries()) {
        const ratio = span/1.56
        const inner = Math.min(span,.68), outer = span-inner
        const away = .112+inner*cos(arm)+outer*cos(tip)
        const height = .061+inner*sin(arm)+outer*sin(tip)
        const start = n
        for(let j=0;j<4;j++) {
          const f = j/3
          const closed = .23-.85*ratio-.15*f
          const wy = lerp(.165-.053*ratio-.29*f*(1-ratio*.73),height+.057*sin(f*PI),spreading)
          const wz = lerp(.157+.108*sin(PI*ratio),away,spreading)
          const k = vertex(lerp(closed,lerp(front,rear,f),spreading),wy,sign*wz,j===3 && i>1 ? black : tint)
          if(building && i && j) indices.push(k-5,k-4,k,k,k-1,k-5)
        }
        if(building && i===0) indices.push(start,start+1,start+2,start,start+2,start+3)
      }
    }
    const step = Math.floor((age-.09)*4.2)
    if(step>b.step && age<1.41 && alpha>.22) {
      b.step = step
      const side = step%2 ? -.12 : .12
      rings.marks.push({x:x-fz*side,z:z+fx*side,t:time,power:.86})
    }
  }

  function update(dt:number,boat:Vessel,depth:WaterDepth,daylight?:Daylight) {
    const axis = daylight?.light.axis
    time += dt
    n = 0
    let alive = false
    for(const b of flock) {
      const dx = b.x-boat.x, dz = b.z-boat.z
      const gap = Math.min(hypot(dx,dz),hypot(dx-.8*boat.vx,dz-.8*boat.vz))
      if(gap<6.1) {
        b.start = Math.min(b.start,time+.21+.33*b.delay)
        if(b.flight>b.start) b.flight = Infinity
      }
      if(!Number.isFinite(b.flight) && time>=b.start-1.7) {
        b.flight = b.start
        let best = -Infinity
        for(const shift of [-1.3,-1.04,-.82,-.59,-.35,-.16,0,.16,.35,.59,.82,1.04,1.3]) {
          const a = b.outward+shift
          const u = cos(a), v = sin(a)
          let score = .6*Math.abs(shift)+1.45*(u*dx+v*dz)/Math.max(1,hypot(dx,dz))
          for(const r of [.75,1.5,2.4,3.6,5.1,6.7]) {
            const h = depth(b.x+r*u,b.z+r*v)
            score += h<.16 ? -9 : .15*Math.min(h,2)
          }
          // Check the takeoff lane against birds still on the water and
          // the projected position of those already committed to a heading.
          for(const mate of flock) {
            if(mate===b) continue
            let gap = Infinity
            for(let s=.28;s<2.84;s+=.16) {
              const r = travel(s)
              const t = Math.max(0,b.flight+s-mate.flight)
              const m = travel(t)
              const dh = 3.4*(Math.max(0,s-1.21)-Math.max(0,t-1.21))
              gap = Math.min(gap,hypot(b.x+u*r-mate.x-m*cos(mate.heading),
                b.z+v*r-mate.z-m*sin(mate.heading),dh))
            }
            score -= 5*Math.max(0,2.2-gap)**2
          }
          if(score>best) { best = score; b.heading = a }
        }
      }
      const low = smooth(-.21,.74,cos(time*b.period+b.phase))*smooth(-.92,-1.68,time-b.flight)
      b.forage = lerp(b.forage,low,1-Math.exp(-dt*12))
      pose(b,axis ? axis.x/axis.y : .714,axis ? axis.z/axis.y : -.524)
      if(time-b.flight<8.19) alive = true
    }
    if(building) {
      birds.geo.setIndex(indices)
      shadows.geo.setIndex(indices)
      building = false
    }
    for(const group of [birds,shadows]) group.pos.needsUpdate = group.color.needsUpdate = true
    rings.draw(time)
    return alive
  }
  return { body,effects,update }
}
