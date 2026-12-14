import * as THREE from 'three'
import { clamp, lerp, randomFrom, smooth } from '../noise.ts'
import type { Vessel } from '../sailing.ts'
import { fishBatch } from './shoal.ts'
import type { Encounter, WaterDepth, WildlifeSound } from './types.ts'

const { sin,cos,PI,hypot,atan2 } = Math
const firstRun = 3.8, interval = 6.5, duration = 14.6

// A bull mahi-mahi has a high, blunt forehead and a continuous dorsal sail.
// The gold flanks and forked tail stay visible as it rolls into a turn.
function mahi() {
  const points: number[][] = [], colors: number[] = [], faces: number[] = []
  const blue = 0x134894, aqua = 0x08bebe, lime = 0x92e946, gold = 0xffca15
  const ink = 0x082947, pearl = 0xffffd9
  function point(x:number,y:number,z:number,color:number) {
    const c = new THREE.Color(color)
    colors.push(c.r,c.g,c.b)
    return points.push([x,y,z])-1
  }
  const sections = [
    [-1.66,0,.06,.05],[-1.4,.02,.13,.11],[-.94,.06,.24,.21],
    [-.35,.07,.36,.32],[.28,.07,.46,.41],[.83,.08,.52,.45],
    [1.24,.09,.53,.44],[1.57,.09,.48,.4],[1.78,.04,.38,.31],
    [1.89,-.035,.24,.22],[2.01,-.13,.087,.146],[2.07,-.12,.018,.036],
  ]
  const band = [blue,aqua,lime,gold,gold,pearl,pearl,pearl]
  for (const [x,y,h,w] of sections) {
    const start = points.length
    for (let j=0;j<14;j++) {
      const a = PI*j/7
      const k = point(x,y+h*cos(a),w*sin(a),band[Math.min(j,14-j)])
      const next = start+(j+1)%14
      if (start) faces.push(k-14,next-14,k,k,next-14,next)
    }
  }
  // Long rayed dorsal fin, tipped in electric blue.
  for (const [x,y,h] of sections.slice(1,9)) {
    const k = point(x,y+h-.053,0,aqua)
    point(x-.24,y+h+.05+.25*smooth(-1.6,1,x)*smooth(1.9,1.23,x),.035,blue)
    if (x> -1.4) faces.push(k-2,k-1,k,k,k-1,k+1)
  }
  for (const side of [-1,1]) {
    const tail = point(-1.5,.01,side*.068,gold)
    for (const [x,y] of [[-1.51,.09],[-1.87,.48],[-2.38,.8],[-2.12,.47],[-1.89,.16],[-1.86,0]]) {
      const k = point(x,side*y,0,y>.3 ? 0xffad01 : 0xffeb48)
      if (k>tail+1) faces.push(tail,k-1,k)
    }
    const fin = point(1.07,-.01,side*.37,gold)
    point(.63,.055,side*.78,gold)
    point(-.13,.02,side*1.03,blue)
    point(.39,-.055,side*.57,aqua)
    point(.54,-.08,side*.34,blue)
    faces.push(fin,fin+1,fin+3,fin+1,fin+2,fin+3,fin,fin+3,fin+4)
    // A dark eye with a thin amber iris and blue spots on the flank.
    for (const [x,y,z,r] of [[1.58,.15,.406,.087],[-.94,.199,.188,.028],
      [-.35,.29,.262,.041],[.28,.328,.35,.044],[.83,.392,.374,.038]]) {
      const k = point(x,y,z*side,ink)
      for (let j=0;j<9;j++) {
        const a = j*2*PI/9
        const v = point(x+r*cos(a),y+r*sin(a),side*(z-.48*r*sin(a)),x>1 ? 0xcc8f19 : blue)
        faces.push(k,v,j===8 ? k+1 : v+1)
      }
    }
  }
  const geometry = new THREE.BufferGeometry()
  const pos = new THREE.BufferAttribute(new Float32Array(colors.length),3).setUsage(THREE.DynamicDrawUsage)
  geometry.setAttribute('position',pos)
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3))
  geometry.setIndex(faces)
  const material = new THREE.MeshLambertMaterial({
    vertexColors:true,flatShading:true,side:THREE.DoubleSide,transparent:true,forceSinglePass:true,
  })
  const mesh = new THREE.Mesh(geometry,material)
  mesh.frustumCulled = false
  function beat(phase:number) {
    for (let i=0;i<points.length;i++) {
      const [x,y,z] = points[i]
      const bend = sin(phase+x*1.59)*smooth(.89,-2.44,x)
      pos.setXYZ(i,x+.105*bend*bend,y,z+.54*bend)
    }
    pos.needsUpdate = true
  }
  beat(0)
  geometry.computeVertexNormals()
  return {mesh,beat}
}

