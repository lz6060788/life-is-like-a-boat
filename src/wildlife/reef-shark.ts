import * as THREE from 'three'
import { clamp, lerp, randomFrom, smooth } from '../noise.ts'
import type { Vessel } from '../sailing.ts'
import type { Encounter, WaterDepth } from './types.ts'

const { sin,cos,PI,hypot } = Math
const speed = 2.85, duration = 18

// A spindle-shaped body with a copper-grey back, white flanks and black
// fin caps. All the appendages share the same lateral swimming wave.
function blacktip() {
  const vertices: number[] = [], colors: number[] = [], indices: number[] = []
  const back = new THREE.Color(0x364955), flank = new THREE.Color(0x8e9e9e)
  const ivory = new THREE.Color(0xf4f2df), dark = new THREE.Color(0x101c29)
  const col = new THREE.Color()
  function vertex(x:number,y:number,z:number,c:THREE.Color) {
    colors.push(c.r,c.g,c.b)
    vertices.push(x,y,z)
    return vertices.length/3-1
  }
  function join(start:number,n:number) {
    for(let i=0;i<n;i++) {
      const a=start+i,b=start+(i+1)%n
      indices.push(a-n,b-n,b,a-n,b,a)
    }
  }
  // Station, vertical offset, half height, half width.
  const body = [
    [-2.91,.06,.03,.02],[-2.7,.03,.16,.105],[-2.12,0,.219,.174],
    [-1.54,0,.31,.26],[-.86,0,.44,.391],[-.15,0,.538,.496],
    [.62,0,.58,.565],[1.32,0,.549,.56],[1.9,.013,.45,.52],
    [2.36,.018,.327,.443],[2.77,.03,.195,.335],[3.09,.05,.091,.153],
    [3.21,.046,.01,.01],
  ]
  for(const [x,y,h,w] of body) {
    for(let i=0;i<16;i++) {
      const a=PI*i/8, c=cos(a)
      col.copy(back).lerp(flank,smooth(.93,.16,c)).lerp(ivory,smooth(.19,-.24,c))
      vertex(x,y+c*h,sin(a)*w,col)
    }
    if(vertices.length>48) join(vertices.length/3-16,16)
  }
  // Sections perpendicular to the span make the blades readable even
  // when approaching the camera edge-on.
  function blade(rows:number[][],side=0) {
    for(const [i,[span,front,rear,thickness,shade]] of rows.entries()) {
      const middle=lerp(front,rear,.38)
      const tip=col.copy(back).lerp(dark,shade)
      const y=side ? -.11-span*.085 : span, z=side*span
      const dy=side ? thickness : 0, dz=side ? 0 : thickness
      const j=vertex(front,y,z,tip)
      vertex(middle,y+dy,z+dz,tip)
      vertex(rear,y,z,shade>.5 ? dark : flank)
      vertex(middle,y-dy,z-dz,side && shade<.5 ? ivory : tip)
      if(i) join(j,4)
    }
  }
  blade([[.39,.84,-.66,.123,0],[.74,.62,-.39,.104,0],[1.08,.34,-.39,.068,.1],
    [1.19,.22,-.408,.058,1],[1.41,-.12,-.466,.03,1],[1.49,-.51,-.51,0,1]])
  blade([[.17,-1.68,-2.31,.057,0],[.44,-1.92,-2.17,.038,0],[.53,-2.21,-2.21,0,1]])
  blade([[-.11,-2.52,-3.02,.089,0],[.23,-2.61,-3.045,.124,0],[.55,-2.93,-3.24,.092,0],
    [.84,-3.34,-3.56,.047,0],[.91,-3.47,-3.69,.035,1],[1.025,-3.94,-3.94,0,1]])
  blade([[.07,-2.64,-3.07,.088,0],[-.32,-2.765,-3.17,.065,0],[-.58,-3,-3.35,.031,1],
    [-.76,-3.54,-3.54,0,1]])
  for(const s of [-1,1]) {
    blade([[.38,1.4,.37,.112,0],[.87,1.14,.23,.094,0],[1.48,.59,-.056,.063,0],
      [1.72,.34,-.21,.05,1],[1.95,.035,-.38,.033,1],[2.15,-.59,-.59,0,1]],s)
    blade([[.15,-.93,-1.6,.066,0],[.47,-1.18,-1.68,.04,0],[.68,-1.69,-1.69,0,1]],s)
    for(let i=0;i<5;i++) {
      const x=1.39+i*.108
      for(let k=0;k<=5;k++) {
        const a=.83+.207*k, u=x-.06*sin(PI*k/5)
        const z=s*(.58-.069*(x-1.32))*sin(a), y=(.556-.16*(x-1.32))*cos(a)
        const j=vertex(u,y,z,dark)
        vertex(u+.035,y,z,dark)
        if(k) indices.push(j-2,j-1,j,j,j-1,j+1)
      }
    }
    const eye=vertex(2.55,.097,s*.43,dark)
    for(let i=0;i<10;i++) {
      const a=i*PI/5
      vertex(2.55+.086*cos(a),.097+.065*sin(a),s*(.385-.026*cos(a)-.028*sin(a)),dark)
      indices.push(eye,eye+1+i,eye+1+(i+1)%10)
    }
  }
  const g = new THREE.BufferGeometry()
  const pos = new THREE.Float32BufferAttribute(vertices,3).setUsage(THREE.DynamicDrawUsage)
  g.setAttribute('position',pos)
  g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3))
  g.setIndex(indices)
  g.computeVertexNormals()
  const mesh = new THREE.Mesh(g,new THREE.MeshLambertMaterial({
    side:THREE.DoubleSide,transparent:true,vertexColors:true,flatShading:true,forceSinglePass:true,
  }))
  mesh.frustumCulled=false
  function swim(x:number,y:number,z:number,a:number,beat:number,pitch:number,bank:number) {
    const u=cos(a),v=sin(a)
    for(let i=0;i<vertices.length;i+=3) {
      const px=vertices[i],py=vertices[i+1],pz=vertices[i+2]
      const bend=Math.max(0,-px/4)**2
      const wave=sin(beat+px*.92)
      const longitudinal=px+.23*bend*wave*wave-pitch*py
      const transverse=pz+(.056+1.05*bend)*wave-bank*py
      pos.setXYZ(i/3,x+longitudinal*u-transverse*v,y+py+pitch*px+bank*pz,z+longitudinal*v+transverse*u)
    }
    pos.needsUpdate=true
  }
  return { mesh,swim }
}

