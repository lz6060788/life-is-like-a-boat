import { makeHome, makeIsland, shelfDepth, shelfMargin, type Island, type Point } from './archipelago.ts'
import { approaches, islands, type IslandId, type Zone } from './regions.ts'
import { hash, noise } from './noise.ts'
import { stiltFootprints } from './stilts.ts'
import { wonders } from './wonders/banks.ts'

export const names = {
  lighthouse: '礁岩灯塔',
  arch: '潮门石拱',
  village: '水上渔村',
  dolphins: '海豚水道',
}
export type Landmark = keyof typeof names

export interface Place extends Island {
  landmark?: Landmark
  coral?: Point[]
}

// Local reefs have their own depth fields, independent of the regular island
// generator. Decks and rock pillars obstruct hulls but never dam the passage.
function pointOfInterest(landmark: Landmark, x: number, z: number, key: string, zone: Zone = 'tropics'): Place {
  const seed = hash(Math.round(x), Math.round(z))
  const size = { lighthouse: 4, village: 8, arch: 10, dolphins: 18 }[landmark]
  const radius = landmark === 'dolphins' ? size : size + shelfMargin
  const coast = (u: number, v: number) => {
    switch (landmark) {
      case 'lighthouse': return Math.hypot(u,v) - 3.91
      case 'arch': return Math.hypot(Math.abs(u) - 7,v) - 2.85
      case 'dolphins': return 30
      case 'village': {
        let d = Infinity
        for (const p of stiltFootprints) d = Math.min(d, Math.hypot(u-p.x, v-p.z) - p.radius)
        return d
      }
    }
  }
  const height = (u: number, v: number) => {
    if (landmark === 'dolphins') return -13
    const village = landmark === 'village'
    const d = village ? Math.hypot(Math.max(0, Math.abs(u)-5), v) - 3 : coast(u,v)
    const shoal = Math.max(0, d + 1.18 * noise(u*.31,v*.22) + .65 * noise(u*.13,v*.24))
    return -(village ? .94 : .27) - shelfDepth(shoal, u+x, v+z, 1)
  }
  return { key, label:names[landmark], seed, x, z, zone, radius, coast, height, landmark, sites: [], rocks: [] }
}

// All navigation and habitat queries share these descriptors. Only the
// relatively expensive 3D meshes are built and released with the camera.
export const homePlaces: Place[] = [
  makeHome(),
  pointOfInterest('lighthouse', -42, -11, 'home/light'),
  pointOfInterest('arch', 1.7, 59, 'home/arch'),
  pointOfInterest('village', 70, -15, 'home/village'),
  pointOfInterest('dolphins', 40, 41, 'home/pod'),
]
export const worldPlaces: Place[] = [
  ...homePlaces,
  ...(Object.keys(islands) as IslandId[]).map(makeIsland),
]

export function regionAt(x:number,z:number) {
  for (const w of wonders) {
    if(w.key==='falls' && Math.hypot(x-w.boat.x,z-w.boat.z)<8) return w.label
    if(Math.hypot(x-w.x,z-w.z)<(w.key==='falls'?6:w.span*.48)) return w.label
  }
  let label = '深蓝外洋', closest = 68
  for (const p of worldPlaces) {
    const d = Math.hypot(x-p.x,z-p.z)
    if (p.landmark && d<23) return p.label
    if (p.landmark || d>=closest) continue
    label = p.label
    closest = d
  }
  return label
}

export function regionalStart(name:string|null) {
  if (!name) return
  const key = Object.hasOwn(approaches,name) ? approaches[name as Zone] : name
  if (!Object.hasOwn(islands,key)) return
  const {x,z} = islands[key as IslandId]
  return {x,z:z+34,yaw:0}
}
