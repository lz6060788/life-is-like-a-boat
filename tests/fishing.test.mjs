import test from 'node:test'
import assert from 'node:assert/strict'
import { castPoint, fishingLine, windowSeconds } from '../src/fishing/line.ts'
import { choose, mass, weigh } from '../src/fishing/species.ts'
import { catchLog } from '../src/fishing/log.ts'
import { randomFrom } from '../src/noise.ts'
import { launch } from '../src/sailing.ts'
import { depthSampler } from '../src/wildlife/habitat.ts'
import { worldPlaces } from '../src/places.ts'

test('one press casts, one press during the bite lands exactly one animal', () => {
  const line = fishingLine(() => .25)
  assert.equal(line.press(),false)
  assert.equal(line.stage,'cast')
  line.tick(.72)
  assert.equal(line.stage,'wait')
  line.tick(3)
  assert.equal(line.stage,'nibble')
  line.tick(1)
  assert.equal(line.stage,'bite')
  line.tick(0)
  assert.ok(line.press())
  assert.equal(line.stage,'reel')
  assert.equal(line.press(),false)
  line.tick(.7)
  assert.equal(line.stage,'idle')
})

test('early, late and cancelled casts never award a catch', () => {
  const line = fishingLine(() => 0)
  line.press()
  line.tick(2.8)
  assert.equal(line.press(),false)
  assert.equal(line.stage,'miss')
  line.tick(1)
  line.press()
  line.tick(.65+2+1+windowSeconds+.01)
  assert.equal(line.stage,'miss')
  assert.equal(line.press(),false)
  line.reset()
  line.tick(30)
  assert.equal(line.stage,'idle')
})

test('cast to unobstructed water and switch sides near shore', () => {
  const depth = depthSampler(worldPlaces)
  const b = launch()
  const p = castPoint(b,depth)
  assert.ok(depth(p.x,p.z) > .2)
  assert.ok(castPoint({...b,x:0,yaw:0},x => x < 0 ? 2 : 0).x < 0)
  assert.equal(castPoint(b,()=>0),undefined)
})

test('weighted selection and a bounded bell curve in whole grams', () => {
  const spec = {min:100,mean:500,max:900,sd:100,weight:1}
  const common = {...spec,weight:3}
  assert.equal(choose([spec,common],()=>.249),spec)
  assert.equal(choose([spec,common],()=>.25),common)
  const random = randomFrom(19)
  let sum=0, central=0
  for (let i=0;i<20000;i++) {
    const g=weigh(spec,random)
    assert.ok(Number.isInteger(g) && g>=spec.min && g<=spec.max)
    sum+=g
    central+=Number(Math.abs(g-500)<=100)
  }
  assert.ok(Math.abs(sum/20000-500)<3)
  assert.ok(central>13000 && central<14200)
  assert.equal(mass(999),'999 g')
  assert.equal(mass(3421),'3.421 kg')
})

const item = { id:'octopus', grams:640, at:1234567890, hour:18.4, x:21, z:-15, region:'月牙环礁' }
test('save each catch and prompt only for a strictly heavier personal record', () => {
  const map = new Map()
  const storage = { getItem:k=>map.get(k), setItem:(k,v)=>map.set(k,v) }
  const log = catchLog(storage)
  assert.deepEqual(log.add(item),{first:true,record:false,previous:undefined,saved:true})
  assert.ok(!log.add(item).record)
  assert.ok(log.add({...item,grams:641}).record)
  assert.ok(log.add({...item,id:'squid'}).first)
  assert.ok(!log.add({...item,grams:550}).record)
  const saved=catchLog(storage).summary(item.id)
  assert.equal(saved.count,4)
  assert.equal(saved.best.grams,641)
  assert.equal(saved.latest.grams,550)
  assert.equal(saved.latest.region,item.region)
  assert.equal(saved.latest.hour,item.hour)
})
test('blocked or corrupt storage preserves new records for this session', () => {
  for(const storage of [undefined,{getItem:()=>'{',setItem:()=>assert.fail()},
    {getItem:()=>null,setItem:()=>{throw Error('quota')}}]) {
    const log=catchLog(storage)
    assert.equal(log.add(item).saved,false)
    log.refresh()
    assert.ok(log.add({...item,grams:710}).record)
    assert.equal(log.summary(item.id).count,2)
  }
})
