// Run from the project root with the local model running. See docs/interactive.md.
import { asyncBufferFromFile, parquetReadObjects } from 'hyparquet'
import { compressors } from 'hyparquet-compressors'
import fs from 'node:fs/promises'
import sharp from 'sharp'
import { infer } from '../server/ai.js'
import { model } from '../server/model-config.js'
import { candidate, rescale } from '../src/estimate.js'
import { foods, sum, mass } from '../src/nutrition.js'

async function read(name) {
  const file = await asyncBufferFromFile('.models/' + name + '.parquet')
  return parquetReadObjects({ file, compressors, utf8: false })
}
const meta = await read('dishes')
const mixed = process.argv.includes('--mixed')
const photos = await read(mixed ? 'test-00008' : 'test-00000')
const groups = new Set()
const cases = []
for (const id of new Set(photos.map((x) => x.dish_id))) {
  const ref = meta.find((x) => x.dish_id === id)
  const frames = photos.filter((x) => x.dish_id === id)
  const views = ['A', 'B', 'C', 'D'].map((cam) =>
    frames.find((x) => x.camera === cam),
  )
  if (mixed && ref.n_items < 2n) continue
  if (!ref.test_clean || groups.has(ref.group) || !views.every(Boolean))
    continue
  cases.push({ id, ref, views })
  groups.add(ref.group)
  if (cases.length === 16) break
}
console.log(cases.map((c) => c.id))
const output =
  '.models/interactive-' + (mixed ? 'mixed-' : '') + model + '.json'
const results = process.argv.includes('--resume')
  ? JSON.parse(await fs.readFile(output))
  : []

async function measure(images, answers) {
  const start = Date.now()
  const data = await infer({
    mode: 'meal',
    stage: answers ? 'refine' : 'preview',
    images,
    answers,
  })
  const items = data.items.map((x) => candidate(x, foods))
  const weight = answers?.find((x) => ['total', 'rice'].includes(x.kind))
  const final = weight ? rescale(items, +weight.value) || items : items
  const n =
    final.length && final.every((x) => x.n) ? sum(final).slice(0, 4) : null
  return { mass: mass(final), n, ...data, ms: Date.now() - start }
}
for (const { id, ref, views } of cases) {
  if (results.some((x) => x.id === id)) continue
  const images = await Promise.all(
    views.map(
      async (x) =>
        'data:image/jpeg;base64,' +
        (
          await sharp(x.image.bytes)
            .resize({ width: 1100, withoutEnlargement: true })
            .jpeg({ quality: 84 })
            .toBuffer()
        ).toString('base64'),
    ),
  )
  const single = await measure(images.slice(0, 1))
  const multi = await measure(images)
  const answers = multi.questions.map(({ kind }) => ({
    kind,
    value: kind === 'total' ? String(Math.round(ref.mass * 10) / 10) : '?',
  }))
  const refined = answers.length ? await measure(images, answers) : multi
  const row = {
    id,
    reference: {
      mass: ref.mass,
      n: [ref.kcal, ref.protein, ref.fat, ref.carb],
    },
    single,
    multi,
    answers,
    refined,
  }
  results.push(row)
  console.log(
    id,
    Math.round(ref.mass),
    single.mass,
    multi.mass,
    refined.mass,
    answers,
  )
  await fs.writeFile(output, JSON.stringify(results, null, 2))
}
for (const k of ['single', 'multi', 'refined']) {
  console.log(k, 'complete', results.filter((x) => x[k].n).length)
  for (const metric of ['mass', 0, 1, 2, 3]) {
    const rows =
      metric === 'mass'
        ? results
        : results.filter((x) => x.single.n && x.multi.n && x.refined.n)
    const get = (x) => (metric === 'mass' ? x.mass : x.n[metric])
    console.log(
      metric,
      rows.length,
      rows.length
        ? rows.reduce((s, x) => s + Math.abs(get(x.reference) - get(x[k])), 0) /
            rows.length
        : null,
    )
  }
}
