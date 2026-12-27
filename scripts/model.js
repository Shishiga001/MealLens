import { startModel } from './model-process.js'
const child = startModel()
child.on('error', () => {
  console.error('Install llama.cpp and the vision model first. See README.')
  process.exitCode = 1
})
child.on('exit', (code) => (process.exitCode = code || 0))
for (const signal of ['SIGINT', 'SIGTERM'])
  process.once(signal, () => {
    child.kill()
    process.exit(0)
  })
