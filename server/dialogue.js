import catalog from '../src/common.json' with { type: 'json' }
import { mentioned } from '../src/photo-cues.js'
import { z } from 'zod'
import { labels } from '../src/labels.js'

export const answerSchema = z
  .object({
    kind: z.enum([
      'view',
      'ingredients',
      'poultry',
      'preparation',
      'sauce',
      'oil',
      'total',
      'rice',
      'plate',
    ]),
    value: z.string().trim().min(1).max(160),
  })
  .refine(({ kind, value }) => {
    if (value === '?') return true
    if (kind === 'plate') return +value >= 5 && +value <= 80
    if (['total', 'rice'].includes(kind))
      return /^\d{1,5}(\.\d)?$/.test(value) && +value > 0 && +value <= 20000
    return true
  })

const topics = {
  preparation: /chicken breast|chicken fillet/i,
  poultry: /chicken|turkey|poultry|white meat/i,
  sauce: /sauce|dressing|mayonnaise|ketchup|marinara|ranch/i,
  oil: /\boil\b|\bbutter\b/i,
  rice: /\brice\b/i,
}
// Compare the largest change in energy or a macro (expressed as kcal).
// Ranking only, not a prediction interval for the meal.
function impact(options, grams) {
  const values = Object.values(options).map((id) => catalog[id][1])
  return Math.max(
    ...[1, 4, 9, 4].map((factor, i) => {
      const amounts = values.map((n) => n[i])
      return (
        ((Math.max(...amounts) - Math.min(...amounts)) * factor * grams) / 100
      )
    }),
  )
}
export function questions(
  { items },
  view,
  { images, plate, note = '', answers = [] },
) {
  const asked = new Set(answers.map((x) => x.kind))
  const known = (k) =>
    asked.has(k) ||
    mentioned(k, note) ||
    answers.some((a) => k !== 'weight' && mentioned(k, a.value))
  const result = []
  const ask = (kind, priority, extra = {}) => {
    if (!known(kind)) result.push({ kind, priority, ...extra })
  }
  const has = (k, min = 0, ambiguous = false) =>
    items.some(
      (x) =>
        x.grams >= min &&
        topics[k].test(x.description) &&
        (!ambiguous || x.clarity === 'low'),
    )
  const unknown = [...items]
    .sort((a, b) => b.grams - a.grams)
    .find(
      (x) =>
        !x.id &&
        x.grams >= 40 &&
        !topics.poultry.test(x.description) &&
        !topics.sauce.test(x.description),
    )
  const needDetail = items.some(
    (x) => x.clarity === 'low' && !x.count && x.grams >= 25,
  )
  const needScale =
    !plate &&
    !known('plate') &&
    !known('weight') &&
    items.some((x) => !x.count && x.grams >= 65)
  const useful = view === 'closer' ? needDetail : needScale || needDetail
  if (
    images.length < 5 &&
    (!items.length || (images.length < 3 && view && view !== 'none' && useful))
  ) {
    ask('view', 1000, { angle: items.length ? view : 'above' })
  }
  if (
    has('poultry', 40, true) &&
    !items.some((x) => /chicken (leg|thigh|wing)/i.test(x.description))
  )
    ask('poultry', 65)
  const breast = items.find((x) => topics.preparation.test(x.description))
  if (
    breast &&
    breast.grams >= 40 &&
    !known('preparation') &&
    !mentioned('preparation', breast.description) &&
    !result.some((q) => q.kind === 'poultry')
  ) {
    ask('preparation', impact(choices.preparation, breast.grams))
  }
  if (unknown && !note.trim())
    ask('ingredients', 900, { subject: unknown.description })
  if (has('sauce', 8, true)) {
    const sauce = items.find(
      (x) => topics.sauce.test(x.description) && x.clarity === 'low',
    )
    ask('sauce', impact(choices.sauce, sauce.grams))
  }
  if (
    !has('oil') &&
    !items.some((x) => /fried|breaded|batter/i.test(x.description)) &&
    items.some(
      (x) =>
        x.grams >= 50 &&
        /grill|roast|saute|pan[- ]?sear|baked|stir[- ]?fri/i.test(
          x.description,
        ) &&
        !/fried|breaded|batter/i.test(x.description),
    )
  )
    ask('oil', catalog[171413][1][0] / 10)
  const loose = items.filter((x) => !x.count && !x.fixedMass)
  const unclear = loose.reduce((s, x) => s + x.grams, 0)
  const weightImpact = loose.reduce((s, x) => {
    const density = catalog[x.id]?.[1][0]
    return (
      s +
      (((density || 0) * x.grams) / 100) * (x.clarity === 'low' ? 0.55 : 0.4)
    )
  }, 0)
  if (
    !known('weight') &&
    !known('total') &&
    !known('rice') &&
    !known('plate') &&
    !plate &&
    (weightImpact >= 40 || (unclear >= 65 && loose.some((x) => !x.id)))
  ) {
    const rice = has('rice', 65) && items.length === 1
    ask(rice ? 'rice' : 'total', weightImpact)
  }
  return result
    .sort((a, b) => b.priority - a.priority)
    .slice(0, 3)
    .map(({ priority, ...question }) => question)
}

