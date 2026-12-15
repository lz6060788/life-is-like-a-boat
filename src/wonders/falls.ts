import * as THREE from 'three'
import { makeIsland } from '../archipelago.ts'
import { randomFrom } from '../noise.ts'
import type { Place } from '../places.ts'
import { limestoneBatch } from '../stacks.ts'
import { motes, V } from './model.ts'

const {sin,cos} = Math
type Section = [x:number,y:number,z:number,halfWidth:number,foam:number]

// Both banks and the water use these cross sections, from the narrow fissure
// under the capstone to the two separate lips on the seaward side.
const spring:Section[] = [
  [-1.25,10.56,-6,.46,.06], [-1.25,10.53,-5.15,.67,.25], [-1.23,10.5,-4.84,.63,.43],
]
const upper:Section[] = [
  [-1.14,9.02,-4.95,.9,.24], [-1.14,9.02,-4.23,1.23,.85],
  [-.88,9.02,-3.66,1.86,.33], [-.57,9.01,-3.06,2.12,.04],
  [-.17,9,-2.41,1.88,.05], [.38,8.94,-1.9,1.51,.13],
  [.8,8.88,-1.27,1.06,.19], [.9,8.81,-.78,1.12,.45],
]
const lower:Section[] = [
  [.73,5.33,-.86,1.32,.23], [.91,5.33,-.14,1.66,.53],
  [.76,5.33,.5,2.27,.94], [.45,5.32,1.1,2.4,.3],
  [-.21,5.32,1.74,2.62,.04], [-.75,5.31,2.33,2.26,.06],
  [-1.38,5.26,2.99,1.78,.12], [-1.5,5.19,3.71,1.94,.24],
  [-1.52,5.14,4.43,2.03,.48],
]

function cascadeRock(place:Place,root:THREE.Group) {
  const random = randomFrom(place.seed^0x72c30)
  const {x,z} = root.position, a = root.rotation.y
  const ground = (u:number,v:number) => place.height(x+u*cos(a)+v*sin(a),z+v*cos(a)-u*sin(a))
  const {face,tuft,boulder,spire,jitter,mesh} = limestoneBatch(random,ground)
  const chalk = new THREE.Color(0xc8b492), dark = new THREE.Color(0x615f59)
  const wet = new THREE.Color(0x445451), moss = new THREE.Color(0x829452)
  const beds = [wet,wet,moss,chalk,dark,chalk,dark]

  // Continue every terrace through the hillside, so even from the side there
  // is solid bedrock beneath the overhang and a wet wall behind each curtain.
  for (const course of [spring,upper,lower]) for (const side of [-1,1]) {
    let last:THREE.Vector3[] = []
    for (const [i,[x,y,z,w]] of course.entries()) {
      const bank = x+side*w
      const rim = new V(bank+side*.08,y+.23+random()*.26,z)
      const thick = .62+random()*.58
      const row = [
        new V(x,y-.17,z),new V(bank-side*.13,y-.17,z),rim,
        new V(bank+side*thick,y+.13+jitter(.18),z),
        new V(bank+side*(thick+.2),y-.32,z),
        new V(bank+side*thick,y-.46,z),
        new V(bank+side*(thick+.24),y-1.1,z),
        new V(bank+side*(thick+.38),-.15,z),
      ]
      for (let j=0;j<row.length-1;j++) {
        if (i) {
          face(row[j],last[j],row[j+1],beds[j],.95,.83,1.04)
          face(last[j+1],row[j+1],last[j],beds[j],.82,1.04,.83)
        }
        if (!i || i===course.length-1) {
          const foot = new V(x,-.15,z)
          face(foot,row[j],row[j+1],j<3?wet:dark,.56,.97,.92)
        }
      }
      if (random()<.84) boulder(rim.x,z,.28+random()*.42,y+.22)
      for (let k=0;k<5;k++) tuft(rim.clone().lerp(row[3],random()),.17+.36*random())
      last = row
    }
  }

  // The source is set back between limestone towers, shaded by a projecting
  // cap. Smaller, offset columns flank the plunge pools without bridging them.
  for (const [x,z,r,h] of [
    [-1.7,-7.15,2.33,11.5], [.86,-5.76,2.12,12.75], [-3.19,-5.38,1.81,10.37],
    [2.75,-4.2,1.93,9.74], [3.12,-2.15,1.56,9.24], [-4.11,-3.43,2.25,8.76],
    [-3.32,-1.78,1.91,8.11], [-1.69,-.95,1.28,8.43], [-1.17,-.39,.81,7.32],
    [3.62,.03,1.53,5.43], [3.15,1.87,1.48,4.49], [-4.35,.27,2,5.58],
    [-3.97,1.95,1.51,5.2], [-4.3,3.62,1.34,4.94], [1.49,3.23,1.18,5.32],
    [-3.68,4.56,.89,3.72], [1.02,4.44,.97,3.11], [-1.97,4.49,.62,5.13],
    [-2.34,4.89,.68,2.5], [.26,4.82,.53,2.27],
  ]) spire(x,z,r,h,r>1.45)
  boulder(-1.28,-6.02,1.11,11.75)
  boulder(-2.04,4.4,.54,5.42)
  boulder(-.15,-.68,.34,9)
  for (let i=0;i<56;i++) {
    const x=-1.4+jitter(5.5), z=-1.5+jitter(6.5)
    const y=ground(x,z)
    if (y<.53 || Math.abs(x+1.25)<3.6) continue
    boulder(x,z,.37+random()*.66)
    for(let k=0;k<7;k++) {
      const u=x+jitter(.85), v=z+jitter(.78)
      if(ground(u,v)>.16) tuft(new V(u,ground(u,v),v),.21+.45*random())
    }
  }
  return mesh()
}

