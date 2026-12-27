import portions from './portions.json' with { type: 'json' }
import { line, mass, norm } from './nutrition.js'
import { labels } from './labels.js'

// These are alternatives for the user, never automatic matches.
const suggestions = [
  [/orange (?:segment|section|wedge)/, [169097]],
  [/rasberries/, [167755]],
  [/green onions?/, [170005]],
  [/sausage|frankfurter/, [174579, 174614, 174578]],
  [/\bham\b|deli meat/, [173864, 173863, 171496]],
  [/frozen yog|ice cream|soft.serve/, [168815, 167575]],
  [/rice or porridge|porridge or rice/, [169757, 173905, 169704]],
  [/caesar dressing|creamy dressing|white dressing/, [169055, 173592, 171009]],
  [/poultry|chicken/, [171477, 172388, 171475]],
  [/meat|beef|pork|steak/, [174693, 168250, 171477]],
  [/fish|salmon/, [175168, 171956, 173709]],
  [/egg\b|eggs\b/, [173424, 172187, 173423]],
  [/rice/, [169757, 169704, 168917]],
  [/potato/, [170093, 168483, 170440]],
  [/salad|greens|lettuce/, [169249, 169247, 168462]],
  [/cheese/, [170899, 170845, 173420]],
  [/sauce|dressing/, [171009, 173592, 171192]],
  [/berr(y|ies)/, [167762, 171711, 167755]],
  [/pepper/, [170108, 170427, 169383]],
  [/melon|fruit/, [169911, 169092, 167765]],
]
export function alternatives(description) {
  const phrase = norm(description)
  const words = new Set(phrase.match(/[a-zа-я]{4,}/g) || [])
  const ids = suggestions.find(([re]) => re.test(phrase))?.[1] || []
  const candidates = Object.entries(labels)
    .map(([id, [ru, en]]) => ({
      id,
      score: norm(ru + ' ' + en)
        .split(' ')
        .filter((w) => words.has(w)).length,
    }))
    .filter((x) => x.score)
    .sort((a, b) => b.score - a.score)
  return [
    ...new Set([...ids.map(String), ...candidates.map((x) => x.id)]),
  ].slice(0, 3)
}

