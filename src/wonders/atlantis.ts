import * as THREE from 'three'
import { noise, randomFrom } from '../noise.ts'
import type { Place } from '../places.ts'
import { faultX } from './banks.ts'
import { at, copper, granite, lime, marble, masonry, moss, ochre, pale,
  polar, shift, slate, type Plan } from './masonry.ts'
import { seaKing } from './sea-king.ts'

const { sin,cos,PI,abs }=Math
const tau=2*PI

export function* atlantis(place:Place) {
  const rand=randomFrom(place.seed)
  const growth=randomFrom(place.seed+216)
  const {face,slab,drum,wedge,column,fallen,rock,finish}=masonry(place.seed+79)
  const stone=()=>rand()<.21?granite:rand()<.6?lime:marble

  // Thin, scalloped plates growing out of the cracks in the masonry.
  // Their centres sit below the broken edge, leaving only the fans exposed.
  function colony(p:Plan,y:number,r:number) {
    const color=growth()<.44?0xb77668:0x518677
    for(let i=0;i<7;i++) {
      const angle=growth()*tau, size=(.18+growth()*.39)*r
      const q=polar(p,angle,growth()*r*.65), top=y+size*.42
      rock(q,y-.19,size*.64,.41,slate)
      const rim=(k:number)=>{
        const a=angle+k*.66, radius=size*(.96+.15*sin(k*9))
        return at(polar(q,a,radius),top+size*(.34+.29*cos(a)))
      }
      for(let k=0;k<9;k++) {
        const a=rim(k),b=rim(k+1)
        face([at(q,top-.12),a,b],color)
        face([a,b,[b[0],b[1]-.08,b[2]],[a[0],a[1]-.08,a[2]]],ochre)
      }
    }
  }

  function debris(p:Plan,a:number,w:number,d:number,y:number,n:number,size=1) {
    for(let i=0;i<n;i++) {
      const u=rand()-.5,v=rand()-.5
      const q=shift(p,a,u*w,v*d)
      const h=size*(.14+rand()**2*.94)
      const base=Math.max(place.height(...q),y)
      if(i%3) rock(q,base,h*.99,h,rand()<.18?moss:stone())
      else slab(q,a+rand()*1.71,h*1.67,h*.97,base+h*.85,h+.53,stone(),rand()-.5,.23)
    }
  }

  // The statue has toppled across a cracked mosaic, well off the old plinth.
  // A surviving crescent of the portico frames the brow. The east wing
  // disappeared with the other side of the rift.
  const forum:Plan=[-6,-1]
  const king=yield* seaKing([...forum,-7.57],.43)
  yield
  for(let i=0;i<32;i++) {
    const a=tau*i/32,b=a+.192
    if(i>5 && i<12) continue
    const y=-7.61-.44*rand()
    wedge(forum,a,b,1.9,9.53,y,2.25,i%3?granite:lime)
    wedge(forum,a,b,8.31,.42,y+.055,.13,ochre)
    if(i%3!==2) wedge(forum,a,b,10.02,.71,y+.061,.24,marble)
    face([at(polar(forum,a,7.84),y+.07),at(polar(forum,a+.096,4.18),y+.07),
      at(polar(forum,b,7.84),y+.07)],i%2?slate:copper)
  }
  for(let i=0;i<14;i++) {
    if(i%5===0) yield
    const a=2.44+i*.208
    if(i===2||i===9||i===10) continue
    const p=polar(forum,a,12.21)
    const y=-7.56-.22*sin(a*5)
    wedge(forum,a-.11,a+.11,10.69,2.72,y,2.61,granite)
    const intact=i>3 && i<8
    column(p,.58,y,intact?3.49:1+rand()*1.97,intact)
    if(intact) {
      wedge(forum,a-.11,a+.099,11.33,1.79,y+4.42,.57,marble,-.08)
      wedge(forum,a-.105,a+.094,11.82,.84,y+4.59,.19,ochre,-.08)
    }
  }
  fallen([-17.2,-5.1],.25,-7.31,.83,5)
  yield
  fallen([1,-9.7],.52,-7.98,.84,4)
  fallen([-2.9,8.6],1.65,-7.63,.62,5)
  debris([-11.8,3.6],.46,4.1,9,-7.79,60,1.22)
  debris([.7,-2.5],.29,5,12,-7.93,61,1.3)
  debris([-12.7,-9.9],.73,8.5,3.2,-7.85,37,.86)
  colony([-11.47,1.18],-6.24,1.91)
  colony([-.06,-3.12],-6.75,1.26)
  for(let j=0;j<7;j++) {
    const p=shift(forum,.23,0,10.2+j*.76)
    const y=-7.34-.19*j
    slab(shift(p,.23,-2.69,0),.23,5.6,.97,y,1.91,lime,-.036)
    if(j!==4) slab(shift(p,.23,2.34,.41),.23+.03*j,4.36,.94,y-.27,1.96,stone(),-.08)
  }

  // North-west theatre. A fault has slipped a bank of seats downhill,
  // and sand and collapsed blocks have swallowed the eastern rows.
  const stage:Plan=[-24,-15]
  for(let i=0;i<13;i++) {
    if(i%4===0) yield
    const a=2.52+i*.254
    if(i===3) continue
    const q:Plan=i<3?[-22.33,-13.87]:stage
    const drop=i<3?1.19:i===4?.63:0
    for(let j=0;j<10;j++) {
      if((i>=11 && j<6)||(i===8 && j>7)||rand()<.11) continue
      const y=-8.11+j*.412-drop-.16*rand()
      wedge(q,a,a+.242,4.11+j*1.04,1.01,y,5.87,j%3?lime:marble,.12*(rand()-.5))
      if((i===7 && j===8)||(i===1 && j===7)||(i===10 && j===4)) {
        colony(polar(q,a+.16,4.66+j*1.04),y,1.54)
      }
    }
    if(i>3 && i<11) {
      wedge(q,a,a+.247,14.54,1.45,-4.28,6.32,granite)
      for(let j=0;j<2;j++) {
        const height=1.02+rand()*.49
        const end=polar(q,a+j*.122,15.3)
        if(i===5 || i===8 && !j) rock(end,-4.32,.89,.54,granite)
        else column(end,.43,-4.31,height)
      }
    }
  }
  slab(stage,.68,8.72,3.98,-7.38,2.44,granite)
  fallen([-30.9,-13],1.61,-7.14,.52,4)
  debris([-33,-9.8],.27,8,7,-7.75,42,1.42)
  debris([-15.6,-22.7],.19,9,8,-7.86,48,1.72)

  // A sunken observatory on the higher, displaced eastern shelf. The
  // meridian rings and surviving copper roof ribs curl around a dark cavity.
  const vault:Plan=[15,-24]
  yield
  for(let k=0;k<4;k++) {
    const y=-7.96+.36*k
    slab(vault,-.37,19-k*1.42,17.4-k*1.21,y,k?1:3.46,k%2?lime:granite,.042,-.035)
  }
  drum(vault,6.35,-6.24,1.4,granite,18)
  drum(vault,5.78,-6.04,.39,slate,18)
  const point=(a:number,v:number,r=5.27)=>at(polar(vault,a,r*cos(v)),-4.96+2.14*sin(v)-.26*sin(a))
  for(let j=0;j<24;j++) {
    const a=tau*j/24,b=a+.256
    const n=j<3||j>18?0:j<7?1+Math.floor(rand()*3):j>15?2:4
    if(j%2===0) column(polar(vault,a,5.53),.46,-6.35,n?1.22:.71)
    if(!n) continue
    wedge(vault,a,b,4.79,1.26,-4.88-.26*sin(a),.46,marble)
    for(let k=0;k<n;k++) {
      const u=k*.318,v=u+.308
      face([point(a,u),point(b,u),point(b,v),point(a,v)],k%3?copper:moss,.64+.46*rand())
      if(j%2) face([point(a,u,5.43),point(a+.049,u,5.43),
        point(a+.049,v,5.43),point(a,v,5.43)].map(([x,y,z])=>[x,y+.089,z]),pale)
    }
  }
  fallen([8,-18],1.02,-6.81,.78,5)
  debris([16,-18.6],-.37,10.5,5.92,-6.81,46,1.09)

  // A few chambers still have lintels or fragments of a verdigris roof.
  // Other villas survive as footings, steps and piles of squared blocks.
  function villa(p:Plan,a:number,w:number,d:number,y:number,h:number,covered=false) {
    const roll=.23*(rand()-.5)
    slab(p,a,w+.88,d+.9,y,3.68,granite,roll)
    slab(p,a,w-.75,d-.75,y+.15,.51,slate,roll)
    const q=(u:number,v:number)=>shift(p,a,u,v)
    for(let k=0;k<4;k++) {
      const wall=k%2?d:w
      const angle=a+PI*k/2
      const count=Math.ceil(wall/1.9), s=wall/count
      for(let j=0;j<count;j++) {
        const u=(j+.5)*s-wall*.5
        if((k===0 && abs(u)<1.1)||rand()<(covered?.07:.23)) continue
        const pos=shift(p,angle,u,(k%2?w:d)*.5)
        const rise=h*(covered?.9+.1*rand():.24+.76*rand())+roll*u
        const top=y+rise
        slab(pos,angle,s+.02,.8,top,Math.max(.44,rise+1.17),stone())
        if(rise>2 || rand()<.27) slab(pos,angle,s*.95,1.06,top+.24,.33,marble,rand()*.15)
      }
    }
    if(covered) {
      const peak=y+h+1.07, width=w*.54
      for(const side of [-1,1]) {
        const count=side<0?3:5
        for(let i=0;i<count;i++) {
          const z=-.53*d+.21*d*i, end=z+d*.206
          if(i===2 && side<0) continue
          const u=width*side
          face([at(q(0,z),peak),at(q(u,z),peak-1),at(q(u,end),peak-1),at(q(0,end),peak)],
            i%2?moss:copper,side>0?1:.65)
        }
      }
      slab(q(0,-.16*d),a,.51,d*.77,peak+.11,.26,ochre)
    } else {
      if(w>7) slab(q(.09*w,-.12*d),a,.59,d*.71,y+.76,1.14,lime)
      else fallen(q(-w*.24,-.35*d),a+.35,y+.36,.52,Math.floor(d/1.4))
      debris(q(0,d*.46),a,w,3.3,y-.19,13,1.04)
    }
  }
  // The high north quarter, a buckled strip of the western port and a
  // group of villas that rotated together on the far side of the fault.
  yield
  villa([-18,-36],-.42,8,6,-8.33,2.94,true)
  villa([-7.6,-33.1],-.21,6.45,8.4,-8.01,2.28)
  villa([6.9,-39],.25,8,5.68,-8.18,1.74)
  villa([29.7,-25.2],-.62,6.73,10.2,-8.22,2.72)
  villa([32,-13.4],-.41,8.83,6.3,-7.84,2.24,true)
  villa([38,-4.5],-.52,7.3,6.75,-8.2,1.78)
  villa([24.45,1.8],-.38,11.7,8.49,-7.63,2.93)
  yield
  villa([36,7.07],.07,5.64,8.52,-7.58,2.24)
  villa([26,15],.31,9.27,6.5,-7.75,3.06,true)
  villa([23.8,23.87],.29,7.48,6.6,-8.36,2.38)
  // The tiled baths are open to the sea. A stair curls around the apsidal
  // pool and a row of half-height columns ends in the collapsed north wall.
  const pool:Plan=[-31,1]
  yield
  slab(pool,.32,16.7,9.84,-7.75,3.1,granite,-.05)
  drum(pool,4.66,-7.28,.87,marble,20)
  drum(pool,4.23,-7.21,.28,copper,20)
  for(let j=0;j<20;j++) {
    const a=j*tau/20
    if(j>=7 && j<=10) continue
    wedge(pool,a,a+.305,4.32,1.05,-6.75,.96,stone())
    if(j>11) wedge(pool,a,a+.313,5.36,1.02,-6.35,1.82,lime)
    if(j%2===0 && j<7) column(polar(pool,a,4.86),.52,-6.81,1.15+growth()*1.88)
    face([at(polar(pool,a,1.04),-7.15),at(polar(pool,a+.16,3.86),-7.15),
      at(polar(pool,a+.31,1.04),-7.15)],j%2?ochre:lime)
  }
  fallen([-39,5],2.86,-7.21,.81,5)
  colony([-36,2.8],-6.33,1.64)
  debris([-28,-3.1],-.84,6,3.77,-7.37,28,1.14)
  villa([-29.81,11.61],.32,9.57,8.36,-7.65,2.59,true)
  yield
  villa([-18.54,15.6],.41,6.41,9.28,-7.92,1.83)
  fallen([-26,21.7],1.07,-7.54,.93,6)
  debris([-23,24.19],.64,8.5,5.3,-8.14,34,1.73)
  villa([-14.2,26.82],.38,8.17,6.15,-8.03,2.83)
  villa([4.87,26.3],-.18,7.5,8.7,-8.11,1.76)

  // Only parts of the old aqueduct still cross the fissure. Each arch is a
  // row of voussoirs and the exposed end hangs above a collapsed pier.
  function arcade(p:Plan,a:number,bays:number,y:number) {
    const spacing=6.27
    for(let i=0;i<=bays;i++) {
      const q=shift(p,a,i*spacing,0)
      const collapsed=i===bays-1
      slab(q,a,2.86,3.38,y-2.21,5.4,granite)
      slab(q,a,1.62,2.51,y-(collapsed?1.98:.21),3,stone())
      if(collapsed) continue
      slab(q,a,2.47,2.84,y,.48,marble)
      for(const side of [-1,1]) {
        if((i===0 && side<0)||(i===bays && side>0)) continue
        const broken=i+side===bays-1
        const point=(t:number,r:number,v:number)=>
          at(shift(q,a,side*(spacing*.5-r*cos(t)),v),y+sin(t)*r)
        for(let j=0;j<(broken?2:6);j++) {
          const u=j*PI/12,v=u+.254
          const section=(z:number)=>[point(u,2.33,z),point(u,3.11,z),point(v,3.11,z),point(v,2.33,z)]
          const front=section(.97),back=section(-.97)
          face(front,lime)
          face(back,lime)
          face([front[1],front[2],back[2],back[1]],marble)
          face([front[0],front[1],back[1],back[0]],granite)
        }
      }
      if(i<bays-2) {
        const mid=shift(q,a,spacing*.5,0)
        slab(mid,a,spacing,2.64,y+3.18,.43,granite)
        slab(mid,a,spacing-.14,1.22,y+3.22,.14,slate)
        for(let j=-1;j<=1;j++) for(const s of [-1,1]) {
          if(growth()>.24) slab(shift(mid,a,j*2.09,s*1.05),a,2.03,.49,y+3.36,.35,lime)
        }
      } else if(i===bays-2) colony(q,y+.02,1.72)
    }
  }
  arcade([-17,-29.97],-.21,4,-6.36)
  yield
  arcade([-18.6,8.67],-.28,4,-6.14)
  arcade([14,-9.62],-.21,3,-6.11)
  fallen([9.49,10.12],-.17,-8.17,1.06,5)
  debris([.94,15],.52,5.66,8.15,-8.18,40,1.32)
  debris([22,-9.2],-.2,7.7,4.35,-8.75,38,1.43)

  // Defences end in long gaps. The harbour approaches have subsided
  // independently, leaving the two ends of the southern mole misaligned.
  for(const [start,end,r] of [[.68,1.71,41.4],[2.42,3.04,44],[3.96,5.27,43],[5.52,6.19,39]]) {
    yield
    for(let a=start;a<end;a+=.087) {
      if(rand()<.31) continue
      const radius=r+1.76*sin(a*6)
      const y=-7.87+.96*sin(a*13)+rand()*.69
      wedge([0,0],a,a+.084,radius,2.23,y,4.17,granite,.38)
      if(rand()<.52) wedge([0,0],a,a+.082,radius+.2,.92,y+.63,.76,lime,.12)
      else debris(polar([0,0],a,radius),a,3.83,3.1,y-.1,6,.87)
    }
  }
  for(const [x,z,r,y] of [[-31,28,3.02,-5.91],[-7.2,38.4,3.6,-4.16],
    [5.13,34.2,2.79,-6.12],[36,19,3.2,-5.02],[-41,-12,2.4,-6.4],[-8,-43,2.8,-6.21]]) {
    const q:Plan=[x,z]
    yield
    drum(q,r*1.14,y-1.31,5.37,granite,9)
    drum(q,r,y-.48,1.52,lime,12)
    drum(q,r*.83,y-.41,.26,slate)
    for(let i=0;i<12;i++) {
      const a=i*tau/12
      if(rand()<.29) continue
      wedge(q,a,a+.5,r*.72,r*.38,y+.57*rand(),1.16,stone(),.13)
    }
    if(x<0) colony(polar(q,2.1,.81*r),y-.21,1.57)
  }
  for(let i=0;i<14;i++) {
    const z=16+i*2.06
    const x=i<8?-3.54:.18+.23*(i-8)
    if(i===8||i===12) continue
    slab([x,z],i<8?-.02:.19,5.41,2.02,-7.32-.053*i,3.53,stone(),-.09,-.06)
    if(i%3===0) slab([x-2.31,z],.12,.63,2.38,-6.58,.95,marble)
  }
  debris([-5.1,37.28],-.29,12,8,-8.6,48,1.38)
  fallen([4.7,37],1.21,-8.18,.95,4)

  // Scour along the fault and talus collect in streaks, not a uniform
  // circle of rubble. Silt and patches of growth cover the oldest breaks.
  for(let j=0;j<195;j++) {
    if(j%64===0) yield
    const z=rand()*76-39
    const x=faultX(z)+(rand()<.5?1:-1)*(2.8+rand()*3.11)
    const h=.32+rand()**2*2.36
    rock([x,z],place.height(x,z),h*1.19,h,rand()<.37?moss:granite)
  }
  for(const [x,z,r] of [[-45,-1,7],[-34,21,6],[-19,34,8],[15,34,8],[40,12,7],
    [44,-7,7],[33,-23,6],[-5,-45,6],[-28,-30,7],[-19,-3,4],[25,8,5],[7,-14,4]]) {
    yield
    for(let i=0;i<69;i++) {
      const p=polar([x,z],tau*rand(),rand()*r)
      const h=.28+rand()**2*2.67
      const tint=noise(p[0]*.34,p[1]*.34)>.22?moss:rand()<.5?lime:granite
      rock(p,place.height(...p),h*(.66+.84*rand()),h,tint)
    }
  }
  yield
  const city=new THREE.Group()
  city.add(finish(),king)
  return city
}
