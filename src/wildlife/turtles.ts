import * as THREE from 'three'
import type { Point } from '../archipelago.ts'
import { clamp, lerp, randomFrom, smooth } from '../noise.ts'
import type { Vessel } from '../sailing.ts'
import type { Encounter, WaterDepth } from './types.ts'

const { sin, cos, hypot, PI } = Math

// Local +X points to the beak. The head and each paddle bend independently
// of the rigid carapace, all within one indexed mesh per swimmer.
function turtle(rand: () => number) {
  const xyz: number[] = [], colors: number[] = [], faces: number[] = []
  const tint = new THREE.Color()
  function point(x: number,y: number,z: number,color: number) {
    tint.setHex(color)
    colors.push(tint.r,tint.g,tint.b)
    xyz.push(x,y,z)
    return xyz.length/3-1
  }
  function join(start: number,n: number) {
    for (let i=0; i<n; i++) {
      const a = start+i, b = start+(i+1)%n
      faces.push(a-n,b-n,b,a-n,b,a)
    }
  }
  // Each ring is a cross-section along the neck, head or tail.
  function oval(x: number,y: number,z: number,l: number,h: number,w: number,back: number,under = back) {
    for (let i=0; i<=6; i++) {
      const a = i*PI/6, start = xyz.length/3
      for (let j=0; j<10; j++) {
        const u = j*PI/5
        point(x+l*cos(a),y+h*sin(a)*cos(u),z+w*sin(a)*sin(u),cos(u)<-.05 ? under : back)
      }
      if (i) join(start,10)
    }
  }
  const skin = 0x83a450, cream = 0xffdf91, ink = 0x423620
  oval(-.06,-.04,0,.85,.18,.61,0x937137,cream)
  oval(-.86,-.09,0,.22,.045,.073,skin)
  // Split the dome into five vertebral shields, staggered lateral plates,
  // and a narrow band of marginal scutes. Inset rings pick out the seams.
  type UV = [number,number]
  function scute(rim: UV[],tone: number,edge = false) {
    const n = rim.length
    let x = 0,z = 0
    for (const p of rim) { x += p[0]/n; z += p[1]/n }
    for (const [scale,rise,c] of [[1,0,ink],[.87,.012,edge ? cream : 0xefbe56],[.72,.013,tone],[0,.029,tone]]) {
      const start = xyz.length/3
      for (const p of rim) {
        const u = lerp(x,p[0],scale), v = lerp(z,p[1],scale)
        const h = Math.sqrt(Math.max(0,1-u*u-v*v))
        point(-.063+.866*u,.388*h+rise-.01,.638*v*(1+.115*u),c)
      }
      if (scale!==1) join(start,n)
    }
  }
  const plates = [0xa37c32,0x85662f,0x84873d,0x706530,0x986a2b]
  const color = () => plates[Math.floor(rand()*plates.length)]
  function arc(i: number,r: number,side: number): UV {
    const a = PI*(i/10-.5)
    return [r*sin(a),side*r*cos(a)]
  }
  function spine(i: number,side: number): UV {
    const [x,z] = [[-.89,0],[-.72,.25],[-.52,.185],[-.34,.36],[-.19,.23],[.03,.37],
      [.20,.23],[.39,.34],[.55,.19],[.73,.24],[.89,0]][i]
    return [x,side*z]
  }
  for (let i=0; i<10; i+=2) {
    scute([spine(i,1),spine(i+1,1),spine(i+2,1),spine(i+2,-1),spine(i+1,-1),spine(i,-1)],color())
  }
  for (const side of [-1,1]) {
    for (let i=0; i<10; i++) {
      scute([arc(i,.89,side),arc(i+1,.89,side),arc(i+1,1,side),arc(i,1,side)],0xc29840,true)
      if (i%2) continue
      scute([arc(i,.89,side),arc(i+1,.89,side),arc(i+2,.89,side),
        spine(i+2,side),spine(i+1,side),spine(i,side)],color())
    }
  }
  const neck = xyz.length/3
  oval(.813,-.033,0,.305,.139,.159,0x688444,cream)
  oval(1.080,.008,0,.281,.207,.211,skin,cream)
  oval(1.293,-.019,0,.096,.093,.133,0xc5b261,cream)
  for (const s of [-1,1]) {
    oval(1.175,.085,s*.167,.068,.067,.04,0x17241e)
    oval(1.195,.115,s*.19,.02,.02,.017,0xffffff)
    oval(1.035,.182,s*.075,.063,.018,.043,0x476538)
  }
  const paddles = xyz.length/3
  for (const s of [-1,1]) for (const front of [true,false]) {
    const outline = front
      ? [[.45,.28,.186],[.45,.55,.23],[.385,.82,.222],[.22,1.075,.183],[.027,1.266,.125],[-.244,1.41,.01]]
      : [[-.53,.24,.107],[-.65,.44,.16],[-.79,.535,.149],[-.966,.63,.023]]
    for (const [i,[x,z,w]] of outline.entries()) {
      const start = xyz.length/3
      for (let j=0; j<10; j++) {
        const a = j*PI/5
        const c = j===0 || j===5 ? cream : j>5 ? 0xc1af63 : (i+j)%3===1 ? 0x49623b : skin
        point(x+w*cos(a),-.083+(.02+.295*w)*sin(a),z*s,c)
      }
      if (i) join(start,10)
    }
  }
  const geometry = new THREE.BufferGeometry()
  const pos = new THREE.Float32BufferAttribute(xyz,3).setUsage(THREE.DynamicDrawUsage)
  geometry.setAttribute('position',pos)
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3))
  geometry.setIndex(faces)
  geometry.computeVertexNormals()
  const mesh = new THREE.Mesh(geometry,new THREE.MeshLambertMaterial({
    vertexColors:true, flatShading:true, side:THREE.DoubleSide, transparent:true, forceSinglePass:true,
  }))
  function swim(phase: number,lift: number,turn: number) {
    for (let i=neck; i<pos.count; i++) {
      const x = xyz[3*i], y = xyz[3*i+1], z = xyz[3*i+2]
      if (i<paddles) {
        const rise = lift*smooth(.55,1.41,x)
        pos.setXYZ(i,x-.045*rise,y+.258*rise,z)
      } else {
        const fore = x>-.42, sign = Math.sign(z)
        const r = Math.max(0,Math.abs(z)-(fore ? .34 : .21))
        const a = phase - .93*r + .23*turn*sign
        const sweep = fore ? .39*sin(a)+.22*turn*sign : .12*sin(a-.8)
        const angle = fore ? .39*cos(a)-.19 : .19*cos(a-.8)
        pos.setXYZ(i,x+r*sin(sweep),y+r*sin(angle),z+sign*r*(cos(sweep)*cos(angle)-1))
      }
    }
    pos.needsUpdate = true
  }
  return { mesh,swim }
}

