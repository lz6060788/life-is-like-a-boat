import * as THREE from 'three'
import { Joinery } from '../boat.ts'
import { lerp, smooth } from '../noise.ts'
import type { Point } from '../archipelago.ts'
import { durations, type Stage } from './line.ts'

const { cos, sin, PI } = Math
const up = new THREE.Vector3(0,1,0)

// A painted cork with a dark keel, ivory shoulder, red cap and brass eye.
function bobber() {
  const profile = [[0,-.27],[.052,-.25],[.075,-.105],[.182,-.048],[.202,.063],
    [.19,.107],[.145,.189],[.077,.224],[.043,.224],[.043,.312],[.06,.314],[.06,.364],[0,.37]]
  const tints = [0x16363a,0x16363a,0x16363a,0xfff5ca,0xfff5ca,0xff3513,
    0xff3513,0xff3513,0x432018,0xffb240,0xffb240,0xfff8a0]
  const cork = new Joinery()
  function point(i:number, j:number): [number,number,number] {
    const [r,y] = profile[i], a = j*PI/6
    return [r*sin(a),y,r*cos(a)]
  }
  for (let i=0;i<tints.length;i++) for (let j=0;j<12;j++) {
    cork.quad(point(i,j),point(i,j+1),point(i+1,j+1),point(i+1,j),tints[i])
  }
  return cork.mesh(new THREE.MeshLambertMaterial({vertexColors:true,emissive:0x361606}))
}

// Sweep a single tapered strand along a parabola. Unlike a one-pixel GL
// line it can taper at the tip and stay readable on a high-DPI screen.
function strand(rod:boolean) {
  const count = 16, sides = 5
  const geometry = new THREE.BufferGeometry()
  const points = new THREE.BufferAttribute(new Float32Array((count+1)*sides*3),3)
  points.setUsage(THREE.DynamicDrawUsage)
  const indices:number[] = [], colors:number[] = []
  for (let i=0;i<=count;i++) {
    const brass = i===3 || i===9 || i===15
    const color = new THREE.Color(!rod ? 0xfff4cf : brass ? 0xffd06e : i<3 ? 0x452b21 : 0x99501b)
    for (let j=0;j<sides;j++) {
      const k = i*sides+j, l = i*sides+(j+1)%sides
      if (i<count) indices.push(k,l,k+sides,l,l+sides,k+sides)
      const shade = rod ? .72+.27*cos(j*2*PI/sides) : 1
      colors.push(color.r*shade,color.g*shade,color.b*shade)
    }
  }
  geometry.setIndex(indices)
  geometry.setAttribute('position',points)
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3))
  const mesh = new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide}))
  mesh.frustumCulled = false
  const axis = new THREE.Vector3(), across = new THREE.Vector3(), normal = new THREE.Vector3()
  const p = new THREE.Vector3()
  function bend(from:THREE.Vector3,to:THREE.Vector3,bow:number,zoom:number) {
    axis.subVectors(to,from)
    across.crossVectors(axis,up)
    if (across.lengthSq()<1e-8) across.set(1,0,0)
    across.normalize()
    for (let i=0;i<=count;i++) {
      const t=i/count
      p.lerpVectors(from,to,t)
      p.y+=4*bow*t*(1-t)
      axis.y=to.y-from.y+4*bow*(1-2*t)
      normal.crossVectors(across,axis).normalize()
      const r=rod ? .058-.037*t+.021*zoom : .007+.035*zoom
      for (let j=0;j<sides;j++) {
        const u=r*cos(j*2*PI/sides),v=r*sin(j*2*PI/sides)
        points.setXYZ(i*sides+j,p.x+u*normal.x+v*across.x,p.y+u*normal.y,p.z+u*normal.z+v*across.z)
      }
    }
    points.needsUpdate=true
  }
  return {mesh,bend}
}

