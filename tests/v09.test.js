import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { snapshot, verify } from '../scripts/database.js'
import {
  readFileSync,
  writeFileSync,
  mkdtempSync,
  rmSync,
  readdirSync,
} from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { spawnSync } from 'node:child_process'
test('live SQLite WAL, checked snapshot without sessions, new-file restore, receipts and failures', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'nutriq-db-'))
  const dbPath = join(dir, 'source.sqlite'),
    file = join(dir, 'backup.sqlite'),
    next = join(dir, 'restored.sqlite')
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const schema = spawnSync(
    process.execPath,
    ['--input-type=module', '-e', "import './server/db.js'"],
    {
      env: { ...process.env, DATABASE_URL: '', DB_FILE: dbPath },
      windowsHide: true,
    },
  )
  assert.equal(schema.status, 0, schema.stderr?.toString())
  const db = new DatabaseSync(dbPath)
  try {
    db.exec(`PRAGMA wal_autocheckpoint=0;
 INSERT INTO accounts VALUES ('a','guest','example',1);
 INSERT INTO records VALUES ('a','e',1,'{"kind":"water","ml":250}');
 INSERT INTO sessions VALUES ('secret-test-token','a',12345);
 INSERT INTO receipts VALUES ('a','operation',1);`)
    assert.ok(readFileSync(dbPath + '-wal').length > 0)
    const stats = await snapshot(dbPath, file)
    assert.equal(stats.sessions, 0)
    assert.equal(stats.records, 1)
    assert.equal(db.prepare('SELECT count(*) n FROM sessions').get().n, 1)
    db.exec("UPDATE records SET body='null'")
    assert.equal(verify(file).accounts, 1)
    await assert.rejects(snapshot(dbPath, file), /already exists/)
    await snapshot(file, next)
    const restored = new DatabaseSync(next, { readOnly: true })
    try {
      assert.equal(
        restored.prepare("SELECT rev FROM receipts WHERE op='operation'").get()
          .rev,
        1,
      )
      assert.equal(
        JSON.parse(restored.prepare('SELECT body FROM records').get().body).ml,
        250,
      )
      assert.equal(
        restored.prepare('SELECT count(*) n FROM sessions').get().n,
        0,
      )
    } finally {
      restored.close()
    }
    assert.ok(!readFileSync(file).includes('secret-test-token'))
    const broken = join(dir, 'bad.sqlite')
    writeFileSync(broken, 'broken')
    await assert.rejects(snapshot(broken, join(dir, 'not-created.sqlite')))
    assert.ok(!readdirSync(dir).includes('not-created.sqlite'))
    await assert.rejects(snapshot(file, dbPath), /already exists/)
  } finally {
    db.close()
  }
})
test('container includes the runtime modules imported by server files', () => {
  const docker = readFileSync('Dockerfile', 'utf8').split('FROM ').at(-1)
  for (const name of readdirSync('server').filter((n) => n.endsWith('.js'))) {
    const source = readFileSync(join('server', name), 'utf8')
    for (const match of source.matchAll(/from ['"]\.\.\/(src\/[^'"]+)['"]/g))
      assert.ok(docker.includes(match[1]), match[1])
  }
  assert.ok(docker.includes('scripts/database.js'))
})
