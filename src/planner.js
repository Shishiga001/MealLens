// See docs/plan.md for sources, model assumptions and product safeguards.
// Rates in kg/week are preferences, never forecasts of actual weight change.
export const modes = {
  lose: { direction: -1, max: 0.5, protein: 1.35, fat: 0.3, limit: 0.15 },
  preserve: { direction: -1, max: 0.35, protein: 1.8, fat: 0.28, limit: 0.1 },
  muscle: { direction: 1, max: 0.25, protein: 1.7, fat: 0.27, limit: 0.08 },
  gain: { direction: 1, max: 0.5, protein: 1.25, fat: 0.32, limit: 0.12 },
  maintain: { direction: 0, protein: 1.05, fat: 0.31 },
  recomp: { direction: 0, protein: 1.75, fat: 0.28 },
  sport: { direction: 0, protein: 1.55, fat: 0.26 },
  custom: { direction: 0 },
}
export const met = { strength: 3.5, heavy: 6, run: 7.5, bike: 7, walk: 3.8 }
export const levels = [1.4, 1.55, 1.7, 1.85]
export const weekday = (day) => (new Date(day + 'T12:00:00').getDay() + 6) % 7
const has = (v, min, max) => Number.isFinite(v) && v >= min && v <= max
const clamp = (v, min, max) => Math.max(min, Math.min(max, v))
export const bmi = (p, w = p.weight) => w / (p.height / 100) ** 2
export const protectedProfile = (p) =>
  !!p.special || !!p.diaryOnly || (p.age != null && !has(p.age, 19, 78))
export function maxRate(p) {
  const cap = modes[p.goal]?.max || 0
  return (
    Math.floor(
      Math.min(cap, p.weight * (p.goal === 'muscle' ? 0.0025 : 0.005)) * 100 +
        1e-8,
    ) / 100
  )
}
export const energy = ([, protein, fat, carb]) =>
  4 * protein + 9 * fat + 4 * carb
