import sharp from 'sharp'
import { infer } from '../server/ai.js'
for (const file of process.argv.slice(2)) {
  const buf = await sharp(file)
    .flatten({ background: 'white' })
    .resize({ width: 768, withoutEnlargement: true })
    .jpeg()
    .toBuffer()
  console.time(file)
  console.log(
    await infer({
      mode: 'meal',
      images: ['data:image/jpeg;base64,' + buf.toString('base64')],
    }),
  )
  console.timeEnd(file)
}
