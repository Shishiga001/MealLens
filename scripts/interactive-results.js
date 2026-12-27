import fs from 'node:fs/promises'
import { model } from '../server/model-config.js'
const read = async (group) =>
  JSON.parse(
    await fs.readFile('.models/interactive-' + group + model + '.json'),
  )
const rows = process.argv.includes('--local')
  ? [...(await read('')), ...(await read('mixed-'))]
  : JSON.parse(await fs.readFile('docs/interactive-results.json'))
if (!rows.length || new Set(rows.map((r) => r.id)).size !== rows.length)
  throw Error('Missing or duplicated dishes')
if (process.argv.includes('--publish')) {
  if (rows.length !== 32 || model !== '4b') throw Error('Expected both 4B runs')
  await fs.writeFile(
    'docs/interactive-results.json',
    JSON.stringify(rows, null, 2) + '\n',
  )
}
const modes = ['single', 'multi', 'refined']
const paired = rows.filter((x) => modes.every((k) => x[k].n))
const both = rows.filter((x) => x.multi.n && x.refined.n)
const present = rows.filter((x) => modes.every((k) => x[k].items.length))
const mae = (rows, k, key = 'mass') => {
  const get = (data) => (key === 'mass' ? data.mass : data.n[key])
  return rows.length
    ? +(
        rows.reduce((s, x) => s + Math.abs(get(x.reference) - get(x[k])), 0) /
        rows.length
      ).toFixed(3)
    : null
}
console.table(
  modes.map((k) => ({
    mode: k,
    dishes: rows.length,
    detected: rows.filter((x) => x[k].items.length).length,
    complete: rows.filter((x) => x[k].n).length,
    massAll: mae(rows, k),
    massPresent: mae(present, k),
    kcal: mae(paired, k, 0),
    protein: mae(paired, k, 1),
    fat: mae(paired, k, 2),
    carb: mae(paired, k, 3),
    kcal4views: k === 'single' ? null : mae(both, k, 0),
  })),
)
console.log({
  present: present.length,
  paired: paired.length,
  both: both.length,
  weightGiven: rows.filter((x) =>
    x.answers.some((a) => a.kind === 'total' && a.value !== '?'),
  ).length,
})
