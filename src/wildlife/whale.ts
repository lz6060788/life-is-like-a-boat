import * as THREE from 'three'
import type { Point } from '../archipelago.ts'
import { lerp, randomFrom, smooth } from '../noise.ts'
import type { Encounter, WildlifeSound } from './types.ts'

const { sin, cos, PI } = Math
const speed = 3.5
const blowAt = 9.36
const tailAt = 14.43
const tailPrint = speed*tailAt-7

// +X points towards the rostrum. Keep the skin and all appendages in one
// indexed mesh so the whole animal can bend about the same spine.
export function humpback(rand: () => number) {
  const coords: number[] = [], colors: number[] = [], faces: number[] = []
  const back = new THREE.Color(0x344f67), flank = new THREE.Color(0x7793a3)
  const white = new THREE.Color(0xe2eee4), ink = new THREE.Color(0x102031)
  const tint = new THREE.Color()
  function vertex(x: number, y: number, z: number, color: THREE.Color) {
    coords.push(x,y,z)
    colors.push(color.r,color.g,color.b)
    return coords.length/3 - 1
  }
  function join(start: number, n: number) {
    for (let j=0; j<n; ++j) {
      const a = start+j, b = start+(j+1)%n
      faces.push(a-n,b-n,b, a-n,b,a)
    }
  }
  // Axial station, height, vertical radius, half beam.
  const sections = [
    [-8.6,.05,.08,.22], [-8,.05,.36,.39], [-7.3,.05,.62,.45],
    [-6.2,.07,.94,.58], [-5,.06,1.23,.79], [-4,.09,1.52,1.03],
    [-3,.1,1.75,1.35], [-1.7,.06,1.99,1.69], [0,0,2.16,1.99],
    [1.8,-.035,2.19,2.16], [3.6,-.05,2.02,2.21], [5,.02,1.78,2.12],
    [5.9,0,1.54,2.04], [6.9,-.1,1.24,1.91], [8,-.14,1.03,1.69],
    [9,-.1,.83,1.4], [9.64,-.06,.65,.99], [10,.02,.43,.55], [10.15,.04,.16,.12],
  ]
  const sides = 20
  for (const [x,y,h,w] of sections) {
    const start = coords.length/3
    for (let j=0; j<sides; ++j) {
      const a = 2*PI*j/sides, r = cos(a)
      const dapple = .067*(1+sin(x*1.73+2*a)*sin(a*6-x*.72))
      tint.copy(back).lerp(flank,.56*smooth(.9,-.4,r)+dapple)
        .lerp(white,smooth(-.11,-.68,r+.09*sin(x+2*a)))
        .multiplyScalar(.95+.14*rand())
      vertex(x,y+h*r,w*sin(a),tint)
    }
    if (start) join(start,sides)
  }
  const end = coords.length/3-sides
  for (let j=1; j<sides-1; ++j) faces.push(0,j+1,j, end,end+j,end+j+1)

  // A varying chord with a raised leading edge and a fine trailing edge.
  function foil(rows: number[][], sign: number, fluke: boolean) {
    for (const [i,[z,y,front,rear,h]] of rows.entries()) {
      const u = z*sign, start = coords.length/3
      tint.copy(back).lerp(white,fluke ? .09 : .15+.74*smooth(2.6,6,z))
      vertex(front,y,u,tint)
      vertex(lerp(front,rear,.36),y+h,u,tint)
      vertex(rear,y-.03,u,tint.lerp(white,fluke ? .28*rand() : .53))
      vertex(lerp(front,rear,.4),y-h,u,white)
      if (i) join(start,4)
    }
  }
  // Tiny raised tubercles on the jaw and dark oval blowholes.
  function knob(x: number, y: number, z: number, r: number, color: THREE.Color) {
    const v = vertex(x,y+.55*r,z,color)
    for (let i=0; i<6; ++i) {
      const a = i*PI/3
      vertex(x+cos(a)*1.35*r,y-.18*r,z+sin(a)*.85*r,color)
      faces.push(v,v+1+i,v+1+(i+1)%6)
    }
  }
  for (const side of [-1,1]) {
    foil([
      [0,.02,-7,-8.86,.22], [.45,.06,-7,-9.47,.28],
      [1.2,.17,-7.14,-9.75,.27], [2.06,.26,-7.55,-9.65,.23],
      [2.8,.25,-8.01,-9.77,.18], [3.55,.13,-8.74,-9.93,.13],
      [4.1,-.04,-9.73,-10.2,.07], [4.46,-.3,-10.51,-10.52,.01],
    ],side,true)
    foil([
      [1.63,-.6,3.87,1.7,.34], [2.5,-.71,3.44,1.3,.38], [3.1,-.87,3.08,.63,.29],
      [3.81,-1.04,2.34,.02,.22], [4.18,-1.09,2.09,-.48,.2],
      [4.55,-1.15,1.4,-.81,.17], [5,-1.27,1.08,-1.43,.14],
      [5.45,-1.36,.16,-1.89,.12], [5.85,-1.51,-.23,-2.41,.1],
      [6.31,-1.64,-1.41,-2.89,.085], [6.72,-1.68,-2.34,-3.37,.055],
      [6.94,-1.6,-3.68,-3.71,.01],
    ],side,false)
    const ridge = vertex(-3.13,1.97,side*.23,back)
    const outline = [[-1.91,1.9],[-2.75,2.2],[-3.07,2.49],[-3.53,2.61],
      [-3.35,2.21],[-3.55,1.87],[-4.56,1.37]]
    for (const [i,[x,y]] of outline.entries()) {
      const p = vertex(x,y,0,back)
      faces.push(ridge,p,ridge+1+(i+1)%outline.length)
    }
    knob(5.04,1.79,side*.19,.17,ink)
    const eye = vertex(5.62,.055,2.12*side,ink)
    for (let i=0; i<8; ++i) {
      const a = i*PI/4
      vertex(5.62+cos(a)*.155,.055+sin(a)*.105,side*(2.074-.016*cos(a)),ink)
      faces.push(eye,eye+1+i,eye+1+(i+1)%8)
    }
    for (const [x,y,h,w] of sections.slice(13,-1)) {
      for (const a of [.31,.942]) {
        knob(x,y+h*cos(a),side*w*sin(a),.073+.064*rand(),tint.copy(flank).lerp(white,.32*rand()))
      }
    }
  }
  const geometry = new THREE.BufferGeometry()
  const position = new THREE.Float32BufferAttribute(coords,3).setUsage(THREE.DynamicDrawUsage)
  geometry.setAttribute('position',position)
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3))
  geometry.setIndex(faces)
  geometry.computeVertexNormals()
  const mesh = new THREE.Mesh(geometry,new THREE.MeshPhongMaterial({
    vertexColors:true, side:THREE.DoubleSide, flatShading:true, specular:0x27343b, shininess:16,
  }))
  mesh.frustumCulled = false
  const phase = rand()*PI*2
  function swim(t: number) {
    const dive = smooth(10.39,13.55,t)
    const pitch = .12*(1-smooth(7,10.1,t))-.68*dive
    const wave = t*1.78+phase
    const beat = 1-smooth(7.8,10.2,t)
    const stroke = beat*.23*sin(wave) + .115*(1-beat)
      -.285*smooth(10.95,13.6,t)+.37*smooth(13.85,15.6,t)
    const flap = .34*sin(wave-.84)*beat+.18*smooth(14,15.6,t)
    const roll = .055*sin(.96*t+phase)
    let top = -Infinity
    for (let i=0; i<coords.length; i+=3) {
      let x = coords[i], y = coords[i+1], z = coords[i+2]
      // Flex the flukes independently from the caudal peduncle. Pectorals
      // feather a little with the roll but never follow the tail beat.
      if (x < -6.5) {
        const a = flap*smooth(-6.5,-8,x), u = x+7.7
        x = -7.7 + u*cos(a) - y*sin(a)
        y = u*sin(a) + y*cos(a)
      }
      const a = pitch+stroke*smooth(-1,-7,x)
      const r = roll + (x > -4 ? .097*sin(.82*t+z*.19)*smooth(2,6,Math.abs(z)) : 0)
      const height = y*cos(r)-z*sin(r)
      z = y*sin(r)+z*cos(r)
      const py = x*sin(a)+height*cos(a)
      position.setXYZ(i/3,x*cos(a)-height*sin(a),py,z)
      top = Math.max(top,py)
    }
    position.needsUpdate = true
    return top
  }
  return { mesh, swim }
}

