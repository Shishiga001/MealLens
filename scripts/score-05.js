import { family } from './ingredient-family.js'
import fs from 'node:fs'
import { recognize } from '../server/recognition.js'
import { candidate, rescale } from '../src/estimate.js'
import { foods, mass, sum } from '../src/nutrition.js'
const median = (arr) => {
  const a = arr.filter(Number.isFinite).sort((a, b) => a - b)
  const k = Math.floor(a.length / 2)
  return !a.length ? null : +((a[k] + a[(a.length - 1) >> 1]) / 2).toFixed(2)
}
function measure(row, items, weigh = false) {
  let lines = items.map((x) => candidate(x, foods))
  if (weigh) lines = rescale(lines, Math.round(row.mass * 10) / 10) || lines
  const names = lines.filter((x) => x.n).map((x) => family(x.en || x.name))
  const wanted = new Set(
    row.ingredients
      .filter(([, g]) => g >= 0.1 * row.mass)
      .map(([name]) => family(name)),
  )
  const nutrients = lines.length ? sum(lines) : []
  const kcal = nutrients[0] ?? null
  const ape = (x, y) => (x == null ? null : (100 * Math.abs(x - y)) / y)
  return {
    macroAE:
      kcal == null
        ? []
        : nutrients.slice(1, 4).map((v, i) => Math.abs(v - row.n[i + 1])),
    id: row.id,
    count: row.ingredients.length,
    massError: lines.length ? ape(mass(lines), row.mass) : null,
    energyError: ape(kcal, row.n[0]),
    wanted: wanted.size,
    hits: [...wanted].filter((w) => names.includes(w)).length,
    duplicates: +(new Set(names).size < names.length),
    empty: +!lines.length,
  }
}
function report(name, d) {
  const total = (k) => d.reduce((s, x) => s + x[k], 0)
  console.log(
    name,
    JSON.stringify({
      n: d.length,
      empty: total('empty'),
      complete: d.filter((x) => x.energyError != null).length,
      medMass: median(d.map((x) => x.massError)),
      medKcal: median(d.map((x) => x.energyError)),
      medMacroAE: [0, 1, 2].map((i) => median(d.map((x) => x.macroAE[i]))),
      matched: total('hits'),
      wanted: total('wanted'),
      duplicateRows: total('duplicates'),
    }),
  )
}
const local = process.argv.includes('--local')
for (const model of ['4b', '2b', 'q35']) {
  const output = 'docs/results/eval05-' + model + '.jsonl'
  const path = local ? '.models/eval05-' + model + '.jsonl' : output
  if (!fs.existsSync(path)) continue
  const rows = fs.readFileSync(path, 'utf8').trim().split('\n').map(JSON.parse)
  if (new Set(rows.map((x) => x.group)).size !== rows.length)
    throw Error('repeated group')
  const sets = { single: [], pair: [], weighed: [] }
  if (!local) sets.before = []
  const retries =
    model === '4b' && local && fs.existsSync('.models/retries-4b.jsonl')
      ? fs
          .readFileSync('.models/retries-4b.jsonl', 'utf8')
          .trim()
          .split('\n')
          .map(JSON.parse)
      : []
  const quick = []
  for (const row of rows) {
    const single = { images: ['a'] },
      pair = { images: ['a', 'c'] }
    const items = recognize(row.pair, pair).items
    if (model === '4b') {
      if (local) row.retry = retries.find((r) => r.id === row.id)
      const source = row.retry || row.single
      quick.push(measure(row, recognize(source, single).items))
    }
    if (!local) sets.before.push(measure(row, row.before))
    sets.single.push(measure(row, recognize(row.single, single).items))
    sets.pair.push(measure(row, items))
    sets.weighed.push(measure(row, items, true))
  }
  console.log(model)
  if (quick.length && (!local || retries.length)) {
    report('fallback', quick)
    report(
      'fallback vs pair',
      quick.filter(
        (x, i) => sets.pair[i].energyError != null && x.energyError != null,
      ),
    )
    report(
      'pair vs fallback',
      sets.pair.filter(
        (x, i) => quick[i].energyError != null && x.energyError != null,
      ),
    )
  }
  for (const [k, d] of Object.entries(sets)) report(k, d)
  for (const [k, test] of [
    ['simple', (n) => n === 1],
    ['mixed', (n) => n >= 2 && n <= 4],
    ['complex', (n) => n > 4],
  ])
    report(
      k,
      sets.pair.filter((x) => test(x.count)),
    )
  if (!local)
    for (const [k, d] of Object.entries(sets)) {
      report(
        k + '-common',
        d.filter(
          (x, i) =>
            sets.single[i].energyError != null &&
            sets.pair[i].energyError != null &&
            sets.before[i].energyError != null,
        ),
      )
    }
  report('first30', sets.pair.slice(0, 30))
  if (model === '4b') {
    const subset = sets.pair.filter((x) => x.count > 1)
    report('composition', subset)
    report(
      'composition-weighed',
      sets.weighed.filter((x) => x.count > 1),
    )
    if (!local)
      for (const key of ['before', 'pair'])
        report(
          'version-' + key,
          sets[key].filter(
            (x, i) =>
              sets.before[i].energyError != null &&
              sets.pair[i].energyError != null,
          ),
        )
  }
}