// Store the fin's previous crossings in world space so a short expanding
// V continues to travel after the animal submerges or banks away.
function finWash() {
  const g=new THREE.BufferGeometry(), indices:number[]=[]
  const samples=56
  const pos=new THREE.BufferAttribute(new Float32Array(samples*6),3).setUsage(THREE.DynamicDrawUsage)
  const foam=pos.clone()
  g.setAttribute('position',pos)
  g.setAttribute('foam',foam)
  for(let i=2;i<samples*2;i+=2) indices.push(i-2,i-1,i,i,i-1,i+1)
  g.setIndex(indices)
  const mesh=new THREE.Mesh(g,new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,side:THREE.DoubleSide,forceSinglePass:true,
    blending:THREE.CustomBlending,blendSrc:THREE.ZeroFactor,blendDst:THREE.OneFactor,
    blendSrcAlpha:THREE.ZeroFactor,blendDstAlpha:THREE.OneMinusSrcAlphaFactor,
    vertexShader:`
      attribute vec3 foam;
      varying vec3 f;
      void main(){
        f=foam;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec3 f;
      void main(){
        float age=f.y;
        float d=abs(f.x)-.105-.91*age;
        float fade=1.-smoothstep(.26,2.12,age);
        float aa=max(.05,fwidth(d)*.72);
        float rim=exp(-abs(d)/aa)+.36*exp(-abs(d+.36*age)/aa);
        gl_FragColor=vec4(1.,1.,1.,min(.93,rim*f.z*fade));
      }`,
  }))
  mesh.frustumCulled=false
  mesh.visible=false
  const history:{x:number;z:number;a:number;t:number;power:number}[]=[]
  function draw(t:number,x:number,z:number,a:number,power:number) {
    while(history.length && t-history[0].t>2.18) history.shift()
    if(power || history.length) {
      const anchor=history[history.length-2]
      if(anchor && t-anchor.t<.04) history.pop()
      if(history.length===samples) history.shift()
      history.push({x,z,a,t,power})
    }
    mesh.visible=history.length>1 && history.some(p=>p.power>0)
    if(!mesh.visible) {
      if(!power) history.length=0
      return
    }
    let i=0
    for(const p of history) {
      const age=t-p.t
      for(const side of [-1,1]) {
        const w=side*(.38+age)
        pos.setXYZ(i,p.x-w*sin(p.a),.055,p.z+w*cos(p.a))
        foam.setXYZ(i++,w,age,p.power)
      }
    }
    g.setDrawRange(0,(history.length-1)*6)
    pos.needsUpdate=foam.needsUpdate=true
  }
  return {mesh,draw}
}

