import test from 'node:test'
import assert from 'node:assert/strict'
import {
  questions,
  feedback,
  applyAnswers,
  answerSchema,
} from '../server/dialogue.js'
import { recognize } from '../server/recognition.js'
import { range, sum, byId, line } from '../src/nutrition.js'
import { rescale } from '../src/estimate.js'
const images = ['a', 'b', 'c', 'd', 'e']
const plate = recognize(
  {
    items: [
      { description: 'grilled chicken breast', uncertain: true, grams: 120 },
      { description: 'white rice', grams: 140 },
    ],
  },
  { images },
)
test('follow-ups use uncertain visual findings, skip supplied details and cap the length', () => {
  const ask = (opts) =>
    questions(plate, 'side', { images, ...opts }).map((x) => x.kind)
  assert.deepEqual(ask({ images: ['a'] }), ['view', 'total', 'oil'])
  assert.deepEqual(ask({}), ['total', 'oil', 'poultry'])
  assert.deepEqual(ask({ note: 'Запечённая курица без масла, 300 г' }), [])
  assert.deepEqual(
    ask({
      answers: [
        { kind: 'poultry', value: 'Индейка без масла, общий вес 230 г' },
      ],
    }),
    [],
  )
  assert.deepEqual(
    ask({
      answers: [
        { kind: 'oil', value: '?' },
        { kind: 'poultry', value: 'turkey' },
      ],
      plate: 24,
    }),
    [],
  )
  const rice = { items: [plate.items[1]] }
  assert.deepEqual(questions(rice, 'none', { images }), [{ kind: 'rice' }])
  assert.deepEqual(questions(rice, 'none', { images, note: 'rice 175g' }), [])
  assert.deepEqual(questions({ items: [] }, 'none', { images: ['a'] }), [
    { kind: 'view', angle: 'above' },
  ])
})
test('one serving across five angles, exact answers override drift without doubling ingredients', () => {
  const data = recognize(
    {
      items: [
        ...plate.items,
        ...plate.items,
        { description: 'olive oil', grams: 30 },
      ],
    },
    { images },
  )
  const answers = [
    { kind: 'poultry', value: 'turkey' },
    { kind: 'oil', value: 'olive 5 g' },
    { kind: 'rice', value: '125' },
  ]
  assert.equal(data.items.length, 3)
  const { items } = applyAnswers(data, answers)
  assert.deepEqual(
    items.map((i) => [i.id, i.grams]),
    [
      ['169757', 125],
      ['171496', 120],
      ['171413', 5],
    ],
  )
  assert.equal(items[2].fixedMass, true)
  assert.equal(feedback([{ kind: 'oil', value: '?' }]), '')
  assert.match(feedback(answers), /125/)
  assert.equal(
    applyAnswers({ items }, [{ kind: 'oil', value: 'none' }]).items.length,
    2,
  )
  const mixed = { items: [{ description: 'greens with sauce', grams: 130 }] }
  assert.equal(
    applyAnswers(mixed, [{ kind: 'sauce', value: 'none' }]).items.length,
    1,
  )
})
test('answers are bounded, total weight keeps energy range dependent on proportions', () => {
  for (const [kind, value] of [
    ['total', '-5'],
    ['plate', '90'],
    ['total', '1.235'],
    ['wrong', 'xyz'],
    ['oil', 'x'.repeat(161)],
  ]) {
    assert.equal(answerSchema.safeParse({ kind, value }).success, false)
  }
  const meals = [171477, 169757].map((id) => ({
    ...line(byId[id], 100),
    estimate: true,
  }))
  const scaled = rescale(meals, 200),
    [lo, hi] = range(scaled)
  assert.ok(lo < sum(scaled)[0] && sum(scaled)[0] < hi)
  assert.equal(lo, sum([line(byId[171477], 75), line(byId[169757], 125)])[0])
})
