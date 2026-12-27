import test from 'node:test'
import assert from 'node:assert/strict'
import { themeSwitch } from '../src/theme.ts'

test('a new voyage restores manual choices, while a theme link only previews them', () => {
  const data = new Map()
  const host = {localStorage: {
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
  }}
  let active
  function open(preset, expected) {
    const toggle = themeSwitch(host, preset, enabled => { active = enabled })
    assert.equal(active, expected)
    return toggle
  }
  const enable = open(null, false)
  assert.equal(data.size, 0)
  enable()
  open(null, true)
  open('classic', false)
  open('unknown', true)
  const disable = open(null, true)
  disable()
  open('christmas', true)
  open(null, false)
  assert.equal(data.size, 1)
})

test('blocked storage and a full quota both allow switching during the voyage', () => {
  for (const host of [
    {get localStorage() { throw new Error('blocked') }},
    {localStorage: {getItem: () => 'unknown', setItem() { throw new Error('full') }}},
  ]) {
    const states = []
    const toggle = themeSwitch(host, null, enabled => states.push(enabled))
    toggle()
    toggle()
    assert.deepEqual(states, [false, true, false])
  }
})
