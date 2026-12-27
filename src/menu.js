import { sum, shift } from './nutrition.js'
export function menuRow(option, factor = 1, pin = false) {
  const items = option.items.map((x) => ({
    ...x,
    g: Math.max(0.1, Math.floor(x.g * factor * 10) / 10),
  }))
  return { ...option, items, values: sum(items), factor, pin }
}
// Prefer filling all slots. Recompute the residual after each choice and never enlarge a pinned serving.
export function distribute(
  options,
  target,
  eaten,
  count,
  pinned = [],
  seed = 0,
  previous = [],
) {
  let picked = [...pinned]
  while (picked.length < count) {
    const [best] = ranked(options, target, eaten, count, picked, seed, previous)
    if (!best) break
    picked.push(best)
  }
  return picked
}
function ranked(options, target, eaten, count, picked, seed, previous) {
  const totals = sum(picked.flatMap((r) => r.items))
  const remaining = target.map((v, i) => Math.max(0, v - eaten[i] - totals[i]))
  if (remaining[0] < 70) return []
  const aim = remaining.map((v) => v / (count - picked.length))
  return options
    .filter((r) => !picked.some((a) => a.idx === r.idx))
    .flatMap((base) => {
      const factor = Math.min(
        2,
        Math.max(0.5, Math.min(remaining[0], aim[0]) / base.values[0]),
      )
      const row = menuRow(base, Math.floor(factor * 1000) / 1000)
      if (row.values[0] > remaining[0]) return []
      const overshoot = row.values
        .slice(1, 4)
        .reduce(
          (s, v, i) => s + Math.max(0, v - remaining[i + 1]) / target[i + 1],
          0,
        )
      const penalty =
        4 * overshoot +
        aim.reduce(
          (s, v, i) =>
            s +
            (Math.abs(row.values[i] - v) / Math.max(v, target[i] * 0.1)) *
              [5, 1.3, 1, 1][i],
          0,
        )
      return [
        {
          row,
          rank:
            penalty -
            0.32 * base.score +
            (previous.includes(row.idx) ? 1.35 : 0) +
            ((seed * 31 + row.idx * 17) % 13) * 0.035,
        },
      ]
    })
    .sort((a, b) => a.rank - b.rank)
    .map((x) => x.row)
}
export function alternatives(options, target, eaten, rows, row) {
  if (row.pin || !rows.includes(row)) return []
  return ranked(
    options.filter((x) => x.idx !== row.idx),
    target,
    eaten,
    rows.length,
    rows.filter((x) => x !== row),
    0,
    [],
  )
}
export function budgetKey(target, eaten) {
  return target.map((v, i) => Math.round((v - eaten[i]) * 100)).join('/')
}
export function resolveMenu(plan, opts, target, eaten) {
  const saved = unpack(plan, opts)
  if (!plan.auto || !target || plan.budget === budgetKey(target, eaten))
    return saved
  return distribute(
    saved.map((r) => opts.find((x) => x.idx === r.idx)),
    target,
    eaten,
    saved.length,
    saved.filter((r) => r.pin),
  )
}
export function shoppingList(days) {
  const basket = new Map()
  for (const d of days)
    for (const r of d.rows)
      for (const x of r.items) {
        basket.set(x.id, (basket.get(x.id) || 0) + Math.round(x.g * 10))
      }
  return [...basket].map(([id, tenths]) => ({
    id,
    grams: tenths / 10,
    token: id + ':' + tenths,
  }))
}
export function unpack(plan, options) {
  return (plan?.ids || []).flatMap((id, i) => {
    const r = options.find((x) => x.idx === id)
    return r
      ? [menuRow(r, plan.factors?.[i] ?? 1, plan.pins?.includes(id))]
      : []
  })
}
export function pack(
  day,
  rows,
  pantry,
  auto = false,
  count = rows.length,
  budget,
) {
  return {
    kind: 'plan',
    ...(budget ? { budget } : {}),
    day,
    pantry,
    auto,
    count,
    ids: rows.map((r) => r.idx),
    factors: rows.map((r) => r.factor || 1),
    pins: rows.filter((r) => r.pin).map((r) => r.idx),
    checked: [],
  }
}
export function habitSummary(all, day, length) {
  const recent = all
    .filter(
      (e) =>
        e.kind === 'entry' && e.day <= day && e.day >= shift(day, 1 - length),
    )
    .sort((a, b) => b.day.localeCompare(a.day) || b.time.localeCompare(a.time))
  const freq = new Map()
  for (const e of recent)
    for (const x of e.items) freq.set(x.id, (freq.get(x.id) || 0) + 1)
  return {
    freq,
    last: recent[0],
    favorites: [...freq]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([id]) => recent.flatMap((e) => e.items).find((x) => x.id === id)),
  }
}
