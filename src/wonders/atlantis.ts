import * as THREE from 'three'
import { randomFrom } from '../noise.ts'
import type { Place } from '../places.ts'
import { submergedY } from './banks.ts'

const {sin,cos,PI}=Math
const tau=2*PI
type Plan=[number,number]
type Vertex=[number,number,number]
const origin:Plan=[0,0]
const move=([x,z]:Plan,a:number,across:number,along:number):Plan=>
  [x+across*cos(a)+along*sin(a),z-across*sin(a)+along*cos(a)]
const polar=(a:number,r:number)=>move(origin,a,0,r)
const at=([x,z]:Plan,y:number):Vertex=>[x,submergedY(y),z]
const chalk=0xe2dac1, ash=0x817d70, stone=0xb6b49b, abyss=0x233d40
const copper=0x509586, shale=0x525d59, bronze=0xc99f65

// Build directly in plan and elevation. No per-house scene nodes or
// individual geometries. The lower faces are buried in the silt.
function masonry() {
  const vertices:number[]=[], tints:number[]=[], faces:number[]=[]
  const palette=new Map<number,THREE.Color>()
  function face(points:Vertex[],color:number,shade=1) {
    let tint=palette.get(color)
    if(!tint) {
      tint=new THREE.Color(color)
      palette.set(color,tint)
    }
    const index=vertices.length/3
    for(const p of points) {
      vertices.push(...p)
      tints.push(tint.r*shade,tint.g*shade,tint.b*shade)
    }
    for(let j=1;j<points.length-1;j++) faces.push(index,index+j,index+j+1)
  }
  function solid(plan:Plan[],top:number,bottom:number,color:number) {
    const cap=plan.map(p=>at(p,top))
    face(cap,color)
    plan.forEach((p,i)=>{
      const j=(i+1)%plan.length
      face([cap[j],cap[i],at(p,bottom),at(plan[j],bottom)],color,.32)
    })
  }
  function block(p:Plan,a:number,w:number,d:number,y:number,h:number,color:number) {
    solid([move(p,a,-w/2,-d/2),move(p,a,-w/2,d/2),
      move(p,a,w/2,d/2),move(p,a,w/2,-d/2)],y,y-h,color)
  }
  function drum(p:Plan,r:number,y:number,h:number,color:number,n=10) {
    solid(Array.from({length:n},(_,i)=>move(p,tau*i/n,0,r)),y,y-h,color)
  }
  function arc(center:Plan,start:number,end:number,r:number,width:number,y:number,h:number,color:number,n:number) {
    for(let i=0;i<n;i++) {
      const a=start+(end-start)*i/n,b=start+(end-start)*(i+1)/n
      solid([move(center,a,0,r),move(center,a,0,r+width),
        move(center,b,0,r+width),move(center,b,0,r)],y,y-h,color)
    }
  }
  function mesh() {
    const g=new THREE.BufferGeometry()
    g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3))
    g.setAttribute('color',new THREE.Float32BufferAttribute(tints,3))
    g.setIndex(faces)
    g.computeVertexNormals()
    const m=new THREE.Mesh(g,new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide}))
    m.castShadow=m.receiveShadow=true
    return m
  }
  return {mesh,face,block,drum,arc}
}