// Detached puffs drift astern during the exhalation. A second, lower burst
// fans out from both fluke tips as they slip back through the surface.
function spray(rand: () => number) {
  const particles = Array.from({length:220},(_,i) => {
    const a = rand()*2*PI, speed = .2+rand()*1.95
    return { x:cos(a)*speed, z:sin(a)*speed, lift:rand(), delay:rand(), side:i%2 ? -1 : 1,
      size:.026+.085*rand() }
  })
  const mist = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1),
    new THREE.MeshBasicMaterial({color:0xe4f9fc}), particles.length)
  const m = new THREE.Matrix4()
  mist.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  mist.frustumCulled = false
  function animate(t: number, blowing: boolean, height: number, strength: number) {
    mist.count = 0
    if (strength > 0 && t>=0 && t<3) for (const p of particles) {
      const delay = p.delay*(blowing ? .83 : .32)
      const age = t-delay
      const v = age/(blowing ? 1.32+.76*p.lift : .53+.45*p.lift)
      if (v<=0 || v>=1) continue
      const size = p.size*strength*(1-v*v)
      // Fine spray opens into two plumes, then disperses in the wind.
      const x = blowing ? speed*(blowAt+delay)+5+age*(p.x+1.14) : tailPrint+age*(p.x+1.92)
      const z = blowing ? (p.z+p.side*.8)*age : p.side*(.7+3*p.delay)+p.z*age
      const y = blowing ? height+4*v*(1-v)*(3.5+p.lift*2.33) : .12+4*v*(1-v)*(.4+p.lift*1.2)
      m.makeScale(size,size*(blowing ? 3.4-2.4*v : 1.8),size)
      m.setPosition(x,y,z)
      mist.setMatrixAt(mist.count++,m)
    }
    mist.visible = mist.count>0
    mist.instanceMatrix.needsUpdate = mist.visible
  }
  return { mist, animate }
}

