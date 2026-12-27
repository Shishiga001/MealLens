import { ideas } from '../src/ideas.js'
import { validCode } from '../src/packaging.js'
import { lookupBarcode } from './barcode.js'
import { answerSchema } from './dialogue.js'
import express from 'express'
import helmet from 'helmet'
import { rateLimit } from 'express-rate-limit'
import { promisify } from 'node:util'
import {
  randomUUID,
  randomBytes,
  scrypt,
  createHash,
  timingSafeEqual,
} from 'node:crypto'
import { z } from 'zod'
import { batch } from './records.js'
import { sync, transaction } from './db.js'
import { infer } from './ai.js'
import { pcBridge } from './pc-worker.js'
import { readFileSync } from 'node:fs'
import {watch,announce} from './updates.js'
const app = express(),
  env = process.env,
  port = Number(env.PORT || 4173),
  onRender = env.RENDER === 'true',
  origin = env.APP_ORIGIN || (onRender ? env.RENDER_EXTERNAL_URL : undefined)
if (onRender && !origin) throw Error('Render requires an HTTPS origin')
const local = !origin
if (
  origin &&
  (!origin.startsWith('https://') || new URL(origin).origin !== origin)
)
  throw Error('Use HTTPS for APP_ORIGIN')
if (origin)
  app.set('trust proxy', onRender || env.SINGLE_PROXY === '1' ? 1 : 'loopback')
app.use(
  helmet({
    strictTransportSecurity: !local,
    contentSecurityPolicy: {
      directives: {
        'upgrade-insecure-requests': local ? null : [],
        'img-src': ["'self'", 'data:', 'blob:'],
        'worker-src': ["'self'"],
        'connect-src': ["'self'"],
      },
    },
  }),
)
const fail = (status) => {
  throw Object.assign(Error(), { status })
}
const hash = (v) => createHash('sha256').update(v).digest('hex')
const derive = (pw, salt) =>
  promisify(scrypt)(pw, salt, 64, {
    N: 131072,
    r: 8,
    p: 1,
    maxmem: 160 * 1024 * 1024,
  })
const cookie = {
  httpOnly: true,
  sameSite: 'strict',
  secure: !local,
  path: '/',
}
const ttl = 30 * 24 * 3600000
const check = async (pw, stored) => {
  const [salt, digest] = stored.split(':')
  return timingSafeEqual(await derive(pw, salt), Buffer.from(digest, 'hex'))
}
const limit = (limit, windowMs = 60000) =>
  rateLimit({
    limit,
    windowMs,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 429 },
  })
