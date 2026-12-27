import test from 'node:test'
import assert from 'node:assert/strict'
import { questions, applyAnswers } from '../server/dialogue.js'
import { recognize } from '../server/recognition.js'
import { statedTotal } from '../src/photo-cues.js'
import { reviewOrder, mergeScan, alternatives } from '../src/estimate.js'
import { byId } from '../src/nutrition.js'

test('explicit meal weight is distinct from ingredient weights and diameters', () => {
  assert.equal(statedTotal('Общая масса 235,5 г, рис 130 г'), 235.5)
  assert.equal(statedTotal('net weight: 312.4 grams'), 312.4)
  for (const s of [
    'рис 150 г, масло 5 г',
    'общий вес 23000 г',
    'Вес порции 18 см',
    'общий вес 1.25 г',
    'масло 5 г',
  ])
    assert.equal(statedTotal(s), undefined)
})
test('follow-up priority reflects sauce and weight impact, explicit preparation wins', () => {
  const images = ['a', 'b']
  const ask = (items, note = '') =>
    questions(recognize({ items }, { images }), 'none', { images, note }).map(
      (q) => q.kind,
    )
  assert.deepEqual(ask([{ description: 'cucumber', grams: 80 }]), [])
  assert.deepEqual(ask([{ description: 'almonds', grams: 35 }]), ['total'])
  const sauce = { description: 'creamy sauce', grams: 40, uncertain: true }
  const rice = { description: 'white rice', grams: 110 }
  assert.equal(ask([rice, sauce])[0], 'sauce')
  assert.equal(ask([{ ...rice, grams: 650 }, sauce])[0], 'total')
  const breast = { description: 'chicken breast', grams: 160 }
  assert.ok(ask([breast]).includes('preparation'))
  assert.deepEqual(ask([breast], 'куриная грудка запечённая 160 г'), [])
  const answer = applyAnswers({ items: [breast, rice] }, [
    { kind: 'preparation', value: 'stewed' },
  ])
  assert.equal(answer.items[0].id, '171478')
  assert.equal(answer.items[0].grams, 160)
  assert.equal(answer.items[1], rice)
})
test('repeat recognition keeps exclusions, new aliases require confirmation', () => {
  const missing = { key: 'sliced sausage', estimate: true }
  const sure = { id: '171477', n: [165], clarity: 'high', estimate: true }
  const check = { id: '169757', n: [130], clarity: 'low', estimate: true }
  assert.deepEqual(reviewOrder([sure, check, missing]), [missing, check, sure])
  assert.deepEqual(
    mergeScan([], [check, sure, missing], true, [
      { originalId: check.id },
      missing,
    ]),
    [sure],
  )
  for (const id of alternatives(missing.key)) assert.ok(byId[id])
  const data = { items: [{ description: 'orange segment', grams: 28 }] }
  assert.equal(recognize(data, { images: ['a'] }).items[0].id, undefined)
  assert.equal(
    recognize(data, { images: ['a'], extended: true }).items[0].id,
    '169097',
  )
})
