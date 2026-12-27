import * as THREE from 'three'
import { randomFrom } from './noise.ts'
import { lanterns } from './lanterns.ts'
import { seasonalLights } from './christmas-lights.ts'

const p = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
const up = p(0, 1, 0)
const tau = Math.PI * 2

/** The whole skerry, including a signal lantern. Local sea level is y = 0. */
export function createLighthouse(): THREE.Group {
  const root = new THREE.Group()
  const rand = randomFrom(7391)
  const iron = 0x283b45, slate = 0x485458, white = 0xfff5de, red = 0xe24a36
  const brass = 0xf3ad4e, glass = 0x245265, trim = 0xf2dfb3
  const lights = lanterns(glass)
  const positions: number[] = [], colors: number[] = []
  const color = new THREE.Color()

  // Batch every fixed detail, including the handrails, into a single shadow caster.
  function paint(tint: number) {
    color.set(tint)
    while (colors.length < positions.length) colors.push(color.r, color.g, color.b)
  }
  function face(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, tint: number) {
    positions.push(a.x,a.y,a.z, b.x,b.y,b.z, c.x,c.y,c.z)
    paint(tint)
  }
  function add(geo: THREE.BufferGeometry, center: THREE.Vector3, tint: number, scale = 1) {
    const pos = geo.getAttribute('position')
    const index = geo.index
    const target = tint===glass ? lights.panes : positions
    for (let i = 0; i < (index?.count ?? pos.count); i++) {
      const k = index ? index.getX(i) : i
      target.push(center.x + scale*pos.getX(k), center.y + scale*pos.getY(k), center.z + scale*pos.getZ(k))
    }
    paint(tint)
  }
  function block(at: THREE.Vector3, w: number, h: number, d: number, tint: number, yaw = 0) {
    add(new THREE.BoxGeometry(w,h,d).rotateY(yaw), at, tint)
  }
  function rail(a: THREE.Vector3, b: THREE.Vector3, r = .034, tint = iron) {
    const axis = b.clone().sub(a)
    const geo = new THREE.CylinderGeometry(r, r, axis.length(), 6, 1, true)
    geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, axis.normalize()))
    add(geo, a.clone().lerp(b, .5), tint)
  }

  // Facets share corners so the broken rock strata stay watertight at the surf line.
  function rock(x: number, z: number, rx: number, rz: number, h: number, moss: boolean, n = 8) {
    const base = [0x847e76, 0x726e6b, 0x92897a, 0x998c7c]
    const light = [0xbaac94, 0xb09e85, 0xa29b8b]
    const turf = [0x94a94d, 0x8b9e48, 0xa4b454]
    const corners = Array.from({length:n}, (_,i) => {
      const a = (i + rand() * .28) * tau / n
      return p(Math.cos(a)*rx*(.88+.12*rand()), 0, Math.sin(a)*rz*(.89+.11*rand()))
    })
    let prev: THREE.Vector3[] = []
    for (const [y,s] of [[-1.6, .94], [.03, 1], [h*.73,.89], [h,.73]]) {
      const ring = corners.map(v => p(x+v.x*s, y < 0 ? y : y*(.93+.1*rand()), z+v.z*s))
      const palette = s === .73 ? light : base
      if (prev.length) for (let i=0; i<n; i++) {
        const j = (i+1)%n
        const stone = palette[Math.floor(rand()*palette.length)]
        face(prev[i],ring[i],ring[j],stone)
        face(prev[i],ring[j],prev[j],palette[(i+1)%palette.length])
        if (s === .73) face(ring[i],p(x,h*1.03,z),ring[j],(moss ? turf : light)[i%3])
      }
      prev = ring
    }
  }
  rock(0,0,3.89,3.78,.39,true,17)
  rock(-.67,-.68,2.15,1.83,2.08,true,13)
  rock(1.48,-.16,1.84,1.77,1.54,true,11)
  for (let i=0; i<21; i++) {
    const a = i*tau/21, x = Math.cos(a)*3.09, z = Math.sin(a)*3.06
    if (z > 2.1 && x < -.1 && x > -2.05) continue
    const radius = .52 + rand()*.54
    rock(x,z,radius,radius*.86,.35+rand()*1.05,z < 1.5 && rand()<.7)
  }
  const tuft = new THREE.IcosahedronGeometry(1).scale(1,1.34,1)
  for (const [x,z,h] of [[-2.55,.25,1.74],[-1.94,1.13,1.25],[.6,1.15,1.45],
    [-1.75,-2.36,1.67],[1.44,1.77,.96],[.32,2.49,.85],[2.26,1.3,1.08]]) {
    rock(x,z,.89,.78,h,true)
    for (let j=0;j<13;j++) {
      const r = .11+.19*rand()
      const a = j*2.4
      add(tuft,p(x+.49*Math.cos(a),h,z+.41*Math.sin(a)),[0x527f39,0x8aac4e,0x699849][j%3],r)
    }
  }

  const cx = -.67, cz = -.68
  const polar = (angle: number, radius: number, y: number) =>
    p(cx+Math.sin(angle)*radius, y, cz+Math.cos(angle)*radius)
  function tier(bottom: number, top: number, r0: number, r1: number, tint: number) {
    add(new THREE.CylinderGeometry(r1,r0,top-bottom,20), p(cx,(bottom+top)/2,cz), tint)
  }
  tier(1.72,2.15,1.65,1.61,0x9c9388)
  tier(2.15,2.23,1.65,1.65,0xe5d3b2)
  tier(2.23,2.55,1.31,1.23,slate)
  const levels = [2.55,3.93,5.02,6.11,7.2,7.67]
  const width = (y: number) => 1.21 - .077*(y-2.55)
  for (let i=1;i<levels.length;i++) {
    const a = levels[i-1], b = levels[i]
    tier(a,b,width(a),width(b),i%2 ? white : red)
  }
  block(p(cx,2.87,.49),.66,1.26,.16,trim)
  block(p(cx,2.83,.585),.48,1.18,.06,0x1b5260)
  block(p(cx,3.56,.54),.79,.095,.37,slate)
  for (const [a,y] of [[.19,5.53],[-.58,6.62],[1.34,3.37],[1.05,5.53]]) {
    const w = width(y)
    block(polar(a,w,y),.34,.55,.088,slate,a)
    block(polar(a,w+.051,y),.235,.44,.045,glass,a)
    lights.light(polar(a,w+.1,y),.91,.27)
    block(polar(a,w+.078,y-.25),.4,.055,.14,trim,a)
  }

  // The stone path descends in a shallow S around the forecourt.
  let last: THREE.Vector3 | undefined
  for (let i=0;i<=12;i++) {
    const t=i/12, x=cx-.58*Math.sin(Math.PI*t), z=.86+2.62*t, top=2.23-1.86*t
    const yaw = Math.atan(-.69*Math.cos(Math.PI*t))
    block(p(x,top*.5,z),.84,top,.33,0x948b7d,yaw)
    block(p(x,top,z),.9,.075,.3,i%2 ? 0xe7d5b3 : 0xd4c7a7,yaw)
    if (i%3===0) {
      const post = p(x+.4*Math.cos(yaw),top,z-.4*Math.sin(yaw))
      const end = post.clone().addScaledVector(up,.48)
      rail(post,end,.034,0x6e4c35)
      if (last) rail(last,end,.026,trim)
      last = end
    }
  }

  // Keeper's cottage, with a gabled tile roof, chimney and green shutters.
  block(p(1.63,1.46,-.18),1.86,.37,1.64,slate)
  block(p(1.63,2.17,-.18),1.72,1.07,1.48,white)
  for (const s of [-1,1]) {
    const x=1.63+.49*s
    const gable=1.63+.86*s
    face(p(gable,2.68,.56),p(gable,2.68,-.92),p(gable,3.22,-.18),white)
    add(new THREE.BoxGeometry(2.06,.105,1.14).rotateX(.588*s),p(1.63,2.95,-.18+s*.466),0xb94732)
    block(p(x,2.2,.58),.38,.47,.045,glass)
    lights.light(p(x,2.2,.63),1.18,.39)
    for (const sign of [-1,1]) block(p(x+sign*.245,2.2,.59),.11,.5,.051,0x428d77)
  }
  block(p(1.63,2.075,.59),.36,.88,.07,0x317064)
  block(p(2.2,3.15,-.37),.29,.71,.28,trim)
  block(p(2.2,3.53,-.37),.39,.085,.39,slate)
  rail(p(.585,3.28,-.18),p(2.675,3.28,-.18),.069,0xdc644c)

  // Corbels, overhanging gallery and glazed lantern room.
  tier(7.67,7.97,.86,1.31,slate)
  tier(7.97,8.12,1.36,1.36,iron)
  tier(8.12,8.18,1.29,1.29,trim)
  tier(8.18,8.53,.8,.8,red)
  tier(8.53,8.64,.87,.87,iron)
  for (let i=0;i<16;i++) {
    const a=i*tau/16
    rail(polar(a,1.265,8.13),polar(a,1.265,8.74),.029)
    if (i%2===0) rail(polar(a,.79,8.59),polar(a,.79,9.56),.049)
  }
  for (const h of [8.41,8.74]) {
    add(new THREE.TorusGeometry(1.265,.03,4,24).rotateX(Math.PI/2),p(cx,h,cz),iron)
  }
  tier(9.51,9.61,1.02,1.02,iron)
  tier(9.61,10.15,1.03,.22,red)
  tier(10.15,10.28,.23,.21,0xb53729)
  rail(p(cx,10.25,cz),p(cx,10.82,cz),.041,iron)
  add(new THREE.IcosahedronGeometry(.134,1),p(cx,10.46,cz),brass)

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3))
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3))
  geometry.computeVertexNormals()
  const fixed = new THREE.Mesh(geometry,new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide}))
  fixed.castShadow = fixed.receiveShadow = true
  root.add(fixed)

  // Amber Fresnel lens behind blue glass. Only the lit sector rotates.
  const bearing = { value: new THREE.Vector2() }
  const brightness = { value:0 }
  const lantern = new THREE.Mesh(new THREE.CylinderGeometry(.776,.776,.9,8),new THREE.ShaderMaterial({
    uniforms:{ bearing,brightness },
    vertexShader:`
      varying vec3 local;
      void main(){
        local = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec3 local;
      uniform vec2 bearing;
      uniform float brightness;
      void main(){
        float arc = abs(dot(normalize(local.xz), bearing));
        float band = 1.-smoothstep(.19,.45,abs(local.y));
        float flash = pow(arc,9.)*band;
        vec3 tint = mix(vec3(.036,.115,.14),vec3(1.,.54,.094),.38*band+flash);
        tint += vec3(.57,.26,.044)*brightness*(.36+.64*band);
        gl_FragColor = vec4(mix(tint,vec3(1.,.98,.72),flash),1.);
      }`,
  }))
  lantern.position.set(cx,9.075,cz)
  root.add(lantern)
  lights.light(lantern.position,3.65,1.08)
  lights.reflect(lantern.position,1.18,bearing.value)
  lights.light(p(cx,8.19,cz),1.74,.43,true)
  const illuminate = lights.install(root)

  // Two soft, opposed fans in the mist rotate with the lamp's brightest panes.
  const rays = new THREE.Mesh(new THREE.PlaneGeometry(5,30).rotateX(-Math.PI/2),new THREE.ShaderMaterial({
    uniforms:{ brightness },
    transparent:true, depthWrite:false,
    blending:THREE.CustomBlending,blendSrc:THREE.OneFactor,blendDst:THREE.OneFactor,
    blendSrcAlpha:THREE.ZeroFactor,blendDstAlpha:THREE.OneFactor,
    vertexShader:`
      varying vec2 offset;
      void main(){
        offset = position.xz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }`,
    fragmentShader:`
      uniform float brightness;
      varying vec2 offset;
      void main(){
        float dist = abs(offset.y);
        float side = offset.x / (.27+.15*dist);
        float beam = exp(-3.*side*side) * smoothstep(.64,.96,dist) * (1.-smoothstep(1.,15.,dist));
        gl_FragColor = vec4(vec3(.34,.19,.061)*beam*brightness,0.);
      }`,
  }))
  rays.position.copy(lantern.position)
  root.add(rays)

  // Wind the strand above the doorway, stopping below the rotating signal.
  const garland = seasonalLights(root, bulbs => {
    for (let i=0;i<=32;i++) {
      const t = i/32, y = 2.65 + 4.88*t
      bulbs.add(polar((.5+2*t)*tau,width(y)+.12,y),.15,i)
    }
    for (let i=0;i<16;i++) bulbs.add(polar(i*tau/16,1.41,8.08),.125,i%2 ? 1 : 2)
    for (let i=0;i<6;i++) bulbs.add(p(.63+i*.4,2.61,.81),.115,i)
  })
  root.userData.setChristmas = garland.setChristmas
  root.userData.update = (time: number, night = 0) => {
    garland.update(time,night)
    const angle = time*.83
    bearing.value.set(Math.sin(angle),Math.cos(angle))
    illuminate(night)
    brightness.value = THREE.MathUtils.smoothstep(night,0,.92)
    rays.visible = brightness.value>0
    rays.rotation.y = angle
  }
  root.userData.update(0)
  return root
}
