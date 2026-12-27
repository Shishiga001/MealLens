// SQLite maintenance. Never copy a live main file directly: the WAL may contain committed data.
import { DatabaseSync, backup } from 'node:sqlite'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  linkSync,
  chmodSync,
  rmSync,
} from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

function inspect(db) {
  db.exec('PRAGMA trusted_schema=OFF')
  const rows = db.prepare('PRAGMA integrity_check').all()
  if (
    rows.length !== 1 ||
    rows[0].integrity_check !== 'ok' ||
    db.prepare('PRAGMA foreign_key_check').get()
  )
    throw Error('Database integrity check failed')
  for (const [name, columns] of Object.entries({
    accounts: 'id,login,password,cursor',
    records: 'uid,id,rev,body',
    sessions: 'token,uid,expires',
    receipts: 'uid,op,rev',
  })) {
    if (
      !db
        .prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name=?")
        .get(name)
    )
      throw Error('Not a MealLens database')
    db.prepare('SELECT ' + columns + ' FROM ' + name + ' LIMIT 0').all()
  }
  if (
    db
      .prepare(
        'SELECT 1 FROM records r JOIN accounts a ON r.uid=a.id WHERE r.rev>a.cursor OR NOT json_valid(r.body) LIMIT 1',
      )
      .get()
  )
    throw Error('Invalid MealLens records')
  return db
    .prepare(
      'SELECT (SELECT count(*) FROM accounts) AS accounts,(SELECT count(*) FROM records) AS records,(SELECT count(*) FROM sessions) AS sessions',
    )
    .get()
}
export function verify(filename) {
  const db = new DatabaseSync(filename, { readOnly: true })
  try {
    return inspect(db)
  } finally {
    db.close()
  }
}
export async function snapshot(source, output) {
  const target = resolve(output)
  if (['', '-wal', '-shm', '-journal'].some((s) => existsSync(target + s)))
    throw Error('Destination already exists. Choose a new filename.')
  mkdirSync(dirname(target), { recursive: true, mode: 0o700 })
  const dir = mkdtempSync(join(dirname(target), '.nutriq-'))
  const file = join(dir, 'copy.sqlite')
  try {
    const db = new DatabaseSync(source, { readOnly: true })
    try {
      await backup(db, file)
    } finally {
      db.close()
    }
    chmodSync(file, 0o600)
    const copy = new DatabaseSync(file)
    try {
      inspect(copy)
      copy.exec(
        'PRAGMA journal_mode=DELETE; PRAGMA secure_delete=ON; DELETE FROM sessions;',
      )
    } finally {
      copy.close()
    }
    const stats = verify(file)
    if (stats.sessions !== 0) throw Error('Sessions were not cleared')
    // Atomic publish to a new name, even if another backup job runs concurrently.
    linkSync(file, target)
    return stats
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}
async function run() {
  const [action, src, target] = process.argv.slice(2)
  if (process.env.DATABASE_URL)
    throw Error(
      'PostgreSQL configured. Use pg_dump and pg_restore as documented in docs/v09.md.',
    )
  const db = process.env.DB_FILE || '.data/nutriq.sqlite'
  if (action === 'verify' && src && !target) return verify(src)
  if (action === 'restore' && src && target) return snapshot(src, target)
  if (action === 'backup' && !target) {
    const output =
      src ||
      join(
        dirname(db),
        'backups',
        'meallens-' + new Date().toISOString().replaceAll(':', '-') + '.sqlite',
      )
    const stats = await snapshot(db, output)
    return { output, ...stats }
  }
  throw Error(
    'Usage: database.js backup [new-file] | verify file | restore backup new-file',
  )
}
if (
  process.argv[1] &&
  pathToFileURL(process.argv[1]).href === import.meta.url
) {
  run()
    .then((result) => console.log(JSON.stringify(result)))
    .catch((e) => {
      console.error(e.message)
      process.exitCode = 1
    })
}