// A level US cup is approximated as 237 ml. Only use references that
// describe a plausible shape for a layer of this food on a plate.
export function volumeReference(id) {
  return portions[id]?.find(
    ([n, label]) =>
      n > 0 &&
      /^cup(, (chopped|chopped or diced|cubes|sliced)| shredded)?$/.test(label),
  )
}
export function platePortion(id, { diameter, area, height }) {
  if (!(
    diameter >= 5 &&
    diameter <= 80 &&
    area > 0 &&
    area <= 100 &&
    height > 0 &&
    height <= 30
  ))
    return
  const cup = volumeReference(id)
  if (!cup) return
  const grams =
    (((Math.PI * (diameter / 2) ** 2 * area) / 100) * height * cup[2]) /
    cup[0] /
    237
  if (grams >= 1 && grams <= 5000)
    return { grams: Math.round(grams), cup: cup[2] / cup[0], shape: cup[1] }
}
export function candidate(x, catalog, context = {}) {
  const food = catalog.find((f) => f.id === x.id)
  const key = norm(x.description)
  const width = !food || x.clarity === 'low' ? 0.55 : x.count ? 0.25 : 0.4
  return {
    ...(food ? line(food, x.grams) : { name: x.description, g: x.grams }),
    originalId: x.id,
    key,
    estimate: true,
    clarity: x.clarity || 'low',
    basis: x.count ? 'count' : 'model',
    count: x.count,
    geometry: context.plate
      ? x.geometry || {
          diameter: context.plate,
          area: '',
          height: '',
          side: context.views >= 2,
        }
      : undefined,
    low: x.grams * (1 - width),
    high: x.grams * (1 + width),
  }
}
export function chooseMass(x, g, basis = 'manual') {
  const width =
    basis === 'plate' ? 0.5 : basis === 'usual' || basis === 'count' ? 0.25 : 0
  return {
    ...x,
    g,
    basis,
    low: width ? g * (1 - width) : undefined,
    high: width ? g * (1 + width) : undefined,
    corrected: true,
    massEdited: basis === 'manual' || basis === 'measure',
  }
}
export function chooseFood(x, f) {
  const countChange = x.basis === 'count' && x.id !== f.id
  return {
    ...x,
    ...line(f, x.g),
    extra: x.id === f.id ? x.extra : undefined,
    corrected: true,
    foodEdited: true,
    ...(countChange || x.basis === 'plate'
      ? { basis: 'model', low: x.g * 0.45, high: x.g * 1.55 }
      : {}),
  }
}
// Suppress the reviewed identity and the original model match on another pass.
export function sameScanItem(x, y) {
  return !!(
    (x.key && x.key === y.key) ||
    (y.id && (x.id === y.id || x.originalId === y.id))
  )
}
export function reviewOrder(items) {
  const priority = (x) =>
    !x.n ? 0 : x.estimate && !x.foodEdited && x.clarity === 'low' ? 1 : 2
  return [...items].sort((a, b) => priority(a) - priority(b))
}
export function mergeScan(prev, results, isPhoto, removed = []) {
  const keep = prev.filter(
    (x) => !x.estimate || x.corrected || !!x.fromPhoto !== isPhoto,
  )
  const reviewed = isPhoto ? [...keep, ...removed] : keep
  const fresh = results.filter((y) => !reviewed.some((x) => sameScanItem(x, y)))
  return [...keep, ...fresh]
}
// Respect entered weights and added ingredients. Allocate only the remainder,
// rounding cumulative weights so that individual tenths still sum to the target.
export function rescale(items, total) {
  if (!(total > 0 && total <= 20000)) return
  const fixed = (x) =>
    !x.estimate || x.massEdited || x.basis === 'manual' || x.basis === 'measure'
  const remaining = total - mass(items.filter(fixed))
  if (Math.abs(Math.round(remaining * 10) - remaining * 10) > 1e-6) return
  const flexible = items.filter((x) => !fixed(x)),
    before = mass(flexible)
  if (remaining <= 0 || before <= 0) return
  let cumulative = 0,
    used = 0
  const scaled = items.map((x) => {
    if (fixed(x)) return x
    cumulative += +x.g
    const end = Math.round((cumulative * remaining * 10) / before)
    const g = (end - used) / 10
    used = end
    return chooseMass(x, g, flexible.length === 1 ? 'manual' : 'scaled')
  })
  if (scaled.every((x) => x.g > 0)) return scaled
}
export function previousCorrection(x, all, catalog) {
  if (!x.key || x.corrected) return
  const memories = all
    .filter(
      (m) =>
        m.kind === 'memory' &&
        (m.key === x.key ||
          (x.originalId &&
            m.originalId === x.originalId &&
            m.food === x.originalId)),
    )
    .sort(
      (a, b) =>
        Number(b.key === x.key) - Number(a.key === x.key) ||
        (b.at || 0) - (a.at || 0),
    )
  const memory = memories[0]
  if (!memory) return
  const food = catalog.find((f) => f.id === memory.food)
  if (!food) return
  const samples = [
    ...new Map(
      memories
        .filter((m) => m.food === memory.food)
        .flatMap((m) => (m.samples || []).slice().reverse())
        .map((s) => [s.entryId, s.g]),
    ).values(),
  ].slice(0, 7)
  const g = samples.length ? median(samples) : memory.noMass ? null : memory.g
  if (food.id === x.id && (!g || g === x.g)) return
  return {
    food,
    g,
    samples: samples.length,
    low: Math.min(...samples),
    high: Math.max(...samples),
  }
}
function median(values) {
  const a = values.sort((a, b) => a - b),
    mid = Math.floor(a.length / 2)
  return a.length % 2 ? a[mid] : Math.round((a[mid - 1] + a[mid]) * 5) / 10
}
export function remember(x, all, entryId) {
  const last = all.find((m) => m.kind === 'memory' && m.key === x.key)
  const samples = (last?.food === x.id ? last.samples || [] : []).filter(
    (s) => s.entryId !== entryId,
  )
  if (x.massEdited) samples.push({ entryId, g: x.g })
  const data = {
    kind: 'memory',
    at: Date.now(),
    key: x.key,
    food: x.id,
    originalId: x.originalId,
    g: x.g,
    noMass: !samples.length,
    samples: samples.slice(-5),
  }
  return { id: last?.id, data }
}
// Coordinates are fractions of the uncropped image. Draw a segment of known
// length and the ingredient outline in the same horizontal plane.
export function tracedMass(id, points, aspect, cm, depth) {
  const ref = volumeReference(id)
  if (
    !ref ||
    points.length < 5 ||
    !(aspect > 0 && cm >= 1 && cm <= 80 && depth > 0 && depth <= 20) ||
    points.some((p) => p.some((v) => !(v >= 0 && v <= 1)))
  )
    return
  const [[a, b], [c, d], ...poly] = points
  const span = Math.hypot((c - a) * aspect, d - b)
  if (span < 0.06) return
  const twice = poly.reduce((n, [x, y], i) => {
    const [u, v] = poly[(i + 1) % poly.length]
    return n + x * v - y * u
  }, 0)
  const area = ((Math.abs(twice) * aspect) / 2) * (cm / span) ** 2
  const volume = area * depth,
    density = ref[2] / ref[0] / 237
  const grams = Math.round(volume * density)
  if (grams >= 1 && grams <= 5000) return { area, volume, density, grams }
}
export function measures(id) {
  const base = portions[id] || [],
    ref = volumeReference(id)
  if (!ref) return base
  const extras = [
    [5, 'tsp'],
    [15, 'tbsp'],
    [200, 'ml'],
    [250, 'ml'],
  ].filter(([, unit]) => !base.some(([, s]) => s === unit))
  return [
    ...base,
    ...extras
      .map(([v, u]) => [
        u === 'ml' ? v : 1,
        u + ' ≈',
        Math.round((((ref[2] / ref[0]) * v) / 237) * 10) / 10,
      ])
      .filter((x) => x[2] > 0),
  ]
}
// Cumulative rounding preserves the net mass even for thirds.
export function portionItems(items, grams) {
  if (
    !Number.isFinite(grams) ||
    grams <= 0 ||
    grams > 20000 ||
    Math.abs(grams * 10 - Math.round(grams * 10)) > 1e-7
  )
    return null
  const total = mass(items)
  if (!(total > 0)) return null
  let running = 0,
    used = 0
  const rows = items.map((x) => {
    running += Number(x.g)
    const end = Math.round((10 * grams * running) / total)
    const result = chooseMass(
      x,
      (end - used) / 10,
      items.length === 1 ? 'manual' : 'scaled',
    )
    used = end
    return result
  })
  return rows.every((x) => x.g > 0) ? rows : null
}
