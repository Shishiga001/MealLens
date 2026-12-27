import { test } from 'node:test'
import assert from 'node:assert/strict'
import express from 'express'
import { setTimeout as delay } from 'node:timers/promises'
import { pcBridge } from '../server/pc-worker.js'

test('PC bridge authenticates the worker, dispatches one job, never falls back, expires lost jobs', async (t) => {
  const app = express(),
    token = 'a'.repeat(64)
  const bridge = pcBridge(app, token, { pollMs: 500, timeoutMs: 1000 })
  const server = app.listen(0, '127.0.0.1')
  await new Promise((resolve) => server.once('listening', resolve))
  t.after(() => server.close())
  const url = 'http://127.0.0.1:' + server.address().port
  const post = (path, body = {}, key = token) =>
    fetch(url + '/worker/' + path, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + key,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    })
  assert.equal((await post('poll', {}, 'wrong')).status, 401)
  assert.equal(bridge.ready(), false)
  assert.throws(
    () => bridge.submit({ mode: 'meal' }),
    (e) => e.status === 503,
  )
  const poll = post('poll')
  for (let i = 0; i < 50 && !bridge.ready(); i++) await delay(10)
  assert.equal(bridge.ready(), true)
  const input = { mode: 'meal', images: ['data:image/jpeg;base64,AAAA'] }
  const pending = bridge.submit(input)
  const job = await (await poll).json()
  assert.deepEqual(job.input, input)
  assert.throws(
    () => bridge.submit(input),
    (e) => e.status === 429,
  )
  assert.equal(
    (await post('result', { id: job.id, result: { items: [] } }, 'wrong'))
      .status,
    401,
  )
  assert.equal(
    (await post('result', { id: 'wrong', result: { items: [] } })).status,
    404,
  )
  const expected = { items: [{ description: 'rice', grams: 100 }] }
  assert.equal(
    (await post('result', { id: job.id, result: expected })).status,
    200,
  )
  assert.deepEqual(await pending, expected)
  const poll2 = post('poll')
  const lost = bridge.submit(input)
  await poll2
  await assert.rejects(
    lost,
    (e) => e.status === 503 && e.category === 'pc-timeout',
  )
})