export const shares = ([k, p, f, c]) => [
  (400 * p) / k,
  (900 * f) / k,
  (400 * c) / k,
]
export const fiberFor = (k) => Math.round((k * 14) / 1000)
export function balanced(g, w) {
  if (
    !Array.isArray(g) ||
    g.length !== 4 ||
    !g.every((x) => Number.isFinite(x) && x > 0) ||
    Math.abs(energy(g) - g[0]) > 1e-6
  )
    return false
  const [p, f, c] = shares(g)
  return (
    has(p, 10, 35) &&
    has(f, 20, 35) &&
    has(c, 45, 65) &&
    g[3] >= 130 &&
    g[1] >= 0.8 * w &&
    g[1] <= 2 * w
  )
}
export function activityCost(p) {
  const rows = p.workouts ?? []
  if (!Array.isArray(rows) || rows.length > 7) return
  const days = new Set(),
    minutes = Array(7).fill(0)
  let hours = 0,
    net = 0,
    count = 0
  for (const r of rows) {
    if (
      !r ||
      !Object.hasOwn(met, r.type) ||
      !has(r.minutes, 10, 180) ||
      !Number.isInteger(r.minutes) ||
      !Array.isArray(r.days) ||
      !r.days.length ||
      new Set(r.days).size !== r.days.length
    )
      return
    for (const d of r.days) {
      if (!Number.isInteger(d) || d < 0 || d > 6) return
      minutes[d] += r.minutes
      if (minutes[d] > 180) return
      days.add(d)
      count++
      hours += r.minutes / 60
      net += ((met[r.type] - 1) * p.weight * r.minutes) / 60
    }
  }
  if (hours > 14 || count > 14) return
  return { days: [...days].sort(), hours, count, extra: net / 7 }
}
export function validateBody(p) {
  if (
    !Number.isInteger(p.age) ||
    !has(p.age, 1, 120) ||
    !['m', 'f'].includes(p.sex) ||
    !has(p.height, 50, 250) ||
    !has(p.weight, 5, 500)
  )
    return 'body'
  if (p.bodyFat != null && p.bodyFat !== '' && !has(p.bodyFat, 3, 70))
    return 'bodyFat'
  if (
    protectedProfile(p) ||
    !has(p.height, 120, 230) ||
    !has(p.weight, 35, 300) ||
    !has(bmi(p), 18.5, 45) ||
    (p.bodyFat && p.bodyFat < (p.sex === 'f' ? 14 : 6))
  )
    return 'restricted'
}
export function validateGoal(p) {
  if (!Object.hasOwn(modes, p.goal)) return 'mode'
  const { direction } = modes[p.goal]
  if (!direction) return
  if (!has(p.target, 35, 300) || (p.target - p.weight) * direction <= 0)
    return 'direction'
  if (
    (direction < 0 && (bmi(p) < 20 || bmi(p, p.target) < 20)) ||
    (direction > 0 && bmi(p, p.target) > 30)
  )
    return 'target'
  if (!has(p.rate, 0.05, maxRate(p))) return 'rate'
}
function macros(k, p, training) {
  const mode = modes[p.goal]
  const size = Math.min(p.weight, 27 * (p.height / 100) ** 2)
  const factor = Math.max(mode.protein, training.count ? 1.4 : 0)
  const protein = clamp(
    Math.round(size * factor),
    Math.ceil(Math.max(0.8 * p.weight, (k * 0.11) / 4)),
    Math.floor((k * 0.29) / 4),
  )
  // Whole grams and an exact 4/9/4 sum. Pick the closest feasible fat share.
  const fats = Array.from(
    { length: Math.floor((k * 0.35) / 9) + 1 },
    (_, i) => i,
  )
  const options = fats
    .map((f) => [k, protein, f, (k - 4 * protein - 9 * f) / 4])
    .filter((g) => Number.isInteger(g[3]) && balanced(g, p.weight))
  return options.sort(
    (a, b) =>
      Math.abs(a[2] * 9 - mode.fat * k) - Math.abs(b[2] * 9 - mode.fat * k),
  )[0]
}
export function calculatePlan(p) {
  const error = validateBody(p) || validateGoal(p)
  if (error) return { error }
  const training = activityCost(p)
  if (!training || !levels.includes(p.activity)) return { error: 'activity' }
  const bmr =
    10 * p.weight + 6.25 * p.height - 5 * p.age + (p.sex === 'm' ? 5 : -161)
  const tdee = Math.round(bmr * p.activity + training.extra)
  const floor = Math.ceil(Math.max(bmr, 1500, tdee * 0.85, tdee - 500))
  const ceiling = Math.floor(Math.min(tdee * 1.12, tdee + 350, 5000))
  if (tdee < floor || tdee > ceiling || tdee > 2.5 * bmr)
    return { error: 'restricted' }
  const mode = modes[p.goal]
  const shift = mode.direction
    ? mode.direction * Math.round((tdee * mode.limit * p.rate) / maxRate(p))
    : 0
  const offset = p.offset ?? 0
  if (!Number.isInteger(offset) || Math.abs(offset) > 300)
    return { error: 'bounds' }
  const baseline = clamp(tdee + shift, floor, ceiling)
  const k = baseline + offset
  const custom = p.goal === 'custom'
  const goals = custom ? p.manual : macros(k, p, training)
  if (!goals || !Array.isArray(goals) || goals.length !== 4)
    return { error: custom ? 'manual' : 'restricted' }
  const kcal = goals[0]
  if (
    !has(kcal, floor, ceiling) ||
    (kcal < tdee && bmi(p) < 20) ||
    (kcal > tdee && bmi(p) >= 30) ||
    (!custom && mode.direction && (kcal - tdee) * mode.direction < 0)
  )
    return { error: 'bounds', floor, ceiling }
  if (!balanced(goals, p.weight)) return { error: 'macros' }
  const count = training.days.length
  let train = goals,
    rest = goals
  if (p.split && count && count < 7) {
    // Move carbohydrates only. The same seven-day budget is preserved exactly.
    const change = (carbs) => [
      kcal + 4 * carbs,
      goals[1],
      goals[2],
      goals[3] + carbs,
    ]
    for (let step = 6; step > 0; step--) {
      const a = change((7 - count) * step),
        b = change(-count * step)
      if (
        a[0] <= ceiling &&
        b[0] >= floor &&
        balanced(a, p.weight) &&
        balanced(b, p.weight)
      ) {
        train = a
        rest = b
        break
      }
    }
  }
  return {
    goals,
    bmr: Math.round(bmr),
    tdee,
    training,
    train,
    rest,
    baseline,
    floor,
    ceiling,
    lean: p.bodyFat ? p.weight * (1 - p.bodyFat / 100) : null,
    fiber: fiberFor(kcal),
    water: p.sex === 'm' ? 3000 : 2200,
    totalWater: p.sex === 'm' ? 3700 : 2700,
    percent: shares(goals),
  }
}
export function daily(plan, day) {
  return plan.training.days.includes(weekday(day)) ? plan.train : plan.rest
}
export function planAt(profile, history, day) {
  if (profile.diaryOnly || !profile.started || day >= profile.started)
    return profile
  return history.find((x) => x.day <= day)?.snapshot
}
export function dailyGoals(p, day) {
  if (!p || protectedProfile(p)) return null
  return p.calculation ? daily(p.calculation, day) : p.goals || null
}
