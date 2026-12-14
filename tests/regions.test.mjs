import test from 'node:test'
import assert from 'node:assert/strict'
import { cellSize, chainAt, zones, approaches } from '../src/regions.ts'
import { placesAt, regionalStart, regionAt, names } from '../src/places.ts'
import { createStacks } from '../src/stacks.ts'
import { createMangroves } from '../src/mangroves.ts'

test('chains leave room for channels, even at a cell boundary', () => {
  const seen = new Set(), types = new Set()
  let empty = 0, lone = 0, groups = 0
  for (let i=-24; i<=24; i++) for (let j=-24; j<=24; j++) {
    const chain = chainAt(i,j)
    if (!chain.length) empty++
    else if (chain.length === 1) lone++
    else groups++
    for (const [k,p] of chain.entries()) {
      types.add(p.zone)
      assert.equal(p.zone,chain[0].zone)
      assert.ok(!seen.has(p.key))
      seen.add(p.key)
      assert.ok(Math.max(Math.abs(p.x-i*cellSize),Math.abs(p.z-j*cellSize)) <= cellSize/2-44)
      for (const q of chain.slice(0,k)) assert.ok(Math.hypot(q.x-p.x,q.z-p.z)>=80)
    }
    assert.deepEqual(chain,chainAt(i,j))
  }
  assert.deepEqual(types,new Set(Object.keys(zones)))
  assert.ok(empty>350 && lone>70 && groups>1000)
})

test('open water predominates without losing reachable island chains', () => {
  const places = []
  const radius = Math.ceil(2700/cellSize)
  for (let i=-radius; i<=radius; i++) for (let j=-radius; j<=radius; j++) {
    places.push(...placesAt(i,j).filter(p=>p.landmark!=='dolphins'))
  }
  // 5 km square, one sample per 20 m. Measure clearance from centres, not land area.
  let open = 0, count = 0
  for (let x=-2490; x<2500; x+=20) for (let z=-2490; z<2500; z+=20) {
    count++
    if (!places.some(p=>(p.x-x)**2+(p.z-z)**2<=75**2)) open++
  }
  assert.ok(open/count>.73 && open/count<.9)
  // South of the arch, a clear run before reaching the coral bank.
  for (let z=136; z<300; z+=2) {
    assert.ok(places.every(p=>Math.hypot(p.x-2,p.z-z)>75))
    if (z>=176 && z<=270) assert.equal(regionAt(2,z,places),'深蓝外洋')
  }
})

test('all regional departures use the same navigable world, with stable local names', () => {
  const home = placesAt(0,0)
  assert.equal(regionAt(0,0,home),'月牙环礁')
  for (const p of home.slice(1)) assert.equal(regionAt(p.x,p.z,home),names[p.landmark])
  assert.equal(regionalStart('constructor'),undefined)
  for (const [zone, cell] of Object.entries(approaches)) {
    const {x,z} = regionalStart(zone)
    const places = placesAt(...cell)
    assert.equal(regionAt(x,z,places),zones[zone])
    assert.ok(places.every(p=>p.coast(x-p.x,z-p.z)>4))
    assert.ok(Math.hypot(x,z)<550)
    assert.deepEqual(places.map(p=>p.key),chainAt(...cell).map(p=>p.key))
  }
})

test('rock formations and root canopies are repeatable and stay inside the shadow volume', () => {
  for (const [zone,build] of [['stacks',createStacks],['mangroves',createMangroves]]) {
    const isle = placesAt(...approaches[zone])[0]
    const vertices = () => build(isle).children[0].geometry.getAttribute('position').array
    const points = vertices()
    assert.ok(points.length>3000)
    assert.deepEqual(points,vertices())
    for (let i=0; i<points.length; i+=3) {
      assert.ok(points[i+1]<15 && points[i+1]>-4)
      assert.ok(isle.coast(points[i],points[i+2])<1.6)
    }
  }
})
