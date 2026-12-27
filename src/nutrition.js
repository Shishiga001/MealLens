import { calculatePlan } from './planner.js'
import database from './usda.json?url' with { type: 'json' }
import commonFoods from './common.json' with { type: 'json' }
import { labels } from './labels.js'
export const keys = [
  'kcal',
  'protein',
  'fat',
  'carbs',
  'fiber',
  'sugars',
  'salt',
  'Ca',
  'Fe',
  'K',
  'C',
  'D',
  'A',
  'B12',
  'Mg',
]
export const norm = (s) => s.toLowerCase().replaceAll('ё', 'е').trim()
const popular = [
  '171477',
  '169757',
  '173424',
  '175168',
  '171705',
  '170457',
  '170686',
  '173905',
  '173944',
  '171688',
  '171413',
  '168409',
  '171265',
  '172688',
]
const order = (id) =>
  popular.includes(id) ? popular.indexOf(id) : labels[id] ? 100 : 101
const buildCatalog = (raw) =>
  Object.entries(raw)
    .map(([id, [full, n]]) => {
      const [ru, en, hints, group] = labels[id] || []
      return {
        id,
        n,
        name: ru || full,
        en: en || full,
        full,
        group,
        source: 'USDA SR Legacy',
        search: norm([ru, en, hints, full].join(' ')),
      }
    })
    .sort((a, b) => order(a.id) - order(b.id))
// Node uses the JSON module directly. Vite resolves ?url to a cacheable asset.
export const foods = buildCatalog(
  typeof database === 'string' ? commonFoods : database,
)
let pending
export function loadFullCatalog() {
  if (typeof database !== 'string') return Promise.resolve(foods)
  return (pending ??= fetch(database)
    .then((r) => {
      if (!r.ok) throw Error('catalog')
      return r.json()
    })
    .then(buildCatalog)
    .catch((err) => {
      pending = null
      throw err
    }))
}
export const byId = Object.fromEntries(foods.map((f) => [f.id, f]))
export const title = (f, en) => (en && f.en ? f.en : f.name)
const common = {
  169757: 'рис|рис вареный|рис отваренный|rice|white rice|рис отварной',
  169756: 'рис сухой|сухой рис|рис сырой|сырой рис|raw rice|dry rice',
  171477:
    'курица|кура|грудка|курицу|куриное филе|филе курицы|куриная грудка|chicken|chicken breast',
  173424: 'яйцо|яйца|egg|eggs',
  175168: 'лосось|семга|salmon',
  170686: 'гречка|buckwheat',
  168928: 'макароны|паста|pasta',
  173905: 'овсянка|oats',
  171265: 'молоко|milk',
  171413: 'масло|oil',
  169967: 'брокколи|broccoli',
  172688: 'хлеб|bread',
  170894: 'йогурт|yogurt',
  170457: 'томат|помидор|помидоры|томаты',
  168409: 'огурцы|огурчик',
  173757: 'турецкий горох|нут',
  172475: 'соевый сыр|тофу',
  170440: 'картофель|картошка|potato',
}
const aliases = Object.fromEntries(
  Object.entries(common).flatMap(([id, terms]) =>
    terms.split('|').map((s) => [s, id]),
  ),
)
// Damerau one-edit fallback for interactive lookup only. Never auto-save a typo.
function closeWord(a, b) {
  if (a === b) return true
  if (a.length < 4 || Math.abs(a.length - b.length) > 1) return false
  let i = 0
  while (a[i] === b[i]) i++
  if (a.length !== b.length)
    return (
      a.slice(i + Number(a.length > b.length)) ===
      b.slice(i + Number(b.length > a.length))
    )
  return (
    a.slice(i + 1) === b.slice(i + 1) ||
    (a[i] === b[i + 1] &&
      a[i + 1] === b[i] &&
      a.slice(i + 2) === b.slice(i + 2))
  )
}
const cookingWords = [
  [
    /^(?:сыр(?:ой|ого|ому|ая|ую|ые|ых|ом|ое)|сух(?:ой|ого|ая|ую|ие|их|ом|ое)|неприготовленн[а-я]+|raw|dry|uncooked)$/,
    'raw',
  ],
  [/^(?:варен[а-я]+|отвар[а-я]+|сварен[а-я]+|boiled)$/, 'boiled'],
  [/^(?:запеч[а-я]+|печен[а-я]+|гриль|roasted|grilled|baked)$/, 'roast'],
  [/^(?:жарен[а-я]+|обжарен[а-я]+|fried)$/, 'fried'],
  [/^(?:тушен[а-я]+|stewed)$/, 'stewed'],
  [/^(?:готов[а-я]+|приготовлен[а-я]+|cooked)$/, 'cooked'],
]
const cookingState = (word) =>
  cookingWords.find(([pattern]) => pattern.test(word))?.[1]
