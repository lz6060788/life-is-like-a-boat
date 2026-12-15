import * as THREE from 'three'
import { smooth } from '../noise.ts'
import type { Point } from '../archipelago.ts'

const {sin,cos,PI}=Math

// A two-masted silhouette with a high quarterdeck. One spectral material
// for each value so it can dissolve gradually into its own low fog.
export function phantom(root:THREE.Group) {
  const ship=new THREE.Group()
  root.add(ship)
  const wash=(color:number)=>new THREE.MeshBasicMaterial({color,transparent:true,side:THREE.DoubleSide})
  const timber=wash(0x3d878e), silk=wash(0xafffef), lamp=wash(0xffecac)
  function rod(x:number,y:number,X:number,Y:number,z=0,width=.055) {
    const beam=new THREE.CylinderGeometry(width,width,Math.hypot(X-x,Y-y),6)
    beam.rotateZ(-Math.atan2(X-x,Y-y)).translate((x+X)/2,(y+Y)/2,z)
    ship.add(new THREE.Mesh(beam,timber))
  }
  const hull=new THREE.SphereGeometry(1,26,12)
  const pos=hull.attributes.position
  for(let i=0;i<pos.count;i++) {
    const u=pos.getX(i), v=pos.getY(i), w=pos.getZ(i)
    const sheer=1.17*u*u+.47*smooth(-.49,-.67,u)
    pos.setXYZ(i,8*u+.73*v,v<0?1.23+v*2.04+sheer:1.23+v*.14+sheer,w*2.11)
  }
  ship.add(new THREE.Mesh(hull,timber))
  // Pick out the rails and deckhouses against the hollow, dark hull.
  for(const side of [-1,1]) {
    const points=[]
    for(let i=0;i<=16;i++) {
      const u=i/8-1
      points.push(new THREE.Vector3(8*u,1.42+1.17*u*u+.47*smooth(-.49,-.67,u),
        side*2.11*Math.sqrt(1-u*u)))
    }
    ship.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points),24,.068,5),silk))
  }
  const deck=new THREE.Mesh(new THREE.BoxGeometry(2.55,1.14,2.62),timber)
  deck.position.set(-4.67,2.31,0)
  ship.add(deck)
  const roof=new THREE.Mesh(new THREE.BoxGeometry(2.79,.17,2.88),silk)
  roof.position.set(-4.67,2.95,0)
  ship.add(roof)
  rod(5,1.63,10.4,3.44,0,.09)
  for(const side of [-1,1]) {
    for(let j=0;j<5;j++) {
      const glow=new THREE.Mesh(new THREE.SphereGeometry(.154,6,4),lamp)
      glow.position.set(-5.68+j*.52,2.39,side*1.34)
      ship.add(glow)
    }
    rod(-7.3,2.49,-2.26,10.38,side*.46,.033)
    rod(-2.26,10.38,3.26,8.86,side*.46,.033)
    rod(3.26,8.86,10.4,3.44,side*.46,.033)
  }
  const cloths:Array<{p:THREE.BufferAttribute|THREE.InterleavedBufferAttribute,base:Float32Array}>=[]
  function sail(x:number,y:number,w:number,h:number,jib=false) {
    const g=new THREE.PlaneGeometry(1,1,18,9), p=g.attributes.position
    for(let i=0;i<p.count;i++) {
      const u=g.attributes.uv.getX(i),v=1-g.attributes.uv.getY(i)
      const torn=v**9*(.12+.69*Math.max(0,sin(51*u))**4)
      const dx=jib ? u*v*w : w*((u-.5)*(.93+.12*v)+.13*sin(PI*v))
      p.setXYZ(i,x+dx,y-h*v+torn,(jib?.7:1.28)*sin(PI*v)-dx*.32+.13)
    }
    const cloth=new THREE.Mesh(g,silk)
    ship.add(cloth)
    cloths.push({p,base:new Float32Array(p.array)})
  }
  for(const [x,h,w] of [[-2.26,10.7,5.62],[3.26,9,4.37]]) {
    rod(x,1.31,x,h,0,.11)
    for(let j=0;j<2;j++) {
      const y=h-.87-j*(h-2.7)/2, width=w*(j?.96:.77)
      rod(x-width*.55,y,x+width*.55,y,0,.086)
      sail(x,y,width,(h-3.21)*.46)
    }
  }
  sail(4.42,7.37,5.13,4.22,true)
  return (t:number,fade:number,hull:Point)=>{
    const x=(t-18.5)*2.56, z=-6-.21*x
    const clear=smooth(6,15,Math.hypot(hull.x-x,hull.z-z))
    const light=fade*clear*(.77+.12*sin(t*1.46))
    ship.position.set(x,.071*sin(2*t),z)
    ship.rotation.set(.046*sin(t*2.27),.21,.027*cos(1.7*t))
    ship.visible=light>.004
    silk.opacity=.73*light
    timber.opacity=.57*light
    lamp.opacity=light
    for(const {p,base} of cloths) {
      for(let i=0;i<p.count;i++) p.setZ(i,base[i*3+2]+.16*sin(t*3+base[i*3+1]*2+.2*i))
      p.needsUpdate=true
    }
  }
}
