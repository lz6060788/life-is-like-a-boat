import * as THREE from 'three'
import { clamp, randomFrom, smooth } from '../noise.ts'
import type { Daylight } from '../daylight.ts'
import type { Point } from '../archipelago.ts'

const { sin, cos, hypot, PI } = Math
const g = 9.81
const grain = `
  float hash(vec2 p){
    vec3 q = fract(vec3(p.xyx)*vec3(.1031,.103,.0973));
    q += dot(q,q.yzx+33.33);
    return fract((q.x+q.y)*q.z);
  }
  float field(vec2 p){
    vec2 i = floor(p), f = fract(p);
    f = f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
               mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
  }
`

// Each filament follows an arc. Its launch time is also a material coordinate,
// so flecks of foam climb with the water and break away as it turns over.
function streams(root:THREE.Group, random:()=>number) {
  const jets:{start:number, duration:number, speed:number, width:number,
    x:number,z:number,reach:number,seed:number}[]=[]
  function burst(t:number,duration:number,angle:number,fan:number,
    speed:number,width:number,reach:number,count:number) {
    for(let i=0;i<count;i++) {
      const a=angle+fan*(random()-.5)
      const x=cos(a), z=sin(a)
      // The near side opens south. The north-west basalt is only 3 m away.
      const limit=x<0 && z<-.43 ? 2.46 : 4.15
      jets.push({
        start:t+random()*.18,duration:duration*(.65+.35*random()),
        speed:speed*(i===0 ? 1 : speed>14 ? .87+.12*random() : .66+.33*random()),
        width:width*(.55+.45*random()),
        x,z,reach:Math.min(limit,reach*(.62+.38*random())),seed:random()*63,
      })
    }
  }
  // First steam pockets, the central plume, two uneven fans and the afterburst.
  burst(3.16,1.4,0,6.28,2.95,.16,1.18,5)
  burst(4.52,1.97,0,6.28,4.35,.24,1.65,9)
  burst(6.92,3.64,-.22,2.28,15.31,.34,2.66,6)
  burst(7.02,2.72,3.04,1.33,13.21,.26,4.15,7)
  burst(7.28,1.79,.32,1.64,11.37,.21,4.05,6)
  burst(7.02,1.96,1.66,4.32,7.53,.16,3.93,10)
  burst(8.94,2.33,1.09,4.62,9.42,.22,3.67,9)
  burst(10.67,1.47,.38,6.28,5.26,.17,1.99,6)
  burst(13.89,1.38,2.86,2.54,10.84,.31,2.55,6)
  burst(13.98,1.21,.64,3.62,7.62,.16,3.58,9)
  burst(7.04,2.08,2.55,3.53,15.12,.14,2.27,8)

  const steps=40, sides=6, stride=sides+1
  const size=jets.length*(steps+1)*stride
  const pos=new THREE.BufferAttribute(new Float32Array(size*3),3).setUsage(THREE.DynamicDrawUsage)
  const flow=new THREE.BufferAttribute(new Float32Array(size*4),4).setUsage(THREE.DynamicDrawUsage)
  const indices:number[]=[]
  for(let i=0;i<jets.length;i++) for(let j=0;j<steps;j++) for(let k=0;k<sides;k++) {
    const a=((steps+1)*i+j)*stride+k, b=a+stride
    indices.push(a,b,a+1,b,b+1,a+1)
  }
  const geom=new THREE.BufferGeometry()
  geom.setAttribute('position',pos)
  geom.setAttribute('flow',flow)
  geom.setIndex(indices)
  const material=new THREE.ShaderMaterial({
    transparent:true,
    uniforms:{visibility:{value:1}},
    vertexShader:`
      attribute vec4 flow;
      varying vec4 f;
      void main(){
        f=flow;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader: grain+`
      uniform float visibility;
      varying vec4 f;
      void main(){
        vec2 p=f.xy;
        float ripples=field(p*vec2(2.2,.98));
        float foam=field(3.6*p+ripples*1.4);
        float lace=.61*ripples+.39*foam;
        float a=visibility*smoothstep(-.14,.31,lace-f.w);
        if(a<.03) discard;
        float light=clamp(.11+.73*f.z+(lace-.5)*1.23,0.,1.);
        vec3 c=mix(vec3(.025,.26,.37),vec3(.69,.93,.99),light);
        c=mix(c,vec3(1.),smoothstep(.65,.89,foam+.23*light));
        gl_FragColor=vec4(c,a*.91);
      }`,
  })
  const mesh=new THREE.Mesh(geom,material)
  mesh.frustumCulled=false
  root.add(mesh)
  function update(time:number,force:number,light:Daylight) {
    const sun=light.light.axis
    material.uniforms.visibility.value=force
    let n=0
    for(const {start,duration,speed,width,x,z,reach,seed} of jets) {
      const flight=2*speed/g
      const lo=Math.max(0,time-start-duration), hi=Math.min(flight,time-start)
      if(lo>=hi || force<.01) continue
      const vx=reach/flight
      for(let j=0;j<=steps;j++) {
        const u=lo+(hi-lo)*j/steps, age=u/flight, source=time-u-start
        const pulse=smooth(0,.12,source)*smooth(duration,duration-.34,source)
        const phase=seed+17*source, lift=sin(phase)
        // Pressure at emission stays with each parcel throughout its flight.
        const pressure=.93+.055*cos(2.23*source)+.015*sin(phase*.68)
        const v=pressure*speed-g*u, norm=hypot(v,vx)
        const r=.21+vx*u
        const bend=width*(.26*sin(phase*.63)+.12*sin(phase*1.47))*(1+age)
          +.44*age*sin(seed+4.08*source)
        const y=u*(pressure*speed-.5*g*u)-.06
        const plume=smooth(.08,.53,age), fall=smooth(.44,.82,age)
        const radius=width*pulse*(1+.67*plume-1.36*fall)*(.93+.19*lift+.09*sin(3*phase))
          *smooth(-.11,.12,y)
        const turn=seed+.31*sin(phase*.37)
        for(let k=0;k<=sides;k++) {
          const a=2*PI*k/sides+turn
          const across=cos(a), along=sin(a)
          const w=radius*force*(1.18+.28*sin(2*a+phase)+.18*sin(5*a+phase*1.9))
          const radial=r+along*w*v/norm, side=bend+across*w
          pos.setXYZ(n,radial*x+side*z,Math.max(-.11,y-along*w*vx/norm),radial*z-side*x)
          const shade=across*(sun.x*z-sun.z*x)+along*((sun.x*x+sun.z*z)*v-vx*sun.y)/norm
          flow.setXYZW(n++,k+seed,source*16,.24+.26*shade+.36*plume,
            .04+.37*plume+.32*fall+.32*(1-pulse))
        }
      }
    }
    geom.setDrawRange(0,n/((steps+1)*stride)*steps*sides*6)
    mesh.visible=n>0
    if(n) {
      for(const a of [pos,flow]) {
        a.clearUpdateRanges()
        a.addUpdateRange(0,n*a.itemSize)
        a.needsUpdate=true
      }
    }
  }
  return {jets,update}
}

// Drops share launch directions and timing with their parent streams. They
// stretch along the instantaneous velocity, briefly rounding at the apex.
function spray(root:THREE.Group, jets:ReturnType<typeof streams>['jets'], random:()=>number) {
  const drops=jets.flatMap(jet=>Array.from({length:Math.ceil(2+jet.speed*jet.duration)},()=>{
    const {start,duration,speed,x,z,reach}=jet
    const a=Math.atan2(z,x)+(random()-.5)*.62
    const v=Math.min(15.62,speed*(.78+.29*random()))
    const limit=cos(a)<0 && sin(a)<-.42 ? 2.57 : 4.32
    const travel=Math.min(limit,reach*(.86+.65*random()))
    return {start:start+random()*duration,v,travel,x:cos(a),z:sin(a),
      radius:.018+.046*random()**2,tail:.009+random()*.027}
  }))
  const bubbles=Array.from({length:84},()=>({
    a:2*PI*random(),start:random(),period:1.42+random()*1.21,
    reach:.18+.89*random(),radius:.025+.048*random(),
  }))
  const mesh=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1),
    new THREE.MeshBasicMaterial(),drops.length+bubbles.length)
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  mesh.frustumCulled=false
  const m=new THREE.Object3D(), up=new THREE.Vector3(0,1,0)
  const tangent=new THREE.Vector3(), c=new THREE.Color()
  root.add(mesh)
  function place(tint:number) {
    m.updateMatrix()
    mesh.setMatrixAt(mesh.count,m.matrix)
    mesh.setColorAt(mesh.count++,c.setRGB(.81*tint,.98*tint,tint))
  }
  return (time:number,force:number)=>{
    mesh.count=0
    const fizz=smooth(0,.73,time)*smooth(19.7,15.1,time)
    m.quaternion.identity()
    for(const b of bubbles) {
      const u=(time/b.period-b.start)%1
      if(u<0) continue
      const r=(.17+u*u*b.reach)*(.91+.13*sin(11*u+b.a))
      const w=b.radius*fizz*smooth(0,.14,u)*smooth(1,.89,u)*(.67+u*.78)
      if(w<.005) continue
      m.position.set(cos(b.a)*r+.04*sin(12*u),-1.28+1.35*u,sin(b.a)*r)
      m.scale.set(w*1.13,w*.79,w)
      place(.76+.21*sin(b.a+u*7))
    }
    if(force>.01) for(const d of drops) {
      const t=time-d.start
      if(t<0 || t>2*d.v/g) continue
      const v=d.v-g*t, speed=d.travel*g/(2*d.v)
      const r=.18+t*speed
      const w=d.radius*force
      m.position.set(r*d.x,t*(d.v-.5*g*t),r*d.z)
      m.quaternion.setFromUnitVectors(up,tangent.set(speed*d.x,v,speed*d.z).normalize())
      m.scale.set(w,w+d.tail*hypot(speed,v)*force,w)
      place(.76+.21*cos(d.start+v))
    }
    mesh.visible=mesh.count>0
    if(mesh.visible) {
      mesh.instanceMatrix.needsUpdate=true
      mesh.instanceColor!.needsUpdate=true
    }
  }
}

// Soft steam is drawn last, from back to front. The swimmers pass needs a
// depth even for translucent fragments, so discard the clear parts of the veil.
function steam(root:THREE.Group, random:()=>number) {
  const puffs:{start:number,life:number,h:number,x:number,z:number,seed:number,
    size:number,opacity:number}[]=[]
  function cloud(start:number,duration:number,height:number,size:number,opacity:number,count:number) {
    for(let i=0;i<count;i++) {
      const a=random()*2*PI,r=.29+1.32*random()
      puffs.push({start:start+duration*random(),life:3.8+random()*3.23,
        h:height*(.56+.43*random()),x:r*cos(a),z:r*sin(a),
        seed:random()*19,size:size*(.62+.38*random()),opacity})
    }
  }
  cloud(2.9,3.9,0,1.91,.19,12)
  cloud(7,5,0,3.08,.34,35)
  cloud(7.81,2.35,10.46,2.96,.39,23)
  cloud(13.9,2.86,0,2.92,.31,21)
  cloud(14.83,.89,4.82,2.28,.22,7)
  const material=new THREE.ShaderMaterial({
    transparent:true,
    vertexShader:`
      varying vec2 q;
      varying vec3 mist;
      void main(){
        mist=instanceColor;
        q=uv*2.-1.;
        vec4 center=modelViewMatrix*instanceMatrix[3];
        center.xy+=q*vec2(instanceMatrix[0].x,instanceMatrix[1].y);
        gl_Position=projectionMatrix*center;
      }`,
    fragmentShader:grain+`
      varying vec2 q;
      varying vec3 mist;
      void main(){
        vec2 p=q*2.3+mist.x;
        float t=mist.z;
        vec2 curl=vec2(field(p+.64*t),field(p.yx-.85*t));
        float v=field(p+curl*1.9-t);
        v=.54*v+.29*field(p*2.8+2.2*curl+t)+.17*field(p*7.-t);
        float a=mist.y*smoothstep(.0,.89,1.-length(q))*smoothstep(.15,.78,v);
        if(a<.006)discard;
        vec3 c=mix(vec3(.38,.69,.75),vec3(1.),.39+.5*v+.18*q.y);
        gl_FragColor=vec4(c,a);
      }`,
  })
  const mesh=new THREE.InstancedMesh(new THREE.PlaneGeometry(),material,puffs.length)
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  mesh.frustumCulled=false
  mesh.renderOrder=3
  root.add(mesh)
  const matrix=new THREE.Matrix4(), tint=new THREE.Color()
  const layers=puffs.map(()=>({x:0,y:0,z:0,r:0,density:0,seed:0,t:0}))
  // Use the actual view axis for sorting as the chart zoom changes its tilt.
  // Instances are uploaded before onBeforeRender, so save it for the next pose.
  let vertical=.73, north=.68
  mesh.onBeforeRender=(_renderer,_scene,camera)=>{
    const view=camera.matrixWorldInverse.elements
    vertical=view[6]
    north=view[10]
  }
  return (time:number,force:number)=>{
    for(let i=0;i<puffs.length;i++) {
      const p=puffs[i], l=layers[i]
      const t=clamp(time-p.start,0,p.life), u=t/p.life
      l.x=p.x*(.51+u)+.57*t+.29*sin(p.seed+1.45*t)
      l.y=.39+p.h+t*(.88-.31*u)*(1-.048*p.h)
      l.z=p.z*(.55+u)-t*.26
      l.r=p.size*(.32+1.13*u)
      l.density=p.opacity*smooth(0,.16,u)*smooth(1,.36,u)*force
      l.t=t
      l.seed=p.seed
    }
    // The chart and sailing cameras both look north from above the surface.
    layers.sort((a,b)=>vertical*(a.y-b.y)+north*(a.z-b.z))
    mesh.count=0
    for(const l of layers) {
      if(l.density<.008) continue
      matrix.makeScale(1.21*l.r,l.r,1).setPosition(l.x,l.y,l.z)
      mesh.setMatrixAt(mesh.count,matrix)
      mesh.setColorAt(mesh.count++,tint.setRGB(l.seed,l.density,l.t))
    }
    mesh.visible=mesh.count>0
    if(mesh.visible) {
      mesh.instanceMatrix.needsUpdate=true
      mesh.instanceColor!.needsUpdate=true
    }
  }
}

export function vent(root:THREE.Group) {
  const random=randomFrom(6674)
  const water=streams(root,random)
  const spindrift=spray(root,water.jets,random)
  const mist=steam(root,random)
  return (age:number,fade:number,hull:Point,light:Daylight)=>{
    const force=smooth(.93,3.41,hypot(hull.x,hull.z))*fade
    water.update(age,force,light)
    spindrift(age,force)
    mist(age,force)
  }
}
