import * as THREE from 'three'

export interface WaterLight {
  at: THREE.Vector3
  power: number
  bearing?: THREE.Vector2
}

export const lanternPower = (night:number) => THREE.MathUtils.smoothstep(night,.04,.85)

// One lit glass mesh and a single transparent batch for each landmark.
// Keep light on the deck separate from the camera-facing haze at the lamp.
export function lanterns(glass: number) {
  const panes: number[] = [], centers: number[] = [], corners: number[] = [], indices: number[] = []
  const reflections: WaterLight[] = []
  function reflect(at: THREE.Vector3, power: number, bearing?: THREE.Vector2) {
    reflections.push({at:at.clone(),power,bearing})
  }
  function light(at: THREE.Vector3, radius: number, power: number, pool = false) {
    const start = centers.length/3
    for (let i=0; i<4; i++) {
      centers.push(at.x,at.y,at.z)
      corners.push(i&1 ? 1 : -1,i&2 ? 1 : -1,pool ? -radius : radius,power)
    }
    indices.push(start,start+1,start+2,start+2,start+1,start+3)
  }
  function install(root: THREE.Group) {
    const windows = new THREE.BufferGeometry()
    windows.setAttribute('position',new THREE.Float32BufferAttribute(panes,3))
    windows.computeVertexNormals()
    const material = new THREE.MeshLambertMaterial({
      color:glass, emissive:0xffb565, emissiveIntensity:0, side:THREE.DoubleSide,
    })
    const lit = new THREE.Mesh(windows,material)
    lit.castShadow = lit.receiveShadow = true
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(centers,3))
    geometry.setAttribute('lamp',new THREE.Float32BufferAttribute(corners,4))
    geometry.setIndex(indices)
    const strength = { value:0 }
    const haze = new THREE.Mesh(geometry,new THREE.ShaderMaterial({
      uniforms:{ strength },
      transparent:true, depthWrite:false, side:THREE.DoubleSide, forceSinglePass:true,
      // The ocean pass reads foam from the scene's alpha channel.
      blending:THREE.CustomBlending, blendSrc:THREE.OneFactor, blendDst:THREE.OneFactor,
      blendSrcAlpha:THREE.ZeroFactor, blendDstAlpha:THREE.OneFactor,
      vertexShader:`
        attribute vec4 lamp;
        varying vec3 data;
        void main(){
          data = vec3(lamp.xy,lamp.w);
          vec3 p = position;
          if (lamp.z<0.) p.xz -= lamp.xy*lamp.z;
          vec4 view = modelViewMatrix * vec4(p,1.);
          if (lamp.z>0.) {
            view.xy += lamp.xy*lamp.z;
            view.z += lamp.z*.1;
          }
          gl_Position = projectionMatrix * view;
        }`,
      fragmentShader:`
        uniform float strength;
        varying vec3 data;
        void main(){
          float r = min(length(data.xy),1.);
          vec3 tint = mix(vec3(1.,.55,.18),vec3(1.,.27,.052),r);
          float falloff = (1.-r)*(1.-r) / (1.+9.*r*r);
          gl_FragColor = vec4(tint*strength*data.z*falloff,0.);
        }`,
    }))
    haze.frustumCulled = false
    haze.userData.reflections = reflections
    root.add(lit,haze)
    return (night: number) => {
      strength.value = lanternPower(night)
      haze.visible = strength.value>0
      material.emissiveIntensity = strength.value*.93
    }
  }
  return { panes,light,reflect,install }
}
