import fs from 'node:fs/promises'
import { parse } from 'csv-parse/sync'
import sharp from 'sharp'
import validation from '../docs/validation-ids.json' with { type: 'json' }
import blind from '../docs/blind-ids.json' with { type: 'json' }
import { model } from '../server/model-config.js'
import { infer } from '../server/ai.js'
import { sum, line, byId, avg } from '../src/nutrition.js'
const ids = process.argv.includes('--blind')
  ? blind.flat()
  : process.argv.includes('--validation')
    ? validation.flat()
    : process.argv.includes('--holdout')
      ? [1557937037, 1557853229, 1557863056, 1558459020, 1558109907, 1557937157]
      : [1557853154, 1558458847, 1557936599, 1557862345, 1559244546, 1557853429]
await fs.mkdir('.models', { recursive: true })
async function resource(name, path) {
  const file = '.models/' + name
  try {
    return await fs.readFile(file)
  } catch {
    const r = await fetch(
      'https://huggingface.co/datasets/ai5labsOfficial/nutrition5k/resolve/main/' +
        path,
      { signal: AbortSignal.timeout(60000) },
    )
    if (!r.ok) throw Error(String(r.status))
    const data = Buffer.from(await r.arrayBuffer())
    await fs.writeFile(file, data)
    return data
  }
}
const meta = parse(await resource('metadata.csv', 'metadata.csv'), {
  columns: true,
})
const output = process.argv.includes('--blind')
  ? '.models/blind-' + model + '.json'
  : process.argv.includes('--validation')
    ? '.models/validation-' + model + '.json'
    : process.argv.includes('--holdout')
      ? '.models/holdout.json'
      : '.models/benchmark.json'
const results = process.argv.includes('--resume')
  ? JSON.parse(await fs.readFile(output))
  : []
for (const id of ids) {
  if (results.some((r) => r.id === id)) continue
  const row = meta.find((x) => x.dish_id === 'dish_' + id)
  const buf = await sharp(
    await resource(id + '.png', 'images/dish_' + id + '.png'),
  )
    .resize({ width: 1100, withoutEnlargement: true })
    .jpeg({ quality: 84 })
    .toBuffer()
  const start = performance.now()
  const { items } = await infer({
    mode: 'meal',
    images: ['data:image/jpeg;base64,' + buf.toString('base64')],
  })
  const mass = items.reduce((s, i) => s + i.grams, 0)
  const kcal =
    items.length && items.every((i) => i.id)
      ? sum(items.map((i) => line(byId[i.id], i.grams)))[0]
      : null
  const result = {
    id,
    referenceG: +row.total_mass_g,
    mass,
    referenceKcal: +row.total_calories,
    kcal,
    items,
    ms: Math.round(performance.now() - start),
  }
  results.push(result)
  console.log(id, result.ms)
  await fs.writeFile(output, JSON.stringify(results, null, 2))
}
const matched = results.filter((x) => x.kcal != null)
console.log(
  'Mass MAE',
  avg(results.map((x) => Math.abs(x.referenceG - x.mass))),
  'kcal MAE',
  avg(matched.map((x) => Math.abs(x.referenceKcal - x.kcal))),
  'fully matched',
  matched.length,
)