function foam() {
  // One local patch for the bow wash, expanding rings and fluke print.
  // Alpha is the clear fraction, consistent with the boat's wake.
  const wash = new THREE.Vector4()
  const geometry = new THREE.PlaneGeometry(42,26).rotateX(-PI/2).translate(36,.12,0)
  const mesh = new THREE.Mesh(geometry,new THREE.ShaderMaterial({
    uniforms:{ wash:{value:wash} },
    transparent:true, depthWrite:false, blending:THREE.CustomBlending,
    blendSrc:THREE.ZeroFactor, blendDst:THREE.OneFactor,
    blendSrcAlpha:THREE.ZeroFactor, blendDstAlpha:THREE.OneMinusSrcAlphaFactor,
    vertexShader:`
      varying vec2 p;
      void main(){
        p = position.xz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }`,
    fragmentShader:`
      uniform vec4 wash;
      varying vec2 p;
      float ripple(vec2 q, float age, float width, float noise){
        float d = length(q) - width - 1.7*age + .09*noise;
        float rim = exp(-abs(d)*9.) + .53*exp(-abs(d+.72)*13.);
        float fade = smoothstep(0.,.32,age)*(1.-smoothstep(.3,3.55,age));
        return rim*fade;
      }
      void main(){
        float t = wash.x;
        float grain = sin(5.2*p.x+t*2.)*cos(6.4*p.y-t)+.53*sin(9.3*p.y+10.8*p.x-t);
        vec2 bow = p - vec2(t*${speed}+1.55,0.);
        float edge = length(bow*vec2(.29,1.)) - 2.13 + grain*.11;
        float broken = smoothstep(-1.3,.31,grain+.4*sin(2.3*p.x+1.5*t));
        float surf = wash.y*smoothstep(-7.6,-1.,bow.x)*(.25+.68*broken)
                     *(exp(-abs(edge)*5.)+.36*exp(-abs(edge-.39)*10.));
        float trail = abs(bow.y)-2.2+.17*bow.x+.21*grain;
        surf += wash.y*exp(-abs(trail)*2.7)*smoothstep(0.,4.,-bow.x)
                *(1.-smoothstep(4.,12.,-bow.x))*(.15+.34*broken);
        surf += wash.z*ripple((p-vec2(${speed*blowAt+4},0.))*vec2(.8,1.),t-${blowAt},1.9,grain);
        surf += wash.w*ripple((p-vec2(${tailPrint},0.))*vec2(1.,.7),t-${tailAt},2.1,grain);
        gl_FragColor = vec4(1.,1.,1.,clamp(surf*(.72+.21*grain),0.,1.));
      }`,
  }))
  return { mesh, wash }
}

