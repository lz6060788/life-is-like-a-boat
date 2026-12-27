import * as THREE from 'three'
import { V, type sculpture } from './wonders/model.ts'
import type { lanterns } from './lanterns.ts'

const ruby = 0xff1938, gold = 0xffad29, mint = 0x1de79e, ivory = 0xffda7c
const colors = [ruby, gold, ivory, mint, gold, ruby, ivory, gold]

// The little bulbs share a single draw. Keep the alpha channel free for foam.
export function fairyLights() {
  const centers: number[] = [], corners: number[] = [], tints: number[] = [], indices: number[] = []
  const color = new THREE.Color()
  function add(at: THREE.Vector3, radius: number, index: number) {
    const start = centers.length / 3
    color.setHex(colors[index % colors.length])
    for (let i = 0; i < 4; i++) {
      centers.push(at.x,at.y,at.z)
      tints.push(color.r,color.g,color.b)
      corners.push(i & 1 ? 1 : -1, i & 2 ? 1 : -1, radius, index * .74 + at.x * .26)
    }
    indices.push(start,start+1,start+2,start+2,start+1,start+3)
  }
  function install(parent: THREE.Group) {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(centers,3))
    geometry.setAttribute('bulb',new THREE.Float32BufferAttribute(corners,4))
    geometry.setAttribute('tint',new THREE.Float32BufferAttribute(tints,3))
    geometry.setIndex(indices)
    const clock = {value: 0}, night = {value: 0}
    const lights = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
      uniforms: {clock,night}, transparent: true, depthWrite: false,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
      vertexShader: `
        attribute vec4 bulb;
        attribute vec3 tint;
        uniform float clock;
        varying vec2 corner;
        varying vec3 hue;
        varying float pulse;
        void main() {
          pulse = .77 + .23*sin(bulb.w + 2.8*clock);
          hue = tint;
          corner = bulb.xy;
          vec4 p = modelViewMatrix * vec4(position,1.);
          p.xy += corner * bulb.z * 6.;
          p.z += bulb.z;
          gl_Position = projectionMatrix * p;
        }`,
      fragmentShader: `
        uniform float night;
        varying vec2 corner;
        varying vec3 hue;
        varying float pulse;
        void main() {
          float r = length(corner);
          float core = 1. - smoothstep(.095,.21,r);
          float halo = pow(max(0.,1.-r),3.) * (.37 + night * .76);
          float spark = max(0., 1. - min(abs(corner.x),abs(corner.y))*21.);
          spark *= pow(max(0.,1. - r),2.) * smoothstep(.88,1.,pulse);
          gl_FragColor = vec4(pulse * (hue * (core + halo) + vec3(.58,.44,.22)*spark), core);
        }`,
    }))
    parent.add(lights)
    return (t: number, darkness: number) => {
      clock.value = t
      night.value = darkness
    }
  }
  return { add, install }
}

// A landmark can have several strands with different parents (e.g. the mill
// and its turning sails). Only build them on the first visit in winter.
export function seasonalLights(parent: THREE.Object3D, place: (bulbs: ReturnType<typeof fairyLights>) => void) {
  let strand: THREE.Group | undefined
  let twinkle: (time: number, night: number) => void
  function setChristmas(enabled: boolean) {
    if (enabled && !strand) {
      strand = new THREE.Group()
      const bulbs = fairyLights()
      place(bulbs)
      twinkle = bulbs.install(strand)
      parent.add(strand)
    }
    if (strand) strand.visible = enabled
  }
  function update(time: number, night: number) {
    if (strand?.visible) twinkle(time, night)
  }
  return { setChristmas, update }
}

type Art = ReturnType<typeof sculpture>
type Lamps = ReturnType<typeof lanterns>

// Satin loops and two forked tails, tipped up towards the sailing camera.
function bow(art: Art, at: THREE.Vector3, scale: number) {
  const point = (x: number, y: number, z: number) =>
    new V(x,y,z).applyAxisAngle(new V(1,0,0),-.75).multiplyScalar(scale).add(at)
  for (const side of [-1,1]) {
    const fold = point(side * .52, .13, .31)
    const edge = [point(0,0,0),point(side * .77,.47,0),point(side * .93,.32,0),
      point(side * .98,-.22,0),point(side * .74,-.34,0),point(0,0,0)]
    const loop: THREE.Vector3[] = []
    for (let i=1;i<edge.length;i++) loop.push(edge[i-1],fold,edge[i])
    art.add(new THREE.BufferGeometry().setFromPoints(loop), 0xf51232)
    const a = point(side * .46,-.86,.11)
    art.add(new THREE.BufferGeometry().setFromPoints([at, point(side * .17,-.97,.12),a,
      at,a,point(side * .59,-1.03,.1),at,point(side * .59,-1.03,.1),point(side * .6,-.6,.12)]),0xc10d25)
  }
  art.pebble(point(0,0,.21),.25*scale,.24*scale,.24*scale,0xffbd38)
}

export function addGarlands(art: Art, lamps: Lamps, lights: ReturnType<typeof fairyLights>,
  height: (x: number, z: number) => number) {
  // Keep the pier and both approaches to the channel open.
  const banks = [
    [[-14.9,-10.6],[-18.8,-6.4],[-20.5,-.7],[-19.5,4.7],[-16.4,10.3],[-11.5,14.1],[-6.5,17.3]],
    [[12.8,-13.5],[16.6,-9.2],[18.6,-3.4],[19.5,2.2],[19.1,7.5],[14.6,10.6],[13.6,15.4]],
  ]
  for (const bank of banks) {
    let last: THREE.Vector3 | undefined
    for (const [x,z] of bank) {
      const ground = height(x,z)
      const post = new V(x,ground+2.88,z)
      art.rod(new V(x,ground-.23,z),post,.115,.092,0x734035)
      art.rod(new V(x,ground+2.48,z),post,.15,.155,0xe69526)
      bow(art,post,.79)
      lamps.light(new V(x,ground+.45,z),3.2,.27,true)
      if (last) {
        const low = post.clone().lerp(last,.5)
        low.y -= 2.1
        const curve = new THREE.QuadraticBezierCurve3(last,low,post)
        art.add(new THREE.TubeGeometry(curve,16,.126,6),0x075139)
        for (let i=1;i<=8;i++) {
          const p = curve.getPoint(i/9)
          // Spruce sprigs follow the sag of the cable.
          const tip = curve.getPoint((i+.59)/9)
          tip.y += i%2 ? .21 : -.19
          art.rod(p,tip,.172,.012, i%2 ? 0x198552 : 0x0a6c4a)
          p.z += .09
          p.y -= .13
          lights.add(p,.165,i)
          if (i===4) {
            lamps.light(p,3.3,.21)
            lamps.reflect(p,.71)
          }
        }
      }
      last = post
    }
  }
}
