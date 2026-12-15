import * as THREE from 'three'
import { lerp, noise, randomFrom, smooth } from '../noise.ts'
import type { Place } from '../places.ts'
import { channel, submergedY } from './banks.ts'
import { motes, sculpture, V } from './model.ts'

const {sin,cos,abs} = Math

// s follows the floor's curved cross-contours. Gather the broad fan above
// the break, then let the two outer streams curl into the central chute.
function course(u:number,s:number) {
  const bend = smooth(-7,5,s)
  const width = 10.9-5.82*bend+.62*sin(.73*s)
  const x = u*width+.63*sin(.77*s+.4)+.44*sin(5*u+.51*s)
  return {x,z:s-channel(x,0)}
}

// Suspended fines catch the light above the shelf. Past the lip they sink
// through progressively deeper blue water, finally settling onto the bed.
// The border itself is buried so the mesh has no visible rectangular edge.
function stream(place:Place,u:number,s:number) {
  const {x,z} = course(u,s)
  const floor = place.height(x,z)
  const curl = noise(5*u+.28*s,.32*s)
  const fold = .62*cos(14*u+.24*s)+.38*sin(31*u+.37*s)
  const rim = abs(u)+.11*curl
  const mask = smooth(1,.61,rim)*smooth(-8.4,-3.3,s+curl+fold)*smooth(6.6,3.4,s)
  const column = mask*smooth(-10,-2.7,s)*(.86+.13*fold+.1*curl)
  const plunge = smooth(-.55,6.6,s+.56*curl-.67*fold)
  const top = -.44-.095*(1-fold)-.08*curl
  const y = lerp(floor-.08,top,Math.min(1,column)*(1-plunge))
  return {x,y,z,mask,fold}
}

function plume(place:Place) {
  const geo=new THREE.PlaneGeometry(1,1,108,60)
  const p=geo.getAttribute('position')
  const lanes:number[]=[]
  for(let i=0;i<p.count;i++) {
    const u=p.getX(i)*2, s=-1.5-17*p.getY(i)
    const {x,y,z,mask,fold}=stream(place,u,s)
    p.setXYZ(i,x,submergedY(y),z)
    // Equal intervals in this coordinate take less time as the sand falls.
    lanes.push(u,.52*s-.022*s*s,mask,fold)
  }
  geo.setAttribute('lane',new THREE.Float32BufferAttribute(lanes,4))
  const material = new THREE.ShaderMaterial({
    side:THREE.DoubleSide,
    uniforms:{time:{value:0},night:{value:0}},
    vertexShader:`
      attribute vec4 lane;
      varying vec4 vLane;
      void main(){
        vLane=lane;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec4 vLane;
      uniform float time,night;
      float hash(vec2 p){
        vec3 h=fract(p.xyx*vec3(.1031,.103,.0973));
        h+=dot(h,h.yzx+33.31);
        return fract((h.x+h.y)*h.z);
      }
      float field(vec2 p){
        vec2 k=floor(p), f=fract(p);
        f=f*f*(3.-2.*f);
        return mix(mix(hash(k),hash(k+vec2(1,0)),f.x),
                   mix(hash(k+vec2(0,1)),hash(k+1.),f.x),f.y);
      }
      void main(){
        float u=vLane.x, v=vLane.y;
        float t=v*(1.+.08*sin(7.*u))-.85*time;
        float tide=field(vec2(u*6.,t*.7));
        float x=u+.032*(tide-.5)+.012*sin(8.*u+v*2.-time);
        float roll=field(vec2(x*13.,t*1.38));
        float silk=field(vec2(39.*x,2.*t+roll));
        float strand=field(vec2(132.*x,t*3.4));
        float glint=field(vec2(241.*x,t*14.));
        float light=.29*roll+.29*silk+.21*strand+.14*glint+.14*vLane.w;
        float edge=vLane.z+.46*(roll-.45)+.25*(strand-.5);
        if (edge<.18) discard;
        vec3 gold=mix(vec3(.25,.079,.008),vec3(1.,.446,.037),smoothstep(.06,.53,light));
        gold=mix(gold,vec3(1.,.91,.47),smoothstep(.49,.91,light));
        gold+=vec3(.45,.49,.36)*smoothstep(.78,.99,glint);
        vec3 sand=mix(vec3(.34,.24,.12),gold,smoothstep(.2,.75,edge));
        gl_FragColor=vec4(sand*mix(vec3(1.),vec3(.14,.19,.25),night),1.);
      }`,
  })
  return new THREE.Mesh(geo,material)
}

