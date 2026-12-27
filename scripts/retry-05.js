import fs from 'node:fs'
import { asyncBufferFromFile, parquetReadObjects } from 'hyparquet'
import { compressors } from 'hyparquet-compressors'
import { infer } from '../server/ai.js'
import sharp from 'sharp'
const read = (path) =>
  fs
    .readFileSync(path, 'utf8')
    .trim()
    .split('\n')
    .filter(Boolean)
    .map(JSON.parse)
const holdout = process.argv.includes('--holdout06')
const output = holdout
  ? '.models/retries06-4b.jsonl'
  : '.models/retries-4b.jsonl'
const done = new Set(fs.existsSync(output) ? read(output).map((x) => x.id) : [])
const rows = read(
  holdout ? '.models/eval06-4b.jsonl' : '.models/eval05-4b.jsonl',
).filter(
  (x) =>
    (!holdout || x.single.ms < 12000) &&
    !x.single.items.length &&
    !done.has(x.id),
)
for (const part of new Set(rows.map((x) => x.part))) {
  const file = await asyncBufferFromFile(
    '.models/test-' + String(part).padStart(5, '0') + '.parquet',
  )
  const photos = await parquetReadObjects({ file, compressors, utf8: false })
  for (const { id } of rows.filter((x) => x.part === part)) {
    const frame = photos.find((x) => x.dish_id === id && x.camera === 'A')
    const images = [
      'data:image/jpeg;base64,' +
        (
          await sharp(frame.image.bytes)
            .resize({ width: 1100, withoutEnlargement: true })
            .jpeg({ quality: 84 })
            .toBuffer()
        ).toString('base64'),
    ]
    const start = Date.now()
    try {
      await infer(
        { mode: 'meal', stage: 'preview', images },
        (data) =>
          fs.appendFileSync(
            output,
            JSON.stringify({ id, items: data.items, ms: Date.now() - start }) +
              '\n',
          ),
        true,
      )
    } catch (err) {
      console.error(id, err.message)
    }
  }
}