function runningWater(clock:{value:number}, light:{value:number}) {
  const vertices:number[] = [], flow:number[] = [], indices:number[] = []
  const steps = 32
  function section(x:number,y:number,z:number,w:number,foam:number,travel:number,fall:number,first:boolean) {
    for(let j=0;j<=steps;j++) {
      const i = vertices.length/3
      const u = j*2/steps-1
      const scatter = fall*(.12*sin(13*u)+.06*sin(35*u)+.085*cos(6*u))
      vertices.push(x+u*w,y,z+scatter)
      flow.push(u,travel,foam,fall)
      if (!first && j) indices.push(i-1,i-steps-2,i,i,i-steps-2,i-steps-1)
    }
  }
  function pool(course:Section[]) {
    for (const [i,s] of course.entries()) section(...s,s[2]*.64,0,i===0)
  }
  function drop(course:Section[],level:number,reach:number,from=-1,to=1) {
    const [x,y,z,w,foam] = course[course.length-1]
    const height = y-level+.17
    const duration = Math.sqrt(2*height/9.81)
    for(let i=0;i<=22;i++) {
      const t = i/22
      section(x+w*(from+to)*.5,y-height*t*t,z+reach*t,
        w*(to-from)*.5*(1-.1*Math.sin(Math.PI*t)+.085*t*t),
        foam+.39*t*t,z*.64+duration*t,t,i===0)
    }
  }
  pool(spring)
  drop(spring,upper[0][1],.73)
  pool(upper)
  drop(upper,lower[0][1],1.31)
  pool(lower)
  drop(lower,0,2.79,-1,-.32)
  drop(lower,0,2.65,-.15,1)
  const g = new THREE.BufferGeometry()
  g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3))
  g.setAttribute('flow',new THREE.Float32BufferAttribute(flow,4))
  g.setIndex(indices)
  return new THREE.Mesh(g,new THREE.ShaderMaterial({
    uniforms:{clock,light},side:THREE.DoubleSide,
    vertexShader:`
      attribute vec4 flow;
      uniform float clock;
      varying vec4 stream;
      void main() {
        stream=flow;
        vec3 p=position;
        p.z+=flow.w*.045*sin(flow.x*27.+(flow.y-clock)*12.);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`
      uniform float clock, light;
      varying vec4 stream;
      void main() {
        float u=stream.x, t=stream.y-clock, d=stream.w;
        float edge=smoothstep(.57,1.,abs(u));
        float strand=sin(28.*u+5.*t)+.62*sin(41.*u-2.*t)+.45*cos(77.*u+7.*t);
        float fleck=sin(9.*u+14.*t+strand)+.56*cos(25.*t-17.*u)+.4*cos(42.*t+51.*u);
        float curtain=smoothstep(.0,.42,d);
        vec3 pool=mix(vec3(.01,.27,.28),vec3(.08,.66,.57),.27+.7*edge+.11*fleck);
        vec3 water=mix(pool,vec3(.12,.53,.65)+.07*strand,curtain);
        float froth=stream.z+.15*edge+.24*strand*curtain+.18*fleck;
        float white=smoothstep(.12,1.,froth)+.33*smoothstep(1.49,2.,fleck);
        gl_FragColor=vec4(light*mix(water,vec3(.88,1.,1.),clamp(white,0.,1.)),1.);
      }`,
  }))
}

// Encode broken rings into the ocean's existing wake mask. No depth writes or
// opaque surface at sea level, so the boat can cross the wash unobstructed.
function seaFoam(clock:{value:number}) {
  const geo = new THREE.PlaneGeometry(11,8).rotateX(-Math.PI/2)
  const foam = new THREE.Mesh(geo,new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms:{clock},
    blending:THREE.CustomBlending,blendSrc:THREE.ZeroFactor,blendDst:THREE.OneFactor,
    blendSrcAlpha:THREE.ZeroFactor,blendDstAlpha:THREE.OneMinusSrcAlphaFactor,
    vertexShader:`
      varying vec2 p;
      void main() {
        p=position.xz;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 p;
      uniform float clock;
      void main(){
        float swirl=sin(p.x*7.+clock)+cos(p.y*9.-clock*3.+sin(10.*p.x));
        float d=length(p*vec2(.69,1.))+.13*swirl;
        float ring=pow(.5+.5*cos(10.*d-clock*8.),6.);
        float foam=1.-smoothstep(.35,1.72,d);
        foam+=ring*(1.-smoothstep(.86,3.34,d))*(.48+.18*swirl);
        gl_FragColor=vec4(1.,1.,1.,min(1.,foam));
      }`,
  }))
  foam.position.set(-1.49,.08,7)
  return foam
}

export function waterfall(place:Place=makeIsland('spires')) {
  const root = new THREE.Group()
  root.position.set(-9.05,0,2.18)
  root.rotation.y=.84
  const clock={value:0},light={value:1}
  const spray=motes(244,0xefffff)
  const seaImpact=[-1.52,.08,7.08,2]
  root.add(cascadeRock(place,root),runningWater(clock,light),seaFoam(clock),spray.mesh)
  function update(t:number,night:number) {
    clock.value=t
    light.value=1-.82*night
    spray.mesh.material.color.setHex(0xefffff).multiplyScalar(light.value)
    spray.animate(t,(o,i,time)=>{
      const sea=i<155
      const a=i*2.4, wave=(time*(1.48+.47*sin(i))+i*.618)%1
      const [x,y,z,w] = sea ? seaImpact : i<216 ? lower[2] : upper[1]
      const size=(sea?1:.53)*(.52+.48*cos(i*5)**2)
      const radius=size*(.22+wave*1.67)
      o.position.set(x+w*(sea?1:.52)*sin(i*1.29)+radius*cos(a),y+size*4.6*wave*(1-wave),z+radius*sin(a)+wave*.47)
      const r=size*(i%3===0?.29:.103)*(1-wave)
      o.scale.set(r*1.25,r,r)
    })
  }
  root.userData.update=update
  update(0,0)
  return root
}
