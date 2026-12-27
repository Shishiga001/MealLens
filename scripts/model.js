import { spawn } from 'node:child_process'
import { files, port, model } from '../server/model-config.js'
const child = spawn(
  process.env.LLAMA_SERVER || '.models/llama/llama-server.exe',
  [
    '-m',
    files[0],
    '--mmproj',
    files[1],
    '--host',
    '127.0.0.1',
    '--port',
    String(port),
    '-c',
    '8192',
    '-np',
    '1',
    ...(model === 'q35' ? ['--reasoning', 'off'] : []),
    '--no-webui',
    '--no-warmup',
  ],
  { stdio: 'inherit', windowsHide: true },
)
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
