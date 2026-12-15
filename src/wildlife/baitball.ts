import * as THREE from 'three'
import { clamp, lerp, randomFrom, smooth } from '../noise.ts'
import type { Point } from '../archipelago.ts'
import type { Daylight } from '../daylight.ts'

const { sin,cos,hypot } = Math

// Irregular spacing, staggered arrival and different-sized columns. The
// stragglers turn last, so each column stretches into a curling ribbon.
const streams = [
  {bearing:-2.95, delay:-.55, count:254},
  {bearing:-1.04, delay:1.54, count:177},
  {bearing:-.14, delay:.42, count:316},
  {bearing:1.29, delay:.96, count:228},
  {bearing:2.05, delay:-.09, count:195},
]

function sardines() {
  const rand=randomFrom(815)
  return streams.flatMap(({bearing,delay,count})=>Array.from({length:count},()=>{
    const lag=(rand()+rand()-1)*1.68
    const width=Math.sqrt(1-(lag/1.68)**2)
    return {
      bearing,wait:delay+lag, lane:(rand()*2-1)*width,
      layer:(rand()*2-1)*width, phase:rand()*Math.PI*2,
      size:.53+.26*rand(), beat:18+rand()*9,
    }
  }))
}
type Fish=ReturnType<typeof sardines>[number]

// Blue dorsal ridge, silver lateral line, pale belly and a forked tail.
// Only the transforms and the reflected light change on the CPU.
function swarm(fish:Fish[]) {
  const positions:number[]=[], colors:number[]=[], triangles:number[]=[]
  function point(x:number,y:number,z:number,hex:number) {
    positions.push(x,y,z)
    new THREE.Color(hex).toArray(colors,colors.length)
    return positions.length/3-1
  }
  const skin=[0x0c476b,0x3d88a5,0xd5fbff,0xeafaff,0xc5e8f3,0xeafaff,0xd5fbff,0x3d88a5]
  for(const [x,h,w] of [[-.345,.024,.022],[-.092,.094,.067],[.148,.115,.084],[.33,.071,.056],[.421,.012,.012]]) {
    const start=positions.length/3
    for(let i=0;i<8;i++) {
      const a=i*Math.PI/4
      const j=point(x,h*cos(a),w*sin(a),skin[i]), k=start+(i+1)%8
      if(start) triangles.push(j-8,j,k,j-8,k,k-8)
    }
  }
  const fork=point(-.47,0,0,0x6394ad)
  triangles.push(0,4,fork)
  for(const side of [-1,1]) {
    const tip=point(-.59,.135*side,.022*side,0x8abfcf)
    triangles.push(side>0?0:4,fork,tip)
    const fin=point(-.038,-.036,.142*side,0x86cedd)
    triangles.push(side>0?18:22,side>0?10:14,fin)
  }
  triangles.push(8,16,point(-.065,.175,0,0x397da2))
  const geometry=new THREE.BufferGeometry()
  geometry.setIndex(triangles)
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3))
  geometry.setAttribute('pigment',new THREE.Float32BufferAttribute(colors,3))
  geometry.setAttribute('stroke',new THREE.InstancedBufferAttribute(
    new Float32Array(fish.flatMap(f=>[f.beat,f.phase,.68+.24*sin(f.phase)])),3))
  const flash=new THREE.InstancedBufferAttribute(new Float32Array(fish.length),1)
    .setUsage(THREE.DynamicDrawUsage)
  geometry.setAttribute('flash',flash)
  const material=new THREE.ShaderMaterial({
    uniforms:{age:{value:0}},
    side:THREE.DoubleSide,
    vertexShader:`
      attribute vec3 pigment;
      attribute vec3 stroke;
      attribute float flash;
      uniform float age;
      varying vec3 tint;
      void main(){
        vec3 p=position;
        float bend=1.-smoothstep(-.62,.12,p.x);
        p.z+=.143*bend*bend*sin(age*stroke.x+stroke.y+3.6*p.x);
        tint=pigment*stroke.z+vec3(.91,.98,1.)*flash;
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(p,1.);
      }`,
    fragmentShader:`
      varying vec3 tint;
      void main(){ gl_FragColor=vec4(tint,1.); }`,
  })
  const mesh=new THREE.InstancedMesh(geometry,material,fish.length)
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  mesh.frustumCulled=false
  return {mesh,flash}
}

