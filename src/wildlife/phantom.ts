import * as THREE from 'three'
import { lerp, randomFrom, smooth } from '../noise.ts'
import type { Point } from '../archipelago.ts'

const {sin,cos,PI}=Math
const V=THREE.Vector3
type P=THREE.Vector3

// A single course drives the moving fog, reflected lights and the hull.
export const heading=Math.atan(.36)
export function phantomPass(t:number,hull:Point) {
  const x=(t-18.5)*2.54, z=-9-.36*x
  const along=(hull.x-x)*cos(heading)-(hull.z-z)*sin(heading)
  const beam=(hull.x-x)*sin(heading)+(hull.z-z)*cos(heading)
  const clear=smooth(4.5,8.2,Math.hypot(Math.max(0,Math.abs(along)-8.6),beam))
  return {x,z,clear}
}

// Local +X is the prow. All of the timbers, rigging and fabric share one
// indexed surface. The second draw contains only soft lights and drifting motes.
export function phantom(root:THREE.Group) {
  const ship=new THREE.Group()
  root.add(ship)
  const random=randomFrom(789)
  const positions:number[]=[], colors:number[]=[], fabric:number[]=[], faces:number[]=[]
  const oak=0x17344a, shadow=0x091d30, bronze=0xc99657, edge=0x85e6d8
  const hemp=0x597a83, lamp=0xffbe68, ice=0x9affee
  const lights:number[]=[], glow:number[]=[], offsets:number[]=[], sprites:number[]=[]
  function halo(p:P,size:number,color:number,power:number,drift=0) {
    const i=lights.length/3
    for(const [x,y] of [[-1,-1],[1,-1],[1,1],[-1,1]]) {
      lights.push(p.x,p.y,p.z)
      glow.push((color>>16)/255,(color>>8&255)/255,(color&255)/255,power)
      offsets.push(x,y,size,drift)
    }
    sprites.push(i,i+1,i+2,i,i+2,i+3)
  }
  function vertex(p:P,c:number,u=0,v=0,cloth=0) {
    positions.push(p.x,p.y,p.z)
    colors.push(c>>16,c>>8&255,c&255)
    fabric.push(u,v,cloth)
    return positions.length/3-1
  }
  function quad(a:P,b:P,c:P,d:P,color:number) {
    const i=vertex(a,color)
    vertex(b,color)
    vertex(c,color)
    vertex(d,color)
    faces.push(i,i+1,i+2,i,i+2,i+3)
  }
  function box(x:number,y:number,z:number,w:number,h:number,d:number,color:number) {
    const i=positions.length/3
    for(const dy of [-1,1]) for(const [dx,dz] of [[-1,-1],[1,-1],[1,1],[-1,1]])
      vertex(new V(x+dx*w/2,y+dy*h/2,z+dz*d/2),color)
    for(let j=0;j<4;j++) {
      const a=i+j,b=i+(j+1)%4
      faces.push(a,b,b+4,a,b+4,a+4)
    }
    faces.push(i,i+1,i+2,i,i+2,i+3,i+4,i+5,i+6,i+4,i+6,i+7)
  }
  function spar(a:P,b:P,r:number,color:number,end=r,n=5) {
    const axis=b.clone().sub(a).normalize()
    const u=new V(0,Math.abs(axis.y)<.96?1:0,1).cross(axis).normalize()
    const v=axis.clone().cross(u)
    const i=positions.length/3
    for(let j=0;j<n;j++) {
      const angle=2*PI*j/n
      const dir=u.clone().multiplyScalar(cos(angle)).addScaledVector(v,sin(angle))
      vertex(a.clone().addScaledVector(dir,r),color)
      vertex(b.clone().addScaledVector(dir,end),color)
      const l=i+2*j,k=i+2*((j+1)%n)
      faces.push(l,l+1,k,k,k+1,l+1)
      if(j>0 && j<n-1) faces.push(i,l,l+2,i+1,l+1,l+3)
    }
  }
  function line(a:P,b:P,r=.029,color=hemp) {
    spar(a,b,r,color,r,3)
  }
  function lantern(p:P,c=lamp,s=1) {
    const at=(y:number)=>new V(p.x,p.y+y*s,p.z)
    spar(at(-.24),at(.18),.16*s,c,.2*s,8)
    spar(at(.18),at(.30),.26*s,bronze,.15*s,8)
    spar(at(.30),at(.47),.15*s,c,.04*s,8)
    spar(at(-.29),at(-.22),.13*s,bronze,.21*s)
    halo(p,1.34*s,c,.48)
  }

  // A wineglass cross-section, angled stem and transom. Build both the
  // strakes and the curved deck from the same stations to keep rails seated.
  const stations=[
    [-9.8,1.87,3.22],[-8.2,2.26,2.94],[-6.55,2.58,2.69],[-5,2.77,2.38],
    [-3.4,2.91,2.13],[-1.7,2.98,2.04],[0,3,2.02],[1.7,2.94,2.05],
    [3.4,2.74,2.14],[5,2.42,2.28],[6.4,1.97,2.54],[7.8,1.28,2.83],[9.52,.08,3.38]
  ]
  function rail(i:number,s:number,y=0) {
    const [x,w,h]=stations[i]
    return new V(x,h+y,s*w)
  }
  const strakes=[
    [-.54,.05,shadow],[-.18,.73,0x132639],[.04,.93,0x225b6b],
    [.09,.95,0x55c5b2],[.26,1.02,oak],[.31,1.04,bronze],
    [.42,1.045,0x305260],[.48,1.05,shadow],[.78,1.046,0x10263e],
    [.82,1.06,bronze],[.94,1.01,0x215268],[1,1,edge]
  ]
  function side(i:number,s:number,[v,w]:number[]) {
    const [x,width,h]=stations[i]
    return new V(x-(1-v)*Math.pow(x/10,3)*1.48,v*h,width*w*s)
  }
  for(let i=1;i<stations.length;i++) {
    for(const s of [-1,1]) {
      for(let j=1;j<strakes.length;j++) {
        const lo=strakes[j-1],hi=strakes[j]
        quad(side(i-1,s,lo),side(i,s,lo),side(i,s,hi),side(i-1,s,hi),hi[2])
        if(i===1 || i===stations.length-1) {
          const end=i===1 ? 0 : i
          if(s>0) quad(side(end,-1,lo),side(end,1,lo),side(end,1,hi),side(end,-1,hi),hi[2])
        }
      }
      // Recessed windows nestled beneath the gilded wale.
      const port=(f:number,y:number)=>side(i-1,s,[y,1.062]).lerp(side(i,s,[y,1.062]),f)
      quad(port(.24,.48),port(.74,.48),port(.74,.77),port(.24,.77),shadow)
      const c=random()<.38 ? 0xe89346 : edge
      for(const f of [.31,.53]) quad(port(f,.54),port(f+.15,.54),port(f+.15,.71),port(f,.71),c)
      if(i%2===0) halo(port(.5,.61),.88,c,.28)
      for(const y of [.29,.69]) line(rail(i-1,s,y),rail(i,s,y),y>.3?.078:.038,y>.3?bronze:edge)
      for(const f of [.18,.68]) {
        const p=rail(i-1,s).lerp(rail(i,s),f)
        spar(p,p.clone().add(new V(0,.72,0)),.063,oak)
      }
    }
    for(let j=-7;j<7;j++) {
      const a=j/7,b=(j+1)/7
      quad(rail(i-1,a),rail(i,a),rail(i,b),rail(i-1,b),[0x795643,0x865d45,0x916949][(j+7+i)%3])
      line(rail(i-1,a),rail(i,a),.018,shadow)
    }
  }
  // Raised stern gallery, leaded glass, balustrade, paired companionways.
  box(-7.64,3.19,0,4.49,1.91,3.85,oak)
  box(-7.7,3.3,0,4.7,.15,4.2,bronze)
  box(-7.7,4.18,0,4.82,.2,4.38,bronze)
  for(let j=-6;j<=6;j++) box(-7.7,4.29,j*.32,4.58,.095,.30,j%2?0x604535:0x725748)
  for(const s of [-1,1]) {
    for(let j=0;j<7;j++) {
      const x=-9.62+j*.65
      box(x,3.7,1.94*s,.47,.52,.09,lamp)
      box(x,3.7,2.01*s,.036,.56,.06,oak)
      box(x,4.6,2.02*s,.09,.65,.1,oak)
      box(-5.29+.31*j,4.19-.306*j,s*1.42,.36,.22,.9,0x9d7952)
    }
    box(-7.69,4.93,s*2.02,4.61,.105,.145,edge)
    line(new V(-5.4,4.85,s*1.91),new V(-3.23,2.78,s*1.91),.065,bronze)
    lantern(new V(-9.8,5.28,s*2.02),lamp,1.36)
    lantern(new V(-5.5,5.17,s*2))
    lantern(new V(7.8,3.8,s*1.28),ice)
    for(const i of [4,8]) lantern(rail(i,s,.91),lamp,.82)
  }
  for(let j=-3;j<=3;j++) {
    box(-9.91,3.7,j*.54,.1,.5,.4,lamp)
    box(-9.88,4.6,j*.58,.1,.65,.1,oak)
  }
  box(-9.88,4.93,0,.14,.12,4.12,bronze)
  box(-8.43,4.77,0,.36,.92,.33,oak)
  const wheel=(a:number,r:number)=>new V(-8.22,5.25+cos(a)*r,sin(a)*r)
  for(let i=0;i<10;i++) {
    const a=i*.2*PI
    line(wheel(a,0),wheel(a,.77),.04,bronze)
    spar(wheel(a,.56),wheel(a+.2*PI,.56),.071,oak)
  }
  for(const x of [2.03,-2.84]) {
    box(x,2.17,0,1.49,.28,1.88,shadow)
    for(let j=-3;j<=3;j++) box(x+.2*j,2.35,0,.082,.092,1.88,0x86674e)
    for(let j=-4;j<=4;j++) box(x,2.36,.22*j,1.49,.082,.055,0xa67c52)
  }

  const bowsprit=new V(13,5.02,0)
  spar(new V(6,2.65,0),bowsprit,.18,oak,.075)
  // A gilded seabird, its wings sweeping back along the beakhead.
  spar(new V(8.91,1.19,0),new V(10.65,3.75,0),.12,bronze,.32)
  spar(new V(10.58,3.7,0),new V(11.47,3.64,0),.26,lamp,.018)
  for(const s of [-1,1]) {
    line(rail(10,s,.49),bowsprit)
    for(let j=0;j<6;j++) {
      const a=new V(10.26-.16*j,3.26-.18*j,.13*s)
      const b=new V(9.39-.17*j,3.88-.22*j,(.9+.05*j)*s)
      spar(a,b,.11,bronze,.21)
      spar(b,new V(8.54-.2*j,4.93-.32*j,1.67*s),.22,j%2?edge:ice,.016)
    }
  }
  line(new V(9,.22,0),bowsprit,.05)
  lantern(bowsprit,ice,.94)

  // Yards are braced around the masts. The foot of each sail is wider
  // than its head, with torn gores, missing panels and stitched seams.
  function sail(x:number,y:number,w:number,h:number,emblem=false) {
    const cols=36,rows=18
    const lower=w>5.6
    const yard=(f:number)=>new V(x+.74*w*f,y,.673*w*f)
    spar(yard(-.56),yard(.56),.109,oak)
    for(const s of [-1,1]) {
      spar(yard(s*.49),yard(s*.535),.122,bronze)
      line(yard(s*.54),new V(x,y+1.32,0))
      line(yard(s*.54),new V(x-1.14,Math.max(2.68,y-h-1.1),s*2))
    }
    const first=positions.length/3
    const cuts=Array.from({length:cols+1},()=>random()**4)
    const holes=Array.from({length:7},()=>[random()*.86+.07,random()*.66+.22,random()*.043+.026])
    for(let j=0;j<=rows;j++) for(let i=0;i<=cols;i++) {
      // Stagger the weave to keep torn edges from tracing the grid.
      const u=(i+.36*sin(12*i+5*j)*sin(PI*i/cols))/cols
      const v=(j+.36*cos(35*i+2*j)*sin(PI*j/rows))/rows
      const curve=sin(PI*u)
      const torn=(cuts[i]*.25+.04*sin(u*42))*(1-Math.abs(u-.5)*1.4)
      const p=yard((u-.5)*(.93+.17*v))
      const billow=.64*sin(v*PI)*(.26+.74*curve)+.085*sin(39*u+2*v)*sin(v*PI)
      p.x+=.08+billow-.23*v
      p.y-=h*v*(1-.071*curve-torn*v**7)
      p.z+=-.07+(lower?1.91:.32)*v-(lower?.12:.64)*billow
      const id=vertex(p,ice,u,v,emblem?2:1)
      if(i===0||j===0) continue
      if((!emblem||Math.hypot(1.4*(u-.61),v-.48)>.34)
        &&holes.some(([a,b,r])=>Math.hypot(u-a,(v-b)*.59)<r)) continue
      if(j>rows-3&&cuts[i]>.54) continue
      const above=id-cols-1
      faces.push(id-1,id,above,id-1,above,above-1)
    }
    for(const s of [-1,1]) {
      const id=first+rows*(cols+1)+(s>0?cols:0)
      const foot=new V().fromArray(positions,3*id)
      line(foot,new V(x-.61,y-h-.44,s*1.93))
    }
  }
  function mast(x:number,h:number,base:number,stay:number) {
    const at=(y:number)=>new V(x,y,0)
    spar(at(base),at(h),.21,oak,.085,8)
    spar(at(base),at(base+.48),.41,shadow,.24)
    const nest=h*.74
    spar(at(nest-.38),at(nest),.24,bronze,.62,10)
    spar(at(nest),at(nest+.39),.6,oak,.62,10)
    const rim=(a:number)=>new V(x+.62*cos(a),nest+.44,.62*sin(a))
    for(let i=0;i<10;i++) {
      const p=rim(i*.2*PI)
      line(p,rim((i+1)*.2*PI),.064,edge)
      line(p,p.clone().add(new V(0,-.35,0)),.045,bronze)
    }
    for(let i=0;i<5;i++) {
      const y=lerp(base+.65,h-.55,i/4)
      const r=.237-.029*i
      spar(at(y),at(y+.13),r,bronze)
    }
    for(const s of [-1,1]) {
      // Shrouds and the rope ladder between them.
      const a=rail(stay-1,s,.08),b=rail(stay,s,.08)
      const top=at(nest)
      for(const f of [0,.5,1]) line(a.clone().lerp(b,f),top,.04,shadow)
      for(let r=.07;r<.82;r+=.068) line(a.clone().lerp(top,r),b.clone().lerp(top,r),.021,hemp)
      line(rail(stay+1,s,.19),at(h-.4),.026)
    }
    lantern(at(h),ice,1.06)
    // Split pennants trail aft. Wind is applied in the vertex shader.
    for(let stream=0;stream<2;stream++) {
      for(let i=0;i<=18;i++) {
        const f=i/18
        for(let j=0;j<2;j++) {
          const p=at(h-.21-.47*stream-(1-.76*f)*.47*j+.14*f)
          p.x-=f*(stream?2.62:3.92)
          const k=vertex(p,stream?bronze:ice,f,j,-1)
          if(i>0&&j>0) faces.push(k-3,k-2,k,k-3,k,k-1)
        }
      }
    }
  }
  mast(-6.61,10.94,4.33,2)
  mast(-.87,14.2,2.07,5)
  mast(5.16,11.94,2.28,8)
  sail(-6.61,9.44,4.46,3.89)
  sail(-.87,12.69,5.36,3.46)
  sail(-.87,8.72,7.46,4.87,true)
  sail(5.16,10.63,4.3,2.52)
  sail(5.16,7.76,5.77,3.98)
  const head=new V(5.16,11.65,0)
  line(new V(-9.73,4.9,0),new V(-6.61,10.66,0))
  line(new V(-6.61,10.66,0),new V(-.87,13.88,0))
  line(new V(-.87,13.88,0),head)
  line(head,bowsprit,.041)
  // Triangular staysail suspended between the foremast and bowsprit.
  const clew=new V(7.47,4.69,.79)
  line(clew,rail(10,1,.5))
  for(let i=0;i<=16;i++) {
    const u=i/16
    for(let j=0;j<=16;j++) {
      const v=j/16
      const p=head.clone().lerp(bowsprit,u)
      p.lerp(clew,v*.88+.04)
      p.z-=sin(u*PI)*sin(v*PI)*.96
      p.y+=v**7*random()*.41
      const k=vertex(p,ice,u,v,1)
      if(i*j>0) faces.push(k-18,k-17,k,k-18,k,k-1)
    }
  }
  const age={value:0}, strength={value:0}
  const geometry=new THREE.BufferGeometry()
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3))
  geometry.setAttribute('tint',new THREE.Uint8BufferAttribute(colors,3,true))
  geometry.setAttribute('sheet',new THREE.Float32BufferAttribute(fabric,3))
  geometry.setIndex(faces)
  const body=new THREE.ShaderMaterial({
    side:THREE.DoubleSide,
    // Write a single premultiplied layer, even where many ribs overlap.
    // The ocean shader composites this target against the water later.
    blending:THREE.NoBlending,
    uniforms:{age,strength},
    vertexShader:`
      uniform float age;
      attribute vec3 sheet, tint;
      varying vec3 cloth, paint, point;
      void main(){
        point=position;
        cloth=sheet;
        paint=tint;
        float f=2.6*age+point.x*1.7+.6*point.y;
        if(sheet.z<0.){
          point.z+=sheet.x*(.62*sin(f)+.18*cos(f*2.1));
          point.y+=.35*sheet.x*cos(.75*f);
        } else if(sheet.z>0.) {
          float wind=sin(f+sheet.y*3.)+.33*sin(3.1*f-.7*age);
          float sway=sheet.y*(.17+.2*sin(3.14*sheet.x))*wind;
          point.x+=sway*.63;
          point.z-=sway;
          point.y+=.14*wind*sheet.y*sheet.y;
        }
        gl_Position=projectionMatrix*modelViewMatrix*vec4(point,1.);
      }`,
    fragmentShader:`
      uniform float age,strength;
      varying vec3 cloth,paint,point;
      void main(){
        vec3 N=normalize(cross(dFdx(point),dFdy(point)));
        float diffuse=.58+.42*max(0.,dot(N,vec3(.36,.86,-.36)));
        float rim=pow(1.-abs(dot(N,vec3(-.17,.84,.51))),3.);
        float shimmer=.5+.5*sin(point.x*.74+point.y*1.4+age*1.8);
        vec3 c=paint*diffuse+rim*vec3(.08,.19,.19);
        float opacity=.92;
        if(cloth.z>0.) {
          vec2 q=cloth.xy;
          float fold=sin(q.x*40.+q.y*2.+.34*sin(q.y*9.+q.x*28.));
          float seam=1.-smoothstep(.0,.07,abs(fract(q.x*8.+.5)-.5));
          float hem=smoothstep(.89,1.,q.y)+1.-smoothstep(.0,.068,min(q.x,1.-q.x));
          float value=.14+.60*diffuse+.15*fold+.18*q.y-.12*seam+.06*shimmer;
          c=mix(vec3(.025,.14,.25),vec3(.58,1.,.88),smoothstep(.19,1.18,value));
          c+=hem*vec3(.24,.36,.34);
          opacity=.78-.19*pow(q.y,4.)+.04*fold;
          // Indigo crescent and four-point star woven into the mainsail.
          if(cloth.z>1.5){
            vec2 p=(q-vec2(.61,.48))*vec2(1.38,1.);
            float moon=(1.-smoothstep(.24,.26,length(p)))*smoothstep(.18,.2,length(p-vec2(.097,-.06)));
            vec2 d=abs(p-vec2(.153,-.07));
            float star=1.-smoothstep(.081,.098,d.x+d.y*.68+5.*min(d.x,d.y));
            c=mix(c,vec3(.015,.06,.13),moon*.94)+star*vec3(.65,.48,.23);
          }
        } else if(paint.g>.78||paint.r>.94){
          c=paint*(.96+.11*shimmer);
        } else if(paint.r>paint.g&&paint.r<.70) {
          // Shade the planking under the sail plan and along the bulwarks.
          vec2 p=point.xz;
          float shade=abs(p.y)*.105;
          float mast=min(abs(p.x+.87),min(abs(p.x+6.61),abs(p.x-5.16)));
          shade+=.43*exp(-.88*(mast*mast+p.y*p.y));
          float stripe=sin(p.x*1.04-p.y*1.42+.06*sin(1.4*age));
          shade+=.26*smoothstep(-.57,.22,stripe);
          float grain=sin(72.*p.y+2.*sin(3.*p.x+p.y*12.));
          c*=vec3(.83,.97,1.18)*(1.-shade+.04*grain);
        }
        // Reverse the night tint of the swimmers pass. Emissive highlights
        // live above coverage, so they also dissolve with the silhouette.
        vec3 night=vec3(.50,.65,.86);
        vec3 light=pow(min(c/night,vec3(1.)),vec3(2.2))+max(c-night,vec3(0.));
        float veil=.86+.14*shimmer;
        float alpha=opacity*strength*veil;
        gl_FragColor=vec4(light*alpha,alpha);
      }`
  })
  ship.add(new THREE.Mesh(geometry,body))

  for(let i=0;i<106;i++) {
    const p=new V(16*random()-8,1+random()*6,(i%2?1:-1)*(1+random()*2))
    halo(p,.22+random()*.53,ice,.52,random()+.1)
  }
  const haze=new THREE.BufferGeometry()
  haze.setAttribute('position',new THREE.Float32BufferAttribute(lights,3))
  haze.setAttribute('aura',new THREE.Float32BufferAttribute(glow,4))
  haze.setAttribute('corner',new THREE.Float32BufferAttribute(offsets,4))
  haze.setIndex(sprites)
  const glints=new THREE.ShaderMaterial({
    uniforms:{age,strength},
    transparent:true, depthWrite:false, blending:THREE.AdditiveBlending, premultipliedAlpha:true,
    vertexShader:`
      attribute vec4 aura, corner;
      uniform float age,strength;
      varying vec3 radiance;
      varying vec2 coord;
      void main(){
        vec3 p=position;
        float power=aura.w;
        if(corner.w>0.){
          float f=fract(corner.w*21.+age*(.18+.16*corner.w));
          p+=vec3(-9.*f,2.*f+sin(4.*f+position.x),cos(6.*f+position.y));
          power*=sin(f*3.14159);
        }
        vec4 eye=modelViewMatrix*vec4(p,1.);
        eye.xy+=corner.xy*corner.z;
        coord=corner.xy;
        radiance=aura.rgb*power*(.82+.18*sin(5.*age+position.x))*strength;
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader:`
      varying vec2 coord;
      varying vec3 radiance;
      void main(){
        float r=length(coord);
        gl_FragColor=vec4(radiance*(pow(max(0.,1.-r),3.)+1.2*exp(-r*r*160.)),0.);
      }`
  })
  const embers=new THREE.Mesh(haze,glints)
  embers.frustumCulled=false
  ship.add(embers)
  return (t:number,fade:number,hull:Point)=>{
    const {x,z,clear}=phantomPass(t,hull)
    age.value=t
    strength.value=fade*clear
    ship.visible=strength.value>.001
    ship.position.set(x,.13*sin(1.52*t),z)
    ship.rotation.set(.048*sin(t*1.38),heading,.021*cos(t*1.2),'YXZ')
  }
}
