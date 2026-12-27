// Run from the project root and point to a pristine extraction of 0.5.0.
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
const dir = process.argv[2]
assert.ok(dir, 'Path to 0.5.0 is required')
assert.equal(
  JSON.parse(readFileSync(resolve(dir, 'package.json'), 'utf8')).version,
  '0.5.0',
)
const { recognize } = await import(
  pathToFileURL(resolve(dir, 'server/recognition.js'))
)
const read = (file) =>
  readFileSync(file, 'utf8').trim().split('\n').map(JSON.parse)
const retries = read('.models/retries06-4b.jsonl')
const rows = read('.models/eval06-4b.jsonl')
for (const row of rows) {
  if (!row.single.items.length && row.single.ms < 12000) {
    row.retry = retries.find((x) => x.id === row.id)
    assert.ok(row.retry)
  }
  row.baseline = {
    single: recognize(row.retry || row.single, { images: ['a'] }).items,
    pair: recognize(row.pair, { images: ['a', 'c'] }).items,
  }
}
writeFileSync(
  '.models/baseline06-4b.jsonl',
  rows.map((x) => JSON.stringify(x)).join('\n') + '\n',
)