// Integral of smoothstep. Vary the turn rate continuously as the shoals
// enter and leave, without the backwards spin caused by blending angles.
function turn(t:number,start:number,end:number) {
  const u=clamp((t-start)/(end-start))
  return (end-start)*u*u*u*(1-.5*u)+Math.max(0,t-end)
}

function track(out:THREE.Vector3,f:Fish,age:number,hull:Point) {
  const t=age-f.wait, {lane,layer,phase}=f
  const enter=smooth(.2,9.6,t), leave=smooth(21.9,31.6,t)
  const gathered=enter-leave
  const spin=turn(t,4.8,10)-turn(t,21.5,26.7)
  const coil=smooth(6,15,t)-smooth(16,25,t)
  const a=f.bearing+.094*t+.51*spin-2.03*lane*coil+.082*layer+.022*sin(phase+1.9*t)

  // The eye opens and closes as the school banks. Neighbours follow the
  // same moving crests while the inner lanes overtake the outer ones.
  const swell=sin(1.23*age+.58*sin(a))
  const radius=5.43+3.23*lane+1.32*swell+.84*sin(2*a-age*.96+lane)+.33*layer
  const r=lerp(19.87+lane*1.38,radius,gathered)+.18*cos(phase+t*2.5)
  const x=r*cos(a)+gathered*1.14*sin(.54*age)
  const z=r*sin(a)*(1-.106*gathered)+gathered*(.72*sin(.68*age)-1.2)
  const depth=1.86+layer*.93+.38*cos(a*2-age*1.63)+.19*cos(phase+t*2.27)
    +4.8*(smooth(4.9,.2,t)+smooth(26,31,t))

  // Preserve the flow around both sides of the hull. The few individuals
  // caught directly under the keel slip below the visible layer instead.
  const dx=x-hull.x,dz=z-hull.z,d=Math.sqrt(dx*dx+dz*dz)
  const avoid=smooth(4.5,0,d)
  out.set(x+dx*avoid*1.7,-depth-avoid*1.3-8*smooth(1.68,0,d),z+dz*avoid*1.7)
  return a
}

export function baitball(root:THREE.Group) {
  const fish=sardines(), {mesh,flash}=swarm(fish)
  root.add(mesh)
  const position=new THREE.Vector3(), next=new THREE.Vector3()
  const pose=new THREE.Matrix4(), rotation=new THREE.Euler(), scale=new THREE.Vector3()
  return (age:number,fade:number,hull:Point,light:Daylight)=>{
    mesh.material.uniforms.age.value=age
    const axis=light.light.axis
    const dive=9*(1-fade)**3
    for(let i=0;i<fish.length;i++) {
      const f=fish[i]
      const a=track(position,f,age,hull)
      // Derive the tangent from the track so a seek, pause or resume
      // produces the same swimming direction as uninterrupted playback.
      track(next,f,age+.032,hull)
      next.sub(position)
      const yaw=Math.atan2(-next.z,next.x)
      const pitch=clamp(Math.atan2(next.y,hypot(next.x,next.z)),-.72,.72)
      const wave=cos(2*a-3.3*age+2.7*f.lane+.48*sin(f.phase))
      const bank=.32+.62*wave+.19*sin(f.phase+age*3.64)
      rotation.set(bank,yaw,pitch,'YZX')
      position.y-=dive
      pose.makeRotationFromEuler(rotation).scale(scale.setScalar(f.size)).setPosition(position)
      mesh.setMatrixAt(i,pose)
      const side=Math.abs(axis.x*sin(yaw)+axis.z*cos(yaw))
      flash.setX(i,smooth(.63,1.08,bank)*(.45+.83*side))
    }
    mesh.instanceMatrix.needsUpdate=flash.needsUpdate=true
  }
}
