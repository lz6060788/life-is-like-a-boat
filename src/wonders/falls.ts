import * as THREE from 'three'
import { motes } from './model.ts'

// The lip sits in the cleft of the tallest limestone pinnacle. Sweep a
// split sheet along a ballistic arc, then break it up into streaks and spray.
export function waterfall() {
  const root=new THREE.Group()
  const {sin,cos}=Math
  const geo=new THREE.PlaneGeometry(1,1,32,32)
  const pos=geo.attributes.position, uv=geo.attributes.uv
  const tint=new THREE.BufferAttribute(new Float32Array(pos.count*3),3)
  geo.setAttribute('color',tint)
  const surface=new THREE.Mesh(geo,new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide}))
  const foam=motes(196,0xecffff)
  root.add(surface,foam.mesh)
  root.position.set(-9.05,0,2.18)
  root.rotation.y=.84
  // Short ledges carry the stream down the dry slope before its free fall.
  const stone=new THREE.MeshLambertMaterial({color:0x988b7a,flatShading:true})
  for(const side of [-1,1]) for(let j=0;j<3;j++) {
    const ledge=new THREE.Mesh(new THREE.DodecahedronGeometry(),stone)
    const h=4.56-.32*j+.21*side
    ledge.position.set(side*(.79+.12*j),h,1.9+j*1.48+.14*side)
    ledge.scale.set(1.48,h*1.11,1.93)
    ledge.rotation.y=j*.73
    ledge.castShadow=ledge.receiveShadow=true
    root.add(ledge)
  }
  const run=(v:number)=>v*(15.3-5.8*v)
  function update(t:number,night:number) {
    const brightness=1-.67*night
    foam.mesh.material.color.setHex(0xeeffff).multiplyScalar(brightness)
    for(let i=0;i<pos.count;i++) {
      const u=uv.getX(i), v=1-uv.getY(i)
      const band=sin(u*48+t*.54)+.48*cos(u*29+t)
      const streak=sin(v*18-t*12+u*51)
      const x=(u-.5)*(1.64+1.65*v*v)+.066*sin(v*12-t*7)
      const z=run(v)+v*(.26*band+.32*sin(u*9))+.048*streak
      pos.setXYZ(i,x,10.21-10.45*v*v+.048*band,z)
      const light=brightness*(.59+.16*band+.12*streak+.22*v)
      tint.setXYZ(i,light*.61,light,light*1.19)
    }
    pos.needsUpdate=tint.needsUpdate=true
    foam.animate(t,(o,i,time)=>{
      const a=i*2.4, u=(i*.618+time*(1.07+.21*cos(a)))%1
      if(i<66) {
        o.position.set((.94+u)*sin(a),10.24-10.36*u*u,run(u)+u*.64*sin(i)+.12)
        o.rotation.x=Math.atan2(20.72*u,15.3-11.6*u)
        o.scale.set(.041,.044,(.22+.6*u)*sin(Math.PI*u))
      } else {
        const r=(.58+u*1.94)*(.73+.27*sin(i))
        o.position.set(1.53*cos(a)*r,.07+u*(1-u)*(1.5+2.4*cos(i)**2),9.49+r*sin(a)+.62*u)
        o.rotation.x=0
        const s=(.23+.15*cos(3*i))*(1-u)
        o.scale.set(s*1.62,s,s*1.3)
      }
    })
  }
  root.userData.update=update
  update(0,0)
  return root
}
