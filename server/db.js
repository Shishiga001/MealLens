import fs from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import postgres from 'postgres'
const url = process.env.DATABASE_URL
if (process.env.RENDER === 'true' && !url)
  throw Error('DATABASE_URL is required on Render. SQLite storage there is temporary.')
const pg = url
  ? postgres(url, {
      ssl: process.env.PG_LOCAL === '1' ? false : { rejectUnauthorized: true },
      max: 5,
    })
  : null
let db,
  chain = Promise.resolve()
if (!pg) {
  fs.mkdirSync('.data', { recursive: true })
  db = new DatabaseSync(process.env.DB_FILE || '.data/nutriq.sqlite')
  db.exec(
    'PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA secure_delete=ON; PRAGMA busy_timeout=5000',
  )
}
function adapt(sql) {
  return async (query, ...args) => {
    if (!sql) return db.prepare(query).all(...args)
    let i = 0
    return sql.unsafe(
      query.replaceAll('?', () => '$' + ++i),
      args,
    )
  }
}
export function transaction(fn) {
  if (pg) return pg.begin((sql) => fn(adapt(sql)))
  const job = chain.then(async () => {
    db.exec('BEGIN IMMEDIATE')
    try {
      const result = await fn(adapt(null))
      db.exec('COMMIT')
      return result
    } catch (e) {
      db.exec('ROLLBACK')
      throw e
    }
  })
  chain = job.catch(() => {})
  return job
}
const owner = 'uid TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE'
for (const ddl of [
  'accounts(id TEXT PRIMARY KEY, login TEXT UNIQUE NOT NULL, password TEXT NOT NULL, cursor INTEGER NOT NULL DEFAULT 0)',
  'sessions(token TEXT PRIMARY KEY,' + owner + ', expires BIGINT NOT NULL)',
  'records(' +
    owner +
    ', id TEXT NOT NULL, rev INTEGER NOT NULL, body TEXT NOT NULL, PRIMARY KEY(uid,id), UNIQUE(uid,rev))',
  'receipts(' +
    owner +
    ', op TEXT NOT NULL, rev INTEGER NOT NULL, PRIMARY KEY(uid,op))',
])
  await adapt(pg)('CREATE TABLE IF NOT EXISTS ' + ddl)

export async function sync(uid, { cursor, changes }) {
  return transaction(async (q) => {
    const [user] = await q(
      'SELECT cursor FROM accounts WHERE id=?' + (pg ? ' FOR UPDATE' : ''),
      uid,
    )
    if (!user) throw Object.assign(Error(), { status: 401 })
    let rev = user.cursor
    const replies = []
    for (const { id, base, op, data } of changes) {
      const [done] = await q(
        'SELECT rev FROM receipts WHERE uid=? AND op=?',
        uid,
        op,
      )
      if (done) {
        replies.push({ op, rev: done.rev })
        continue
      }
      const [current] = await q(
        'SELECT rev,body FROM records WHERE uid=? AND id=?',
        uid,
        id,
      )
      if (base !== (current?.rev || 0)) {
        replies.push({
          op,
          conflict: {
            rev: current?.rev || 0,
            data: current ? JSON.parse(current.body) : null,
          },
        })
        continue
      }
      await q(
        'INSERT INTO records(uid,id,rev,body) VALUES(?,?,?,?) ON CONFLICT(uid,id) DO UPDATE SET rev=excluded.rev,body=excluded.body',
        uid,
        id,
        ++rev,
        JSON.stringify(data),
      )
      await q('INSERT INTO receipts(uid,op,rev) VALUES(?,?,?)', uid, op, rev)
      replies.push({ op, rev })
    }
    if (rev !== user.cursor)
      await q('UPDATE accounts SET cursor=? WHERE id=?', rev, uid)
    const rows = await q(
      'SELECT id,rev,body FROM records WHERE uid=? AND rev>? ORDER BY rev LIMIT 40',
      uid,
      cursor,
    )
    const next = rows.at(-1)?.rev ?? cursor
    return {
      replies,
      rows: rows.map((r) => ({
        id: r.id,
        rev: r.rev,
        data: JSON.parse(r.body),
      })),
      cursor: next,
      more: next < rev,
    }
  })
}
