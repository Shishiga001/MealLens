import { test, after, before } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { setTimeout as delay } from 'node:timers/promises'
const origin = 'http://127.0.0.1:4197'
let proc
before(async () => {
  proc = spawn(process.execPath, ['server/index.js'], {
    env: {
      ...process.env,
      DATABASE_URL: process.env.TEST_DATABASE_URL || '',
      PG_LOCAL: '1',
      APP_ORIGIN: '',
      PORT: '4197',
      DB_FILE: ':memory:',
    },
    windowsHide: true,
    stdio: 'inherit',
  })
  for (let i = 0; i < 60; i++) {
    try {
      await fetch(origin)
      return
    } catch {
      await delay(100)
    }
  }
  throw Error('Could not start API')
})
after(() => proc.kill())
async function post(path, body, session = {}) {
  const res = await fetch(origin + '/api/' + path, {
    method: 'POST',
    headers: {
      origin,
      'Content-Type': 'application/json',
      cookie: session.cookie || '',
    },
    body: JSON.stringify({ uid: session.id, ...body }),
  })
  const data = await res.json()
  return {
    ...data,
    status: res.status,
    cookie: res.headers.get('set-cookie')?.split(';')[0],
  }
}
test('real accounts, multi-device, isolation, replay, conflict, tombstone, deletion', async () => {
  const creds = { login: randomUUID(), password: randomUUID() }
  const first = await post('auth', { ...creds, register: true })
  assert.equal(first.status, 200)
  assert.equal((await post('auth', { ...creds, register: true })).status, 409)
  assert.equal(
    (await post('auth', { ...creds, password: randomUUID() })).status,
    401,
  )
  const second = await post('auth', creds)
  assert.equal(first.id, second.id)
  const other = await post('auth', {
    ...creds,
    login: randomUUID(),
    register: true,
  })
  const push = (session, changes = [], cursor = 0) =>
    post('sync', { changes, cursor }, session)
  const day = '2026-12-01'
  const change = {
    id: randomUUID(),
    op: randomUUID(),
    base: 0,
    data: { kind: 'water', day, ml: 250 },
  }
  assert.equal((await push(first, [change])).cursor, 1)
  assert.equal((await push(first, [change])).cursor, 1)
  assert.equal((await push(second)).rows[0].data.ml, 250)
  assert.deepEqual((await push(other)).rows, [])
  assert.equal((await push({ ...other, id: first.id })).status, 401)
  const update = (ml) => ({
    ...change,
    base: 1,
    op: randomUUID(),
    data: { kind: 'water', day, ml },
  })
  const replies = await Promise.all([
    push(second, [update(200)]),
    push(first, [update(100)]),
  ])
  assert.equal(replies.filter((x) => x.replies[0].conflict).length, 1)
  assert.equal(
    (
      await push(
        second,
        [{ ...change, base: 2, op: randomUUID(), data: null }],
        2,
      )
    ).rows[0].data,
    null,
  )
  const records = [
    {
      id: randomUUID(),
      data: {
        kind: 'template',
        created: Date.now(),
        name: 'После тренировки',
        items: [
          {
            id: '169757',
            name: 'Рис',
            source: 'USDA SR Legacy',
            g: 100,
            n: [130, 2.69, 0.28, 28.17],
          },
        ],
      },
    },
    {
      id: 'plan:' + day,
      data: {
        kind: 'plan',
        day,
        auto: true,
        count: 2,
        pantry: 'рис',
        ids: [5, 29],
        budget: '195000/10000/6500/24200',
        pins: [5],
        factors: [1, 1.15],
        checked: [],
      },
    },
    {
      id: 'basket:' + day + ':7',
      data: { kind: 'basket', day, checked: ['169757:1200'] },
    },
  ].map((e) => ({ ...e, base: 0, op: randomUUID() }))
  assert.equal((await push(first, records)).status, 200)
  const restored = (await push(second)).rows
  for (const record of records)
    assert.deepEqual(restored.find((r) => r.id === record.id).data, record.data)
  assert.deepEqual((await push(other)).rows, [])
  const invalid = {
    ...records[1],
    op: randomUUID(),
    base: 1,
    data: { ...records[1].data, factors: [0, -2] },
  }
  assert.equal((await push(first, [invalid])).status, 400)
  assert.equal((await post('logout', {}, second)).status, 200)
  assert.equal((await push(second)).status, 401)
  for (const user of [first, other]) {
    assert.equal(
      (await post('delete', { password: creds.password }, user)).status,
      200,
    )
    assert.equal((await push(user)).status, 401)
  }
})
