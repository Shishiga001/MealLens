import { usableDay } from './trends.js'
import { avg, daysFor, shift, keys } from './nutrition.js'
import { protectedProfile, dailyGoals, fiberFor } from './planner.js'
export function lineFit(values) {
  const rows = values
    .map((v, i) => [i, v])
    .filter(([, v]) => Number.isFinite(v))
  if (rows.length < 2) return null
  const mx = avg(rows.map(([i]) => i)),
    my = avg(rows.map(([, v]) => v))
  const slope =
    rows.reduce((s, [x, y]) => s + (x - mx) * (y - my), 0) /
    rows.reduce((s, [x]) => s + (x - mx) ** 2, 0)
  const at = (i) => my + (i - mx) * slope
  return { slope, at, first: rows[0][0], last: rows.at(-1)[0] }
}
// During sustained weight stability, mean recorded intake is a rough proxy
// for maintenance energy. Don't extrapolate a kcal/kg rule from changing weight.
export function maintenance(all, day, profile) {
  if (!profile.calculation || protectedProfile(profile)) return null
  const days = daysFor(shift(day, -1), 42, all)
  if (
    days[0].date < profile.started ||
    days.some(
      (d) =>
        d.slots < 2 ||
        d.n[0] < profile.calculation.tdee * 0.55 ||
        d.n[0] > profile.calculation.tdee * 1.6,
    )
  )
    return null
  const weeks = []
  for (let i = 0; i < 42; i += 7) {
    const values = days
      .slice(i, i + 7)
      .map((d) => d.weight)
      .filter(Boolean)
    if (values.length < 5) return null
    weeks.push(avg(values))
  }
  if (
    Math.max(...weeks) - Math.min(...weeks) > 0.6 ||
    Math.abs(lineFit(weeks).slope) > 0.07
  )
    return null
  const result = avg(days.map((d) => d.n[0]))
  if (
    result < profile.calculation.floor ||
    result > profile.calculation.ceiling
  )
    return null
  return Math.round(result / 50) * 50
}
export function trendsByDay(days) {
  const rows = days.filter((d) => d.slots)
  const avgOf = (list, i) =>
    avg(list.map((d) => d.n[i]).filter(Number.isFinite))
  const coverage = keys.map((_, i) => ({
    i,
    mean: avgOf(rows, i),
    known: rows.filter((d) => Number.isFinite(d.n[i])).length,
    missing: rows.filter((d) => !Number.isFinite(d.n[i])).length,
  }))
  return {
    coverage,
    logged: rows.length,
    nutrients: coverage.slice(4, 7),
    activity: [
      rows.filter((d) => d.minutes > 0),
      rows.filter((d) => d.minutes === 0),
    ].map((list) => ({
      days: list.length,
      values: [0, 1, 2, 3].map((i) => avgOf(list, i)),
    })),
    full: rows.filter((d) => d.n.slice(0, 7).every(Number.isFinite)).length,
  }
}
// Compare only finished days on this revision, using the target assigned to that date.
export function patternFor(days, profile, today) {
  if (!profile.calculation || protectedProfile(profile) || !profile.started)
    return null
  const completed = days.filter((d) => d.date < today)
  const needed = Math.max(5, Math.ceil(completed.length * 0.7))
  const rows = completed.flatMap((d) => {
    if (d.date < profile.started) return []
    const target = dailyGoals(profile, d.date)
    return usableDay(d, target) && d.n[0] >= target[0] * 0.8
      ? [{ n: d.n, goals: [...target, fiberFor(target[0])] }]
      : []
  })
  if (rows.length < needed) return { needed, days: rows.length }
  const gaps = [1, 2, 3, 4].flatMap((i) => {
    const known = rows.filter((x) => Number.isFinite(x.n[i]))
    if (known.length < needed) return []
    const low = known.filter((x) => x.n[i] < x.goals[i] * 0.9).length
    const mean = avg(known.map((x) => x.n[i]))
    const target = avg(known.map((x) => x.goals[i]))
    if (low < Math.ceil(0.7 * known.length) || mean >= target * 0.9) return []
    return [{ i, days: known.length, low, mean, target, ratio: mean / target }]
  })
  return (
    gaps.sort((a, b) => a.ratio - b.ratio)[0] || { days: rows.length, needed }
  )
}
