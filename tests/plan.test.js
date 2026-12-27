import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import {
  modes,
  levels,
  maxRate,
  calculatePlan,
  balanced,
  energy,
  shares,
  daily,
  dailyGoals,
  planAt,
  activityCost,
} from '../src/planner.js'
import { assess, latestWeight } from '../src/trends.js'
import { shift } from '../src/nutrition.js'
import { batch } from '../server/records.js'
const man = {
  age: 30,
  weight: 80,
  height: 180,
  sex: 'm',
  goal: 'maintain',
  activity: 1.4,
  special: false,
}
const woman = { ...man, age: 40, sex: 'f', weight: 65, height: 165 }
const workouts = [{ type: 'strength', minutes: 60, days: [0, 2, 4] }]
const calc = (patch = {}) => calculatePlan({ ...man, ...patch })
test('resting expenditure and activity including net exercise and water', () => {
  assert.equal(calc().bmr, 1780)
  assert.equal(calc().tdee, 2492)
  assert.equal(calc().water, 3000)
  assert.equal(calc().fiber, 35)
  assert.equal(calc(woman).bmr, 1320)
  assert.equal(calc(woman).tdee, 1848)
  assert.equal(calc(woman).water, 2200)
  assert.equal(calc({ bodyFat: 20 }).lean, 64)
  assert.equal(calc({ workouts }).tdee, 2578)
  assert.equal(calc({ workouts }).training.count, 3)
  assert.ok(calc({ workouts: [{ ...workouts[0], type: 'run' }] }).tdee > 2578)
  assert.equal(calc({ workouts: [{ ...workouts[0], minutes: 30 }] }).tdee, 2535)
  assert.equal(
    activityCost({
      ...man,
      workouts: [{ type: 'run', minutes: 60, days: [1, 1] }],
    }),
    undefined,
  )
})
test('all goals, sexes and everyday activity levels preserve energy and macro ranges', () => {
  let checked = 0
  for (const body of [man, woman])
    for (const activity of levels)
      for (const goal of Object.keys(modes)) {
        const profile = {
          ...body,
          goal,
          activity,
          workouts,
          split: true,
          rate: 0.1,
          target: body.weight + 3 * modes[goal].direction,
        }
        if (goal === 'custom')
          profile.manual = calc({ ...profile, goal: 'maintain' }).goals
        const plan = calculatePlan(profile)
        assert.ifError(plan.error)
        for (const g of [plan.goals, plan.train, plan.rest]) {
          assert.equal(g[0], energy(g))
          assert.ok(Math.abs(shares(g).reduce((a, b) => a + b, 0) - 100) < 1e-8)
          assert.ok(balanced(g, body.weight))
          assert.ok(g[0] >= plan.floor && g[0] <= plan.ceiling)
        }
        assert.equal(
          Math.sign(plan.goals[0] - plan.tdee),
          modes[goal].direction,
        )
        assert.equal(plan.goals[0] * 7, plan.train[0] * 3 + plan.rest[0] * 4)
        assert.deepEqual(daily(plan, '2026-03-02'), plan.train)
        assert.deepEqual(daily(plan, '2026-03-03'), plan.rest)
        checked++
      }
  assert.equal(checked, 64)
  assert.ok(calc({ goal: 'recomp' }).goals[1] > calc().goals[1])
  assert.ok(
    calc({ goal: 'preserve', rate: 0.2, target: 74 }).goals[1] >
      calc({ goal: 'lose', rate: 0.2, target: 74 }).goals[1],
  )
  assert.ok(
    calc({ workouts, split: true }).train[0] >
      calc({ workouts, split: true }).rest[0],
  )
})
test('manual validation, protected profiles, extreme and invalid inputs', () => {
  for (const special of [true, 'pregnancy', 'nursing', 'medical'])
    for (const goal of Object.keys(modes))
      assert.equal(calc({ special, goal }).error, 'restricted')
  for (const age of [2, 17, 18, 79])
    assert.equal(calc({ age }).error, 'restricted')
  for (const age of [19, 78]) assert.ok(calc({ age }).goals)
  assert.equal(maxRate({ ...woman, goal: 'muscle' }), 0.16)
  for (const patch of [
    { sex: '?' },
    { age: 31.5 },
    { activity: 5 },
    { height: 0 },
    { weight: 35 },
    { bodyFat: 105 },
    { bodyFat: -2 },
    { weight: NaN },
    { goal: 'lose', rate: 0.2, target: 57 },
    { goal: 'lose', target: 75, rate: 0.41 },
    { goal: 'gain', target: 65, rate: 0.1 },
    { goal: 'muscle', rate: 0.3, target: 82 },
    { goal: 'custom', manual: [500, 30, 20, 50] },
    { goal: 'custom', manual: [2400, 90, 90, 190] },
    { goal: 'custom', manual: [2400, 480, 40, 30] },
    { goal: 'custom', manual: [NaN, 2, 3, 4] },
  ]) {
    assert.ok(calc(patch).error, JSON.stringify(patch))
  }
  assert.ok(calc({ goal: 'custom', manual: [2400, 120, 80, 300] }).goals)
  assert.equal(dailyGoals({ ...man, diaryOnly: true }, '2026-01-03'), null)
})
const today = '2026-03-25'
const start = shift(today, -21)
const plan = calc({
  goal: 'lose',
  target: 72,
  rate: 0.25,
  workouts,
  split: true,
})
const p = {
  ...man,
  workouts,
  goal: 'lose',
  rate: 0.25,
  target: 72,
  split: true,
  calculation: plan,
  goals: plan.goals,
  water: plan.water,
  kind: 'profile',
  started: start,
}
function logs(weights = [80, 80, 80], steps = [6000, 6200, 6000]) {
  return Array.from({ length: 21 }, (_, i) => {
    const day = shift(start, i),
      week = Math.floor(i / 7)
    return [
      { day, kind: 'measure', weight: weights[week], steps: steps[week] },
      { day, kind: 'entry', slot: 0, items: [{ g: 100, n: daily(plan, day) }] },
    ]
  }).flat()
}
test('consent gate uses 3 completed weeks, stable trends, energy adherence, steps and goal proximity', () => {
  const rows = logs(),
    report = assess(p, rows, today)
  assert.equal(report.reason, 'adjust')
  assert.equal(report.proposal.goals[0], plan.goals[0] - 80)
  assert.equal(energy(report.proposal.goals), plan.goals[0] - 80)
  assert.equal(p.offset, undefined)
  assert.equal(report.weeks[2].onPlan, 7)
  assert.equal(assess(p, logs([80, 79.5, 79]), today).offset, 80)
  assert.equal(assess(p, logs([80, 79.75, 79.5]), today).reason, 'steady')
  assert.equal(
    assess(p, logs([80, 80, 80], [6000, 6000, 11000]), today).reason,
    'activity',
  )
  assert.equal(assess(p, logs([72.6, 72.3, 72]), today).reason, 'reached')
  const changed = rows.map((r) =>
    r.kind === 'measure'
      ? { ...r, minutes: r.day >= shift(today, -7) ? 60 : 0 }
      : r,
  )
  assert.equal(assess(p, changed, today).reason, 'activity')
  assert.equal(assess(p, rows.slice(12), today).reason, 'data')
  assert.equal(assess({ ...p, started: today }, rows, today).reason, 'data')
  assert.equal(
    assess({ ...p, special: 'medical' }, rows, today).reason,
    'manual',
  )
  assert.equal(
    assess(
      p,
      rows.map((r) =>
        r.kind === 'entry' ? { ...r, items: [{ g: 25, n: plan.goals }] } : r,
      ),
      today,
    ).reason,
    'adherence',
  )
  const stable = logs([80, 79.75, 79.5])
  stable[20].weight += 3
  assert.ok(!assess(p, stable, today).proposal)
  assert.equal(
    latestWeight(
      [...rows, { kind: 'measure', day: shift(today, 1), weight: 60 }],
      today,
    ),
    80,
  )
})
test('historical budgets respect effective dates and server rejects a tampered energy budget', () => {
  const prior = { ...man, goals: [2000, 110, 64, 246] }
  assert.equal(
    planAt(p, [{ day: '2026-01-01', snapshot: prior }], shift(start, -1)),
    prior,
  )
  assert.equal(planAt(p, [], today), p)
  const build = (snapshot) =>
    batch.safeParse({
      cursor: 0,
      changes: [
        {
          id: randomUUID(),
          base: 0,
          op: randomUUID(),
          data: {
            kind: 'goalChange',
            day: start,
            at: 1,
            previous: null,
            adjust: false,
            snapshot,
          },
        },
      ],
    })
  assert.equal(build(p).success, true)
  assert.equal(build({ ...p, goals: [900, 80, 20, 100] }).success, false)
})
