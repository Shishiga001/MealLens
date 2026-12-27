import test from 'node:test'
import assert from 'node:assert/strict'
import { calculatePlan, daily, energy } from '../src/planner.js'
import { daysFor, shift, sum } from '../src/nutrition.js'
import { patternFor, trendsByDay } from '../src/insights.js'
import { assess } from '../src/trends.js'
import { recommendations } from '../src/suggestions.js'
import {
  alternatives,
  budgetKey,
  distribute,
  pack,
  resolveMenu,
  shoppingList,
} from '../src/menu.js'
import { readBackup } from '../src/backup.js'
const today = '2026-03-26'
const p = {
  sex: 'm',
  age: 30,
  weight: 80,
  height: 180,
  activity: 1.4,
  goal: 'lose',
  rate: 0.25,
  target: 72,
  started: shift(today, -21),
  special: false,
  split: true,
  workouts: [{ type: 'strength', minutes: 60, days: [1, 3, 5] }],
}
p.calculation = calculatePlan(p)
p.goals = p.calculation.goals
const logs = (measure = () => ({ steps: 6000 }), ratio = () => 1) =>
  Array.from({ length: 21 }, (_, i) => {
    const day = shift(p.started, i)
    return [
      { day, kind: 'measure', weight: 80, ...measure(i) },
      {
        kind: 'entry',
        day,
        slot: 0,
        items: [{ g: 100 * ratio(i), n: daily(p.calculation, day) }],
      },
    ]
  }).flat()
