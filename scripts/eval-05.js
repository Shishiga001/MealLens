// Run from project root with an idle local model. No reference information goes to infer.
import fs from 'node:fs'
import { asyncBufferFromFile, parquetReadObjects } from 'hyparquet'
import { compressors } from 'hyparquet-compressors'
import { setTimeout as delay } from 'node:timers/promises'
import { infer } from '../server/ai.js'
import { model } from '../server/model-config.js'
import sharp from 'sharp'
const read = async (name) =>
  parquetReadObjects({
    file: await asyncBufferFromFile('.models/' + name + '.parquet'),
    compressors,
    utf8: false,
  })
const meta = await read('dishes'),
  items = await read('items')
const used = [
  'interactive-results',
  'validation-ids',
  'blind-ids',
  'calibration',
  'holdout',
]
  .map((k) => fs.readFileSync('docs/' + k + '.json', 'utf8'))
  .join(' ')
const groups = new Set(
  meta.filter((x) => used.includes(x.dish_id.slice(5))).map((x) => x.group),
)
const holdout = process.argv.includes('--holdout06')
if (holdout) {
  const prior = fs
    .readFileSync('docs/results/eval05-4b.jsonl', 'utf8')
    .trim()
    .split('\n')
  for (const row of prior) groups.add(JSON.parse(row).group)
}
const path = '.models/eval' + (holdout ? '06' : '05') + '-' + model + '.jsonl'
const results = fs.existsSync(path)
  ? fs
      .readFileSync(path, 'utf8')
      .trim()
      .split('\n')
      .filter(Boolean)
      .map(JSON.parse)
  : []
const count = Number(process.env.N_CASES || (holdout ? 72 : 100))
const parts = holdout
  ? [10, 11, 12]
  : [0, 8, 1, 2, 3, 4, 5, 6, 7, 9, 10, 11, 12]
const accepted = [0, 0]
let n = 0
for (const i of parts) {
  if (n >= count) break
  let photos
  const name = 'test-' + String(i).padStart(5, '0')
  for (let tries = 0; !photos; tries++) {
    try {
      photos = await read(name)
    } catch (err) {
      if (tries > 60) throw err
      if (!tries) console.log('waiting', name)
      await delay(5000)
    }
  }
  for (const id of new Set(photos.map((x) => x.dish_id))) {
    const ref = meta.find((x) => x.dish_id === id)
    const views = ['A', 'C'].map((cam) =>
      photos.find((x) => x.dish_id === id && x.camera === cam),
    )
    if (
      !ref?.test_clean ||
      groups.has(ref.group) ||
      !views.every(Boolean) ||
      !ref.kcal ||
      !ref.mass
    )
      continue
    const category = Number(Number(ref.n_items) > 1)
    if (
      holdout
        ? accepted[category] >=
          (category ? Math.ceil(count / 2) : Math.floor(count / 2))
        : n >= 100 && !category
    )
      continue
    accepted[category]++
    groups.add(ref.group)
    n++
    if (!results.some((x) => x.id === id)) {
      const images = await Promise.all(
        views.map(
          async (v) =>
            'data:image/jpeg;base64,' +
            (
              await sharp(v.image.bytes)
                .resize({ width: 1100, withoutEnlargement: true })
                .jpeg({ quality: 84 })
                .toBuffer()
            ).toString('base64'),
        ),
      )
      const row = {
        id,
        part: i,
        group: Number(ref.group),
        mass: ref.mass,
        n: [ref.kcal, ref.protein, ref.fat, ref.carb],
        ingredients: items
          .filter((x) => x.dish_id === id && x.grams > 0)
          .map((x) => [x.name, x.grams]),
      }
      for (const k of ['single', 'pair']) {
        const start = Date.now()
        for (let retry = 0; retry <= 2; retry++) {
          try {
            await infer(
              {
                mode: 'meal',
                stage: 'preview',
                images: k === 'single' ? images.slice(0, 1) : images,
              },
              (raw) => {
                row[k] = { items: raw.items, ms: Date.now() - start }
              },
            )
            break
          } catch (err) {
            if (retry === 2) {
              row[k] = { items: [], error: true }
              console.log(String(err).slice(0, 60))
            } else await delay(1200)
          }
        }
      }
      fs.appendFileSync(path, JSON.stringify(row) + '\n')
      console.log(n, id, row.single.ms, row.pair.ms)
    }
    if (n >= count) break
  }
}
console.log('cases:', n)