export function atlantis(place:Place) {
  const rand=randomFrom(place.seed)
  const weathering=randomFrom(place.seed+97)
  const {mesh,face,block,drum,arc}=masonry()
  const masonryColor=()=>rand()<.32?ash:rand()<.77?stone:chalk

  // Broken domes with missing ribs and a dark hollow visible from above.
  function dome(p:Plan,r:number,y:number,damage:number) {
    drum(p,r*1.05,y,.4,bronze,16)
    drum(p,r*.95,y+.01,.2,abyss,16)
    const point=(a:number,v:number)=>at(move(p,a,0,r*cos(v)),y+sin(v)*r*.38)
    for(let i=0;i<16;i++) {
      const a=i*tau/16,b=a+tau/16
      const count=(i<damage || i===damage+1) ? Math.floor(rand()*3) : 4
      for(let j=0;j<count;j++) {
        const u=j*.34,v=u+.34
        face([point(a,u),point(b,u),point(b,v),point(a,v)],copper,.78+.36*rand())
        if(i%2===0) face([point(a,u),point(a+.051,u),point(a+.051,v),point(a,v)].map(
          ([x,h,z]):Vertex=>[x,h+.025,z]),chalk)
      }
    }
  }

  function tower(p:Plan,r:number,y:number,roof=false) {
    drum(p,r*1.21,-7.52,3.3,shale)
    drum(p,r,y-.31,10+y,ash,12)
    drum(p,r*1.06,y,.36,stone,12)
    if(roof) dome(p,.87*r,y+.16,4)
    else {
      drum(p,r*.8,y+.025,.15,abyss)
      const a=tau*rand()
      arc(p,a,a+3.8,.78*r,.21*r,y+.39,.42,chalk,8)
      for(let i=0;i<7;i++) {
        if(weathering()<.28) continue
        block(move(p,a+.54*i,0,r*.85),a+.54*i,.33*r,.25*r,y+.41+.35*weathering(),.48,stone)
      }
    }
  }

  // The civic centre occupies a raised island. Its collapsed council hall
  // opens onto a stairway between the two parts of the inner harbour.
  drum(origin,10.7,-7.62,2.2,shale,36)
  drum(origin,10.1,-7.4,.34,ash,36)
  for(let j=0;j<5;j++) block([0,8.03-j*.63],0,8.2-.42*j,.75,-7.26+j*.23,1.3,stone)
  for(const s of [-1,1]) {
    const p:Plan=[s*5.9,-1.4]
    block(p,0,3.85,9.1,-6.8,1.25,stone)
    block(p,0,2.91,8.3,-6.63,.22,abyss)
    for(let j=0;j<6;j++) {
      const q:Plan=[s*7.39,-5+j*1.45]
      const y=s===1 && j<4 ? -4.75 : -6.2+rand()*1.3
      drum(q,.38,y,y+7.3,chalk,8)
      if(y===-4.75) block(q,0,1,1.45,y+.24,.29,stone)
    }
    tower([s*4.56,5.63],1.27,s<0?-4.1:-5.7)
  }
  const hall:Plan=[0,-1.87]
  drum(hall,5.76,-6.43,1.61,stone,16)
  drum(hall,5.16,-6.16,.34,shale,16)
  for(let i=0;i<16;i++) {
    const p=move(hall,tau*i/16,0,4.72)
    const y=i===5||i===6?-5.82:-4.89
    drum(p,.395,y,1.42,chalk,8)
  }
  drum(hall,3.9,-4.88,1.38,abyss,16)
  dome(hall,4.53,-4.72,5)

  // Retaining walls divide a deep canal from each inhabited terrace.
  // Entire sectors have subsided, leaving disconnected islands of masonry.
  const streets=[0,1.34,2.86,4.41,5.63,tau]
  const districts=[
    [.16,1.21],[1.49,2.18],[2.25,2.74],[3,4.27],[4.55,5.49],[5.78,6.1],
  ]
  for(const [i,[start,end]] of districts.entries()) {
    const n=Math.ceil((end-start)*9)
    arc(origin,start,end,15.6,10.8,-7.93,1.9,shale,n)
    arc(origin,start,end,15.5,.78,-7.11,1.43,stone,n)
    arc(origin,start,end,25.6,.99,-7.37,1.5,ash,n)
    arc(origin,start,end,17.1,1.18,-7.74,.21,stone,n)
    if(i===2) continue
    const a=start+.04,b=end-.07
    arc(origin,a,b,31.35,11.3,-8.64,2,shale,n*2)
    arc(origin,a,b,31.24,.89,-7.34,1.62,stone,n*2)
  }

  // Roof tiles survive in courses. One end has collapsed into the atrium,
  // leaving an irregular strip of open rafters and broken pediment.
  function roof(p:Plan,a:number,w:number,d:number,y:number) {
    const half=w*.51, start=-d*.51, rise=Math.min(1.28,.23*w)
    const tile=weathering()<.42?copper:stone
    const peak=y+rise
    for(const s of [-1,1]) {
      const count=2+Math.floor(4*weathering())
      const point=(u:number,z:number)=>at(move(p,a,s*u*half,z),peak-u*rise)
      for(let i=0;i<count;i++) {
        const z=start+d*i/5
        const end=z+d*.2
        const edge=i===count-1?weathering()*.8:0
        face([point(0,z),point(1,z),point(1,end),point(edge,end)],tile,
          (s<0?.56:1)*(.85+.19*weathering()))
      }
      face([point(0,start),point(1,start),at(move(p,a,0,start),y)],stone)
    }
    block(move(p,a,0,-d*.31),a,.27,d*.4,peak+.06,.18,bronze)
  }

  // Uneven courtyards, some with just a few surviving pillars.
  function house(p:Plan,a:number,w:number,d:number,base:number) {
    const y=base+.88+rand()*1.84
    block(p,a,w,d,base,1.29,ash)
    block(p,a,w-.34,d-.34,base+.06,.22,abyss)
    const width=.45+rand()*.36
    for(const s of [-1,1]) {
      const top=y-.81*rand()
      block(move(p,a,s*(w-width)/2,0),a,width,d,top,top-base+.12,masonryColor())
      const span=s===1?w*(.25+.39*rand()):w
      block(move(p,a,(w-span)/2,s*(d-width)/2),a,span,width,y,y-base+.24,masonryColor())
    }
    if(rand()<.44) roof(p,a,w,d,y)
    else {
      block(move(p,a,0,-d*.11),a,w-.82,.35,base+.71,.74,stone)
      for(let i=0;i<3;i++) {
        const h=.38+weathering()*(y-base)
        drum(move(p,a,w*(i-1)*.3,d*.41),.28,base+h,h+.1,chalk,7)
      }
    }
    // Rubble fans out through the broken wall.
    for(let i=0;i<10;i++) {
      const q=move(p,a,w*(weathering()-.6),d*(.23+.39*weathering()))
      const h=.26+.89*weathering()**2
      block(q,a+weathering()*2,.43+.43*weathering(),.29+weathering(),base+h,h+.84,i%2?stone:ash)
    }
  }
  for(const [i,[start,end]] of districts.entries()) {
    if(i!==3) {
      const n=Math.max(1,Math.round((end-start)*3.13))
      for(let j=0;j<n;j++) {
        const a=start+(j+.5)*(end-start)/n
        const p=polar(a,21.85)
        if(i===1 && !j) tower(p,2.96,-5.26,true)
        else house(p,a,(end-start)*18.3/n-.52,5+1.66*rand(),-7.56)
      }
    }
    if(i===2) continue
    const n=Math.ceil((end-start)*5.7)
    for(let j=0;j<n;j++) {
      const a=start+.04+(j+.5)*(end-start-.11)/n
      const p=polar(a,37.35+rand()-.5)
      if(i===4 && j===2) tower(p,2.04,-5.62)
      else if(rand()<.81) house(p,a+.11*rand(),(end-start-.11)*33/n-.38,4.5+3.88*rand(),-8.2)
    }
  }

  // A fan of banked theatre seats faces the inner channel in the west.
  const stage=polar(3.64,18.6)
  drum(stage,3.02,-7.26,1.17,ash,16)
  for(let i=0;i<6;i++) {
    const y=-7.22+.42*i
    for(let k=0;k<5;k++) {
      const a=2.14+k*.6
      if(i>2 && k===3) continue
      arc(stage,a,a+.56,3.1+i*.82,.79,y,y+8.1,i%2?stone:chalk,5)
    }
  }
  for(let i=0;i<17;i++) {
    if(i===9||i===10) continue
    drum(move(stage,2.21+i*.175,0,7.91),.33,-4.66+rand()*.88,3.73,stone,7)
  }

  // Broad ceremonial approach, narrow side bridges and a broken viaduct.
  for(const [i,a] of streets.slice(0,-1).entries()) {
    const w=i===0?5.1:3.37
    for(let k=0;k<(i===0?22:18);k++) {
      const r=10.13+k*1.93
      if((i===2 && k>10)||(i===3 && k>=8 && k<=11)||(i===0 && k===14)) continue
      const y=-6.77-.053*k-.12*rand()
      block(polar(a,r),a,w,1.88,y,.93,k%3?ash:stone)
      for(const s of [-1,1]) {
        const p=move(origin,a,s*(w-.42)/2,r)
        if(k%3===1) block(p,a,.92,1.03,y+.64,y+11.43,stone)
        else if(rand()>.25) block(p,a,.45,1.89,y+.23,.39,chalk)
      }
    }
    for(const s of [-1,1]) {
      const q=move(origin,a,s*(w*.5+1.48),26.5)
      if(i!==3 || s>0) tower(q,1.61,-4.6-1.7*rand())
    }
  }

  // The seaward wall is intact on the leeward side. In the east the
  // masonry breaks up into isolated piles and a few tilted foundations.
  for(let i=0;i<73;i++) {
    const a=i*tau/73, b=(i+1)*tau/73
    if(streets.some(s=>Math.abs(s-(a+b)*.5)<.078)) continue
    const broken=a>.65 && a<2.6
    if(rand()<(broken?.62:.12)) continue
    const y=-6.1-rand()*1.3-(broken?.87:0)
    arc(origin,a,b,43,1.61,y,y+10.65,stone,2)
    arc(origin,a,b,43.23,.89,y+.21,.34,ash,2)
    if(i%4===1) tower(polar(a,43.76),1.38,y+.88)
  }
  for(const s of [-1,1]) {
    tower([s*4.32,43.5],2.33,s>0?-4.22:-5.63,s>0)
    for(let i=0;i<6;i++) {
      const p:Plan=[s*(7.6+i*2.6),46.7-i*.52]
      if(i===3 && s>0) continue
      block(p,s*.22,1.6,5+rand()*4,-7.78+rand()*.54,3.68,stone)
    }
  }
  for(let i=0;i<440;i++) {
    const a=tau*rand(), r=(i%3?44:28)+8*(rand()-.5)
    const p=polar(a,r)
    const h=.25+rand()**3*1.62
    block(p,a+rand()*2,.39+.88*rand(),.28+rand()**2*1.61,place.height(...p)+h,h+.4,masonryColor())
  }
  return mesh()
}