export function createWhale(start: Point, yaw: number, seed: number, sound?: WildlifeSound): Encounter {
  const rand = randomFrom(seed)
  const body = new THREE.Group(), effects = new THREE.Group()
  const whale = humpback(rand), plume = spray(rand), wake = foam()
  const fx = sin(yaw), fz = -cos(yaw)
  body.add(whale.mesh)
  effects.add(plume.mist,wake.mesh)
  body.rotation.y = effects.rotation.y = PI/2-yaw
  effects.position.set(start.x,0,start.z)
  body.position.set(start.x,-13,start.z)
  plume.mist.visible = wake.mesh.visible = false
  let time = 0, breath = 0, splash = 0, height = 0
  return {
    body, effects,
    update(dt,boat) {
      const previous = time
      const t = time += dt
      const x = start.x + fx*speed*t, z = start.z + fz*speed*t
      const top = whale.swim(t)
      const lift = -13 + 8.7*smooth(0,5,t) + 3.48*smooth(6.1,blowAt,t)
        - 3.6*smooth(10.75,13.42,t) - 13.4*smooth(13.2,17.8,t)
      const dx = boat.x-x, dz = boat.z-z
      const forward = dx*fx+dz*fz
      const along = Math.max(0,forward-8,-forward-6)
      const across = Math.max(0,Math.abs(dx*fz-dz*fx)-2)
      // Clear the boat even if it turns to follow the whale mid-encounter.
      const clear = smooth(4.8,9,Math.hypot(along,across))
      const y = lerp(Math.min(lift,-1.32-top),lift,clear)
      body.position.set(x,y,z)
      if (previous < blowAt && t >= blowAt) {
        height = y+1.79
        breath = smooth(.14,.83,height)
        if (breath>.1) sound?.('breath',x+5*fx,z+5*fz)
      }
      if (previous < tailAt && t >= tailAt) {
        splash = clear
        if (splash>.1) sound?.('fluke',start.x+tailPrint*fx,start.z+tailPrint*fz)
      }
      const blowing = t < tailAt
      plume.animate(t-(blowing ? blowAt : tailAt),blowing,height,blowing ? breath : splash)
      const bow = smooth(-.4,1.17,2.16+y)
      wake.mesh.visible = bow>0 || breath>0 || splash>0
      wake.wash.set(t,bow,breath,splash)
      return t<18
    },
  }
}
