// Local reverse-proxy smoke test with an ephemeral private CA, no changes to system trust.
import { spawn } from 'node:child_process'
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { createServer } from 'node:net'
import { get } from 'node:https'
import { readdirSync } from 'node:fs'
import { once } from 'node:events'
import { setTimeout as delay } from 'node:timers/promises'
import { randomUUID } from 'node:crypto'
import { request } from '@playwright/test'
import assert from 'node:assert/strict'

if (!process.argv[2]) throw Error('Provide the path to the Caddy executable')
async function freePort() {
  const server = createServer().listen(0, '127.0.0.1')
  await once(server, 'listening')
  const port = server.address().port
  await new Promise((resolve) => server.close(resolve))
  return port
}
const dir = mkdtempSync(join(tmpdir(), 'nutriq-proxy-'))
const services = []
function start(bin, args, env) {
  const child = spawn(bin, args, {
    env: { ...process.env, ...env },
    windowsHide: true,
    stdio: ['ignore', 'ignore', 'inherit'],
  })
  services.push(child)
  return once(child, 'spawn')
}
let api
try {
  const port = await freePort(),
    tls = await freePort()
  const origin = 'https://127.0.0.1:' + tls
  const local = readFileSync('Caddyfile', 'utf8').replace(
    '{$NUTRIQ_DOMAIN} {',
    origin + ' {\n bind 127.0.0.1\n tls internal',
  )
  const file = join(dir, 'Caddyfile')
  writeFileSync(
    file,
    '{\n admin off\n skip_install_trust\n auto_https disable_redirects\n}\n' +
      local,
  )
  await start(process.execPath, ['server/index.js'], {
    PORT: String(port),
    APP_ORIGIN: origin,
    HOST: '127.0.0.1',
    DATABASE_URL: '',
    DB_FILE: ':memory:',
    AI_ENABLED: '0',
  })
  for (let i = 0; i < 80; i++) {
    const response = await fetch('http://127.0.0.1:' + port + '/healthz').catch(
      () => null,
    )
    if (response?.ok) break
    if (services[0].exitCode !== null || i === 79)
      throw Error('Backend did not start')
    await delay(120)
  }
  await start(resolve(process.argv[2]), ['run', '--config', file], {
    APPDATA: dir,
    LOCALAPPDATA: dir,
    XDG_DATA_HOME: dir,
    XDG_CONFIG_HOME: dir,
    HOME: dir,
    NUTRIQ_UPSTREAM: '127.0.0.1:' + port,
  })
  api = await request.newContext({
    baseURL: origin,
    ignoreHTTPSErrors: true,
    extraHTTPHeaders: { Origin: origin },
  })
  for (let i = 0; i < 80; i++) {
    if (services.some((p) => p.exitCode !== null))
      throw Error('Proxy or server stopped')
    const ready = await api.get('/healthz', { timeout: 1000 }).catch(() => null)
    if (ready?.ok()) break
    await delay(120)
  }
  // Check the certificate chain and the IP SAN against only this run's private CA.
  const root = readdirSync(dir, { recursive: true }).find((f) =>
    f.endsWith('root.crt'),
  )
  assert.ok(root, 'Caddy did not issue a temporary root')
  const ca = readFileSync(join(dir, root))
  await new Promise((resolve, reject) => {
    get(origin + '/healthz', { ca, timeout: 5000 }, (r) => {
      r.resume()
      if (r.statusCode === 200 && r.socket.authorized) resolve()
      else reject(Error('TLS health check failed'))
    })
      .on('error', reject)
      .on('timeout', function () {
        this.destroy(Error('TLS timeout'))
      })
  })
  const app = await api.get('/')
  assert.equal(app.status(), 200)
  assert.match(app.headers()['permissions-policy'], /camera=\(self\)/)
  assert.ok(app.headers()['strict-transport-security'])
  const credentials = {
    login: randomUUID(),
    password: randomUUID(),
    register: true,
  }
  const auth = await api.post('/api/auth', { data: credentials })
  assert.equal(auth.status(), 200)
  const cookie = auth.headers()['set-cookie']
  for (const attr of [/secure/i, /httponly/i, /samesite=strict/i])
    assert.match(cookie, attr)
  const { id: uid } = await auth.json()
  const data = { uid, changes: [], cursor: 0 }
  assert.equal((await api.post('/api/sync', { data })).status(), 200)
  assert.equal(
    (
      await api.post('/api/sync', {
        data,
        headers: { Origin: 'https://other.invalid' },
      })
    ).status(),
    403,
  )
  assert.equal(
    (
      await api.post('/api/delete', {
        data: { uid, password: credentials.password },
      })
    ).status(),
    200,
  )
  assert.equal((await api.post('/api/sync', { data })).status(), 401)
  console.log('HTTPS, cookie flags, origin, authenticated sync and deletion OK')
} finally {
  await api?.dispose()
  for (const p of services.reverse())
    if (p.pid && p.exitCode == null) {
      const done = once(p, 'exit')
      p.kill()
      await done
    }
  rmSync(dir, { recursive: true, force: true })
}
