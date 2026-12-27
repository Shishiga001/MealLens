import { spawn } from 'node:child_process'
import { files, port, model } from '../server/model-config.js'
export const startModel = (options = {}) =>
  spawn(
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
    { stdio: 'inherit', windowsHide: true, ...options },
  )
