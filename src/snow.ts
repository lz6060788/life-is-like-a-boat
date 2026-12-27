import * as THREE from 'three'
import { randomFrom } from './noise.ts'

// Change the albedo before lighting so the snow receives real shadows and
// follows dawn, sunset and moonlight. Leave animated materials and glass alone.
export function snowCover(root: THREE.Group, floor: THREE.Mesh, winter: THREE.IUniform<boolean>) {
  root.traverse(part => {
    if (!(part instanceof THREE.Mesh)) return
    const material = part.material
    if (!(material instanceof THREE.MeshLambertMaterial) || !material.vertexColors ||
        material.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile) return
    material.onBeforeCompile = shader => {
      shader.uniforms.winter = winter
      shader.uniforms.land = { value: part === floor }
      shader.vertexShader = 'uniform bool winter, land;\n' + shader.vertexShader.replace(
        '#include <color_vertex>', `#include <color_vertex>
        if (winter) {
          vec3 p = (modelMatrix * vec4(position, 1.)).xyz;
          float up = normalize(mat3(modelMatrix) * normal).y;
          float drift = sin(p.x * 1.9 + p.z) * sin(p.z * 2.3 - p.x * .7);
          float coast = smoothstep(-.03, .18 + .06 * drift, p.y);
          float cap = land ? smoothstep(.23,.81,up) : smoothstep(.45,.92,up + .12 * drift);
          vec3 frost = vec3(.81,.912,1.) * (.96 + drift * .038);
          vec3 base = vColor.rgb;
          // Cool the exposed rock and needles between the drifts.
          vec3 shade = base * vec3(.59,.8,.95) + vec3(.012,.028,.055);
          if (base.g > base.r * 1.15) shade = vec3(.048,.36,.29) * base.g;
          if (land) frost *= .88 + .13 * base.g;
          vColor.rgb = mix(base, mix(shade, frost, cap), coast);
        }`)
    }
  })
}

// A single field shared by the sailing camera and the atlas. Draw after water
// so a flake never writes to the depth / foam textures or distorts the shore.
export function createSnow(sceneDepth: THREE.Texture, animalDepth: THREE.Texture,
  reduced = matchMedia('(prefers-reduced-motion: reduce)')) {
  const count = 9200, random = randomFrom(2512)
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(
    Float32Array.from({ length: count * 3 }, () => random()), 3))
  const uniforms = {
    sceneDepth: { value: sceneDepth }, animalDepth: { value: animalDepth },
    swimmers: { value: false }, clock: { value: 0 }, night: { value: 0 },
    clip: { value: new THREE.Matrix4() }, field: { value: new THREE.Vector4() },
    offset: { value: new THREE.Vector2() }, height: { value: 0 }, scale: { value: 1 },
  }
  const mesh = new THREE.Points(geometry, new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, depthTest: false,
    vertexShader: `
      uniform mat4 clip;
      uniform vec4 field;
      uniform vec2 offset;
      uniform float clock, height, scale, night;
      varying float alpha, softness;
      void main() {
        float seed = fract(743.23 * position.x + 37.71 * position.z);
        float angle = position.z * 6.283 + clock * (.68 + seed * .58);
        float h = fract(position.y - clock * (.043 + .037 * seed));
        vec2 sway = vec2(.44 * sin(angle) + .33 * sin(clock * .52), .21 * cos(angle));
        // Re-enter on the far side of the frustum as the camera sails past.
        vec2 xz = field.xy + fract(position.xz + offset + sway / field.zw) * field.zw;
        vec4 p = clip * vec4(xz.x, .71 * height * h, xz.y, 1.);
        float nearEye = clamp(height / p.w, .5, 2.8);
        gl_Position = p;
        float size = 1.36 + 3.66 * seed * seed + 5.6 * smoothstep(.93, 1., seed);
        gl_PointSize = max(1.6, scale * size * nearEye);
        softness = smoothstep(4.1, 12., size * nearEye);
        alpha = (.58 + .41 * seed) * (1. - .51 * softness) * (1. - .17 * night)
              * smoothstep(0., .055, h) * (1. - smoothstep(.88, 1., h));
      }`,
    fragmentShader: `
      uniform sampler2D sceneDepth, animalDepth;
      uniform bool swimmers;
      varying float alpha, softness;
      void main() {
        vec2 uv = gl_FragCoord.xy / vec2(textureSize(sceneDepth, 0));
        if (gl_FragCoord.z > texture2D(sceneDepth, uv).r) discard;
        if (swimmers && gl_FragCoord.z > texture2D(animalDepth, uv).r) discard;
        float r = length(gl_PointCoord - .5) * 2.;
        float flake = 1. - smoothstep(.51 - .48 * softness, 1., r);
        gl_FragColor = vec4(.96, .99, 1., alpha * flake);
      }`,
  }))
  mesh.frustumCulled = false
  mesh.renderOrder = 1
  const focus = new THREE.Vector2()
  let previousTime: number | undefined
  function update(camera: THREE.PerspectiveCamera, t: number, night: number, swimmers: boolean, pixels: number) {
    // Bound the tilted frustum between sea level and the top of the snow.
    const { x, y, z } = camera.position
    const pitch = -camera.rotation.x, half = camera.fov * Math.PI / 360
    const north = z - y / Math.tan(pitch - half)
    const south = z - .29 * y / Math.tan(pitch + half)
    const width = 2 * camera.aspect * y * Math.sin(half) / Math.sin(pitch - half)
    const depth = south - north, center = z - y / Math.tan(pitch)
    // Integrate just the movement since the last frame. Rescaling all past
    // travel and wind on zoom would sweep snow across the screen far from home.
    const speed = reduced.matches ? .32 : 1
    if (previousTime !== undefined) {
      const dt = (t - previousTime) * speed
      uniforms.clock.value += dt
      const drift = uniforms.offset.value
      drift.x = (drift.x + (focus.x - x + .71 * dt) / width) % 1
      drift.y = (drift.y + (focus.y - center + .34 * dt) / depth) % 1
    } else uniforms.clock.value = t * speed
    previousTime = t
    focus.set(x, center)
    uniforms.field.value.set(x - width / 2, north, width, depth)
    uniforms.clip.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    uniforms.height.value = y
    uniforms.scale.value = Math.max(.95, pixels / 670)
    uniforms.night.value = night
    uniforms.swimmers.value = swimmers
    geometry.setDrawRange(0, Math.min(count, Math.round(camera.aspect * (reduced.matches ? 690 : 3400))))
  }
  return { mesh, update }
}