function breathRing(size: number) {
  const age = { value:2 }
  const ring = new THREE.Mesh(new THREE.PlaneGeometry(3*size,3*size).rotateX(-PI/2),
    new THREE.ShaderMaterial({
      uniforms:{ age }, transparent:true, depthWrite:false, blending:THREE.CustomBlending,
      blendSrc:THREE.ZeroFactor, blendDst:THREE.OneFactor,
      blendSrcAlpha:THREE.ZeroFactor, blendDstAlpha:THREE.OneMinusSrcAlphaFactor,
      vertexShader:`
        varying vec2 p;
        void main(){
          p = uv*2.-1.;
          gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`,
      fragmentShader:`
        varying vec2 p;
        uniform float age;
        void main(){
          float d = length(p)-.09-.72*age+.014*sin(p.x*18.+age)*cos(p.y*22.);
          float foam = exp(-abs(d)*40.) + .4*exp(-abs(d+.15)*47.);
          float fade = smoothstep(0.,.09,age)*(1.-smoothstep(.12,1.,age));
          gl_FragColor = vec4(1.,1.,1.,foam*.73*fade);
        }`,
    }))
  ring.visible = false
  return { ring,age }
}

// Keep room for the flippers, not only the centre of the shell.
function room(x: number,z: number,size: number,depth: WaterDepth) {
  let water = depth(x,z)
  for (let i=0; i<8; i++) {
    const a = i*PI/4
    water = Math.min(water,depth(x+cos(a)*1.27*size,z+sin(a)*1.27*size))
  }
  return water
}

