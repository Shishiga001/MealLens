import { batch } from '../server/records.js'
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i
function check(value, depth = 0) {
  if (depth > 14) throw Error('depth')
  if (!value || typeof value !== 'object') return
  for (const [k, v] of Object.entries(value)) {
    if (
      Object.hasOwn(Object.prototype, k) ||
      k === 'prototype' ||
      (typeof v === 'string' && v.startsWith('data:'))
    )
      throw Error('key')
    if (
      [
        'en',
        'name',
        'exclude',
        'prefer',
        'diet',
        'time',
        'description',
        'pantry',
        'key',
        'group',
        'source',
        'ingredients',
        'search',
      ].includes(k) &&
      v != null &&
      typeof v !== 'string'
    )
      throw Error('text')
    if (
      [
        'weight',
        'steps',
        'minutes',
        'waist',
        'hips',
        'chest',
        'target',
        'bodyFat',
        'plate',
        'grams',
        'servings',
        'net',
        'age',
        'height',
        'slot',
      ].includes(k) &&
      v != null &&
      v !== '' &&
      !Number.isFinite(v)
    )
      throw Error('number')
    check(v, depth + 1)
  }
}
export function readBackup(text) {
  const json = JSON.parse(text)
  if (
    json.version !== 1 ||
    !Array.isArray(json.records) ||
    !json.records.length ||
    json.records.length > 20000
  )
    throw Error('format')
  const ids = new Set()
  return json.records.map((row) => {
    check(row)
    const { id, ...data } = row
    const expected = {
      profile: 'profile',
      measure: 'measure:' + row.day,
      star: 'star:' + row.food,
      plan: 'plan:' + row.day,
    }
    if (
      typeof id !== 'string' ||
      ids.has(id) ||
      (Object.hasOwn(expected, row.kind)
        ? id !== expected[row.kind]
        : row.kind === 'basket'
          ? !['basket:' + row.day + ':1', 'basket:' + row.day + ':7'].includes(
              id,
            )
          : !uuid.test(id))
    )
      throw Error('id')
    ids.add(id)
    if (row.kind === 'food') data.id = id
    const parsed = batch.parse({
      cursor: 0,
      changes: [{ id, data, base: 0, op: crypto.randomUUID() }],
    })
    return [id, parsed.changes[0].data]
  })
}
