import express from 'express'
import { createHash, randomUUID, timingSafeEqual } from 'node:crypto'

const error = (status, category) =>
  Object.assign(Error(category), { status, category })
const digest = (value) => createHash('sha256').update(value).digest()

// Single-server, single-PC bridge. Photos live in RAM only until a job finishes or expires.
export function pcBridge(
  app,
  token,
  { pollMs = 20000, timeoutMs = 80000 } = {},
) {
  const valid = /^[a-f0-9]{64}$/.test(token || '')
  const expected = digest('Bearer ' + token)
  let waiter,
    job,
    lastSeen = 0
  const ready = () =>
    valid && (waiter || Date.now() - lastSeen < pollMs + 10000)
  const auth = (req, res, next) => {
    res.set('Cache-Control', 'no-store')
    if (
      !valid ||
      !timingSafeEqual(expected, digest(req.get('authorization') || ''))
    )
      return res.status(401).json({ error: 401 })
    next()
  }
  function finish(err, result) {
    const current = job
    job = undefined
    clearTimeout(current.timer)
    if (err) current.reject(err)
    else current.resolve(result)
  }
  function dispatch(res) {
    const current = job
    current.claimed = true
    res.json({ id: current.id, input: current.input })
    // The returned result is sufficient; do not retain the photo in the queue.
    current.input = undefined
  }
  app.post('/worker/poll', auth, (req, res) => {
    lastSeen = Date.now()
    if (job && !job.claimed) return dispatch(res)
    if (waiter) return res.status(409).json({ error: 409 })
    const clear = () => {
      if (waiter?.res !== res) return
      clearTimeout(waiter.timer)
      waiter = undefined
    }
    const timer = setTimeout(() => {
      clear()
      res.status(204).end()
    }, pollMs)
    waiter = { res, timer }
    res.on('close', clear)
  })
  app.post(
    '/worker/result',
    auth,
    express.json({ limit: '256kb' }),
    (req, res) => {
      const { id, result, failed } = req.body || {}
      if (!job || !job.claimed || id !== job.id)
        return res.status(404).json({ error: 404 })
      lastSeen = Date.now()
      if (failed === true) finish(error(503, 'pc-inference'))
      else if (!result || typeof result !== 'object' || Array.isArray(result))
        return res.status(400).json({ error: 400 })
      else finish(null, result)
      res.json({ ok: true })
    },
  )
  return {
    ready: () => !!ready(),
    submit(input) {
      if (job) throw error(429, 'pc-busy')
      if (!ready()) throw error(503, 'pc-offline')
      return new Promise((resolve, reject) => {
        job = {
          id: randomUUID(),
          input,
          claimed: false,
          resolve,
          reject,
          timer: setTimeout(() => finish(error(503, 'pc-timeout')), timeoutMs),
        }
        if (waiter) {
          const { res, timer } = waiter
          clearTimeout(timer)
          waiter = undefined
          dispatch(res)
        }
      })
    },
  }
}
