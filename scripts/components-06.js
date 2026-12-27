import fs from 'node:fs'
import { asyncBufferFromFile, parquetReadObjects } from 'hyparquet'
import { compressors } from 'hyparquet-compressors'
import { infer } from '../server/ai.js'
import sharp from 'sharp'
const read = (file) =>
  fs.readFileSync(file, 'utf8').trim().split('\n').map(JSON.parse)
const refs = read('docs/results/eval06-4b.jsonl')
const file = '.models/components06-4b.jsonl'
const done = new Set(fs.existsSync(file) ? read(file).map((x) => x.id) : [])
for (const part of new Set(refs.map((x) => x.part))) {
  const photos = await parquetReadObjects({
    file: await asyncBufferFromFile(
      '.models/test-' + String(part).padStart(5, '0') + '.parquet',
    ),
    compressors,
    utf8: false,
  })
  for (const { id } of refs.filter((x) => x.part === part && !done.has(x.id))) {
    const images = await Promise.all(
      ['A', 'C'].map(async (camera) => {
        const frame = photos.find(
          (x) => x.dish_id === id && x.camera === camera,
        )
        const bytes = await sharp(frame.image.bytes)
          .resize({ width: 1100, withoutEnlargement: true })
          .jpeg({ quality: 84 })
          .toBuffer()
        return 'data:image/jpeg;base64,' + bytes.toString('base64')
      }),
    )
    const start = Date.now()
    try {
      await infer({ mode: 'meal', stage: 'components', images }, (data) => {
        fs.appendFileSync(
          file,
          JSON.stringify({ id, items: data.items, ms: Date.now() - start }) +
            '\n',
        )
      })
    } catch (error) {
      console.error(id, error.message)
    }
  }
}
