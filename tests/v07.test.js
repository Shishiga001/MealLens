import { lookupBarcode } from '../server/barcode.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { validCode, packageFromOFF, perHundred } from '../src/packaging.js'
import {
  quickFoods,
  scaleRecipe,
  canRepeat,
  portionWeight,
} from '../src/quick.js'
import { recipe, search, line, sum } from '../src/nutrition.js'
import { readBackup } from '../src/backup.js'
import { chooseFood } from '../src/estimate.js'
test('EAN, UPC and GTIN check digit, length and leading zero', () => {
  for (const c of [
    '3017620422003',
    '96385074',
    '036000291452',
    '10012345000017',
  ]) {
    assert.ok(validCode(c), c)
    assert.ok(!validCode(c.slice(0, -1) + ((+c.at(-1) + 1) % 10)))
  }
  for (const c of [
    null,
    123,
    '00000000',
    '123456789',
    '9638 5074',
    '03600029145A',
  ])
    assert.ok(!validCode(c))
})
test('Keep nutrients missing from the package unknown and reject invalid portions', () => {
  const a = [100, 5, 4, 11, '', 1, 0.2]
  assert.deepEqual(perHundred(a, 50), [200, 10, 8, 22, null, 2, 0.4])
  assert.ok(Math.abs(perHundred([418.4, 5, 4, 11], 50, true)[0] - 200) < 1e-10)
  for (const v of [0, '', -1, 20001, NaN]) assert.equal(perHundred(a, v), null)
  for (const v of [
    [100, null, 2, 3],
    [2, 1, -1, 0],
    [900, 60, 35, 16],
    [1000, 1, 1, 2],
  ])
    assert.equal(perHundred(v), null)
  const product = {
    nutriments: {
      'energy-kcal_serving': '100',
      proteins_serving: 5,
      fat_serving: 4,
      carbohydrates_serving: 11,
      sugars_serving: 1,
      salt_serving: 0.2,
    },
    serving_quantity: '50',
  }
  const { n, serving, grams } = packageFromOFF(product)
  assert.equal(perHundred(n), null)
  assert.deepEqual(perHundred(serving, grams), perHundred(a, 50))
  for (const field of [
    { serving_size: '1 cup (50 ml)' },
    { product_quantity_unit: 'ml' },
    { nutrition_data_per: '100ml' },
    { serving_size: '250 мл' },
  ]) {
    const output = packageFromOFF({ ...product, ...field })
    assert.deepEqual(output.serving, [])
    assert.equal(output.grams, null)
  }
})
test('Russian declensions and explicit preparation take precedence over fuzzy search', () => {
  for (const [query, id] of Object.entries({
    'варёного риса': '169757',
    'сырой куриной грудки': '171077',
    'сухой гречки': '170685',
    'жареная курица': '171078',
    'сырой рис': '169756',
    'гречки отварной': '170686',
    'сухой чечевицы': '172420',
  }))
    assert.equal(search(query, undefined, true)[0]?.id, id, query)
  assert.ok(search('сыр').every((x) => x.name.startsWith('Сыр ')))
  assert.ok(!search('варёный рис').some((x) => x.name.includes('сухой')))
})
const banana = search('банан')[0]
const entry = (day, time, g, slot = 1) => ({
  id: crypto.randomUUID(),
  kind: 'entry',
  created: 1,
  day,
  time,
  slot,
  items: [{ ...line(banana, g), estimate: true, low: g / 2, key: 'private' }],
})
test('Only latest mass, snapshots by day and slot, no recognition metadata; restore a saved meal', () => {
  const d = '2026-12-25'
  const all = [
    entry(d, '11:00', 80),
    entry('2026-12-24', '22:00', 170),
    entry(d, '10:00', 30),
    entry(d, '10:05', 45, 2),
    { kind: 'star', food: banana.id },
  ]
  const { history, lists } = quickFoods(all, [banana])
  assert.equal(history.length, 3)
  assert.equal(lists[2].length, 1)
  for (const list of lists.slice(0, 3)) assert.equal(portionWeight(list[0]), 80)
  const items = history[0].items
  assert.deepEqual(
    items.map((x) => x.g),
    [30, 80],
  )
  assert.equal(items[0].key, undefined)
  assert.equal(items[0].estimate, undefined)
  assert.equal(canRepeat(items, 59), false)
  const row = {
    id: crypto.randomUUID(),
    kind: 'template',
    items,
    name: 'На ходу',
    created: Date.now(),
  }
  const copy = readBackup(JSON.stringify({ version: 1, records: [row] }))[0][1]
  assert.deepEqual(sum(copy.items), sum(items))
  assert.throws(() =>
    readBackup(
      JSON.stringify({ version: 1, records: [{ ...row, items: [] }] }),
    ),
  )
})
test('Batch scaling keeps calories per serving, net weight controls density', () => {
  const items = [line(banana, 100)]
  const batch = scaleRecipe(items, 80, 2, 4)
  assert.equal(batch.items[0].g, 200)
  assert.equal(batch.net, 160)
  assert.deepEqual(recipe(batch.items, batch.net, 4), recipe(items, 80, 2))
  assert.equal(recipe(items, 80, 2).n[0], banana.n[0] / 0.8)
  assert.equal(recipe(items, 80, 2).portion[0], banana.n[0] / 2)
  assert.equal(items[0].g, 100)
  for (const v of [0, 1.5, 1001, 500])
    assert.equal(scaleRecipe(items, 80, 2, v), undefined)
  assert.equal(
    chooseFood(line({ ...banana, grams: 40 }), search('рис')[0]).servingGrams,
    undefined,
  )
})
test('Open Food Facts retries only transient failures and respects rate limits', async () => {
  for (const [status, count, expected] of [
    [404, 1, 404],
    [429, 1, 429],
    [503, 2, 503],
    [0, 2, 503],
  ]) {
    let calls = 0
    const result = await lookupBarcode('96385074', '', async () => {
      calls++
      if (!status) throw Error('offline')
      return new Response(null, { status })
    })
    assert.equal(result.status, expected)
    assert.equal(calls, count)
  }
  let tries = 0
  const response = await lookupBarcode('96385074', '', async () => {
    if (!tries++) throw Error('reset')
    return Response.json({ product: { product_name: 'Example' } })
  })
  assert.equal(response.product.code, '96385074')
  assert.equal(tries, 2)
})
