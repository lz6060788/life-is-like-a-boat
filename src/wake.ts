import * as THREE from 'three'
import type { Vessel } from './sailing.ts'
import { clamp, smooth } from './noise.ts'

const segments = 100
interface Sample { x: number; z: number; a: number; time: number; wash: number }

// Advect a pair of bow waves outwards from a time history of the keel. Each
// sample stays in world space after emission, even during a tight turn or stop.
export function createWake(map: THREE.Texture) {
  const samples: Sample[] = []
  const shape = new THREE.BufferGeometry()
  const position = new THREE.BufferAttribute(new Float32Array((segments+1)*6),3)
  const tex = new THREE.BufferAttribute(new Float32Array((segments+1)*6),3)
  const indices: number[] = []
  for (let i=0; i<segments*2; i+=2) indices.push(i,i+1,i+2, i+2,i+1,i+3)
  shape.setIndex(indices)
  shape.setAttribute('position',position)
  shape.setAttribute('wash',tex)
  const mat = new THREE.ShaderMaterial({
    uniforms: { map: { value: map }, t: { value: 0 }, glow: { value:0 } },
    side: THREE.DoubleSide, transparent: true, depthWrite: false,
    // Preserve the seabed in RGB, store the remaining clear water in alpha.
    blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.OneFactor,
    blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    vertexShader: `
      attribute vec3 wash;
      varying vec3 vWash;
      varying vec2 xz;
      void main(){
        vWash = wash;
        xz = position.xz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }`,
    fragmentShader: `
      uniform sampler2D map;
      uniform float t;
      uniform float glow;
      varying vec3 vWash;
      varying vec2 xz;
      void main(){
        float r = abs(vWash.x), age = vWash.y;
        vec4 spray = texture2D(map, xz * .56 + t * vec2(.088,.027));
        float bubbles = texture2D(map, xz * .20 - t*.026).b;
        float edge = r - .59 + .13*(spray.g - .5) + .28*(bubbles - .5);
        float wave = exp(-abs(edge) * 15.) + .47 * exp(-abs(edge-.19)*29.);
        float fizz = (1.-smoothstep(.28,.84,r)) * (.3+spray.a*.6+bubbles);
        float trail = fizz * smoothstep(.074,.19,age) * (.39 + .44*spray.r);
        float alpha = min(1.,wave+trail) * vWash.z * pow(1.-age,1.34) * (.48+spray.b);
        float diffuse = exp(-abs(edge)*4.1) + .32*(1.-smoothstep(.13,.92,r));
        alpha += glow*.31*vWash.z*diffuse*(1.-age)*(.5+bubbles);
        gl_FragColor = vec4(.89,1.,1.,alpha);
      }`,
  })
  const mesh = new THREE.Mesh(shape,mat)
  mesh.frustumCulled = false
  function update(b: Vessel, time: number, night = 0) {
    const fwd = b.vx * Math.sin(b.yaw) - b.vz * Math.cos(b.yaw)
    const sign = fwd >= 0 ? 1 : -1
    const speed = Math.abs(fwd)
    const head = { x: b.x + Math.sin(b.yaw) * sign * 1.54, z: b.z - Math.cos(b.yaw) * sign * 1.54,
      a: b.yaw, time, wash: Math.sqrt(clamp((speed-.27) / 8)) }
    if (!samples.length || time - samples[0].time >= .029) samples.unshift(head)
    while (samples.length > segments || time - samples[samples.length-1].time > 2.95) samples.pop()
    mat.uniforms.t.value = time
    mat.uniforms.glow.value = smooth(.32,.94,night)
    const oldest = samples[samples.length-1].time
    let active = false
    for (let i=0; i<=samples.length; i++) {
      const p = i ? samples[i-1] : head
      const age = (time - p.time) / 2.95
      const fade = smooth(0,.39,p.time-oldest)
      const width = .83 + age * (2.35 + p.wash * 5.9)
      if (p.wash > .01) active = true
      for (let side=0; side<2; side++) {
        const offset = width * (side*2-1)
        position.setXYZ(i*2 + side, p.x + offset * Math.cos(p.a), .13, p.z + offset * Math.sin(p.a))
        tex.setXYZ(i*2 + side, side*2-1, age, p.wash*fade)
      }
    }
    position.needsUpdate = tex.needsUpdate = true
    shape.setDrawRange(0, samples.length*6)
    mesh.visible = active
  }
  return { mesh, update, reset() { samples.length = 0 } }
}