// Like the bow wake, write only the foam mask. The water pass supplies the
// correct light for shore, open water, sunset and bioluminescence at night.
function splashes(root:THREE.Group) {
  const wave=new THREE.Vector3()
  const patch=new THREE.Mesh(new THREE.PlaneGeometry(4,4).rotateX(-PI/2),new THREE.ShaderMaterial({
    uniforms:{wave:{value:wave}},transparent:true,depthWrite:false,blending:THREE.CustomBlending,
    blendSrc:THREE.ZeroFactor,blendDst:THREE.OneFactor,
    blendSrcAlpha:THREE.ZeroFactor,blendDstAlpha:THREE.OneMinusSrcAlphaFactor,
    vertexShader:`
      varying vec2 p;
      void main(){
        p=position.xz;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 p;
      uniform vec3 wave;
      void main(){
        float t=wave.x;
        float grains=sin(22.*p.x+t*3.)*cos(18.*p.y-t)+.6*sin(27.*p.y+31.*p.x-t);
        float r=length(p)+.017*grains;
        float d=r-.16-1.46*t;
        float width=.024+fwidth(r)*.42;
        float edges=exp(-abs(d)/width)+.64*exp(-abs(d+.32)/width);
        float fizz=(1.-smoothstep(.24,.61,r))*(1.-smoothstep(.03,.32,t))*wave.z;
        gl_FragColor=vec4(1.,1.,1.,clamp((edges+fizz)*wave.y*(.83+.23*grains),0.,1.));
      }`,
  }))
  const mist=new THREE.InstancedMesh(new THREE.OctahedronGeometry(1),new THREE.MeshBasicMaterial({color:0xd9fbff}),16)
  mist.frustumCulled=false
  mist.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  root.add(patch,mist)
  const drop=new THREE.Object3D(),velocity=new THREE.Vector3()
  return (target:Point,t:number,power:number,zoom:number)=>{
    patch.position.set(target.x,.13,target.z)
    wave.set(t,power*smooth(1.18,.13,t),power>.5?1:0)
    patch.visible=wave.y>0
    mist.count=0
    if (power>.5 && t<.7) for(let i=0;i<16;i++) {
      const age=t-.018*(i%5), a=i*2.4
      const v=power*(1.82+.26*(i%6)), y=age*(v-4.905*age)
      if (age<=0 || y<=0) continue
      const speed=.69+.21*(i%7), r=.13+speed*age
      const size=(.026+.034*zoom)*(1-.59*age)
      drop.position.set(target.x+cos(a)*r,y+.087,target.z+sin(a)*r)
      drop.quaternion.setFromUnitVectors(up,velocity.set(speed*cos(a),v-9.81*age,speed*sin(a)).normalize())
      drop.scale.set(size,size*1.66,size)
      drop.updateMatrix()
      mist.setMatrixAt(mist.count++,drop.matrix)
    }
    mist.visible=mist.count>0
    if (mist.visible) mist.instanceMatrix.needsUpdate=true
  }
}

export function createRig() {
  const root=new THREE.Group()
  root.visible=false
  const cork=bobber(), pole=strand(true), line=strand(false)
  root.add(cork,pole.mesh,line.mesh)
  const splash=splashes(root)
  const anchor=new THREE.Vector3(), tip=new THREE.Vector3(), eye=new THREE.Vector3()
  const right=new THREE.Vector3(), heading=new THREE.Vector3(), pickup=new THREE.Vector3()
  let previous:Stage='idle'
  function update(boat:THREE.Group,target:Point,stage:Stage,age:number,time:number,zoom:number) {
    root.visible=stage!=='idle'
    if (!root.visible) { previous='idle'; return }
    const cast=stage==='cast', bite=stage==='bite', landed=stage==='reel', returning=landed || stage==='miss'
    const peck=stage==='nibble' ? sin(age*2*PI)**4 : 0
    const tug=bite ? smooth(0,.16,age)*(.89+.11*sin(16*age)) : 0
    const out=cast ? smooth(.12,durations.cast,age) : 1
    const back=returning ? smooth(.02,durations[stage],age) : 0
    const reach=1-back
    const size=(.74+.72*zoom)*reach*(cast?smooth(.02,.17,age):1)

    // Select the gunwale facing the actual landing spot. Follow the heel
    // and rocking of the boat while keeping the float anchored in world space.
    right.set(1,0,0).applyQuaternion(boat.quaternion)
    heading.set(target.x-boat.position.x,0,target.z-boat.position.z)
    const side=heading.dot(right)<0 ? -1 : 1
    boat.localToWorld(anchor.set(side*.78,.49,.82))
    heading.set(target.x-anchor.x,0,target.z-anchor.z)
    const span=Math.min(1.55,.54*heading.length())
    heading.normalize()
    const flick=cast ? 1-smooth(.12,.43,age) : sin(back*PI)
    tip.copy(anchor).addScaledVector(heading,span*reach*(1-.49*flick))
    tip.y+=reach*(.69+.91*flick-.38*tug-.11*peck)
    pole.bend(anchor,tip,(.058+.21*tug+.16*flick)*reach,zoom)

    // Use the same two swells as ocean.glsl for waterline contact.
    const {x,z}=target
    const tide=.072*sin(.93*time+.37*x+sin(.63*z))+.036*sin(1.72*time+.83*z+.51*x)
    const p=cork.position
    if (returning) {
      if (previous!==stage) pickup.copy(p)
      p.lerpVectors(pickup,tip,back)
      p.y+=sin(back*PI)*(landed?1.57:.63)
    } else {
      p.set(x+.049*sin(time*2.2),tide+size*(.03-.122*peck-.69*tug),z+.057*cos(time*2.8))
      p.lerp(tip,1-out)
      p.y+=out*(1-out)*2.68
    }
    cork.rotation.set(.12*sin(3*time)+.31*peck,0,.17*cos(2*time)+side*(.53*tug+.39*flick))
    cork.scale.setScalar(size)
    eye.set(0,.36*size,0).applyQuaternion(cork.quaternion).add(p)
    const slack=lerp(-.18,-.012,Math.max(tug,peck,back))
    line.bend(tip,eye,(slack+.64*sin(PI*out))*reach,zoom)
    const pulse=stage==='nibble' ? age%.5 : age
    const power=cast ? 0 : stage==='wait' ? .72 : stage==='nibble' ? .43 : bite||landed ? 1 : .23
    splash(target,pulse,power,zoom)
    previous=stage
  }
  return {root,update}
}
