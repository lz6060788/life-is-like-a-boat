import * as THREE from 'three'

export function createCampfire(pit: THREE.Vector3, height: (x:number, z:number) => number) {
  const group = new THREE.Group()
  const xyz: number[] = [], data: number[] = [], indices: number[] = []
  function vertex(x:number, y:number, z:number, u:number, v:number, kind:number, phase=0) {
    xyz.push(x,y,z)
    data.push(u,v,kind,phase)
    return xyz.length/3-1
  }

  // Drape the pool of amber light over the slope without lighting the water.
  for (let j=0; j<=20; j++) for (let i=0; i<=20; i++) {
    const u = i/10-1, v = j/10-1, x = u*3.4, z = -v*2.75
    const k = vertex(x,height(pit.x+x,pit.z+z)-pit.y+.035,z,u,v,0)
    if (i && j) indices.push(k-22,k-21,k,k-22,k,k-1)
  }
  // Five faceted tongues, each with a wider waist and a separately moving tip.
  for (let i=0; i<5; i++) {
    const phase = i*2.4, scale = i ? .57+.12*Math.sin(phase) : 1
    const x = i ? .16*Math.cos(phase) : 0, z = i ? .16*Math.sin(phase) : 0
    for (const h of [0,.28,1]) for (let j=0; j<5; j++) {
      const a = phase+j*2*Math.PI/5, r = scale*(h===0 ? .15 : h===1 ? 0 : .23)
      const k = vertex(x+r*Math.sin(a),.11+.96*h*scale,z+r*Math.cos(a),h,Math.cos(a),1,phase)
      const next = j===4 ? k-4 : k+1
      if (h) indices.push(k-5,next-5,k)
      if (h===.28) indices.push(next-5,next,k)
    }
  }
  // Camera-facing haze and six drifting embers share the same draw.
  for (let i=0; i<=6; i++) {
    const k = xyz.length/3
    for (let j=0; j<4; j++) vertex(0,.47,0,j&1 ? 1 : -1,j&2 ? 1 : -1,i ? 3 : 2,i*2.4)
    indices.push(k,k+1,k+2,k+2,k+1,k+3)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3))
  geometry.setAttribute('fire',new THREE.Float32BufferAttribute(data,4))
  geometry.setIndex(indices)
  const clock = { value:0 }, power = { value:0 }
  const mesh = new THREE.Mesh(geometry,new THREE.ShaderMaterial({
    uniforms:{ clock,power }, transparent:true, depthWrite:false,
    blending:THREE.CustomBlending, blendSrc:THREE.OneFactor, blendDst:THREE.OneFactor,
    blendSrcAlpha:THREE.ZeroFactor, blendDstAlpha:THREE.OneFactor,
    vertexShader:`
      attribute vec4 fire;
      uniform float clock;
      varying vec2 offset;
      varying vec3 glow;
      void main(){
        vec3 p = position;
        float phase = fire.w, t = clock*6.+phase;
        offset = fire.xy;
        glow = vec3(.61,.205,.024);
        if (fire.z==1.) {
          float h = fire.x;
          p.y += h*(.095*sin(t)+.064*sin(t*1.72));
          p.xz += h*h*vec2(.084+.083*sin(t*.73),.068*cos(t));
          offset = vec2(0.);
          glow = mix(vec3(1.,.74,.19),vec3(.8,.084,.004),h)*(.87+.13*fire.y);
        } else if (fire.z==3.) {
          float age = fract(clock*(.58+.09*cos(phase))+.37*phase);
          p += vec3(.41*age+.18*sin(t*.41),1.58*age,.18*cos(t*.37));
          glow = vec3(1.,.42,.036)*sin(age*3.14159);
        }
        vec4 view = modelViewMatrix * vec4(p,1.);
        if (fire.z>1.) view.xy += offset*(fire.z==2. ? vec2(1.38) : vec2(.056,.093));
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader:`
      uniform float power;
      varying vec2 offset;
      varying vec3 glow;
      void main(){
        float d = min(1.,dot(offset,offset));
        gl_FragColor = vec4(glow*power*(1.-d)*(1.-d)/(1.+7.*d),0.);
      }`,
  }))
  mesh.position.copy(pit)
  group.add(mesh)
  group.visible = false
  group.userData.update = (time:number, night:number) => {
    group.visible = night>.08
    clock.value = time
    power.value = THREE.MathUtils.smoothstep(night,.08,.78)*(.92+.08*Math.sin(time*7)+.05*Math.sin(time*13.8))
  }
  return group
}