const russianNames = [
  [/^рис(?:а|у|ом|е)?$/, 'рис'],
  [/^греч(?:к[аиуе]|нев[а-я]+|их[аи])$/, 'гречк'],
  [/^макарон[а-я]*$|^паст[ауы]$|^спагетти$/, 'макарон'],
  [/^картош[а-я]+$|^картофел[а-я]+$/, 'картофел'],
  [/^куриц[а-я]+$|^курин[а-я]+$/, 'кури'],
  [/^грудк[а-я]+$/, 'грудк'],
  [/^яйц[а-я]*$/, 'яйц'],
  [/^овсянк[аиуе]$/, 'овсян'],
  [/^чечевиц[а-я]+$/, 'чечевиц'],
  [/^кревет[а-я]+$/, 'кревет'],
  [/^нут[ауом]*$/, 'нут'],
  [/^лосос[а-я]+$|^семг[а-я]+$/, 'лосос'],
]
function preparedMatch(f, words, state) {
  const name = norm(f.name)
  const terms = name.split(/\s+/).map(cookingState).filter(Boolean)
  const actual =
    terms[0] ||
    (name.includes('свеж') ? 'raw' : f.id === '173905' ? 'boiled' : null)
  if (
    state &&
    !(state === 'cooked' ? actual && actual !== 'raw' : state === actual)
  )
    return false
  const text = f.search || norm(f.name + ' ' + (f.en || ''))
  return words.every((w) => text.includes(w))
}
export function search(q, list = foods, fuzzy = false) {
  const term = norm(q)
  if (!term) return list
  const words = term.split(/\s+/)
  const state = words.map(cookingState).find(Boolean)
  const terms = words
    .filter((w) => !cookingState(w) && w !== 'на')
    .map((w) => russianNames.find(([pattern]) => pattern.test(w))?.[1] || w)
  const aliasesUsed = terms.join(' ') !== term
  const matches = list.filter((f) => {
    if (f.id === aliases[term] || f.code === term) return true
    if (term === 'сыр' && labels[f.id])
      return /(?:^| )сыр(?: |$)/.test(norm(f.name))
    if (
      aliasesUsed &&
      labels[f.id] &&
      terms.length &&
      preparedMatch(f, terms, state)
    )
      return true
    if (state && labels[f.id] && terms.length) return false
    return words.every((w) => (f.search || norm(f.name)).includes(w))
  })
  if (
    !matches.length &&
    !state &&
    fuzzy &&
    words.length <= 6 &&
    term.length <= 70
  ) {
    return list.filter((f) => {
      if (!labels[f.id] && /[^a-z0-9 ,.-]/i.test(term) && !f.kind) return false
      const tokens = (f.search || norm(f.name)).split(/[^а-яa-z0-9]+/)
      return words.every((w) => tokens.some((token) => closeWord(w, token)))
    })
  }
  const rank = (f) =>
    f.code === term || f.id === aliases[term]
      ? -1
      : [f.name, f.en || ''].some((s) => norm(s) === term)
        ? 0
        : [f.name, f.en || ''].some((s) => norm(s).startsWith(term))
          ? 1
          : 2
  return matches.sort((a, b) => rank(a) - rank(b))
}
export function line(food, g = 100) {
  const { id, name, en, source, n, group, code } = food
  const servingGrams = food.servingGrams || food.grams
  return {
    id,
    name,
    en,
    source,
    n,
    group,
    code,
    g,
    servingGrams: servingGrams > 0 ? servingGrams : undefined,
  }
}
export function sum(items) {
  return keys.map((_, i) =>
    items.reduce(
      (acc, item) =>
        acc === null || item.n?.[i] == null
          ? null
          : acc + (item.n[i] * Number(item.g)) / 100,
      0,
    ),
  )
}
export const mass = (items) => items.reduce((a, x) => a + Number(x.g), 0)
export function recipe(items, yieldG, portions) {
  if (!(yieldG > 0 && portions > 0)) throw Error('weight')
  const total = sum(items)
  const scale = (by) => total.map((v) => (v == null ? null : v / by))
  return {
    n: scale(yieldG / 100),
    portion: scale(portions),
    grams: yieldG / portions,
  }
}
export function range(items) {
  // For a known total vary the split, not the net weight. Start all
  // components at -25%, then allocate the remainder in energy-density order.
  const scaled = items.filter((x) => x.basis === 'scaled')
  const at = (k) => {
    let rest = mass(scaled) * 0.25
    const direction = k === 'low' ? 1 : -1
    const varied = scaled
      .slice()
      .sort((a, b) => direction * (a.n[0] - b.n[0]))
      .map((x) => {
        const added = Math.min(x.g * 0.5, rest)
        rest -= added
        return { ...x, g: x.g * 0.75 + added }
      })
    return sum([
      ...varied,
      ...items
        .filter((x) => x.basis !== 'scaled')
        .map((x) => ({ ...x, g: x[k] ?? x.g })),
    ])[0]
  }
  return [at('low'), at('high')]
}
export function targets(p) {
  return (
    calculatePlan({ goal: 'maintain', ...p, activity: +p.activity }).goals ??
    null
  )
}
export function dateKey(d = new Date()) {
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0'),
  ].join('-')
}
export const shift = (day, by) => {
  const d = new Date(day + 'T12:00:00')
  d.setDate(d.getDate() + by)
  return dateKey(d)
}
export const avg = (a) =>
  a.length ? a.reduce((s, x) => s + x, 0) / a.length : null
