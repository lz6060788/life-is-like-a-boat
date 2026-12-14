import * as THREE from 'three'
import type { Point } from '../archipelago.ts'
import { clamp, lerp, randomFrom, smooth } from '../noise.ts'
import type { Vessel } from '../sailing.ts'
import type { Encounter, WaterDepth } from './types.ts'

const { sin, cos, hypot, PI } = Math
const tau = PI*2, slices = 40, layers = 8, arms = 12, links = 8
const hues = [0x72caff,0x8deee9,0xb19aff,0xff9ed4,0xffce9b]
const bellGap = 1.45

// Draw the trailing ribbons first. The bell blends over the arms, then the
// water pass adds the real background and absorbs colour with depth.
function membrane(night: THREE.Uniform<number>) {
  return new THREE.ShaderMaterial({
    uniforms:{night},
    transparent:true, side:THREE.DoubleSide, forceSinglePass:true,
    vertexShader:`
      attribute vec4 pigment;
      attribute vec2 disc;
      varying vec4 tint;
      varying vec2 p;
      void main(){
        p = disc;
        tint = pigment;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }`,
    fragmentShader:`
      uniform float night;
      varying vec4 tint;
      varying vec2 p;
      void main(){
        if(tint.a<=.002) discard;
        vec3 phosphor = mix(vec3(.028,.82,1.),vec3(.50,.16,1.),smoothstep(.16,.72,tint.r));
        if(p.x>1.5){
          vec3 ribbon = mix(tint.rgb,vec3(1.),.26);
          gl_FragColor = vec4(mix(ribbon,phosphor,night),tint.a*(1.+.26*night));
          return;
        }
        float r = length(p);
        float angle = atan(p.y,p.x+.00001);
        float aa = max(.008,fwidth(r)*.57);
        float rim = smoothstep(.925-aa,1.,r);
        float petal = abs(length(abs(p)-vec2(.213))-.163);
        float clover = 1.-smoothstep(.026,.047+aa,petal);
        float ribs = pow(.5+.5*cos(8.*angle+.55*sin(4.*r)),12.)
                   * smoothstep(.32,.67,r);
        float halo = exp(-abs(r-.74)*11.);
        float shine = exp(-22.*length((p-vec2(.49,-.41))*vec2(1.,1.8)));
        float hot = clamp(clover*.85+rim*.81+ribs*.34+shine,0.,1.);
        vec3 c = mix(tint.rgb*(.43+.29*r),vec3(1.),hot);
        c += tint.rgb*(.33*halo+.12*cos(4.*angle)*(1.-r));
        float a = .34+.19*halo+.34*rim+.45*clover+.15*ribs+.24*shine;
        c = mix(c,phosphor*(.48+halo*.72+hot*.83)+vec3(.7,.95,1.)*hot*hot,night);
        a += night*(.08+.17*ribs);
        gl_FragColor = vec4(c,tint.a*min(a,.95));
      }`,
  })
}

// One soft billboard per bell. Add scattered light to RGB only so the
// transparent fringe never becomes opaque in the underwater depth pass.
function bloom(count:number, night:THREE.Uniform<number>) {
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(2,2),new THREE.ShaderMaterial({
    uniforms:{night}, transparent:true, depthWrite:false,
    blending:THREE.CustomBlending,blendSrc:THREE.OneFactor,blendDst:THREE.OneFactor,
    vertexShader:`
      varying vec2 offset;
      varying vec3 tint;
      void main(){
        vec4 at = modelViewMatrix*instanceMatrix[3];
        at.xy += position.xy*instanceMatrix[0].x;
        offset = position.xy;
        tint = instanceColor;
        gl_Position = projectionMatrix*at;
      }`,
    fragmentShader:`
      uniform float night;
      varying vec2 offset;
      varying vec3 tint;
      void main(){
        float r2 = dot(offset,offset);
        float haze = (exp(-4.6*r2)+.38*exp(-18.*r2))*(1.-smoothstep(.55,1.,r2));
        gl_FragColor = vec4(tint*night*haze,0.);
      }`,
  }),count)
  mesh.frustumCulled = false
  mesh.renderOrder = 10
  mesh.visible = false
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  const matrix = new THREE.Matrix4(), color = new THREE.Color()
  const cyan = new THREE.Color(.016,.58,1), lilac = new THREE.Color(.4,.10,1)
  function light(i:number, j:Jelly, y:number, pulse:number, visibility:number) {
    const r = j.radius*(2.1+.75*pulse)
    matrix.makeScale(r,r,r).setPosition(j.x,y+.03,j.z)
    mesh.setMatrixAt(i,matrix)
    color.copy(cyan).lerp(lilac,smooth(.16,.72,j.hue.r))
    mesh.setColorAt(i,color.multiplyScalar((.24+.34*pulse)*visibility*smooth(-3,-.35,y)))
  }
  return {mesh,light}
}