test('All three weeks need activity evidence. Never turn missing minutes into rest days', () => {
  const gap = assess(
    p,
    logs((i) => (i < 7 || i >= 14 ? { steps: 6500 } : {})),
    today,
  )
  assert.equal(gap.reason, 'missingActivity')
  assert.equal(gap.weeks[1].stepDays, 0)
  assert.equal(gap.weeks[1].training, null)
  assert.equal(
    assess(
      p,
      logs((i) => (i % 7 === 0 ? {} : { minutes: 0 })),
      today,
    ).reason,
    'missingActivity',
  )
  const rest = assess(
    p,
    logs(() => ({ minutes: 0 })),
    today,
  )
  assert.equal(rest.reason, 'adjust')
  assert.equal(rest.weeks[0].training, 0)
  assert.deepEqual(rest.weeklyChanges, [0, 0])
  assert.equal(energy(rest.proposal.goals), p.goals[0] - 80)
  assert.equal(
    assess(
      p,
      logs((i) => ({ steps: i < 7 ? 6000 : i < 14 ? 8000 : 7000 })),
      today,
    ).reason,
    'activity',
  )
})
test('Coverage rejects partial days even when the weekly calorie average looks acceptable', () => {
  const data = logs(undefined, (i) => (i % 7 < 4 ? 1 : 0.84))
  const report = assess(p, data, today)
  assert.equal(report.reason, 'coverage')
  assert.equal(report.weeks[2].usable, 4)
  assert.equal(report.weeks[2].onPlan, 4)
  assert.equal(report.proposal, undefined)
  const future = logs()
  future.push({
    day: today,
    kind: 'entry',
    slot: 0,
    items: [{ n: [9999, 0, 0, 0], g: 100 }],
  })
  assert.deepEqual(assess(p, future, today), assess(p, logs(), today))
})
test('All 15 metrics distinguish absent food, unknown nutrients and known zero', () => {
  const entries = [
    {
      day: shift(today, -2),
      kind: 'entry',
      slot: 0,
      items: [{ g: 100, n: Array(15).fill(0) }],
    },
    {
      day: shift(today, -1),
      kind: 'entry',
      slot: 0,
      items: [
        { g: 100, n: Array(15).fill(10) },
        { g: 100, n: [20, 1, 1, 1] },
      ],
    },
  ]
  const stats = trendsByDay(daysFor(today, 3, entries))
  assert.equal(stats.logged, 2)
  assert.equal(stats.coverage.length, 15)
  assert.equal(stats.coverage[0].known, 2)
  assert.equal(stats.coverage[0].mean, 15)
  for (const x of stats.coverage.slice(4)) {
    assert.equal(x.known, 1)
    assert.equal(x.missing, 1)
    assert.equal(x.mean, 0)
  }
})
test('Only recurring evidence on the active plan produces a recommendation', () => {
  const days = daysFor(today, 7, logs())
  assert.equal(patternFor(days, p, today).i, undefined)
  const low = days.map((x) => ({ ...x, n: [...x.n.slice(0, 4), 9] }))
  const gap = patternFor(low, p, today)
  assert.equal(gap.i, 4)
  assert.equal(gap.low, 6)
  assert.equal(gap.days, 6)
  assert.equal(patternFor(low.slice(-5), p, today).i, undefined)
  assert.equal(
    patternFor(low, { ...p, started: shift(today, -2) }, today).i,
    undefined,
  )
  assert.equal(patternFor(low, { ...p, special: true }, today), null)
  const sparse = low.map((x, i) => (i < 2 ? { ...x, n: x.n.slice(0, 4) } : x))
  assert.equal(patternFor(sparse, p, today).i, undefined)
  assert.equal(
    patternFor(
      low.map((x, i) => (i < 4 ? { ...x, n: [...x.n.slice(0, 4), 50] } : x)),
      p,
      today,
    ).i,
    undefined,
  )
})
const app = {
  all: [],
  profile: p,
  day: today,
  goals: p.goals,
  n: [250, 14, 9, 25],
  fiber: 30,
}
const options = recommendations(app, 'рис, огурец, авокадо')
test('Recipe IDs remain stable. Pantry and dietary exclusions apply to all 30 recipes', () => {
  assert.equal(options.length, 30)
  const pantry = recommendations(app, 'йогурт, молоко, миндаль')
  assert.ok(pantry.some((r) => r.stocked.includes('170894')))
  assert.ok(
    !pantry.some(
      (r) =>
        r.stocked.includes('168409') ||
        r.stocked.includes('172182') ||
        r.stocked.includes('170187'),
    ),
  )
  assert.equal(options.find((x) => x.idx === 17).name, 'Салат с тунцом')
  assert.equal(options[0].stocked.length, 3)
  for (const opt of options)
    assert.ok(opt.values.slice(0, 4).every(Number.isFinite))
  const list = recommendations(
    {
      ...app,
      profile: {
        ...p,
        diet: 'vegan',
        exclude: 'глютен, орехи, соя, фасоль, помидоры',
      },
    },
    'тофу, рис',
  )
  assert.ok(list.length)
  assert.ok(
    list.every((r) =>
      r.items.every(
        (x) =>
          !/помидор|фасоль|орех|тофу|соев|куриц|курин|яйцо|творог|лосос|тунец|йогурт|кревет|миндал|макарон/i.test(
            x.name,
          ),
      ),
    ),
  )
  assert.equal(recommendations({ ...app, trackingOnly: true }, '').length, 0)
  assert.equal(
    recommendations({ ...app, profile: { ...p, special: true } }, '').length,
    0,
  )
})
test('Swap previews round-trip with the same portions, basket quantities and pins', () => {
  const rows = distribute(options, app.goals, app.n, 3)
  rows[0].pin = true
  assert.deepEqual(alternatives(options, app.goals, app.n, rows, rows[0]), [])
  const choices = alternatives(options, app.goals, app.n, rows, rows[1])
  assert.ok(choices.length >= 4)
  for (const alt of choices) {
    const next = [rows[0], alt, rows[2]]
    assert.ok(!rows.some((x) => x.idx === alt.idx))
    const plan = pack(today, next, 'рис', true, 3, budgetKey(app.goals, app.n))
    const backed = readBackup(
      JSON.stringify({
        version: 1,
        records: [{ id: 'plan:' + today, ...plan }],
      }),
    )[0][1]
    const restored = resolveMenu(backed, options, app.goals, app.n)
    assert.deepEqual(
      restored.map((x) => x.values),
      next.map((x) => x.values),
    )
    assert.ok(
      sum(restored.flatMap((r) => r.items))[0] <= app.goals[0] - app.n[0],
    )
    const purchase = shoppingList([{ rows: restored }])
    for (const { id, grams } of purchase) {
      const total = next
        .flatMap((x) => x.items)
        .filter((x) => x.id === id)
        .reduce((a, x) => a + x.g, 0)
      assert.ok(Math.abs(total - grams) < 1e-8)
    }
    const onlyPin = resolveMenu(backed, options, app.goals, app.goals)
    assert.deepEqual(
      onlyPin.map((x) => x.values),
      [rows[0].values],
    )
  }
})
