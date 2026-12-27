import { ideas } from '../src/ideas.js'
import { z } from 'zod'
import { recognize } from './recognition.js'
import { questions, feedback, applyAnswers } from './dialogue.js'
import { endpoint } from './model-config.js'
const meal = z.object({
  visualSummary: z.string().max(240),
  items: z
    .array(
      z.object({
        description: z.string().max(80),
        grams: z.number().min(0).max(5000),
      }),
    )
    .max(8),
})
const visualItem = z.object({
  description: z.string().min(1).max(64),
  uncertain: z.boolean(),
  wholePieces: z.int().min(0).max(200),
  grams: z.number().min(0).max(5000),
})
const separated = visualItem.extend({
  description: z.string().min(1).max(40),
  preparation: z.enum([
    'unknown',
    'raw',
    'boiled',
    'steamed',
    'cooked',
    'fried',
    'grilled',
    'roasted',
    'baked',
    'breaded',
    'stewed',
  ]),
})
const visual = (plate, components) =>
  z.object({
    visualSummary: z.string().max(200),
    neededView: z.enum(['none', 'side', 'above', 'closer']),
    items: z
      .array(
        plate
          ? (components ? separated : visualItem).extend({
              areaPercent: z.number().min(0).max(100),
              heightCm: z.number().min(0).max(30),
            })
          : components
            ? separated
            : visualItem,
      )
      .max(12),
  })
