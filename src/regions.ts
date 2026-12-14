import { hash, noise, randomFrom } from './noise.ts'

export const cellSize = 420
export const zones = {
  tropics: '热带群岛',
  coral: '珊瑚浅海',
  stacks: '岩柱海域',
  mangroves: '红树林海湾',
}
export type Zone = keyof typeof zones
export const approaches: Record<Zone, [number, number]> = {
  tropics: [0, -1], coral: [0, 1], stacks: [-1, 0], mangroves: [1, 0],
}

export interface Site {
  x: number
  z: number
  key: string
  seed: number
  zone: Zone
  angle: number
  primary: boolean
}

// Broad banks and ocean basins, then warm/cool and exposed/sheltered coasts.
// The first four passages always lead to four different kinds of shoreline.
function bank(i: number, j: number): Zone | undefined {
  for (const zone of Object.keys(approaches) as Zone[]) {
    const [x,z] = approaches[zone]
    if (i===x && j===z) return zone
  }
  if (noise(i*.67+32, j*.67-73) < -.31) return
  const warm = noise(i*.49-15, j*.49+87) > 0
  const sheltered = noise(i*.57+36, j*.57+28) > 0
  return warm ? (sheltered ? 'mangroves' : 'tropics') : (sheltered ? 'coral' : 'stacks')
}

// A cell owns a whole curved chain. Rotate it before translating its bounding
// box, so even neighbouring cells leave a channel and don't need each other's state.
export function chainAt(i: number, j: number): Site[] {
  const key = i + '/' + j
  if (!i && !j) return [{ key, x:0, z:0, seed:357, angle:0, zone:'tropics', primary:true }]
  const zone = bank(i,j)
  if (!zone) return []
  const rand = randomFrom(hash(i,j) ^ 0x3c87d3ab)
  const approach = Math.abs(i) + Math.abs(j) === 1
  const count = approach ? 4 : rand() < .12 ? 1 : 2 + Math.floor(rand()*4)
  const angle = approach ? Math.atan2(i,-j) + (rand()-.5)*.6 : rand()*Math.PI*2
  const bend = (rand() < .5 ? -1 : 1) * (.35 + rand()*.43)
  const chain: Site[] = []
  for (let k=0; k<count; k++) {
    const side = k % 2 ? 1 : -1
    const step = Math.ceil(k/2)
    const prev = chain[Math.max(0,k-2)]
    const turn = angle + side * (step - .5) * bend
    const spacing = side * (83 + rand()*19)
    const x = prev ? prev.x + Math.cos(turn)*spacing : 0
    const z = prev ? prev.z + Math.sin(turn)*spacing : 0
    if (chain.some(p => Math.hypot(p.x-x,p.z-z) < 81 ||
      Math.abs(p.x-x)>cellSize-88 || Math.abs(p.z-z)>cellSize-88)) break
    chain.push({ x,z, key:key+'/'+k, seed:hash(i*7+k,j), zone, primary:k===0,
      angle:turn + (rand()-.5)*1.1 })
  }
  function origin(index: number, offsets: number[]) {
    const margin = cellSize/2 - 44
    const low = -margin - Math.min(...offsets)
    const high = margin - Math.max(...offsets)
    return index*cellSize + low + rand()*(high-low)
  }
  const x = origin(i,chain.map(p=>p.x)), z = origin(j,chain.map(p=>p.z))
  for (const p of chain) {
    p.x += x
    p.z += z
  }
  return chain
}