function room(x: number,z: number,r: number,depth: WaterDepth) {
  return Math.min(depth(x,z),depth(x-r,z),depth(x+r,z),depth(x,z-r),depth(x,z+r))
}

interface Jelly extends Point {
  homeX: number; homeZ: number; radius: number; hue: THREE.Color
  yaw: number; phase: number; rate: number; level: number
  enter: number; leave: number; vx: number; vz: number; sink: number
}

export function createJellies(center: Point,seed: number,depth: WaterDepth): Encounter | null {
  const rand = randomFrom(seed)
  const duration = 21+5*rand(), count = 13+Math.floor(rand()*8)
  const current = rand()*tau, sea: Jelly[] = []
  const ux = cos(current), uz = sin(current)
  // Keep one large bell near the sighting, then spread out along the current.
  for (let i=0; i<count*17 && sea.length<count; i++) {
    const a = rand()*tau, r = Math.sqrt(rand())*(i===0 ? .25 : 1)
    const along = 9.2*r*cos(a), across = 7.1*r*sin(a)
    const x = center.x+ux*along-uz*across, z = center.z+uz*along+ux*across
    const radius = sea.length<2 ? .98+rand()*.11 : .52+.44*rand()
    if (room(x,z,radius,depth)<2.04) continue
    if (sea.some(p => hypot(x-p.x,z-p.z)<radius+p.radius+bellGap)) continue
    const hue = new THREE.Color(hues[Math.floor(rand()*hues.length)])
    sea.push({ x,z,homeX:x,homeZ:z,radius,hue,
      yaw:rand()*tau,phase:rand()*tau,rate:2.1+rand()*1.4,level:.36+rand()*.61,
      enter:sea.length<2 ? .1 : rand()*3.45,leave:duration-rand()*3.42,
      vx:0,vz:0,sink:0,
    })
  }
  if (sea.length<10) return null

  const body = new THREE.Group(), effects = new THREE.Group()
  const geometry = new THREE.BufferGeometry()
  const perBell = (layers+1)*slices + arms*(links+1)*2
  const n = perBell*sea.length
  const pos = new THREE.BufferAttribute(new Float32Array(n*3),3).setUsage(THREE.DynamicDrawUsage)
  const pigment = new THREE.BufferAttribute(new Float32Array(n*4),4).setUsage(THREE.DynamicDrawUsage)
  const disc = new THREE.BufferAttribute(new Float32Array(n*2),2)
  const indices: number[] = []
  let v = 0
  for (const j of sea) {
    for (let i=0; i<arms; i++) for (let k=0; k<=links; k++) {
      if (k) indices.push(v-2,v-1,v,v,v-1,v+1)
      disc.setXY(v++,2,0)
      disc.setXY(v++,2,0)
    }
    for (let k=0; k<=layers; k++) for (let i=0; i<slices; i++) {
      const a = tau*i/slices, r = sin(k/layers*1.46)
      disc.setXY(v,r*cos(a),r*sin(a))
      const next = i===slices-1 ? v+1-slices : v+1
      if (k) indices.push(v-slices,next-slices,v,v,next-slices,next)
      v++
    }
    for (let i=v-perBell; i<v; i++) pigment.setXYZW(i,j.hue.r,j.hue.g,j.hue.b,0)
  }
  geometry.setIndex(indices)
  geometry.setAttribute('position',pos)
  geometry.setAttribute('pigment',pigment)
  geometry.setAttribute('disc',disc)
  const night = new THREE.Uniform(0)
  const glow = bloom(sea.length,night)
  const mesh = new THREE.Mesh(geometry,membrane(night))
  mesh.frustumCulled = false
  body.add(mesh,glow.mesh)
  function setNight(amount:number) {
    night.value = smooth(.32,.94,amount)
    glow.mesh.visible = night.value>0
  }

  let time = 0
  function update(dt: number,boat: Vessel,depth: WaterDepth) {
    time += dt
    if (time>=duration) return false
    const speed = hypot(boat.vx,boat.vz)
    const fx = sin(boat.yaw), fz = -cos(boat.yaw)
    let cursor = 0, index = 0
    for (const j of sea) {
      const alpha = smooth(j.enter,j.enter+2.34,time)*smooth(j.leave,j.leave-3.6,time)
      const beat = time*j.rate+j.phase
      const squeeze = (.5+.5*sin(beat))**2
      const rx = j.x-boat.x, rz = j.z-boat.z
      const across = rz*fx-rx*fz, along = rx*fx+rz*fz
      // Bow pressure and the broader wake behind the stern displace the
      // bells sideways. Elastic drag lets the tentacles lag behind.
      const trail = smooth(-9,-1,along)*smooth(4+.26*speed,.3,along)
      const pressure = trail*smooth(4.5,0,Math.abs(across))*smooth(0,7,speed)
      const close = smooth(3.6,1.4,hypot(across,along-clamp(along,-1.4,1.4)))
      const push = (across<0 ? -1 : 1)*(3.85*pressure+1.15*close)
      const flow = current + .45*sin(.34*time+j.phase)
      const drift = .21+.18*squeeze
      let dx = cos(flow)*drift-fz*push+.184*(j.homeX-j.x)
      let dz = sin(flow)*drift+fx*push+.184*(j.homeZ-j.z)
      for (const other of sea) {
        if (other===j) continue
        const x = j.x-other.x, z = j.z-other.z
        const d = hypot(x,z)
        const repel = 1.9*smooth(bellGap,-.42,d-j.radius-other.radius)/Math.max(.01,d)
        dx += x*repel
        dz += z*repel
      }
      if (room(j.x+dx*.8,j.z+dz*.8,j.radius,depth)<1.94) {
        dx = j.homeX-j.x
        dz = j.homeZ-j.z
      }
      j.vx = lerp(j.vx,dx,1-Math.exp(-dt*2.4))
      j.vz = lerp(j.vz,dz,1-Math.exp(-dt*2.4))
      const x = j.x+j.vx*dt, z = j.z+j.vz*dt
      const water = room(x,z,j.radius,depth)
      if (water>1.81) { j.x = x; j.z = z }
      j.sink = lerp(j.sink,Math.max(close,.89*pressure),1-Math.exp(-dt*3))
      j.yaw += dt*(.083+.17*sin(.61*time+j.phase)+.52*pressure)
      const radius = j.radius*(.988-.21*squeeze)
      const top = -Math.min(water-1.26*j.radius,
        j.level+.115*cos(beat)+.098*sin(.78*time+j.phase)+1.35*j.sink+3.2*(1-alpha))
      const tiltX = .19*cos(time*.64+j.phase)-.19*j.vx
      const tiltZ = .17*sin(time*.51+j.phase)-.19*j.vz
      const bell = j.radius*(.52+.27*squeeze)
      const veil = alpha*(1-.5*j.sink)
      glow.light(index++,j,top,squeeze,veil)
      const flex = clamp((water+top-.11)/(2.1*j.radius),.25,1)
      for (let i=0; i<arms; i++) {
        const a = j.yaw+i*tau/arms
        const central = i%3===0, span = central ? .29 : .79
        const length = j.radius*(central ? 1.54 : .88+.28*sin(i*4.1))
        for (let k=0; k<=links; k++) {
          const u = k/links, sway = sin(u*5.3-beat+i*1.31)
          const r = radius*span*(1-u*.38)+.101*sway*u
          const xx = j.x+r*cos(a)-u*(j.vx*.61+.35*cos(flow)+.11*sway)
          const zz = j.z+r*sin(a)-u*(j.vz*.61+.35*sin(flow)-.15*sway)
          const yy = top-flex*(bell*.71+u*length)+.095*sway*u
          const w = radius*(central ? .093+.04*sway : .031)*(1-.89*u)
          for (const side of [-1,1]) {
            pos.setXYZ(cursor,xx+w*side,yy,zz+.35*w*side*sway)
            pigment.setW(cursor++,veil*(1-.88*u)*(central ? .76 : .63))
          }
        }
      }
      for (let k=0; k<=layers; k++) {
        const drop = bell*(1-cos(k/layers*1.46))
        const edge = (k/layers)**3
        for (let i=0; i<slices; i++) {
          const a = i*tau/slices
          const fold = cos(8*a+.32*sin(beat))
          const r = radius*sin(k/layers*1.46)*(1+edge*.076*fold)
          const xx = r*cos(j.yaw+a), zz = r*sin(j.yaw+a)
          const y = top+xx*tiltX+zz*tiltZ-drop+edge*.084*fold
          pos.setXYZ(cursor,j.x+xx,Math.min(-.075,y),j.z+zz)
          pigment.setW(cursor++,veil)
        }
      }
    }
    glow.mesh.instanceMatrix.needsUpdate = glow.mesh.instanceColor!.needsUpdate = true
    pos.needsUpdate = pigment.needsUpdate = true
    return true
  }
  return { body,effects,update,setNight }
}