const labelFields = [
  'energyKcal',
  'proteinG',
  'fatG',
  'carbohydratesG',
  'fiberG',
  'sugarsG',
  'saltG',
]
const column = z.object(
  Object.fromEntries(
    labelFields.map((key) => [key, z.number().nonnegative().nullable()]),
  ),
)
const label = z.object({
  name: z.string().max(160),
  ingredients: z.string().max(1800),
  per100g: column.nullable(),
  servingGrams: z.number().positive().max(20000).nullable(),
  perServing: column.nullable(),
})
const review = z.object({
  focus: z.enum([
    'protein',
    'fiber',
    'energy',
    'balance',
    'consistency',
    'activity',
  ]),
  recipe: z
    .number()
    .int()
    .min(0)
    .max(ideas.length - 1),
})
const intent = z.object({
  topic: z.enum([
    'energy',
    'protein',
    'fat',
    'carbs',
    'fiber',
    'water',
    'progress',
    'meal',
    'other',
  ]),
})
let running = false
export async function infer(
  {
    mode,
    images: inputImages = [],
    stage = 'quick',
    answers = [],
    note = '',
    plate,
    question,
    summary,
  },
  observe,
  retry = false,
) {
  if (running) throw Object.assign(Error(), { status: 429 })
  const images = [...new Set(inputImages)]
  const components =
    stage === 'components' && mode === 'meal' && images.length > 0
  const facts = feedback(answers)
  const schema = {
    meal: images.length ? visual(plate, components) : meal,
    label,
    question: intent,
    review,
  }[mode]
  let prompt = {
    meal: !images.length
      ? 'Extract foods explicitly mentioned in this user note. visualSummary = translation. description = short specific English food name and cooking state. grams = amount given or estimated portion in grams. Never add anything absent from the note. For unknown words or no food, return empty items. Note: ' +
        note
      : 'Analyze ONE meal. No food visible: return empty items. First summarize empty space, relative size, visible food and counts. List each distinct food once. Separate the visible components of mixed dishes and salads into individual ingredients. No composite descriptions or dish totals alongside components. Never infer invisible oil or seasoning. description = short specific English food name with preparation if visible, no sentences. uncertain = true for unclear identity or preparation. wholePieces = count ONLY intact eggs, bacon strips, cherry tomatoes, whole fruits and berries, otherwise 0. grams = total edible weight of this food, all pieces combined. Estimate via visible volume and density. Avoid defaulting to 100 g. Small garnish can be 5 g, a quarter cup of rice 40 g, one bacon strip 10 g, a large egg 50 g. ' +
        'neededView = none for a clear view of food. Only for serious visibility problems use side for hidden depth, above for cropped plate, closer for blurry details. ' +
        (images.length > 1
          ? 'All ' +
            images.length +
            ' images show different angles of the SAME single serving. Cross-check identities, area and depth across views. Count each food ONCE, never sum portions or repeat a food under different names. '
          : '') +
        (plate
          ? 'Plate outer diameter ' +
            plate +
            ' cm. Use this scale for grams. areaPercent = percent of full plate area occupied by this ingredient. heightCm = its average layer thickness in cm. Use 0 for unknown. '
          : '') +
        'User supplied food details (respect explicit weights): ' +
        note +
        (facts
          ? '\nReassess all photos. User corrections take priority. ' + facts
          : ''),
    label:
      'Transcribe the label verbatim. Read the name and ingredient list. Transcribe each printed column separately. per100g is only for values explicitly printed per 100 g, never per 100 ml. perServing is only for values explicitly printed per portion. servingGrams is the printed serving weight in grams only. Use null for an absent column, serving weight or nutrient. Never calculate missing values. Use kcal (Calories), not kJ. Other fields are grams. Salt is not sodium.',
    review:
      'Choose a single focus based on these diary data: ' +
      JSON.stringify(summary) +
      '. Consider recorded macros relative to calories, days logged, activity and knownDays (counts for energy, protein, fat, carbs, fiber). Missing data is unknown. Prefer consistency if coverage is sparse. Choose a suitable recipe index from allowed options (id, kcal, protein, fat, carbs, fiber). Avoid diagnosis or restrictive dieting.',
    question:
      'Classify this food diary question by topic. Use other for unrelated or medical questions: ' +
      question,
  }[mode]
  if (components)
    prompt =
      'These images show ONE serving from different angles. Report each visible ingredient ONCE. No food: empty items. Name individual foods in description using a plain English noun of 1-3 words (e.g. chicken breast, brown rice, green beans), no adjectives about size or appearance, no lists or alternatives. For a salad or mixed meal split the visible ingredients. No plate totals. Record preparation in its own field, unknown if unclear. Set uncertain true if unsure. No hidden oils or extras. Estimate grams of each food using visible area, thickness and density. A quarter cup of rice is about 40 g. Small garnish can be 3 g. Count intact edible pieces only for eggs, whole fruit or berries; use 0 otherwise. ' +
      (plate ? 'Plate diameter in cm: ' + plate + '. ' : '') +
      note +
      ' ' +
      facts
  if (retry)
    prompt =
      'Look closely for a real food portion on the plate or in a container. If none is visible, return empty items. Name each visible food once in 1 to 4 English words. Describe individual ingredients rather than a whole dish. Estimate edible grams for the entire portion of each item. For wholePieces use zero except intact countable eggs or fruits. Never invent foods. ' +
      (plate ? 'Plate diameter in cm: ' + plate + '. ' : '') +
      note +
      ' ' +
      facts
  const format = z.toJSONSchema(schema, { target: 'draft-7' })
  delete format.$schema
  const started = Date.now()
  running = true
  try {
    const r = await fetch(endpoint + '/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(retry ? 32000 : 90000),
      body: JSON.stringify({
        temperature: 0,
        max_tokens: 1100,
        messages: [
          {
            role: 'user',
            content: [
              ...images.map((url) => ({
                type: 'image_url',
                image_url: { url },
              })),
              { type: 'text', text: prompt },
            ],
          },
        ],
        response_format: {
          type: 'json_schema',
          json_schema: { name: mode, schema: format },
        },
      }),
    })
    if (!r.ok) throw Error('AI ' + r.status)
    const data = schema.parse(
      JSON.parse((await r.json()).choices[0].message.content),
    )
    if (
      !retry &&
      !components &&
      !observe &&
      mode === 'meal' &&
      images.length === 1 &&
      stage !== 'refine' &&
      !data.items.length &&
      Date.now() - started < 12000
    ) {
      // A second pass may recover a small portion near the edge. Flag all
      // fallback matches for review and keep the total request time bounded.
      running = false
      try {
        const second = await infer(
          { mode, images, stage, answers, note, plate },
          undefined,
          true,
        )
        if (second.items.length) return second
      } catch {}
    }
    if (retry) for (const item of data.items) item.uncertain = true
    if (components)
      for (const item of data.items) {
        if (
          item.preparation !== 'unknown' &&
          !item.description.toLowerCase().includes(item.preparation)
        )
          item.description = item.preparation + ' ' + item.description
      }
    observe?.(data)
    if (mode === 'meal') {
      const input = { images, plate, note, answers }
      const recognized = recognize(data, {
        extended: components,
        images,
        plate,
        note: note + ' ' + facts,
      })
      const result = applyAnswers(recognized, answers)
      if (images.length && stage === 'preview')
        result.questions = questions(result, data.neededView, input)
      return result
    }
    if (mode === 'label') {
      const { name, ingredients, per100g, perServing, servingGrams } = data
      return {
        name,
        ingredients,
        per100g: !!per100g,
        nutrients: labelFields.map((key) => per100g?.[key] ?? null),
        serving: labelFields.map((key) => perServing?.[key] ?? null),
        grams: servingGrams,
      }
    }
    return data
  } finally {
    running = false
  }
}
