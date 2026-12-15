import test from 'node:test'
import assert from 'node:assert/strict'
import { Group } from 'three'
import { fish } from '../src/fishing/fish.ts'
import { invertebrates } from '../src/fishing/invertebrates.ts'
import { durations } from '../src/fishing/line.ts'
import { createRig } from '../src/fishing/rig.ts'
import { choose, weigh } from '../src/fishing/species.ts'
import { randomFrom } from '../src/noise.ts'

test('all species have distinct portraits, reachable tickets and usable weights', () => {
  const pool=[...fish,...invertebrates]
  assert.ok(pool.length>=60)
  const rng=randomFrom(423)
  for (const k of ['id','name','icon']) assert.equal(new Set(pool.map(s=>s[k])).size,pool.length)
  const total=pool.reduce((sum,s)=>sum+s.weight,0)
  let ticket=0
  for(const s of pool) {
    assert.ok(s.group && s.description && s.weight>0,s.name)
    assert.ok(s.min>0 && s.mean>s.min && s.max>s.mean && s.sd>0,s.name)
    assert.ok([s.min,s.mean,s.sd,s.max].every(Number.isSafeInteger),s.name)
    assert.match(s.icon,/<svg[^>]+viewBox=/)
    assert.doesNotMatch(s.icon,/NaN|undefined|<script|<image/)
    assert.equal(choose(pool,()=>(ticket+s.weight/2)/total),s)
    ticket+=s.weight
    for(let i=0;i<150;i++) {
      const grams=weigh(s,rng)
      assert.ok(grams>=s.min && grams<=s.max,s.name)
    }
  }
})

test('one fishing rig serves both sides, every stage and repeated casts', () => {
  const boat=new Group(), rig=createRig()
  boat.position.set(-75,.11,60)
  for(const side of [-1,1]) {
    const target={x:-75+4*side,z:59}
    for(const [stage,duration] of Object.entries(durations)) {
      const age=(duration===Infinity?0:duration||2)*.72
      rig.update(boat,target,stage,age,56,side<0?.29:1.68)
      assert.equal(rig.root.visible,stage!=='idle')
      rig.root.updateMatrixWorld(true)
      rig.root.traverse(obj=>{
        assert.ok(obj.matrixWorld.elements.every(Number.isFinite))
        if(obj.isMesh) assert.ok(obj.geometry.attributes.position.array.every(Number.isFinite))
      })
    }
  }
})
