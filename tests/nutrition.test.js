import test from 'node:test'
import assert from 'node:assert/strict'
import {
  sum,
  byId,
  foods,
  line,
  range,
  targets,
  parseText,
  recipe,
  daysFor,
} from '../src/nutrition.js'
const near = (x, v) => assert.ok(Math.abs(x - v) < 1e-8, x + ' != ' + v)
test('USDA raw and prepared references remain distinct', () => {
  assert.equal(foods.length, 7793)
  assert.deepEqual(
    [171077, 171477, 169756, 169757].map((id) => byId[id].n[0]),
    [120, 165, 365, 130],
  )
})
test('known masses: 120 g roast chicken, 150 g cooked rice, 10 g olive oil', () => {
  const meal = parseText('Рис 150 г, курица 120 г, оливковое масло 10 г', foods)
  assert.deepEqual(
    meal.map((x) => +x.id),
    [169757, 171477, 171413],
  )
  const result = sum(meal)
  ;[481.4, 41.259, 14.704, 42.255].forEach((v, i) => near(result[i], v))
  const r = recipe(meal, 250, 2)
  near(r.portion[0], 240.7)
  near(r.n[0], 192.56)
  near(r.grams, 125)
  assert.throws(() => recipe(meal, 0, 1))
})
test('decimal grams and energy range', () => {
  const [rice] = parseText('rice 120,5 g', foods)
  near(sum([rice])[0], 156.65)
  const bounds = range([
    { ...rice, low: 80, high: 160 },
    line(byId[171477], 100),
  ])
  assert.deepEqual(bounds, [269, 373])
})
test('partial metadata remains unknown and missing days do not dilute averages', () => {
  const items = [line(byId[171688], 100), { g: 100, n: [20, 1, 1, 1] }]
  assert.equal(sum(items)[4], null)
  const days = daysFor('2024-03-01', 2, [
    { day: '2024-02-29', kind: 'entry', items, slot: 0 },
  ])
  assert.equal(days[0].n[0], 72)
  assert.equal(days[1].n[0], null)
})
test('adult estimates and safeguards', () => {
  const p = { age: 30, height: 180, weight: 75, activity: 1.4, sex: 'm' }
  assert.equal(targets(p)[0], 2422)
  assert.equal(targets({ ...p, age: 17 }), null)
  assert.equal(targets({ ...p, special: true }), null)
  assert.equal(targets({ ...p, weight: 60, goal: 'lose' }), null)
})