function cliffs(place:Place) {
  const m=sculpture(), random=randomFrom(place.seed^0x840c)
  const shale=[0x102934,0x153739,0x213a45,0x22394c], cap=[0x376461,0x445969,0x636e65]
  // Accumulate facets by colour so hundreds of fragments only need a handful
  // of temporary buffers. All coordinates here are still in physical metres.
  const facets=new Map<number,number[]>()
  function triangle(a:THREE.Vector3,b:THREE.Vector3,c:THREE.Vector3,color:number) {
    let list=facets.get(color)
    if(!list) {
      list=[]
      facets.set(color,list)
    }
    list.push(a.x,a.y,a.z,b.x,b.y,b.z,c.x,c.y,c.z)
  }
  function shard(x:number,y:number,z:number,r:number,h:number,spin:number,color:number) {
    const top=new V(x+.16*r,y+h,z-.17*r), bottom=new V(x,y-h,z)
    const ring=Array.from({length:5},(_,i)=>{
      const a=spin+i*Math.PI*.4
      return new V(x+r*cos(a),y+h*.3*sin(2*a),z+.86*r*sin(a))
    })
    for(const [i,p] of ring.entries()) {
      const q=ring[(i+1)%5]
      triangle(p,top,q,color)
      triangle(q,bottom,p,color)
    }
  }
  // A broken series of dark ledges, each keyed into the local bed. A few
  // noses project into the current and split the fan into separate tongues.
  function crag(x:number,z:number,r:number,top:number) {
    const spin=random()*6.28, sides=5+Math.floor(random()*4)
    const stretch=.58+.52*random(), floor=place.height(x,z)
    if(channel(x,z)<0) top-=smooth(-3,-9,floor)*3.4
    const shade=shale[Math.floor(random()*shale.length)]
    const rim=Array.from({length:sides},(_,i)=>{
      const a=spin+i*2*Math.PI/sides, d=r*(.93+.17*cos(3*a))
      return new V(d*cos(a),.095*sin(a+spin),d*stretch*sin(a))
    })
    let last=rim.map(d=>new V(x+1.27*d.x,Math.min(floor,place.height(x+d.x,z+d.z))-.61,z+1.27*d.z))
    function layer(y:number,w:number,color:number) {
      const row=rim.map(d=>new V(x+w*d.x,y+d.y,z+w*d.z))
      for(const [i,p] of row.entries()) {
        const j=(i+1)%sides
        triangle(last[i],p,row[j],color)
        triangle(last[i],row[j],last[j],color)
      }
      last=row
    }
    const h=.19+.23*random(), tint=cap[Math.floor(random()*cap.length)]
    layer(top-h,.91,shade)
    layer(top-h*.88,.76,0x0b2530)
    layer(top-h*.71,1,shade)
    layer(top,.68,tint)
    const crown=new V(x,top+.06,z)
    for(const [i,p] of last.entries()) triangle(p,crown,last[(i+1)%sides],tint)
    for(let i=0;i<7;i++) {
      const a=spin+i*2.4,d=r*(.4+random()*.85)
      const u=x+d*cos(a),v=z+d*sin(a),y=place.height(u,v)
      const w=r*(.19+random()*.39)
      shard(u,y,v,w,Math.min(-.56-y,w*1.26),a,shade)
    }
    if(r<1.07 || random()<.34) return
    // Rust-coloured encrusting corals and little colonies on sheltered caps.
    const color=random()<.5?0xce7140:0xde9d59
    for(let i=0;i<9;i++) {
      const a=spin+i*2.4, d=r*.36*random(), w=.08+.14*random()
      shard(x+d*cos(a),top+.04,z+d*sin(a),w,.85*w,a,color)
    }
  }
  for(const side of [-1,1]) {
    for(let i=0;i<14;i++) {
      const s=-7.7+i*1.08+.61*random()
      const {x,z}=course(side*(1.08+.14*sin(i*.86+side)+.21*random()),s)
      const r=.79+random()*1.47
      const top=-.67-.54*random()-.88*smooth(3,7,s)
      crag(x,z,r,top)
      crag(x+side*r,z-.74*r,r*.86,top-.32-random()*.39)
    }
  }
  for(const [u,s,r] of [[-.53,-4.2,1.18],[.38,-6.1,.92],[.69,-1.44,.77],[-.77,.89,1.23]]) {
    const {x,z}=course(u,s)
    crag(x,z,r,-.58)
  }
  for(const [color,points] of facets) {
    const geo=new THREE.BufferGeometry()
    geo.setAttribute('position',new THREE.Float32BufferAttribute(points,3))
    m.add(geo,color)
  }
  return m.mesh()
}

export function sandfall(place:Place) {
  const group=new THREE.Group(), veil=plume(place)
  const grains=motes(428,0xffe598,new THREE.OctahedronGeometry())
  const random=randomFrom(place.seed)
  const paths=Array.from({length:grains.mesh.count},()=>({
    u:random()*1.8-.9, offset:random(), speed:.13+.095*random(), size:.02+.045*random(),
  }))
  group.add(cliffs(place),veil,grains.mesh)
  function update(time:number,night:number) {
    veil.material.uniforms.time.value=time
    veil.material.uniforms.night.value=night
    grains.mesh.material.color.setHex(0xffde7b).multiplyScalar(1-night*.81)
    grains.animate(time,(o,i)=>{
      const {u,offset,speed,size}=paths[i]
      const t=(offset+speed*time)%1, s=-7+(5+7*t)*t
      const {x,y,z,mask}=stream(place,u,s)
      const r=size*mask
      o.position.set(x,submergedY(y+.08+.06*sin(9*t+i)),z)
      o.scale.set(r,r*.68,r*(1.48+1.67*t))
      o.rotation.y=.38*cos(s*.77)+u*.21
    })
  }
  group.userData.update=update
  update(0,0)
  return group
}
