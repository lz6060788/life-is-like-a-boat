import * as THREE from 'three'
import { lanterns } from './lanterns.ts'
import { motes, sculpture, V } from './wonders/model.ts'

const red = 0xe51a32, gold = 0xffbd39, ivory = 0xffefc9, dark = 0x44251e
const tau = 2 * Math.PI

// A carved toy team. Local +X points forward, Y=0 is the bottom of the runners.
export function createChristmasSleigh() {
  const group = new THREE.Group()
  const team = new THREE.Group()
  group.add(team)
  const art = sculpture(), lamps = lanterns(0xffe18a)
  const bulb = new THREE.IcosahedronGeometry(1).getAttribute('position')
  function light(p: THREE.Vector3, r: number) {
    for (let i = 0; i < bulb.count; i++) {
      lamps.panes.push(p.x + r * bulb.getX(i), p.y + r * bulb.getY(i), p.z + r * bulb.getZ(i))
    }
    lamps.light(p, 8 * r, 1.35)
  }
  function cord(points: THREE.Vector3[], r: number, color: number) {
    const curve = new THREE.CatmullRomCurve3(points)
    art.add(new THREE.TubeGeometry(curve, 3 * points.length, r, 6), color)
  }

  // Deep red shell, rolled trim, and curled brass runners.
  const rim = [[-5.5,2.32],[-5.05,2.53],[-4.62,2.36],[-4.1,1.7],[-3.48,1.38],
    [-2.69,1.33],[-2.2,1.55],[-1.79,1.91],[-1.45,1.7]]
  const hull = new THREE.Shape([...rim,[-1.86,.65],[-4.96,.65]].map(([x,y]) => new THREE.Vector2(x,y)))
  art.add(new THREE.ExtrudeGeometry(hull, { depth: 1.92, bevelSegments: 1, bevelSize: .06, bevelThickness: .05 })
    .translate(0,0,-.96), red)
  for (const side of [-1,1]) {
    const p = (x: number, y: number, z = 1) => new V(x,y,z * side)
    cord(rim.map(([x,y]) => p(x,y)), .102, gold)
    cord([p(-5.51,.38), p(-5,0), p(-2,0), p(-1.1,.21), p(-.9,.73), p(-1.16,.94), p(-1.32,.67)], .115, gold)
    for (const x of [-4.64,-2.15]) art.rod(p(x,.06),p(x-.18,.77),.085,.135,gold)
    art.rod(p(-5,.76),p(-1.88,.76),.064,.064,gold)
    for (let j = 0; j < 5; j++) light(p(-4.68 + j * .6,1.08,1.04), .096)
    light(p(-1.42,1.75),.16)
    // Both traces sag between the yoke and the next collar.
    cord([p(-1.6,1.75),p(-.36,1.47,.79),p(1.14,1.95,.61),p(3,1.61,.65),p(5.37,2.04,.61)],.044,gold)
  }
  function parcel(x: number, y: number, z: number, s: number, color: number, ribbon: number) {
    const box = (w: number, h: number, d: number, tint: number) =>
      art.add(new THREE.BoxGeometry(w*s,h*s,d*s).translate(x,y,z),tint)
    box(1,1,1,color)
    box(.19,1.03,1.03,ribbon)
    box(1.03,1.03,.19,ribbon)
    for (const side of [-1,1]) {
      art.add(new THREE.TorusGeometry(.15*s,.049*s,4,8).scale(1,.64,1).rotateZ(side*.57)
        .translate(x + side*.16*s,y + .62*s,z),ribbon)
    }
  }
  parcel(-4.48,2.69,-.18,1.29,0x00936a,gold)
  parcel(-3.14,2.12,-.32,1.12,0xfd962c,red)
  parcel(-3.58,2.04,.62,.83,0xaf1138,ivory)
  parcel(-2.48,1.61,.48,.88,0x2e9ead,gold)
  lamps.reflect(new V(-3.6,1,0),.57)

  // A pair in tandem keeps the antlers readable even in the oblique view.
  const deer = [new V(.62,1.67,0),new V(4.85,1.76,0)]
  for (const base of deer) {
    const p = (x: number, y: number, z = 0) => new V(x,y,z).add(base)
    const chestnut = 0xb65b29, honey = 0xdf873e
    art.pebble(p(0,0),1.28,.68,.59,chestnut)
    art.pebble(p(-1.11,.35),.36,.22,.23,ivory)
    art.rod(p(.46,-.02),p(1.04,.99),.5,.31,honey)
    art.rod(p(.81,.23),p(1.16,.84),.31,.27,ivory)
    art.pebble(p(1.11,1.01),.61,.53,.46,honey)
    art.pebble(p(1.57,.92),.47,.29,.34,ivory)
    art.pebble(p(1.94,.99),.24,.236,.24,0xff1420)
    lamps.light(p(2.02,1.07),1.12,.87)
    art.rod(p(.55,.13),p(.73,.46),.535,.479,red)
    art.rod(p(.68,.4),p(.72,.46),.5,.49,gold)
    for (const side of [-1,1]) {
      art.pebble(p(1.33,1.19,.378*side),.104,.12,.096,dark)
      art.rod(p(.9,1.21,.2*side),p(.65,1.49,.73*side),.165,.038,chestnut)
      const antler = (x: number, y: number, z: number) => p(x,y,z*side)
      const a=antler(.73,1.8,.57), b=antler(.39,2.04,.84)
      art.rod(antler(1.02,1.28,.27),a,.105,.084,0x70371b)
      art.rod(a,b,.091,.082,0x83451f)
      art.rod(b,antler(.13,2.41,1.03),.085,.04,gold)
      art.rod(a,antler(.94,2.23,.75),.079,.04,gold)
      art.rod(b,antler(.44,2.44,.92),.073,.032,gold)
      light(antler(.75,.3,.485),.123)
      art.rod(p(-.33,-.34,.416*side),p(-.33,.54,.42*side),.1,.1,red)
    }
  }

  // Pivot each leg at its own shoulder or hip. All eight legs share one draw.
  const leg = sculpture()
  leg.rod(new V(0,1.36,0),new V(.12,.73,0),.22,.119,0x9c4823)
  leg.rod(new V(.12,.76,0),new V(-.04,.17,0),.128,.095,0xd27436)
  leg.rod(new V(-.04,.2,0),new V(-.05,0,0),.12,.15,dark)
  const shape = leg.mesh()
  shape.geometry.translate(0,-1.36,0)
  const body = art.mesh()
  const legs = new THREE.InstancedMesh(shape.geometry,shape.material,8)
  legs.frustumCulled = false
  legs.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  const joint = new THREE.Object3D()
  team.add(body,legs)
  const illuminate = lamps.install(team)
  // Keep the toy's painted colours under the blue moon, even in open water.
  const fill = {value: .28}
  body.material.onBeforeCompile = shape.material.onBeforeCompile = shader => {
    shader.uniforms.fill = fill
    shader.fragmentShader = 'uniform float fill;\n' + shader.fragmentShader.replace(
      '#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * fill;')
  }

  // Golden sparks follow earlier positions along the curve, including turns.
  const gleam = new THREE.Shape()
  gleam.moveTo(1,0)
  for (let i=1;i<8;i++) {
    const angle = i*tau/8, r = i%2 ? .26 : 1
    gleam.lineTo(r*Math.cos(angle),r*Math.sin(angle))
  }
  const trail = motes(58,0xffdf78,new THREE.ShapeGeometry(gleam))
  group.add(trail.mesh)
  function update(time: number, night: number) {
    const a = (time-3.4)*tau/41
    team.position.set(1.5+36*Math.sin(a),7.3+.46*Math.sin(time*1.46),29.5*Math.cos(a))
    team.rotation.set(.087*Math.sin(a),Math.atan2(29.5*Math.sin(a),36*Math.cos(a)),
      .065*Math.cos(time*1.46),'YXZ')
    for (let i=0;i<8;i++) {
      const front = i&2 ? 1 : -1, side = i&1 ? 1 : -1
      const beat = 5.2*time + (i>>2)*1.15 + side*.84 + front*1.56
      joint.position.copy(deer[i>>2])
      joint.position.x += front*.63
      joint.position.y -= .22
      joint.position.z += side*.31
      joint.rotation.z = front*.51 + .44*Math.cos(beat)
      joint.updateMatrix()
      legs.setMatrixAt(i,joint.matrix)
    }
    legs.instanceMatrix.needsUpdate = true
    fill.value = .23 + .33*night
    illuminate(.44 + .54*night)
    trail.animate(time,(o,i,t) => {
      const age = (i/58+t*.38)%1, past = a - (5+age*13)/32
      const drift = Math.sin(i*75.34)*(1+age)
      o.position.set(1.5+(36+drift)*Math.sin(past),8.2+Math.cos(i*1.8)-age*2,(29.5+drift)*Math.cos(past))
      o.rotation.set(-.87,0,.53*i + .35*t)
      o.scale.setScalar((i%5 ? .099 : .26)*Math.sin(Math.PI*age)*(.83+.29*Math.sin(5*t+i)))
    })
  }
  update(3.4,0)
  return {group,update,position:team.position}
}
