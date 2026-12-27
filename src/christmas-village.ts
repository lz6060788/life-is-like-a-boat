import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import type { lanterns } from './lanterns.ts'
import { homePlaces } from './places.ts'
import type { sculpture } from './wonders/model.ts'

const cream = 0xffedcd, snow = 0xf6fcff, spruce = 0x09614d, timber = 0x69302c

// Keep the façades facing the high southern camera. The attic lights and the
// ground-floor windows share the same glass and warm halo pass as the pier.
export function addChristmasVillage(art: ReturnType<typeof sculpture>, lamps: ReturnType<typeof lanterns>) {
  const drift = new THREE.IcosahedronGeometry()
  const shroud = new RoundedBoxGeometry(4, .48, 3.92, 1, .19)
  const chimneyCap = new RoundedBoxGeometry(.94, .3, .95, 1, .12)
  function cabin(x: number, z: number, yaw: number, s: number, siding: number, rise: number) {
    const floor = homePlaces[0].height(x, z) + .28
    const c = Math.cos(yaw), t = Math.sin(yaw)
    const at = (a: number, h: number, b: number) =>
      new THREE.Vector3(x + (a * c + b * t) * s, floor + h * s, z + (b * c - a * t) * s)
    function place(shape: THREE.BufferGeometry, a: number, h: number, b: number, color: number) {
      const p = at(a, h, b)
      art.add(shape.scale(s, s, s).rotateY(yaw).translate(p.x, p.y, p.z), color)
    }
    function box(a: number, h: number, b: number, w: number, v: number, d: number, color: number, roll = 0) {
      place(new THREE.BoxGeometry(w, v, d).rotateZ(roll), a, h, b, color)
    }
    function pane(a: number, h: number, b: number, w: number, v: number, side = 0) {
      const point = (u: number, y: number) => at(a + (side ? 0 : u), h + y, b - side * u)
      const bl = point(-w / 2, -v / 2), br = point(w / 2, -v / 2)
      const tl = point(-w / 2, v / 2), tr = point(w / 2, v / 2)
      for (const p of [bl, br, tr, bl, tr, tl]) lamps.panes.push(p.x, p.y, p.z)
      lamps.light(at(a, h, b), w * 2.2 * s, .52)
    }

    const ridge = 3.28 + rise, slope = Math.atan(rise / 2)
    box(0, -.55, 0, 4.1, 1.18, 3.1, 0x735551)
    box(0, 1.62, 0, 4, 3.28, 3, siding)
    box(0, .08, 1.71, 1.72, .19, .53, timber)
    box(0, -.22, 1.93, 1.96, .43, .49, 0xa35334)
    for (const dir of [-1, 1]) {
      art.add(new THREE.BufferGeometry().setFromPoints([
        at(-2 * dir, 3.26, dir * 1.5), at(2 * dir, 3.26, dir * 1.5), at(0, ridge, dir * 1.5),
      ]), siding)
      box(1.94 * dir, 1.55, 1.49, .17, 3.16, .19, cream)
      box(1.94 * dir, 1.55, -1.49, .17, 3.16, .19, cream)

      // Keep the mullions wide enough to read from the lagoon.
      const a = 1.23 * dir
      box(a, 1.54, 1.54, 1.07, 1.47, .14, cream)
      pane(a, 1.54, 1.62, .86, 1.25)
      box(a, 1.54, 1.64, .071, 1.29, .065, timber)
      box(a, 1.62, 1.64, .9, .077, .065, timber)
      box(a, .81, 1.65, 1.2, .15, .34, snow)
      box(dir * 2, 1.5, 0, .14, 1.44, 1.78, cream)
      pane(dir * 2.08, 1.5, 0, 1.55, 1.21, dir)
      box(dir * 2.1, 1.5, 0, .06, 1.22, .11, timber)
      box(dir * 2.1, 1.57, 0, .06, .09, 1.59, timber)

      // Thick rounded snow overhangs the dark red fascia on both gables.
      const length = 2.47 / Math.cos(slope), tilt = -dir * slope
      const y = ridge - .6 * rise
      box(dir * 1.2, y, 0, length, .27, 3.69, timber, tilt)
      box(dir * 1.2, y, 1.86, length, .14, .06, cream, tilt)
      const cap = new THREE.BufferGeometry().copy(shroud).scale((length + .16) / 4, 1, 1)
      place(cap.rotateZ(tilt), dir * 1.2, y + .42, 0, snow)
      for (let j = 0; j < 6; j++) {
        const lip = new THREE.BufferGeometry().copy(drift).scale(.24, .24 + .1 * Math.sin(j + x), .35)
        place(lip, dir * 2.41, ridge - 1.2 * rise + .29, -.97 + .47 * j, snow)
      }
    }

    // Round attic window and a wreath with a ribbon over the door.
    const attic = 3.14 + .25 * rise
    place(new THREE.TorusGeometry(.56, .11, 5, 18), 0, attic, 1.58, cream)
    const rim = (i: number) => at(.53 * Math.cos(i * Math.PI / 9), attic + .53 * Math.sin(i * Math.PI / 9), 1.58)
    for (let j = 0; j < 18; j++) {
      for (const p of [at(0, attic, 1.58), rim(j), rim(j + 1)]) lamps.panes.push(p.x, p.y, p.z)
    }
    box(0, attic, 1.62, .087, 1, .07, timber)
    box(0, attic, 1.62, 1, .087, .07, timber)
    lamps.light(at(0, attic, 1.68), s * 2.55, .69)
    box(0, 1.26, 1.55, 1.27, 2.49, .14, cream)
    box(0, 1.22, 1.64, 1.02, 2.29, .12, spruce)
    place(new THREE.TorusGeometry(.34, .118, 6, 14), 0, 1.61, 1.76, 0x3f994a)
    for (const dir of [-1, 1]) box(.13 * dir, 1.97, 1.89, .32, .21, .15, 0xff2632, dir * .3)
    art.pebble(at(.36, 1, 1.72), .087 * s, .087 * s, .087 * s, 0xffc348)
    lamps.light(at(0, .23, 2.1), s * 3.7, .42, true)

    const chimney = Math.sign(yaw) * 1.33
    box(chimney, ridge - .55, -.68, .69, 2.6, .71, 0xbc4536)
    box(chimney, ridge + .69, -.68, .89, .21, .9, timber)
    place(new THREE.BufferGeometry().copy(chimneyCap), chimney, ridge + .89, -.68, snow)
    box(chimney, ridge + 1.04, -.68, .46, .04, .44, 0x48312f)
  }

  cabin(3.02, -21.7, .15, 1, 0xe3273c, 2.68)
  cabin(8.35, -21.95, -.24, .81, 0xba183c, 2.06)
  cabin(-22.06, 8.84, .47, 1, 0xd81c33, 2.2)
  cabin(17.5, 11.55, -.49, .86, 0xf0392b, 2.54)
}
