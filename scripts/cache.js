import fs from 'node:fs'
import { createHash } from 'node:crypto'
import sharp from 'sharp'
for (const width of [180, 192, 512]) {
  const icon = await sharp('public/logo.svg', { density: 1200 })
    .resize(Math.round(width * 0.7))
    .png()
    .toBuffer()
  await sharp({
    create: { width, height: width, channels: 3, background: '#faf8f2' },
  })
    .composite([{ input: icon }])
    .png()
    .toFile('dist/icon-' + width + '.png')
}
const files = fs
  .readdirSync('dist', { recursive: true })
  .map((s) => s.replaceAll('\\', '/'))
  .filter((s) => fs.statSync('dist/' + s).isFile() && s !== 'sw.js')
const release = JSON.parse(fs.readFileSync('package.json', 'utf8')).version
const hash = createHash('sha256')
  .update(release)
  .update(fs.readFileSync('scripts/sw.js'))
for (const f of files) hash.update(f).update(fs.readFileSync('dist/' + f))
fs.writeFileSync(
  'dist/sw.js',
  'const release=' +
    JSON.stringify(release) +
    ',version="nutriq-' +
    hash.digest('hex').slice(0, 14) +
    '",files=' +
    JSON.stringify(files.map((s) => '/' + s)) +
    ';\n' +
    fs.readFileSync('scripts/sw.js', 'utf8'),
)
