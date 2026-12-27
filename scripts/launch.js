import fs from 'node:fs'
import { files, endpoint } from '../server/model-config.js'
if (
  !process.env.APP_ORIGIN &&
  (process.env.LLAMA_SERVER ||
    fs.existsSync('.models/llama/llama-server.exe')) &&
  files.every((p) => fs.existsSync(p))
) {
  const active = await fetch(endpoint + '/health', {
    signal: AbortSignal.timeout(1000),
  })
    .then((r) => r.ok)
    .catch(() => false)
  if (!active) await import('./model.js')
}
await import('../server/index.js')
