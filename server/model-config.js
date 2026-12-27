import { existsSync } from 'node:fs'
const large = [
  '.models/Qwen3VL-4B-Instruct-Q4_K_M.gguf',
  '.models/mmproj-Qwen3VL-4B-Instruct-Q8_0.gguf',
]
export const model =
  process.env.VISION_MODEL || (large.every((p) => existsSync(p)) ? '4b' : '2b')
if (!['2b', 'q35', '4b'].includes(model))
  throw Error('VISION_MODEL must be 2b, 4b or q35')
export const files =
  model === 'q35'
    ? ['.models/Qwen3.5-0.8B-Q4_K_M.gguf', '.models/mmproj-F16.gguf']
    : model === '4b'
      ? large
      : ['.models/model.gguf', '.models/vision.gguf']
export const port = model === 'q35' ? 8194 : model === '4b' ? 8193 : 8192
export const endpoint = 'http://127.0.0.1:' + port
