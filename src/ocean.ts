import * as THREE from 'three'
import oceanShader from './ocean.glsl?raw'
import { createReflections } from './reflections'
import { createSnow } from './snow'
import { hash, lerp, smooth } from './noise'
import { city, hole } from './wonders/banks'
import { heading, phantomPass } from './wildlife/phantom'
import { eventIds, strength, type Moment } from './events'

// Seamless noise and two derivatives of the surface height in RG, broad variation
// in B, and a band-limited caustic network in A. Generated once, with mipmaps.
export function waterTexture() {
  const size = 512
  const data = new Uint8Array(size * size * 4)
  function field(x: number, z: number, n: number) {
    const i = Math.floor(x), j = Math.floor(z)
    const u = smooth(0, 1, x - i), v = smooth(0, 1, z - j)
    const a = i & (n-1), b = (i+1) & (n-1), c = j & (n-1), d = (j+1) & (n-1)
    return lerp(lerp(hash(a, c), hash(b, c), u), lerp(hash(a, d), hash(b, d), u), v) / 4294967296
  }
  const values = new Float32Array(size * size)
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const x = i / size, z = j / size
    const k = j * size + i
    values[k] = field(x * 16, z * 16, 16) + .43 * field(x * 32, z * 32, 32) + .13 * field(x * 64, z * 64, 64)
    data[k * 4 + 2] = 255 * (.68 * field(x*8, z*8, 8) + .32 * field(x*16, z*16, 16))
    const a = x * 16, b = z * 16
    let f1 = 9, f2 = 9
    for (let m = Math.floor(a)-1; m <= Math.floor(a)+1; m++)
      for (let n = Math.floor(b)-1; n <= Math.floor(b)+1; n++) {
        const h = hash(m & 15, n & 15)
        const d = (m + .1 + (h & 65535)/81920 - a)**2 + (n + .1 + (h >>> 16)/81920 - b)**2
        if (d < f1) { f2 = f1; f1 = d }
        else if (d < f2) f2 = d
      }
    data[k * 4 + 3] = 255 * (1 - smooth(0, .18, Math.sqrt(f2) - Math.sqrt(f1)))
  }
  const get = (i: number, j: number) => values[(j & (size-1)) * size + (i & (size-1))]
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const k = (j * size + i) * 4
    data[k] = 128 + 120 * Math.tanh((get(i+2,j) - get(i-2,j)) * 6)
    data[k+1] = 128 + 120 * Math.tanh((get(i,j+2) - get(i,j-2)) * 6)
  }
  const map = new THREE.DataTexture(data, size, size)
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  map.minFilter = THREE.LinearMipmapLinearFilter
  map.magFilter = THREE.LinearFilter
  map.generateMipmaps = map.needsUpdate = true
  return map
}

export function createOcean(renderer: THREE.WebGLRenderer, camera: THREE.PerspectiveCamera) {
  const target = new THREE.WebGLRenderTarget(1, 1, {
    samples: Math.min(4, renderer.capabilities.maxSamples),
    depthTexture: new THREE.DepthTexture(1, 1, THREE.UnsignedIntType),
  })
  // A swimming animal must not raise the seabed or generate a ring of surf.
  const animals = new THREE.WebGLRenderTarget(1, 1, {
    depthTexture: new THREE.DepthTexture(1, 1, THREE.UnsignedIntType),
    samples: Math.min(2, renderer.capabilities.maxSamples),
  })
  const map = waterTexture()
  const uniforms = {
    ghost: { value:new THREE.Vector3() },
    course: { value:new THREE.Vector2(Math.cos(heading),Math.sin(heading)) },
    sceneColor: { value: target.texture }, sceneDepth: { value: target.depthTexture },
    animalColor: { value: animals.texture }, animalDepth: { value: animals.depthTexture },
    hasAnimals: { value: false },
    winter: { value: false },
    phases: { value: new THREE.Vector3() },
    surfaceTex: { value: map }, clock: { value: 0 }, eye: { value: camera.position },
    rayMatrix: { value: new THREE.Matrix4() },
    planes: { value: new THREE.Vector2() }, pixels: { value: new THREE.Vector2() },
    hull: { value: new THREE.Vector4() },
    sinkhole: { value: new THREE.Vector2(hole.x,hole.z) },
    sunkenCity: { value: new THREE.Vector3(city.x,city.z,city.radius) },
    eventKind: { value: 0 },
    eventData: { value: new THREE.Vector4() },
  }
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms, depthTest: false, depthWrite: false,
    defines:Object.fromEntries(eventIds.map((id,i)=>['EVENT_'+id.toUpperCase(),i+1])),
    vertexShader: `
      varying vec2 vUv;
      void main(){
        vUv = uv;
        gl_Position = vec4(position.xy, 0., 1.);
      }`,
    fragmentShader: oceanShader,
  }))
  quad.frustumCulled = false
  const post = new THREE.Scene()
  const lights = createReflections(map,target.depthTexture!,animals.depthTexture!)
  post.add(quad,lights.mesh)
  let snow: ReturnType<typeof createSnow> | undefined
  const flat = new THREE.Camera()
  return {
    map,
    setChristmas(enabled: boolean) {
      uniforms.winter.value = enabled
      if (enabled && !snow) {
        snow = createSnow(target.depthTexture!, animals.depthTexture!)
        post.add(snow.mesh)
      }
      if (snow) snow.mesh.visible = enabled
    },
    resize() {
      const size = renderer.getDrawingBufferSize(uniforms.pixels.value)
      target.setSize(size.x, size.y)
      animals.setSize(size.x, size.y)
    },
    render(scene: THREE.Scene, t: number, boat: THREE.Object3D, swimmers: THREE.Scene | null,
      phases: THREE.Vector3, event?:Moment) {
      uniforms.eventKind.value=event ? eventIds.indexOf(event.id)+1 : 0
      if(event) uniforms.eventData.value.set(event.x,event.z,event.age,strength(event,phases.z))
      else uniforms.eventData.value.set(0,0,0,0)
      if(event?.id==='phantom') {
        const {x,z,clear}=phantomPass(event.age,{x:boat.position.x-event.x,z:boat.position.z-event.z})
        uniforms.ghost.value.set(x,z,clear)
      }
      renderer.setRenderTarget(target)
      renderer.render(scene, camera)
      uniforms.hasAnimals.value = swimmers !== null
      if (swimmers) {
        renderer.setRenderTarget(animals)
        renderer.setClearAlpha(0)
        renderer.render(swimmers, camera)
        renderer.setClearAlpha(1)
      }
      renderer.setRenderTarget(null)
      uniforms.clock.value = t
      uniforms.phases.value.copy(phases)
      uniforms.planes.value.set(camera.near, camera.far)
      uniforms.rayMatrix.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse)
      const a = boat.rotation.y
      uniforms.hull.value.set(boat.position.x, boat.position.z, Math.sin(a), Math.cos(a))
      lights.update(scene,camera,t,swimmers!==null,uniforms.winter.value ? .43 + .57*phases.z : phases.z)
      if (snow?.mesh.visible) snow.update(camera,t,phases.z,swimmers!==null,uniforms.pixels.value.y)
      renderer.render(post, flat)
    },
  }
}
