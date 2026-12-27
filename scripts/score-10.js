import fs from 'node:fs'
import assert from 'node:assert/strict'
import { candidate, rescale, reviewOrder } from '../src/estimate.js'
import { foods, mass, sum } from '../src/nutrition.js'

const read = (path) =>
  fs.readFileSync(path, 'utf8').trim().split('\n').map(JSON.parse)
const results = read(process.argv[2] || 'docs/results/release10-4b.jsonl')
const previous = read('docs/results/eval06-4b.jsonl')
const development = read('docs/results/eval05-4b.jsonl')
const seen = new Set([...development, ...previous].map((r) => r.group))
assert.equal(new Set(results.map((r) => r.group)).size, results.length)
for (const row of results) {
  assert.equal(row.repeat, seen.has(row.group))
  assert.ok(row.mass > 0 && row.n[0] > 0 && row.n.every(Number.isFinite))
}
for (const old of previous) {
  const row = results.find((r) => r.id === old.id)
  assert.equal(row.mass, old.mass)
  assert.deepEqual(row.n, old.n)
}
function median(values) {
  if (!values.length) return null
  const sorted = values.toSorted((a, b) => a - b)
  const i = Math.floor(values.length / 2)
  return +((sorted[i] + sorted[values.length - 1 - i]) / 2).toFixed(2)
}
const pct = (x, y) => (100 * Math.abs(x - y)) / y
function measure(row, mode) {
  const lines = reviewOrder(
    row[mode].map((item) =>
      candidate(item, foods, { views: mode === 'single' ? 1 : 2 }),
    ),
  )
  if (!lines.length) return {}
  const out = { mass: pct(mass(lines), row.mass) }
  if (lines.some((x) => !x.n)) return out
  const nutrients = sum(lines)
  const grams = Math.round(row.mass * 10) / 10
  const weighed = rescale(lines, grams)
  assert.ok(weighed && Math.abs(mass(weighed) - grams) < 1e-6, row.id)
  out.kcal = pct(nutrients[0], row.n[0])
  out.weighed = pct(sum(weighed)[0], row.n[0])
  out.macros = nutrients.slice(1, 4).map((v, i) => Math.abs(v - row.n[i + 1]))
  return out
}
function report(rows) {
  const present = rows.filter((x) => x.mass != null)
  const full = rows.filter((x) => x.kcal != null)
  return {
    total: rows.length,
    empty: rows.length - present.length,
    complete: full.length,
    mass: median(present.map((x) => x.mass)),
    kcal: median(full.map((x) => x.kcal)),
    weighed: median(full.map((x) => x.weighed)),
    improved: full.filter((x) => x.weighed < x.kcal).length,
    worse: full.filter((x) => x.weighed > x.kcal).length,
    macros: [0, 1, 2].map((i) => median(full.map((x) => x.macros[i]))),
  }
}
for (const [name, rows] of Object.entries({
  all: results,
  new: results.filter((x) => !x.repeat),
  repeat: results.filter((x) => x.repeat),
  simple: results.filter((x) => x.ingredients === 1),
  mixed: results.filter((x) => x.ingredients > 1),
})) {
  const single = rows.map((r) => measure(r, 'single'))
  const pair = rows.map((r) => measure(r, 'pair'))
  const common = single.map((r, i) => r.kcal != null && pair[i].kcal != null)
  for (const [mode, metrics] of Object.entries({ single, pair })) {
    console.log(name, mode, JSON.stringify(report(metrics)))
    if (name === 'all') {
      const both = metrics.filter(
        (_, i) => single[i].mass != null && pair[i].mass != null,
      )
      console.log(
        'paired mass',
        mode,
        both.length,
        median(both.map((x) => x.mass)),
      )
      console.log(
        'paired',
        mode,
        JSON.stringify(report(metrics.filter((_, i) => common[i]))),
      )
    }
  }
}