const choices = {
  preparation: {
    roasted: '171477',
    stewed: '171478',
    fried: '171078',
    battered: '171475',
    raw: '171077',
  },
  poultry: { chicken: '171477', turkey: '171496' },
  sauce: {
    mayo: '171009',
    ranch: '173592',
    tomato: '171192',
    ketchup: '168556',
  },
  oil: {
    'olive 5 g': '171413',
    'olive 10 g': '171413',
    'sunflower 5 g': '171017',
  },
}
const facts = {
  ingredients: 'User description of dish ingredients',
  total: 'Net weight of all food combined, grams',
  plate: 'Plate diameter cm',
  rice: 'Rice weight, grams',
  oil: 'Added cooking oil in this serving',
  poultry: 'Poultry identity',
  preparation: 'Chicken breast weight and preparation state',
  sauce: 'Sauce',
  view: 'Extra angle or detail',
}
export function feedback(answers) {
  return answers
    .filter((a) => a.value !== '?')
    .map(({ kind, value }) => {
      const id = Object.hasOwn(choices[kind] || {}, value)
        ? choices[kind][value]
        : undefined
      return (
        facts[kind] +
        ': ' +
        (labels[id]?.[1] || value) +
        (id && kind === 'oil' ? ' ' + value.split(' ').slice(1).join(' ') : '')
      )
    })
    .join('. ')
}

// Preserve explicit choices when the second model pass drifts. Never add a
// guessed quantity if the corresponding food disappeared from the new list.
export function applyAnswers(data, answers) {
  let items = data.items
  for (const { kind, value } of answers) {
    if (value === '?' || !Object.hasOwn(topics, kind)) continue
    const match = (x) =>
      topics[kind].test(x.description) &&
      !/\b(salad|with|and|sandwich|soup|wrap|pizza|burger|noodles|peanut butter|chicken leg|chicken thigh|chicken wing)\b/i.test(
        x.description,
      )
    const first = items.find(match)
    if (value === 'none' && (kind === 'oil' || kind === 'sauce')) {
      items = items.filter((x) => !match(x))
      continue
    }
    const id = Object.hasOwn(choices[kind] || {}, value)
      ? choices[kind][value]
      : undefined
    if (kind === 'rice' && first) {
      first.grams = +value
      first.fixedMass = true
    } else if (kind === 'preparation' && first && labels[id]) {
      items = items.map((x) =>
        x === first ? { ...x, id, fixedFood: true, clarity: 'high' } : x,
      )
    } else if (labels[id] && (first || kind === 'oil')) {
      const grams =
        kind === 'oil' ? parseFloat(value.split(' ')[1]) : first.grams
      items = items.filter((x) => !match(x) && x.id !== id)
      items.push({
        description: labels[id][1],
        id,
        grams,
        clarity: 'high',
        fixedFood: true,
        fixedMass: kind === 'oil',
      })
    }
  }
  return { items }
}