function lane(boat:Vessel,depth:WaterDepth,rand:()=>number) {
  const moving=hypot(boat.vx,boat.vz)>1
  const direction=moving ? Math.atan2(boat.vz,boat.vx) : 1.1*(rand()-.5)
  const sign=rand()<.5 ? -1 : 1
  for(let i=0;i<10;i++) {
    const a=direction+.62*Math.floor(i/2), u=cos(a),v=sin(a)
    const offset=sign*(i%2 ? -7.4 : 7.4)
    const cx=boat.x+boat.vx*6.25-v*offset, cz=boat.z+boat.vz*6.25+u*offset
    let clear=true
    for(let x=-27;x<=33 && clear;x+=1.4) for(let z=-5;z<=5;z+=1.25) {
      if(depth(cx+u*x-v*z,cz+v*x+u*z)<5.5) { clear=false; break }
    }
    if(clear) return {a,u,v,cx,cz}
  }
  return null
}

export function createReefShark(boat:Vessel,seed:number,depth:WaterDepth):Encounter|null {
  const rand=randomFrom(seed), path=lane(boat,depth,rand)
  if(!path) return null
  const {a,u,v,cx,cz}=path
  const body=new THREE.Group(),effects=new THREE.Group()
  const shark=blacktip(),wash=finWash()
  body.add(shark.mesh)
  effects.add(wash.mesh)
  const phase=rand()*PI*2
  let t=0,dive=0
  function update(dt:number,boat:Vessel) {
    t+=dt
    const along=speed*(t-8), curve=2.16*sin(.123*along)
    const x=cx+u*along-v*curve, z=cz+v*along+u*curve
    const heading=a+Math.atan(.123*2.16*cos(.123*along))
    const dx=cos(heading),dz=sin(heading)
    const rx=boat.x-x,rz=boat.z-z,vx=boat.vx-dx*speed,vz=boat.vz-dz*speed
    const lead=clamp(-(rx*vx+rz*vz)/(.1+vx*vx+vz*vz),0,1.2)
    const gap=hypot(rx+vx*lead,rz+vz*lead)
    const avoid=smooth(6,3,gap)
    dive=lerp(dive,avoid,1-Math.exp(-dt*(avoid>dive ? 5 : .8)))
    const enter=smooth(0,4,t),leave=smooth(14,duration,t)
    const breach=smooth(2.8,5.3,t)*smooth(13.6,11.4,t)*(1-smooth(7,8,t)*smooth(9.6,8.6,t))
    const y=-Math.min(4.25,1.93+2.26*(1-enter+leave)-1.14*breach+.084*sin(1.8*t)+2.64*dive)
    const beat=phase+3.73*t,bank=.043*sin(beat-.54)-curve*.041
    const pitch=.02*sin(beat)+.13*(1-enter-leave)
    shark.mesh.material.opacity=smooth(0,2.3,t)*smooth(duration,15.7,t)
    shark.swim(x,y,z,heading,beat,pitch,bank)
    const side=.056*sin(beat)-bank*(-y)
    wash.draw(t,x-dz*side,z+dx*side,heading,smooth(-1.47,-.93,y))
    return t<duration
  }
  update(0,boat)
  return {body,effects,update}
}
