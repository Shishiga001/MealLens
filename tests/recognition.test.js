import test from 'node:test'
import assert from 'node:assert/strict'
import { recognize, identify } from '../server/recognition.js'
import {
  candidate,
  previousCorrection,
  remember,
  chooseMass,
  chooseFood,
  rescale,
  platePortion,
  mergeScan,
} from '../src/estimate.js'
import { byId, foods, line, mass, sum, range } from '../src/nutrition.js'
import { batch } from '../server/records.js'
import { alternatives } from '../src/estimate.js'
test('mixed ingredients require user selection, alternatives exist in the database', () => {
  const names = [
    'berries (blackberries, blueberries)',
    'chicken with rice',
    'sliced meat',
    'salad with cheese',
  ]
  for (const name of names) {
    assert.equal(identify(name), undefined)
    assert.ok(alternatives(name).length > 0)
    for (const id of alternatives(name)) assert.ok(byId[id])
  }
})
const item = (id, grams) =>
  candidate(
    { id: String(id), grams, description: byId[id].en, clarity: 'medium' },
    foods,
  )
test('distinct preparation and conservative mappings', () => {
  for (const [text, id] of [
    ['raw brown rice', 169703],
    ['cooked brown rice', 169704],
    ['fried egg', 173423],
    ['raw chicken breast', 171077],
    ['raw shrimp', 174210],
    ['breaded chicken', 171475],
    ['pan fried chicken', 171078],
    ['boiled potato', 170440],
    ['oven baked potato', 170093],
    ['tomato sauce', 171192],
    ['olive oil', 171413],
  ])
    assert.equal(identify(text), String(id), text)
  for (const text of [
    'chicken with rice',
    'egg whites',
    'rice noodles',
    'orange food',
    'salmon salad',
    'unknown',
    'fried rice',
    'chicken soup',
    'raw chicken drumstick',
  ])
    assert.equal(identify(text), undefined, text)
})
test('two views refer to one meal, ignore plates and zero portions, preserve unknowns', () => {
  const response = {
    items: [
      { description: 'boiled egg', wholePieces: 2, grams: 80 },
      { description: 'eggs', grams: 90 },
      { description: 'paper plate', grams: 14 },
      { description: 'blueberry', grams: 0 },
      { description: 'unidentified stew', grams: 40 },
    ],
  }
  const { items } = recognize(response, { images: ['a', 'b'] })
  assert.equal(items.length, 2)
  assert.equal(items[0].grams, 100)
  assert.equal(items[1].id, undefined)
  assert.equal(items[1].clarity, 'low')
  assert.equal(
    recognize(response, { images: ['a'], note: '80 г' }).items[0].grams,
    80,
  )
  assert.equal(sum(items.map((x) => candidate(x, foods)))[0], null)
})
test('plate volume is optional, uses a USDA cup and squares known diameter', () => {
  const geom = { area: 25, height: 2, diameter: 24 }
  const rice = platePortion(169757, geom)
  assert.equal(rice.cup, 158)
  assert.equal(rice.grams, 151)
  assert.equal(platePortion(169757, { ...geom, diameter: 12 }).grams, 38)
  for (const k of Object.keys(geom))
    assert.equal(platePortion(169757, { ...geom, [k]: 0 }), undefined)
  assert.equal(platePortion(99999, geom), undefined)
})
test('weighed total preserves measured ingredients and extras, no false correction of grams', () => {
  const chicken = chooseMass(item(171477, 140), 120),
    rice = item(169757, 90)
  const oil = line(byId[171413], 10)
  const mix = [chicken, rice, oil]
  const weighed = rescale(mix, 280)
  assert.deepEqual(
    weighed.map((x) => x.g),
    [120, 150, 10],
  )
  assert.equal(sum(weighed)[0], 481.4)
  assert.equal(rescale(mix, 130), undefined)
  const split = rescale([rice, rice, rice, oil], 190.1)
  assert.equal(mass(split), 190.1)
  assert.equal(split[0].massEdited, false)
  assert.equal(range([chicken])[0], range([chicken])[1])
  assert.equal(chooseFood(chicken, byId[171077]).g, 120)
})
test('memory uses the last five explicit corrections and replaces edits to same entry', () => {
  const x = item(169757, 100)
  let all = []
  for (let i = 0; i < 6; i++) {
    const { data } = remember(
      chooseMass(x, [90, 115, 130, 110, 120, 700][i]),
      all,
      'entry' + i,
    )
    all = [{ ...data, id: 'memo' }]
  }
  assert.equal(previousCorrection(x, all, foods).g, 120)
  const { data } = remember(chooseMass(x, 125), all, 'entry5')
  assert.equal(data.samples.length, 5)
  assert.equal(data.samples.at(-1).g, 125)
  assert.equal(x.g, 100)
  const match = remember(chooseFood(x, byId[169704]), all, 'other')
  assert.equal(previousCorrection(x, [match.data], foods).g, null)
  assert.equal(previousCorrection(x, [match.data], []), undefined)
  assert.ok(
    batch.safeParse({
      cursor: 0,
      changes: [{ id: 'm', base: 0, op: crypto.randomUUID(), data }],
    }).success,
  )
})
test('re-analysis keeps manual corrections and avoids duplicates', () => {
  const rice = { ...item(169757, 100), fromPhoto: true }
  const corrected = chooseMass(chooseFood(rice, byId[169704]), 140)
  const next = mergeScan(
    [corrected, line(byId[171413], 10)],
    [rice, item(171413, 10), item(171477, 200)],
    true,
  )
  assert.deepEqual(
    next.map((x) => x.g),
    [140, 10, 200],
  )
  assert.equal(next[0].id, '169704')
})