export function daysFor(day, count, all) {
  const bucket = new Map()
  for (const x of all) {
    if (!bucket.has(x.day)) bucket.set(x.day, [])
    bucket.get(x.day).push(x)
  }
  return Array.from({ length: count }, (_, i) => {
    const date = shift(day, i + 1 - count),
      list = bucket.get(date) || [],
      entries = list.filter((x) => x.kind === 'entry')
    const measurement = list.find((x) => x.kind === 'measure')
    const n = entries.length
      ? sum(entries.flatMap((x) => x.items))
      : keys.map(() => null)
    return {
      date,
      n,
      slots: new Set(entries.map((x) => x.slot)).size,
      weight: measurement?.weight || null,
      steps: measurement?.steps,
      minutes: measurement?.minutes,
    }
  })
}
export function parseText(text, list) {
  return text
    .replace(/(\d),(?=\d)/g, '$1.')
    .split(/[,;\n+]/)
    .filter((t) => t.trim())
    .map((part) => {
      const m = part.match(
        /(\d+(?:\.\d+)?)\s*(?:грамм(?:ов|а)?|гр|г|g|grams?)?(?=\s|$)/i,
      )
      const q = part.replace(m?.[0] || '', '').trim()
      const hit = q && search(q, list)[0]
      return hit
        ? line(hit, m ? Number(m[1]) : 100)
        : { name: q, g: m ? Number(m[1]) : 100 }
    })
}
