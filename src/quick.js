import { line, mass, norm } from './nutrition.js'

// A repeat is a snapshot, independent of later edits to products or recipes.
export function mealSnapshot(entries) {
  return entries.flatMap((e) => e.items.map((x) => line(x, x.g)))
}
export function quickFoods(all, catalog) {
  const stars = new Set(all.filter((x) => x.kind === 'star').map((x) => x.food))
  const entries = all
    .filter((x) => x.kind === 'entry')
    .sort(
      (a, b) =>
        b.day.localeCompare(a.day) ||
        b.time.localeCompare(a.time) ||
        b.created - a.created,
    )
  const byId = new Map(catalog.map((f) => [f.id, f]))
  const last = new Map()
  const meals = new Map()
  for (const entry of entries) {
    const key = entry.day + ':' + entry.slot
    if (!meals.has(key)) meals.set(key, [])
    meals.get(key).push(entry)
    for (const x of entry.items)
      if (!last.has(x.id)) {
        const f = byId.get(x.id) || x
        last.set(x.id, { ...f, recentGrams: x.g })
      }
  }
  const recent = [...last.values()]
  const favorite = catalog
    .filter((f) => stars.has(f.id))
    .map((f) => last.get(f.id) || f)
  const mine = catalog.filter((f) => f.kind === 'food')
  const recipes = mine.filter((f) => f.items)
  const saved = all
    .filter((x) => x.kind === 'template')
    .sort((a, b) => b.created - a.created)
  const history = Array.from(meals.values(), (rows) => ({
    id: rows[0].id,
    day: rows[0].day,
    time: rows[0].time,
    name: rows.length === 1 ? rows[0].name : '',
    items: mealSnapshot(rows.reverse()),
  }))
  const primary = new Map()
  for (const f of [
    ...favorite,
    ...recent.slice(0, 8),
    ...recipes,
    ...catalog,
  ]) {
    if (!primary.has(f.id)) primary.set(f.id, f)
  }
  return {
    stars,
    lists: [[...primary.values()], favorite, recent, mine, recipes],
    saved,
    history,
  }
}
export function mealMatches(row, q) {
  if (!q.trim()) return true
  const text = norm(
    [row.name, ...row.items.flatMap((x) => [x.name, x.en])].join(' '),
  )
  return norm(q)
    .trim()
    .split(/\s+/)
    .every((word) => text.includes(word))
}
export function portionWeight(f) {
  return f.recentGrams || f.grams || 100
}
export function canRepeat(items, existing = 0) {
  return (
    !!items.length &&
    existing + items.length <= 60 &&
    items.every((x) => x.g > 0 && x.g <= 20000)
  )
}
export function scaleRecipe(items, net, servings, target) {
  if (!(
    net > 0 &&
    servings > 0 &&
    Number.isInteger(target) &&
    target >= 1 &&
    target <= 1000
  ))
    return
  const factor = target / servings
  const grams = net * factor
  const next = items.map((x) => line(x, x.g * factor))
  if (!canRepeat(next) || grams > 20000 || !Number.isFinite(mass(next))) return
  return { items: next, net: grams, servings: target }
}
