import { islandAt, shelfDepth, shelfMargin, type Island, type Point } from './archipelago.ts'
import { hash, noise } from './noise.ts'
import { stiltFootprints } from './stilts.ts'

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
function pointOfInterest(landmark: Landmark, x: number, z: number, key: string): Place {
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
  return { key, seed, x, z, radius, coast, height, landmark, sites: [], rocks: [] }
}

export function placesAt(i: number, j: number): Place[] {
  const island = islandAt(i,j)
  if (!island) return []
  if (i === 0 && j === 0) return [
    island,
    pointOfInterest('lighthouse', -42, -11, 'home/light'),
    pointOfInterest('arch', 1.7, 59, 'home/arch'),
    pointOfInterest('village', 70, -15, 'home/village'),
    pointOfInterest('dolphins', 40, 41, 'home/pod'),
  ]
  // Further out, replace a fraction of landfalls with open-water encounters.
  // Empty cells stay empty, leaving long open stretches between sights.
  const roll = hash(i+271, j-41) / 4294967296
  if (roll >= .36 || Math.abs(i) + Math.abs(j) <= 1) return [island]
  const kind = roll < .13 ? 'dolphins' : roll < .22 ? 'arch' : roll < .30 ? 'lighthouse' : 'village'
  return [pointOfInterest(kind, island.x, island.z, island.key)]
}

export function regionAt(x: number, z: number, nearby: Place[]) {
  let label = '远洋海域', closest = Infinity
  for (const place of nearby) {
    const d = Math.hypot(x-place.x, z-place.z)
    if (place.landmark && d < closest && d < 23) {
      label = names[place.landmark]
      closest = d
    } else if (!place.landmark && d < place.radius - 14 && closest === Infinity) {
      label = place.pier ? '月牙环礁' : '浅礁海域'
    }
  }
  return label
}
