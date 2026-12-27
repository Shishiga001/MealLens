import { setTimeout as delay } from 'node:timers/promises'
import { existsSync } from 'node:fs'
import { endpoint, files, model } from '../server/model-config.js'
import { startModel } from './model-process.js'
import { infer } from '../server/ai.js'

const origin = process.env.AI_WORKER_ORIGIN
const token = process.env.AI_WORKER_TOKEN
if (
  !origin ||
  new URL(origin).origin !== origin ||
  new URL(origin).protocol !== 'https:' ||
  !/^[a-f0-9]{64}$/.test(token || '')
)
  throw Error('Configure .env.worker first.')
if (!files.every(existsSync)) throw Error('Install local vision model first.')

let child,
  online = false
for (const signal of ['SIGINT', 'SIGTERM'])
  process.once(signal, () => {
    child?.kill()
    process.exit(0)
  })
async function modelReady() {
  const healthy = await fetch(endpoint + '/health', {
    signal: AbortSignal.timeout(2000),
  })
    .then((r) => r.ok)
    .catch(() => false)
  if (healthy) return true
  if (!child || child.exitCode !== null) {
    child = startModel({ stdio: 'ignore' })
    child.on('error', () => {
      child = undefined
      console.error('Local model failed to start')
    })
    child.on('exit', () => console.warn('Local model exited'))
    console.log('Starting local model', model)
  }
  return false
}
async function request(path, data, timeout) {
  return fetch(origin + '/worker/' + path, {
    method: 'POST',
    redirect: 'error',
    headers: {
      Authorization: 'Bearer ' + token,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(data),
    signal: AbortSignal.timeout(timeout),
  })
}
while (true) {
  try {
    if (!(await modelReady())) {
      if (online) {
        online = false
        console.log('Waiting for local model')
      }
      await delay(2000)
      continue
    }
    const r = await request('poll', {}, 35000)
    if (r.status === 401) throw Error('Worker authorization failed')
    if (r.status !== 204 && !r.ok) throw Error('Worker connection error')
    if (!online) {
      online = true
      console.log('MealLens PC AI connected')
    }
    if (r.status === 204) continue
    const { id, input } = await r.json()
    let reply
    try {
      reply = { id, result: await infer(input, undefined, false, false) }
    } catch {
      reply = { id, failed: true }
      console.warn('MealLens local inference failed')
    }
    const sent = await request('result', reply, 15000)
    if (sent.ok && !reply.failed) console.log('MealLens local scan completed')
  } catch (e) {
    if (online) {
      online = false
      console.warn('MealLens connection interrupted')
    }
    await delay(3000)
  }
}
