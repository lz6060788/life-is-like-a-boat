import * as THREE from 'three'
import { lanternPower, type WaterLight } from './lanterns.ts'

// Draw local light on water after the ocean, in one batch. Restrict the
// texture reads to a small patch per lamp rather than testing every light
// at every pixel of open sea.
export function createReflections(map:THREE.Texture, sceneDepth:THREE.Texture, animalDepth:THREE.Texture) {
  const geometry = new THREE.InstancedBufferGeometry()
  geometry.setAttribute('position',new THREE.Float32BufferAttribute([-1,-1,0,1,-1,0,-1,1,0,1,1,0],3))
  geometry.setIndex([0,2,1,2,3,1])
  const lamps = new THREE.InstancedBufferAttribute(new Float32Array(64*4),4)
  lamps.setUsage(THREE.DynamicDrawUsage)
  geometry.setAttribute('lamp',lamps)
  const eye = new THREE.Vector3(), clip = new THREE.Matrix4()
  const clock = { value:0 }, hasAnimals = { value:false }
  const mesh = new THREE.Mesh(geometry,new THREE.ShaderMaterial({
    transparent:true, depthTest:false, depthWrite:false, premultipliedAlpha:true,
    uniforms:{ map:{value:map},sceneDepth:{value:sceneDepth},animalDepth:{value:animalDepth},
      eye:{value:eye},clip:{value:clip},clock,hasAnimals },
    vertexShader:`
      attribute vec4 lamp;
      uniform mat4 clip;
      uniform vec3 eye;
      varying vec2 p;
      varying vec3 patchData;
      void main(){
        // Intersect the ray from the eye to the mirrored lamp with y=0.
        vec2 delta = eye.xz-lamp.xz;
        vec2 center = lamp.xz + delta*(lamp.y/(eye.y+lamp.y));
        vec2 along = dot(delta,delta)>.0001 ? normalize(delta) : vec2(0.,1.);
        vec2 across = vec2(along.y,-along.x);
        p = center + across*position.x*(.88+.25*lamp.y)
                   + along*position.y*(1.75+lamp.y);
        patchData = vec3(position.xy,lamp.w);
        gl_Position = clip*vec4(p.x,0.,p.y,1.);
      }`,
    fragmentShader:`
      uniform sampler2D map, sceneDepth, animalDepth;
      uniform float clock;
      uniform bool hasAnimals;
      varying vec2 p;
      varying vec3 patchData;
      void main(){
        vec2 uv = gl_FragCoord.xy / vec2(textureSize(sceneDepth,0));
        if (texture2D(sceneDepth,uv).r <= gl_FragCoord.z) discard;
        if (hasAnimals && texture2D(animalDepth,uv).r <= gl_FragCoord.z) discard;
        vec2 flow = clock*vec2(.019,.014);
        vec2 swell = texture2D(map,p*vec2(.018,.032)+flow).rg*2.-1.;
        vec2 ripples = texture2D(map,p*vec2(.125,.23)-2.4*flow).rg*2.-1.;
        vec2 v = patchData.xy;
        float fade = 1.-smoothstep(.46,1.,dot(v,v));
        float x = v.x + .31*ripples.x + .18*swell.x;
        float y = v.y - .42*ripples.y - .22*swell.y;
        float hot = exp(-23.*x*x-17.*y*y);
        float haze = exp(-6.*x*x-3.*v.y*v.y);
        float power = patchData.z*fade;
        vec3 amber = vec3(1.,.51,.13)*haze*.39 + vec3(1.,.81,.42)*hot;
        gl_FragColor = vec4(amber*power,(.21*haze+.53*hot)*power);
      }`,
  }))
  mesh.frustumCulled = false
  mesh.visible = false
  const at = new THREE.Vector3(), direction = new THREE.Vector2()
  let strength = 0
  function gather(object:THREE.Object3D) {
    const lights:WaterLight[] | undefined = object.userData.reflections
    if (!lights) return
    for (const light of lights) {
      if (geometry.instanceCount>=lamps.count) return
      at.copy(light.at).applyMatrix4(object.matrixWorld)
      let power = light.power*strength
      if (light.bearing) {
        direction.set(eye.x-at.x,eye.z-at.z).normalize()
        power *= .36+.64*Math.pow(direction.dot(light.bearing),8)
      }
      lamps.setXYZW(geometry.instanceCount++,at.x,at.y,at.z,power)
    }
  }
  function update(scene:THREE.Scene,camera:THREE.Camera,t:number,swimmers:boolean,night:number) {
    geometry.instanceCount = 0
    eye.copy(camera.position)
    strength = lanternPower(night)
    if (strength>0) scene.traverseVisible(gather)
    mesh.visible = geometry.instanceCount>0
    if (!mesh.visible) return
    lamps.needsUpdate = true
    clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
    clock.value = t
    hasAnimals.value = swimmers
  }
  return {mesh,update}
}
