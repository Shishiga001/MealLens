import { byId, line, norm, sum } from './nutrition.js'
import { ideas } from './ideas.js'
import { habitSummary } from './menu.js'
import { protectedProfile, weekday } from './planner.js'
const tokens = (s) =>
  (s || '')
    .split(/[,;\n]/)
    .map(norm)
    .filter(Boolean)

// Broader groups guard exclusions. A pantry match requires a specific ingredient.
const exclusions = [
  [/рыб|fish|морепродукт|seafood/, [175168, 171956, 173709, 175180]],
  [/молоч|молок|лактоз|dairy|milk|lactose/, [170894, 172182]],
  [/орех|nuts?|арахис|миндал|almond/, [170187, 170567, 171646]],
  [/овес|овсян|oat/, [171646, 173905]],
  [
    /глютен|gluten|пшениц|\bwheat\b/,
    [172689, 172688, 171646, 173905, 174277, 170287, 168928, 168910],
  ],
  [/соя|соев|soy/, [172475, 174277]],
  [/бобов|legume/, [172421, 173757, 172475, 175203, 169141, 174277, 173735]],
]
const groups = [
  [/мяс|meat|птиц|куриц|курин|chicken|грудк/, [171477]],
  [/кревет|shrimp|prawn/, [175180]],
  [/грецк|walnut/, [170187]],
  [/миндал|almond/, [170567]],
  [/яй|egg/, [173424]],
  [/перц|перец|peppers?/, [170108]],
  [/тунц|тунец|tuna/, [173709]],
  [/лосос|семг|salmon/, [175168]],
  [/помидор|томат/, [170457]],
  [/фасол|beans?/, [175203, 169141, 173735]],
  [/греч/, [170686]],
  [/^огур/, [168409]],
  [/карто/, [170440]],
  [/чечевиц/, [172421]],
  [/макарон|паст[ауы]|pasta/, [168928, 168910]],
  [/йогурт/, [170894]],
  [/хлеб|bread/, [172689, 172688]],
]
export function ingredientMatch(x, word) {
  const term = norm(word)
  if (!term) return false
  if (groups.some(([re, ids]) => re.test(term) && ids.includes(+x.id)))
    return true
  const food = byId[x.id]
  return [food.name, food.en].some(
    (s) =>
      norm(s).split(/\s+/).includes(term) ||
      (norm(s).includes(term) && term.includes(' ')),
  )
}
export const pantryMatch = (x, pantry) =>
  tokens(pantry).some((word) => ingredientMatch(x, word))
export function recommendations(app, pantry) {
  const { profile: p, n, goals, en } = app,
    preferred = tokens(p.prefer),
    avoid = tokens(p.exclude),
    have = tokens(pantry)
  const left = goals[0] - n[0]
  const { freq, last } = habitSummary(app.all, app.day, app.windowDays || 30)
  const training = p.calculation?.training.days.includes(weekday(app.day))
  const previous = last?.day === app.day ? last.items : []
  const favored = new Set(
    app.all.filter((x) => x.kind === 'star').map((x) => x.food),
  )
  if (app.trackingOnly || protectedProfile(p)) return []
  return ideas
    .flatMap(([ru, eng, diet, pairs, a, b], idx) => {
      if (diet < (p.diet === 'vegan' ? 2 : p.diet === 'vegetarian' ? 1 : 0))
        return []
      const items = pairs.map(([id, g]) => line(byId[id], g))
      const matches = (term) =>
        norm(ru + ' ' + eng).includes(term) ||
        items.some((x) => ingredientMatch(x, term))
      if (
        avoid.some(
          (term) =>
            matches(term) ||
            items.some(
              (x) =>
                byId[x.id].search.includes(term) ||
                exclusions.some(
                  ([re, ids]) => re.test(term) && ids.includes(+x.id),
                ),
            ),
        )
      )
        return []
      const stocked = items
        .filter((x) => have.some((w) => ingredientMatch(x, w)))
        .map((x) => x.id)
      const likes = preferred.filter(matches)
      const values = sum(items)
      const fit = goals.slice(1, 4).reduce((sum, goal, i) => {
        const available = Math.max(0, goal - n[i + 1])
        const ideal = available * Math.min(1, values[0] / Math.max(1, left))
        return (
          sum -
          (Math.abs(ideal - values[i + 1]) +
            Math.max(0, values[i + 1] - available) * 2) /
            goal
        )
      }, 0)
      const score =
        items.reduce(
          (v, x) =>
            v +
            Math.min(0.3, (freq.get(x.id) || 0) * 0.05) +
            (favored.has(x.id) ? 0.5 : 0) -
            (previous.some((y) => y.id === x.id) ? 0.45 : 0),
          0,
        ) +
        (training && n[3] < goals[3] ? values[3] / 85 : 0) +
        (last?.day === app.day && last.time >= '20:00' && values[0] < 400
          ? 0.2
          : 0) +
        stocked.length * 3 +
        fit * 2 +
        likes.length * 2 +
        (n[1] < goals[1] * 0.8
          ? values[1] /
            (['preserve', 'muscle', 'recomp'].includes(p.goal) ? 15 : 25)
          : 0) +
        (p.goal === 'sport' && n[3] < goals[3] * 0.8 ? values[3] / 45 : 0) +
        (n[4] != null && n[4] < app.fiber ? (values[4] || 0) / 10 : 0) -
        Math.abs(values[0] - Math.min(left, 550)) / 400
      return [
        {
          idx,
          stocked,
          likes,
          name: en ? eng : ru,
          items,
          method: en ? b : a,
          values,
          score,
        },
      ]
    })
    .sort((a, b) => b.score - a.score)
}
