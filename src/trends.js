import { avg, daysFor, shift } from './nutrition.js'
import {
  dailyGoals,
  protectedProfile,
  modes,
  calculatePlan,
  bmi,
} from './planner.js'

export function latestWeight(all, day) {
  return all
    .filter(
      (x) =>
        x.kind === 'measure' &&
        x.day <= day &&
        Number.isFinite(x.weight) &&
        x.weight > 0,
    )
    .sort((a, b) => b.day.localeCompare(a.day))[0]?.weight
}
// A single entry can represent a full day. This is a coverage proxy, not a guarantee.
export const usableDay = (day, target) =>
  !!target && day.slots > 0 && (day.slots >= 2 || day.n[0] >= target[0] * 0.85)
function weekOf(days, p) {
  const weights = days
    .map((x) => x.weight)
    .filter((x) => Number.isFinite(x) && x > 0)
    .sort((a, b) => a - b)
  const steps = days
    .map((x) => x.steps)
    .filter((x) => Number.isFinite(x) && x >= 0)
  const minutes = days
    .map((x) => x.minutes)
    .filter((x) => Number.isFinite(x) && x >= 0)
  const logged = days.filter(
    (x) => x.slots && x.date >= p.started && dailyGoals(p, x.date),
  )
  const adherence = logged.map((x) => x.n[0] / dailyGoals(p, x.date)[0])
  const targets = logged.map((x) => dailyGoals(p, x.date))
  const n = weights.length
  return {
    from: days[0].date,
    to: days.at(-1).date,
    weight: avg(weights),
    count: n,
    median: n ? (weights[(n - 1) >> 1] + weights[n >> 1]) / 2 : null,
    logged: logged.length,
    usable: logged.filter((day, i) => usableDay(day, targets[i])).length,
    target: avg(targets.map((x) => x[0])),
    stepDays: steps.length,
    trainingDays: minutes.length,
    calories: avg(logged.map((x) => x.n[0])),
    ratio: avg(adherence),
    onPlan: adherence.filter((x) => Math.abs(x - 1) <= 0.100001).length,
    training:
      minutes.length === 7 ? minutes.reduce((sum, m) => sum + m, 0) : null,
    steps: steps.length >= 4 ? avg(steps) : null,
  }
}
// Exclude the open day. Require consistent median AND mean trends in both intervals.
export function assess(p, all, today) {
  const days = daysFor(shift(today, -1), 21, all)
  const weeks = [0, 7, 14].map((i) => weekOf(days.slice(i, i + 7), p))
  const [a, b, c] = weeks
  const result = {
    weeks,
    expected: (modes[p.goal]?.direction || 0) * (p.rate || 0),
  }
  result.weeklyChanges = [a, b].map((w, i) =>
    w.weight == null || weeks[i + 1].weight == null
      ? null
      : weeks[i + 1].weight - w.weight,
  )
  result.actual = result.weeklyChanges.every(Number.isFinite)
    ? avg(result.weeklyChanges)
    : null
  const stop = (reason) => ({ ...result, reason })
  if (!p.calculation || protectedProfile(p) || p.goal === 'custom')
    return stop('manual')
  if (p.started > a.from || weeks.some((x) => x.count < 4 || x.logged < 5))
    return stop('data')
  const dir = modes[p.goal].direction
  const actual = latestWeight(all, today) ?? c.weight
  if (
    [actual, c.weight].some(
      (w) => bmi(p, w) < 20 || bmi(p, w) > 40 || !Number.isFinite(w),
    )
  )
    return stop('review')
  if (dir && (c.weight - p.target) * dir >= -0.2) return stop('reached')
  if (weeks.some((x) => x.onPlan < 4 || Math.abs(x.ratio - 1) > 0.075))
    return stop('adherence')
  if (weeks.some((w) => w.usable < 5)) return stop('coverage')
  const stepsReady = weeks.every((w) => w.steps != null)
  const trainingReady = weeks.every((w) => w.training != null)
  if (!stepsReady && !trainingReady) return stop('missingActivity')
  // Compare all three pairs, including temporary changes in the middle week.
  for (const [previous, current] of [
    [a, b],
    [b, c],
    [a, c],
  ]) {
    if (
      previous.steps != null &&
      current.steps != null &&
      Math.abs(current.steps - previous.steps) >
        Math.max(1500, previous.steps * 0.25)
    )
      return stop('activity')
    if (
      previous.training != null &&
      current.training != null &&
      Math.abs(current.training - previous.training) >
        Math.max(45, previous.training * 0.3)
    )
      return stop('activity')
  }
  const deltas = ['weight', 'median'].flatMap((k) => [b[k] - a[k], c[k] - b[k]])
  if (deltas.some((d) => Math.abs(d) > Math.min(0.8, c.weight * 0.01)))
    return stop('review')
  const errors = deltas.map((d) => d - result.expected)
  const band = dir ? Math.min(0.15, Math.max(0.075, p.rate * 0.6)) : 0.18
  result.band = band
  const sign = errors.every((e) => e > band)
    ? -1
    : errors.every((e) => e < -band)
      ? 1
      : 0
  if (!sign) return stop('steady')
  const offset = (p.offset || 0) + sign * 80
  const plan = calculatePlan({ ...p, offset })
  if (
    plan.error ||
    !plan.goals ||
    !plan.goals[0] ||
    Math.abs(plan.goals[0] - p.goals[0]) !== 80
  )
    return stop('review')
  return { ...result, reason: 'adjust', proposal: plan, offset }
}