export function createTurtles(center: Point,seed: number,depth: WaterDepth): Encounter | null {
  if (depth(center.x,center.z)<1.5) return null
  const rand = randomFrom(seed)
  const direction = rand()<.5 ? -1 : 1
  const duration = 19 + 3*rand()
  const lineup = [
    { radius:2.38, size:.99, lag:0 },
    { radius:1.41, size:.59, lag:1.27 },
    { radius:3.3, size:.67, lag:1.07 },
  ].slice(0,rand()>.27 ? 3 : 2)
  let start = rand()*2*PI
  for (let i=0; i<12; i++, start+=PI/6) {
    const clear = lineup.every(({radius,size,lag}) => {
      const a = start-direction*lag
      return room(center.x+radius*cos(a),center.z+radius*sin(a),size,depth)>1.48
    })
    if (clear) break
    if (i===11) return null
  }
  const body = new THREE.Group(), effects = new THREE.Group()
  const family = lineup.map(({ radius,size,lag },i) => {
    const angle = start-lag*direction
    const { mesh,swim } = turtle(rand)
    const { ring,age } = breathRing(size)
    mesh.scale.setScalar(size)
    mesh.material.opacity = 0
    mesh.position.set(center.x+radius*cos(angle),-1,center.z+radius*sin(angle))
    body.add(mesh)
    effects.add(ring)
    return { mesh,swim,ring,age,angle,radius,size,
      yaw:angle+direction*PI/2, speed:.69, phase:rand()*2*PI, fear:0,
      surface:4.45+i*3.12+.64*rand(), emerged:false,
    }
  })
  let time = 0
  function update(dt: number,boat: Vessel,depth: WaterDepth) {
    time += dt
    if (time>=duration) return false
    const speed = hypot(boat.vx,boat.vz)
    for (const [i,p] of family.entries()) {
      const pos = p.mesh.position
      const a = p.angle+time*direction*.348
      const distance = p.radius+.26*sin(1.6*a)
      let dx = center.x + distance*cos(a) - pos.x - direction*.7*sin(a)
      let dz = center.z + distance*sin(a) - pos.z + direction*.7*cos(a)
      // A slow boat can watch from nearby. A closing bow makes the family
      // paddle faster and dive, with a slower recovery after the boat passes.
      const rx = pos.x-boat.x, rz = pos.z-boat.z
      const lead = clamp((rx*boat.vx+rz*boat.vz)/(speed*speed+.01),0,.83)
      const bx = rx-lead*boat.vx, bz = rz-lead*boat.vz
      const gap = hypot(bx,bz)
      const panic = smooth(2,6,speed)*smooth(6.7,2,gap)
      p.fear = lerp(p.fear,panic,1-Math.exp(-dt*(panic>p.fear ? 6 : .87)))
      const avoid = (2.8*smooth(4,1.8,gap)+4*p.fear)/Math.max(.1,gap)
      dx += avoid*bx
      dz += avoid*bz
      for (const other of family) {
        if (other===p) continue
        const x = pos.x-other.mesh.position.x, z = pos.z-other.mesh.position.z
        const d = hypot(x,z)
        const push = 3.3*smooth(1.5,1,d/(p.size+other.size))/Math.max(d,.01)
        dx += x*push
        dz += z*push
      }
      const reach = .57+p.speed*.43
      if (room(pos.x+reach*cos(p.yaw),pos.z+reach*sin(p.yaw),p.size,depth)<1.41) {
        dx = center.x-pos.x
        dz = center.z-pos.z
      }
      const diff = Math.atan2(dz,dx)-p.yaw
      const rate = 1.55+1.7*p.fear
      const turn = clamp(2.9*Math.atan2(sin(diff),cos(diff)),-rate,rate)
      p.yaw += turn*dt
      const breath = smooth(1.57,.53,Math.min(Math.abs(time-p.surface),Math.abs(time-p.surface-10)))
        *(1-p.fear)*smooth(duration-1.65,duration-3.1,time)
      p.phase += dt*(2.43+.48*i+3.3*p.fear)
      const glide = clamp(hypot(dx,dz),.36,1.25+1.59*p.fear)*(.93+.13*cos(p.phase)-.47*breath)
      p.speed = lerp(p.speed,glide,1-Math.exp(-dt*3.6))
      const x = pos.x+cos(p.yaw)*dt*p.speed, z = pos.z+sin(p.yaw)*dt*p.speed
      const water = room(x,z,p.size,depth)
      if (water>1.21) { pos.x = x; pos.z = z }

      const visibility = smooth(.36*i,2+.36*i,time)*smooth(duration-.37*i,duration-2.8-.37*i,time)
      const cruise = .69+.075*sin(p.phase)+.05*i
      const dive = Math.max(1-visibility,p.fear)
      const below = lerp(cruise,.328*p.size,breath) + 1.65*dive
      pos.y = -Math.min(below,Math.max(.7,water-.69*p.size))
      p.mesh.material.opacity = visibility*(1-.47*p.fear)
      p.mesh.rotation.set(.13*turn,-p.yaw,.17*breath+.033*sin(p.phase)-.11*p.fear,'YZX')
      p.swim(p.phase,breath,turn/rate)
      const emerged = pos.y + (.205+.365*breath)*p.size>0
      if (p.emerged!==emerged) {
        p.emerged = emerged
        p.age.value = 0
        p.ring.position.set(pos.x+cos(p.yaw)*p.size*1.12,.068,pos.z+sin(p.yaw)*p.size*1.12)
      }
      p.age.value += dt/1.72
      p.ring.visible = p.age.value<1
    }
    return true
  }
  return { body,effects,update }
}
