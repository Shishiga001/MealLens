import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { byId, search, line, shift, sum } from '../src/nutrition.js'
import { portionItems, tracedMass, measures } from '../src/estimate.js'
import { readBackup } from '../src/backup.js'
import { distribute, pack, unpack } from '../src/menu.js'
import { maintenance, lineFit, trendsByDay } from '../src/insights.js'
import { identify } from '../server/recognition.js'
test('measured dimensions use the displayed aspect and only a known density', () => {
  const pts = [
    [0, 0],
    [0.5, 0],
    [0, 0],
    [0.5, 0],
    [0.5, 0.5],
    [0, 0.5],
  ]
  const m = tracedMass('169757', pts, 2, 10, 3)
  assert.equal(m.area, 50)
  assert.equal(m.volume, 150)
  assert.equal(m.grams, 100)
  assert.equal(tracedMass('169757', pts, 2, 20, 3).grams, 400)
  assert.equal(tracedMass('169757', pts.slice(0, 4), 2, 20, 3), undefined)
  assert.equal(tracedMass('99999', pts, 2, 10, 3), undefined)
  assert.ok(measures('169757').some((x) => x[0] === 200 && x[2] === 133.3))
})
test('search correction is opt-in and dictionary values exist', () => {
  assert.equal(search('банна', undefined, true)[0].id, '173944')
  assert.equal(search('банна').length, 0)
  assert.equal(search('КУРА')[0].id, '171477')
  for (const name of [
    'roasted chicken leg',
    'cashew',
    'cooked barley',
    'mixed nuts',
    'pita',
    'cooked white beans',
    'roasted chicken drumstick',
  ])
    assert.ok(byId[identify(name)], name)
  assert.equal(identify('chicken leg with rice'), undefined)
})
const meals = [171477, 169757, 173944, 171705].map((id, idx) => {
  const items = [line(byId[id], 210)]
  return { items, values: sum(items), idx, score: 1 }
})
test('menu accounts for logged food, filters unavailable dishes and preserves pins', () => {
  const target = [2000, 110, 64, 246],
    pin = { ...meals[0], pin: true, factor: 1 }
  const picked = distribute(meals, target, [950, 46, 22, 121], 3, [pin])
  assert.equal(picked.length, 3)
  assert.equal(picked[0], pin)
  assert.ok(sum(picked.flatMap((r) => r.items))[0] <= 1050)
  assert.equal(distribute(meals, target, [2100, 10, 12, 100], 2).length, 0)
  const plan = pack('2026-04-04', picked, 'rice', true)
  const result = unpack(plan, meals.slice(1))
  assert.equal(result.length, 2)
  assert.deepEqual(
    result.map((r) => r.values),
    picked.slice(1).map((r) => r.values),
  )
  assert.ok(
    readBackup(
      JSON.stringify({
        version: 1,
        records: [{ ...plan, id: 'plan:' + plan.day }],
      }),
    ),
  )
})
test('weekly trend ignores missing values, experiment requires stable, densely logged weight', () => {
  const day = '2026-06-07'
  const p = {
    age: 31,
    started: '2026-01-01',
    calculation: { tdee: 2100, floor: 1700, ceiling: 2400 },
  }
  const log = Array.from({ length: 42 }, (_, i) => {
    const date = shift(day, -i - 1)
    return [
      { day: date, kind: 'measure', weight: 81 + (i % 2) * 0.1 },
      ...[0, 1].map((slot) => ({
        day: date,
        kind: 'entry',
        slot,
        items: [{ g: 100, n: [1027, 30, 44, 130] }],
      })),
    ]
  }).flat()
  assert.equal(maintenance(log, day, p), 2050)
  assert.equal(maintenance(log.slice(2), day, p), null)
  assert.equal(maintenance(log, day, { ...p, special: true }), null)
  assert.equal(
    maintenance(
      log.map((x, i) => (x.weight ? { ...x, weight: 80 + i / 40 } : x)),
      day,
      p,
    ),
    null,
  )
  assert.equal(lineFit([80, null, 79]).slope, -0.5)
  const stats = trendsByDay([
    { slots: 1, n: [810, 30, 20, 40, null, 0, 1], minutes: 0 },
  ])
  assert.equal(stats.nutrients[0].mean, null)
  assert.equal(stats.activity[1].days, 1)
})
test('backup rejects unsafe, malformed and duplicated entries before mutation', () => {
  const water = { id: randomUUID(), day: '2026-06-01', kind: 'water', ml: 250 }
  const read = (records) => readBackup(JSON.stringify({ version: 1, records }))
  assert.equal(read([water])[0][1].ml, 250)
  for (const x of [
    [water, water],
    [{ ...water, id: 'profile' }],
    [{ ...water, ml: 8000 }],
    [{ ...water, constructor: {} }],
  ])
    assert.throws(() => read(x))
})
test('proportional meal edit preserves net grams and rejects vanishing ingredients', () => {
  const thirds = [
    line(byId[171477], 10),
    line(byId[169757], 10),
    line(byId[171413], 10),
  ]
  assert.deepEqual(
    portionItems(thirds, 100).map((x) => x.g),
    [33.3, 33.4, 33.3],
  )
  assert.equal(portionItems(thirds, 0.2), null)
  assert.equal(portionItems(thirds, 2.24), null)
})