if (!local && env.AI_BACKEND === 'pc') app.use('/worker', limit(60))
const pc = !local && env.AI_BACKEND === 'pc' ? pcBridge(app, env.AI_WORKER_TOKEN) : null
if (!local) app.use('/api/ai', (req, res, next) => {
  const started = Date.now()
  res.on('finish', () => console.info('meal-ai request', res.statusCode, Date.now() - started))
  next()
})
app.use(
  '/api',
  limit(150),
  (req, res, next) => {
    res.set('Cache-Control', 'no-store')
    const allowed = local
      ? [
          'http://127.0.0.1:' + port,
          'http://localhost:' + port,
          'http://localhost:5173',
          'http://127.0.0.1:5173',
        ]
      : [origin]
    if (
      !allowed.includes(req.headers.origin) ||
      !req.is('application/json') ||
      req.method !== 'POST'
    )
      fail(403)
    req.token = hash(
      req.headers.cookie?.match(/(?:^|; *)nutriq=([a-f0-9]{64})/)?.[1] || '',
    )
    next()
  },
  express.json({ limit: '5mb' }),
)
const credentials = z.object({
  login: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9_.@+-]{3,100}$/),
  password: z.string().min(10).max(200),
})
let hashing = 0
app.get('/healthz', (_req, res) =>
  res.set('Cache-Control', 'no-store').json({ ok: true }),
)
app.post('/api/auth', limit(15, 900000), async (req, res) => {
  const { login, password } = credentials.parse(req.body)
  const register = req.body.register === true
  if (hashing >= 3) fail(429)
  hashing++
  try {
    let user
    if (register) {
      const salt = randomBytes(16).toString('hex')
      user = {
        id: randomUUID(),
        password: salt + ':' + (await derive(password, salt)).toString('hex'),
      }
    } else {
      ;[user] = await transaction((q) =>
        q('SELECT * FROM accounts WHERE login=?', login),
      )
      const match = await check(
        password,
        user?.password || 'unused:' + '00'.repeat(64),
      )
      if (!user || !match) fail(401)
    }
    const token = randomBytes(32).toString('hex')
    await transaction(async (q) => {
      if (
        register &&
        !(
          await q(
            'INSERT INTO accounts(id,login,password) VALUES(?,?,?) ON CONFLICT(login) DO NOTHING RETURNING id',
            user.id,
            login,
            user.password,
          )
        ).length
      )
        fail(409)
      await q(
        'DELETE FROM sessions WHERE expires<? OR token=?',
        Date.now(),
        req.token,
      )
      await q(
        'INSERT INTO sessions(token,uid,expires) VALUES(?,?,?)',
        hash(token),
        user.id,
        Date.now() + ttl,
      )
    })
    res
      .cookie('nutriq', token, { ...cookie, maxAge: ttl })
      .json({ id: user.id, login })
  } finally {
    hashing--
  }
})
app.post('/api/ai', limit(12), async (req, res) => {
  if (!local) {
    if (
      env.AI_ENABLED !== '1' ||
      !(pc ? env.AI_WORKER_TOKEN : env.GROQ_API_KEY) ||
      !env.AI_ALLOWED_LOGIN?.trim()
    )
      fail(503)
    const [session] = await transaction((q) =>
      q(
        'SELECT a.id FROM sessions s JOIN accounts a ON a.id=s.uid WHERE s.token=? AND s.expires>? AND a.login=?',
        req.token,
        Date.now(),
        env.AI_ALLOWED_LOGIN.trim().toLowerCase(),
      ),
    )
    if (!session) fail(401)
  }
  const input = z
    .object({
      mode: z.enum(['meal', 'label', 'question', 'review']),
      images: z
        .array(
          z
            .string()
            .max(2200000)
            .regex(/^data:image\/jpeg;base64,[a-zA-Z0-9+/]+=*$/),
        )
        .max(5)
        .default([]),
      stage: z.enum(['preview', 'quick', 'refine', 'components']).optional(),
      answers: z.array(answerSchema).max(8).optional(),
      note: z.string().max(500).optional(),
      question: z.string().max(500).optional(),
      summary: z
        .object({
          today: z.array(z.number().nullable()).length(5),
          targets: z.array(z.number()).length(4),
          daysLogged: z.number(),
          knownDays: z.array(z.int().min(0).max(30)).length(5).optional(),
          windowDays: z
            .union([z.literal(7), z.literal(14), z.literal(30)])
            .optional(),
          training: z.boolean().optional(),
          lastMealTime: z
            .string()
            .regex(/^\d\d:\d\d$/)
            .optional(),
          lastWeek: z.array(z.number().nullable()).length(5),
          meanSteps: z.number().nullable(),
          options: z
            .array(z.array(z.number().nullable()).max(6))
            .max(ideas.length),
        })
        .optional(),
      plate: z.number().min(5).max(80).optional(),
    })
    .parse(req.body)
  if (
    input.mode !== 'meal' &&
    (input.images.length > 1 || input.answers || input.stage)
  )
    fail(400)
  if (
    input.mode === 'review'
      ? !input.summary
      : input.mode === 'question'
        ? !input.question
        : !input.images.length && !input.note
  )
    fail(400)
  if (!local && !pc && !['meal', 'label'].includes(input.mode)) fail(503)
  try {
    res.json(await (pc ? pc.submit(input) : infer(input, undefined, false, !local)))
  } catch (e) {
    if (!local)
      console.warn('meal-ai failed', e.status || 0, e.category || e.name)
    fail(e.status === 429 ? 429 : 503)
  }
})
app.post('/api/barcode', limit(25), async (req, res) => {
  const code = z.string().refine(validCode).parse(req.body.code)
  const { status, product } = await lookupBarcode(code, env.OFF_CONTACT || origin)
  if (status !== 200) fail(status)
  res.json(product)
})
app.use('/api', async (req, res, next) => {
  const [user] = await transaction((q) =>
    q(
      'SELECT a.id,a.login FROM accounts a JOIN sessions s ON a.id=s.uid WHERE s.token=? AND s.expires>?',
      req.token,
      Date.now(),
    ),
  )
  if (!user || user.id !== req.body.uid) fail(401)
  req.user = user
  next()
})
app.post('/api/logout', async (req, res) => {
  await transaction((q) => q('DELETE FROM sessions WHERE token=?', req.token))
  res.clearCookie('nutriq', cookie).json({})
})
app.post('/api/delete', limit(5), async (req, res) => {
  const [u] = await transaction((q) =>
    q('SELECT password FROM accounts WHERE id=?', req.user.id),
  )
  if (!(await check(z.string().max(200).parse(req.body.password), u.password)))
    fail(403)
  await transaction((q) => q('DELETE FROM accounts WHERE id=?', req.user.id))
  announce(req.user.id)
  res.clearCookie('nutriq', cookie).json({})
})

app.post('/api/watch', watch)
app.post('/api/sync', async (req,res)=>{
  const result=await sync(req.user.id,batch.parse(req.body))
  if(result.replies.some(answer=>!answer.conflict))announce(req.user.id,req.token)
  res.json(result)
})
app.use(
  express.static('dist', {
    setHeaders(res, path) {
      if (path.endsWith('sw.js') || path.endsWith('.html'))
        res.set('Cache-Control', 'no-cache')
    },
  }),
)
app.use((err, req, res, next) => {
  const status = err instanceof z.ZodError ? 400 : err.status || 500
  if (status === 500) console.error(err.code || err.name)
  res.status(status).json({ error: status })
})
app.listen(port, local ? '127.0.0.1' : env.HOST || '127.0.0.1', () => {
  console.log(origin || 'http://127.0.0.1:' + port)
  const until = Date.parse(env.AI_DIAGNOSTIC_UNTIL || '')
  if (!local && env.AI_ENABLED === '1' && Date.now() < until) {
    const diagnose = () => {
      const image = 'data:image/jpeg;base64,' + readFileSync(new URL('./diagnostic.jpg', import.meta.url)).toString('base64')
      const input = {mode:'meal',stage:'quick',images:[image]}
      Promise.resolve().then(() => pc ? pc.submit(input) : infer(input, () => {}, false, true))
        .then(result => console.info('meal-ai self-test OK', result.items.length))
        .catch(e => console.warn('meal-ai self-test FAILED', e.status || 0, e.category || e.name))
    }
    if (pc) {
      const timer = setInterval(() => {
        if (Date.now() >= until) clearInterval(timer)
        else if (pc.ready()) { clearInterval(timer); diagnose() }
      }, 1000)
      timer.unref()
    } else if (env.GROQ_API_KEY) diagnose()
  }
})
