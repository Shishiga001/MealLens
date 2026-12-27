// Run on a local idle model. Only image data is passed to the recognition pipeline.
import fs from 'node:fs'
import { asyncBufferFromFile, parquetReadObjects } from 'hyparquet'
import { compressors } from 'hyparquet-compressors'
import { infer } from '../server/ai.js'
import { model } from '../server/model-config.js'
import sharp from 'sharp'
import assert from 'node:assert/strict'

const read = async (name) =>
  parquetReadObjects({
    file: await asyncBufferFromFile('.models/' + name + '.parquet'),
    compressors,
    utf8: false,
  })
const lines = (path) =>
  fs
    .readFileSync(path, 'utf8')
    .trim()
    .split('\n')
    .filter(Boolean)
    .map(JSON.parse)
const meta = await read('dishes')
const used = [
  'interactive-results',
  'validation-ids',
  'blind-ids',
  'calibration',
  'holdout',
]
  .map((k) => fs.readFileSync('docs/' + k + '.json', 'utf8'))
  .join(' ')
const previous = lines('docs/results/eval06-4b.jsonl')
const repeat = new Set(previous.map((x) => x.id))
const groups = new Set(
  meta
    .filter((x) => used.includes(x.dish_id.slice(5)))
    .map((x) => Number(x.group)),
)
for (const row of [...previous, ...lines('docs/results/eval05-4b.jsonl')])
  groups.add(row.group)
const out = '.models/release10-' + model + '.jsonl'
const done = new Set(fs.existsSync(out) ? lines(out).map((r) => r.id) : [])
const selected = new Set()
for (let part = 0; part < 13; part++) {
  const photos = await read('test-' + String(part).padStart(5, '0'))
  for (const id of new Set(photos.map((x) => x.dish_id))) {
    const ref = meta.find((x) => x.dish_id === id)
    if (!ref?.test_clean || !ref.kcal || !ref.mass || selected.has(id)) continue
    const group = Number(ref.group)
    if (groups.has(group) && !repeat.has(id)) continue
    const frames = ['A', 'C'].map((camera) =>
      photos.find((x) => x.dish_id === id && x.camera === camera),
    )
    if (!frames.every(Boolean)) continue
    selected.add(id)
    groups.add(group)
    if (done.has(id)) continue
    const images = await Promise.all(
      frames.map(
        async (frame) =>
          'data:image/jpeg;base64,' +
          (
            await sharp(frame.image.bytes)
              .resize({ width: 1100, withoutEnlargement: true })
              .jpeg({ quality: 84 })
              .toBuffer()
          ).toString('base64'),
      ),
    )
    const row = {
      id,
      part,
      group,
      repeat: repeat.has(id),
      mass: ref.mass,
      n: [ref.kcal, ref.protein, ref.fat, ref.carb],
      ingredients: Number(ref.n_items),
    }
    for (const key of ['single', 'pair']) {
      const result = await infer({
        mode: 'meal',
        stage: 'preview',
        images: key === 'single' ? images.slice(0, 1) : images,
      })
      row[key] = result.items
    }
    fs.appendFileSync(out, JSON.stringify(row) + '\n')
    console.log(
      selected.size,
      id,
      row.repeat ? 'repeat' : 'new',
      row.single.length,
      row.pair.length,
    )
  }
}
assert.ok(previous.every((x) => selected.has(x.id)))
console.log('Total', selected.size)
