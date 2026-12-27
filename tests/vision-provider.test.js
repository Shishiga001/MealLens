import { test } from 'node:test'
import assert from 'node:assert/strict'
import { complete } from '../server/vision-provider.js'

test('cloud route is fixed, private, free and retains all photo angles', async (t) => {
  const oldKey = process.env.OPENROUTER_API_KEY
  process.env.OPENROUTER_API_KEY = 'synthetic-test-key'
  t.after(() => {
    if (oldKey === undefined) delete process.env.OPENROUTER_API_KEY
    else process.env.OPENROUTER_API_KEY = oldKey
  })
  const calls = []
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls.push({ url, options, body: JSON.parse(options.body) })
    return new Response('{}')
  })
  const input = {
    endpoint: 'http://127.0.0.1:8193',
    mode: 'meal',
    format: { type: 'object' },
    images: Array.from(
      { length: 5 },
      (_, i) => 'data:image/jpeg;base64,photo' + i,
    ),
    prompt: 'Analyze the same meal',
  }
  await complete({ ...input, cloud: true })
  const request = calls[0]
  assert.equal(request.url, 'https://openrouter.ai/api/v1/chat/completions')
  assert.equal(
    request.options.headers.Authorization,
    'Bearer synthetic-test-key',
  )
  assert.equal(request.options.redirect, 'error')
  assert.equal(request.body.model, 'nvidia/nemotron-3.5-super-vl:free')
  assert.equal(request.body.provider.data_collection, 'deny')
  assert.deepEqual(request.body.provider.max_price, {
    prompt: 0,
    completion: 0,
    image: 0,
    request: 0,
  })
  assert.equal(request.body.provider.require_parameters, true)
  assert.deepEqual(
    request.body.messages[0].content.slice(0, 5).map((x) => x.image_url.url),
    input.images,
  )
  await complete({ ...input, cloud: false })
  assert.equal(calls[1].url, input.endpoint + '/v1/chat/completions')
  assert.equal(calls[1].options.headers.Authorization, undefined)
  assert.equal(calls[1].body.model, undefined)
  delete process.env.OPENROUTER_API_KEY
  await assert.rejects(complete({ ...input, cloud: true }), /not configured/)
  assert.equal(calls.length, 2)
})

test('hosted scan requires the allowed authenticated user and returns a matched food', async (t) => {
  const { spawn } = await import('node:child_process')
  const { setTimeout: delay } = await import('node:timers/promises')
  const { randomUUID } = await import('node:crypto')
  const origin = 'https://meallens.test'
  const addr = 'http://127.0.0.1:4198'
  const preload = `
    const fetchReal = globalThis.fetch;
    globalThis.fetch = async (url, options) => {
      if (url !== 'https://openrouter.ai/api/v1/chat/completions') return fetchReal(url, options);
      const body = JSON.parse(options.body);
      if (body.messages[0].content.filter(x => x.type === 'image_url').length !== 5) throw Error('Lost photo angles');
      return Response.json({choices:[{message:{content:JSON.stringify({
        visualSummary:'Cooked rice', neededView:'none',
        items:[{description:'cooked white rice',uncertain:false,wholePieces:0,grams:150}]
      })}}]});
    };
  `
  const child = spawn(
    process.execPath,
    [
      '--import',
      'data:text/javascript,' + encodeURIComponent(preload),
      'server/index.js',
    ],
    {
      env: {
        ...process.env,
        RENDER: '',
        APP_ORIGIN: origin,
        PORT: '4198',
        DATABASE_URL: '',
        DB_FILE: ':memory:',
        AI_ENABLED: '1',
        OPENROUTER_API_KEY: 'synthetic-test-key',
        AI_ALLOWED_LOGIN: 'owner-test',
      },
      stdio: 'ignore',
    },
  )
  t.after(() => child.kill())
  let ready = false
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch(addr + '/healthz')).ok) {
        ready = true
        break
      }
    } catch {}
    await delay(100)
  }
  assert.ok(ready)
  async function post(path, data, cookie = '') {
    return fetch(addr + '/api/' + path, {
      method: 'POST',
      headers: { origin, 'Content-Type': 'application/json', cookie },
      body: JSON.stringify(data),
    })
  }
  async function register(login) {
    const r = await post('auth', {
      login,
      password: randomUUID(),
      register: true,
    })
    assert.equal(r.status, 200)
    return r.headers.get('set-cookie').split(';')[0]
  }
  const scan = {
    mode: 'meal',
    stage: 'quick',
    images: ['AAAA', 'AAAB', 'AAAC', 'AAAD', 'AAAE'].map(
      (x) => 'data:image/jpeg;base64,' + x,
    ),
  }
  assert.equal((await post('ai', scan)).status, 401)
  const other = await register('other-test')
  assert.equal((await post('ai', scan, other)).status, 401)
  const owner = await register('owner-test')
  const r = await post('ai', scan, owner)
  assert.equal(r.status, 200)
  const result = await r.json()
  assert.equal(result.items.length, 1)
  assert.equal(result.items[0].grams, 150)
  assert.ok(result.items[0].id)
  assert.equal(
    (await post('ai', { mode: 'question', question: 'What did I eat?' }, owner))
      .status,
    503,
  )
})
