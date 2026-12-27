import fs from 'node:fs'
import assert from 'node:assert/strict'
import { avg, sum, foods } from '../src/nutrition.js'
import { rescale, candidate } from '../src/estimate.js'
import validation from '../docs/validation-ids.json' with { type: 'json' }
import blind from '../docs/blind-ids.json' with { type: 'json' }
const root = process.argv.includes('--local') ? '.models/' : 'docs/results/'
const read = (name) =>
  JSON.parse(
    fs.readFileSync(
      (name === 'blind-4b' ? root : 'docs/results/') + name + '.json',
    ),
  )
const reference = JSON.parse(fs.readFileSync('docs/results/reference.json'))
const baseline = read('validation-baseline'),
  small = read('validation-2b'),
  selected = read('validation-4b'),
  initial = read('blind-initial'),
  final = read('blind-4b')
const matched = (x) => x.kcal != null
const shared = validation
  .flat()
  .filter((id) =>
    [baseline, small, selected].every((run) =>
      run.some((x) => x.id === id && matched(x)),
    ),
  )
const round = (x) => (x == null ? null : Math.round(x * 10) / 10)
function evaluate(data, ids) {
  assert.deepEqual(
    data.map((x) => x.id),
    ids,
  )
  const full = data.filter(matched)
  const paired = full.filter((x) => shared.includes(x.id))
  const errors = data
    .map((x) => Math.abs(x.referenceG - x.mass))
    .sort((a, b) => a - b)
  const errorKcal = (rows) =>
    round(avg(rows.map((x) => Math.abs(x.kcal - x.referenceKcal))))
  const checked = full.map((x) => {
    const rows = x.items.map((i) => candidate(i, foods))
    const n = sum(rows)
    assert.ok(Math.abs(n[0] - x.kcal) < 1e-6)
    const adjusted = rescale(rows, x.referenceG)
    return { id: x.id, n, adjusted: adjusted ? sum(adjusted)[0] : null }
  })
  return {
    n: data.length,
    empty: data.filter((x) => !x.items.length).length,
    matched: full.length,
    maeG: round(avg(errors)),
    medianG: round(
      (errors[Math.floor(errors.length / 2)] +
        errors[Math.floor((errors.length - 1) / 2)]) /
        2,
    ),
    maeKcal: errorKcal(full),
    pairedN: paired.length,
    pairedKcal: errorKcal(paired),
    weighedN: checked.filter((x) => x.adjusted != null).length,
    weighedKcal: round(
      avg(
        checked
          .filter((x) => x.adjusted != null)
          .map((x) => Math.abs(x.adjusted - reference[x.id].n[0])),
      ),
    ),
    maePFC: [1, 2, 3].map((i) =>
      round(avg(checked.map((x) => Math.abs(x.n[i] - reference[x.id].n[i])))),
    ),
  }
}
for (const [name, data] of Object.entries({
  baseline,
  small,
  selected,
  initial,
  final,
})) {
  const groups = name === 'final' || name === 'initial' ? blind : validation
  console.log(name, JSON.stringify(evaluate(data, groups.flat())))
  if (name === 'final' || name === 'selected')
    for (const ids of groups)
      console.log(
        'group',
        JSON.stringify(
          evaluate(
            data.filter((x) => ids.includes(x.id)),
            ids,
          ),
        ),
      )
}
// Grouped, post-hoc text check: does the model mention the main food anywhere?
// Skips only invalid names. Does not assess false positives, state or mass.
const synonyms = {
  'corn on the cob': /\bcorn\b/i,
  berries: /berr(y|ies)/i,
  salmon: /salmon/i,
  olives: /olives?/i,
  carrot: /carrot/i,
  'scrambled eggs': /scrambled egg/i,
  grapes: /grapes?/i,
}
const hits = []
for (const x of final) {
  const dominant = reference[x.id].main
  if (dominant === 'deprecated') continue
  const pattern = synonyms[dominant]
  const found = x.items.some((y) =>
    pattern
      ? pattern.test(y.description)
      : y.description.toLowerCase().includes(dominant),
  )
  hits.push(found)
  if (!found) console.log('miss', x.id, dominant)
}
console.log('dominant', hits.filter(Boolean).length, '/', hits.length)