// The foam stays where the fish broke the surface. A short fan of droplets
// keeps part of its forward speed while spreading out to both sides.
function splash(effects:THREE.Group,rand:()=>number) {
  const age = { value:0 }
  const foam = new THREE.Mesh(new THREE.PlaneGeometry(12,7).rotateX(-PI/2),new THREE.ShaderMaterial({
    uniforms:{age},transparent:true,depthWrite:false,blending:THREE.CustomBlending,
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
      uniform float age;
      void main(){
        float n=sin(23.*p.x+4.*age)*cos(19.*p.y-2.*age);
        float r=length(p*vec2(.48,1.))+.06*n;
        float d=r-.3-1.36*age;
        float rim=exp(-abs(d)*13.)+.45*exp(-abs(d+.26)*17.);
        float wash=(1.-smoothstep(.1,1.,r))*(1.-smoothstep(.12,.85,age));
        float fade=smoothstep(0.,.1,age)*(1.-smoothstep(.25,1.64,age));
        gl_FragColor=vec4(1.,1.,1.,min(1.,rim+wash)*(.72+.25*n)*fade);
      }`,
  }))
  foam.position.y = .1
  const drops = Array.from({length:64},(_,i)=>({
    t:rand()*.24,dx:2.8*rand(),dz:(i%2 ? 1 : -1)*(.65+rand()*2.25),
    up:1.6+rand()*3.1,r:.025+rand()*.042,
  }))
  const mist = new THREE.InstancedMesh(new THREE.OctahedronGeometry(),new THREE.MeshBasicMaterial({color:0xf0ffff}),drops.length)
  const matrix = new THREE.Matrix4()
  mist.frustumCulled = false
  effects.add(foam,mist)
  effects.visible = false
  return (elapsed:number) => {
    effects.visible = elapsed>=0 && elapsed<1.64
    if (!effects.visible) return
    age.value = elapsed
    mist.count = 0
    for (const d of drops) {
      const t = elapsed-d.t, y = t*(d.up-4.905*t)
      if (y<.04) continue
      matrix.makeScale(d.r,1.5*d.r,d.r)
      matrix.setPosition(7*d.t-1+t*d.dx,y,t*d.dz)
      mist.setMatrixAt(mist.count++,matrix)
    }
    mist.instanceMatrix.needsUpdate = true
  }
}

function course(boat:Vessel,rand:()=>number,depth:WaterDepth) {
  const moving = hypot(boat.vx,boat.vz)>1
  const heading = (moving ? atan2(boat.vz,boat.vx) : 0)+.75*rand()-.375
  const sign = rand()<.5 ? -1 : 1
  for (const side of [sign,-sign]) {
    const u = cos(heading), v = sin(heading)
    const x = boat.x+firstRun*boat.vx-9*side*v, z = boat.z+firstRun*boat.vz+9*side*u
    let clear = true
    for (let a=-15; a<=15 && clear; a+=1.5) for (let b=-9; b<=9; b+=1.5) {
      if (depth(x+a*u-b*v,z+a*v+b*u)<5.6) { clear = false; break }
    }
    if (clear) return { x,z,heading,u,v }
  }
  return null
}

export function createChase(boat:Vessel,seed:number,depth:WaterDepth,sound?:WildlifeSound):Encounter|null {
  const rand = randomFrom(seed)
  const lane = course(boat,rand,depth)
  if (!lane) return null
  const {x,z,u,v,heading} = lane
  const body = new THREE.Group(), effects = new THREE.Group()
  body.position.set(x,0,z)
  body.rotation.y = -heading
  effects.position.copy(body.position)
  const predator = mahi(), spray = splash(effects,rand)
  const count = 62+Math.floor(rand()*13)
  const batch = fishBatch(count)
  body.add(predator.mesh,batch.mesh)
  const school = Array.from({length:count},(_,i)=>{
    const a = i*2.399963, r = Math.sqrt((i+.5)/count)
    return {
      along:2.8*r*cos(a),across:1.48*r*sin(a),phase:rand()*2*PI,
      size:.65+.26*rand(),level:.41+.65*rand(),x:0,z:0,yaw:0,
    }
  })
  let time = 0, lastSplash = -Infinity, phase = 0, dive = 0
  function update(dt:number,boat:Vessel) {
    const previous = time
    const t = time += dt
    if (t>=duration) return false
    const visible = smooth(0,1.55,t)*smooth(duration,duration-2.1,t)
    const bx = (boat.x-x)*u+(boat.z-z)*v, bz = (boat.z-z)*u-(boat.x-x)*v
    // Two nested figure eights. The faster outer track catches the inner
    // school at each crossing, then swings wide while the school regroups.
    const a = (t-firstRun)*PI/interval
    const px = 11.4*sin(a)+.8*sin(3*a), pz = 3.6*sin(2*a)
    const yaw = atan2(7.2*cos(2*a),11.4*cos(a)+2.4*cos(3*a))
    const run = t<firstRun+interval/2 ? firstRun : firstRun+interval
    const s = t-run
    const attack = smooth(-1.62,0,s)*smooth(1.77,0,s)
    const near = smooth(6,2,hypot(px-bx,pz-bz))
    dive = lerp(dive,near,1-Math.exp(-dt*(near>dive ? 6 : 1.45)))
    const y = -1.57+1.34*attack-2.05*dive-2.4*(1-visible)
    predator.mesh.position.set(px,y,pz)
    predator.mesh.rotation.set(.51*sin(a),-yaw,-.23*sin(2.2*s)*attack,'YZX')
    predator.mesh.material.opacity = visible
    phase += dt*(9+6*attack)
    predator.beat(phase)
    if (previous<run && t>=run && y>-.59) {
      lastSplash = run
      effects.rotation.y = -heading-yaw
      sound?.('splash',x,z)
    }
    spray(t-lastSplash)

    const hx = 6.3*sin(a), hz = 1.8*sin(2*a)
    const angle = atan2(3.6*cos(2*a),6.3*cos(a))
    const fx = cos(angle), fz = sin(angle)
    for (let i=0;i<count;i++) {
      const f = school[i]
      // Fish at the rear react first. Keep their escape sides stable until
      // the predator clears the school so the two streams curl back together.
      const lag = s-.17*f.along+.093*sin(f.phase)
      const alarm = smooth(-.86,-.06,lag)*smooth(2.43,.48,lag)
      const outward = (f.across<0 ? -1 : 1)*alarm*(2.57+.37*sin(f.phase))
      const along = f.along+.19*cos(t*3+f.phase)+.99*alarm
      const across = f.across+.17*sin(t*2.61+f.phase)+outward
      let xx = hx+along*fx-across*fz, zz = hz+along*fz+across*fx
      const dx = xx-bx, dz = zz-bz, dist = hypot(dx,dz)
      const fear = smooth(3.6,.85,dist)
      const push = fear*1.55/Math.max(.2,dist)
      xx += dx*push
      zz += dz*push
      const diff = atan2(zz-f.z,xx-f.x)-f.yaw
      f.yaw = previous===0 ? angle : f.yaw+clamp(atan2(sin(diff),cos(diff)),-10*dt,10*dt)
      f.x = xx
      f.z = zz
      const layer = f.level*(1-.45*alarm)+.06*sin(3*t+f.phase)+fear*1.27+2.4*(1-visible)
      const flash = smooth(.66,1,cos(6*t-f.along+f.phase*.35))
      batch.pose(i,xx,-layer,zz,cos(f.yaw),sin(f.yaw),f.size,sin(t*22+f.phase),.65*flash+.22*alarm)
    }
    batch.finish(visible)
    return true
  }
  update(0,boat)
  return {body,effects,update}
}
