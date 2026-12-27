import { family } from './ingredient-family.js'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import { recognize } from '../server/recognition.js'
import { candidate, rescale } from '../src/estimate.js'
import { byId, foods, mass, sum } from '../src/nutrition.js'

const read = (file) =>
  fs.readFileSync(file, 'utf8').trim().split('\n').map(JSON.parse)
const development = read('docs/results/eval05-4b.jsonl')
const holdout = read('docs/results/eval06-4b.jsonl')
const components = new Map(
  read('docs/results/components06-4b.jsonl').map((x) => [x.id, x]),
)
assert.equal(components.size, holdout.length)
const groups = [...development, ...holdout].map((r) => r.group)
assert.equal(groups.length, new Set(groups).size, 'Duplicate dish group')
const median = (values) => {
  const sorted = values.filter(Number.isFinite).sort((a, b) => a - b)
  const half = sorted.length / 2
  if (!sorted.length) return null
  return +(
    (sorted[Math.floor(half)] + sorted[Math.ceil(half) - 1]) /
    2
  ).toFixed(2)
}
const error = (value, ref) => (100 * Math.abs(value - ref)) / ref
function evaluate(row, mode, version) {
  const pair = mode === 'pair'
  const source =
    version === 'components'
      ? components.get(row.id)
      : pair
        ? row.pair
        : row.retry || row.single
  assert.ok(!source.error)
  const { items } =
    version === '0.5' && row.baseline
      ? { items: row.baseline[mode] }
      : recognize(source, {
          images: pair ? ['A', 'C'] : ['A'],
          extended: version === 'variants' || version === 'components',
        })
  const defaultMass =
    items.length === 1 &&
    !!items[0].id &&
    !items[0].count &&
    items[0].grams === 100
  // Experimental shrinkage halfway to the development median of 55.5 g.
  if (version === 'trial' && defaultMass) items[0].grams = 78
  const lines = items.map((x) => candidate(x, foods))
  const result = {
    defaultMass,
    empty: !lines.length,
    simple: row.ingredients.length === 1,
  }
  if (!lines.length) return result
  result.mass = error(mass(lines), row.mass)
  if (lines.some((x) => !x.n)) return result
  const n = sum(lines)
  result.kcal = error(n[0], row.n[0])
  result.macro = n.slice(1, 4).map((v, i) => Math.abs(v - row.n[i + 1]))
  const weighed = rescale(lines, Math.round(row.mass * 10) / 10)
  if (weighed) result.weighed = error(sum(weighed)[0], row.n[0])
  return result
}
function report(label, results) {
  const complete = results.filter((x) => x.kcal != null)
  console.log(
    label,
    JSON.stringify({
      n: results.length,
      empty: results.filter((x) => x.empty).length,
      complete: complete.length,
      mass: median(results.map((x) => x.mass)),
      kcal: median(complete.map((x) => x.kcal)),
      macro: [0, 1, 2].map((i) => median(complete.map((x) => x.macro[i]))),
      weighed: median(complete.map((x) => x.weighed)),
      defaults: results.filter((x) => x.defaultMass).length,
    }),
  )
}
for (const [name, rows] of [
  ['development', development],
  ['holdout', holdout],
]) {
  for (const mode of ['single', 'pair']) {
    const base = rows.map((r) => evaluate(r, mode, '0.5'))
    const modes = ['0.5', '0.6', 'variants', 'trial']
    if (name === 'holdout' && mode === 'pair') modes.push('components')
    for (const version of modes) {
      const current = rows.map((r) => evaluate(r, mode, version))
      const common = current.filter(
        (x, i) => base[i].kcal != null && x.kcal != null,
      )
      const label = [name, mode, version].join(' ')
      report(label, current)
      report(label + ' paired', common)
      if (mode === 'pair' && name === 'holdout' && version === '0.6') {
        assert.deepEqual(
          current,
          base,
          'Automatic results differ from the frozen baseline',
        )
      }
      if (version === 'components') {
        report(
          'matched base',
          base.filter((x, i) => x.kcal != null && current[i].kcal != null),
        )
        report(
          'base then components if incomplete',
          base.map((x, i) => (x.kcal == null ? current[i] : x)),
        )
      }
      if (mode === 'pair') {
        report(
          label + ' simple',
          current.filter((x) => x.simple),
        )
        report(
          label + ' mixed',
          current.filter((x) => !x.simple),
        )
        report(
          label + ' 100g',
          current.filter((x) => x.defaultMass),
        )
      }
    }
  }
}

// Diagnostic groups overlap. A missed family may reflect the dictionary itself.
function audit(rows) {
  const stats = {
    wanted: 0,
    found: 0,
    unmatched: 0,
    missing: 0,
    unresolved: 0,
    unclearPreparation: 0,
    weightHelps: 0,
    complete: 0,
  }
  for (const row of rows) {
    const items =
      row.baseline?.pair ?? recognize(row.pair, { images: ['a', 'c'] }).items
    const names = items.filter((x) => x.id).map((x) => family(byId[x.id].en))
    const wanted = new Set(
      row.ingredients
        .filter(([, g]) => g >= row.mass * 0.1)
        .map(([name]) => family(name)),
    )
    const missing = [...wanted].filter((name) => !names.includes(name))
    stats.wanted += wanted.size
    stats.found += wanted.size - missing.length
    if (missing.length) stats.missing++
    const unknown = items.filter((x) => !x.id)
    if (unknown.length) stats.unmatched++
    stats.unresolved += unknown.length
    if (
      items.some(
        (x) =>
          byId[x.id]?.group &&
          !/boiled|grill|raw|baked|uncooked|steamed|roast|fried|cooked|scrambled|stewed|breaded|dry|batter/i.test(
            x.description,
          ),
      )
    )
      stats.unclearPreparation++
    const result = evaluate(row, 'pair', '0.5')
    if (result.kcal != null) {
      stats.complete++
      if (result.weighed != null && result.weighed < result.kcal)
        stats.weightHelps++
    }
  }
  return stats
}
console.log('audit development', audit(development))
console.log('audit holdout', audit(holdout))
