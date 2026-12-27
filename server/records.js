import { calculatePlan } from '../src/planner.js'
import { z } from 'zod'
const number = z.number().finite().min(0).max(10000000)
const source = z.string().max(120)
const date = z.iso.date()
const nutrients = z
  .array(number.nullable())
  .min(4)
  .max(15)
  .refine((n) => n.slice(0, 4).every((x) => x != null))
const food = z.looseObject({
  name: z.string().min(1).max(1000),
  id: z.string().min(1).max(100),
  n: nutrients,
  source,
})
const item = food.extend({ g: number.positive() })
const entry = z.looseObject({
  kind: z.literal('entry'),
  day: date,
  time: z.string().regex(/^\d\d:\d\d(:\d\d)?$/),
  slot: z.int().min(0).max(1000000),
  items: z.array(item).min(1).max(60),
  created: z.int(),
})
const profile = z
  .looseObject({
    kind: z.literal('profile'),
    goals: z.array(number.positive()).length(4).optional(),
    name: z.string().max(40).optional(),
    water: number.positive().optional(),
    started: date.optional(),
    revision: z.uuid().optional(),
    diaryOnly: z.boolean().optional(),
    workouts: z
      .array(
        z.object({
          type: z.string().max(20),
          minutes: number,
          days: z.array(z.int().min(0).max(6)).max(7),
        }),
      )
      .max(7)
      .optional(),
    calculation: z
      .looseObject({
        goals: z.array(number.positive()).length(4),
        train: z.array(number.positive()).length(4),
        rest: z.array(number.positive()).length(4),
        training: z.looseObject({
          days: z.array(z.int().min(0).max(6)).max(7),
        }),
      })
      .nullable()
      .optional(),
  })
  .refine((p) => {
    if (!p.started) return !p.calculation
    if (p.diaryOnly) return !p.goals && !p.calculation && !p.water
    if (
      !p.calculation ||
      !p.goals ||
      typeof p.special !== 'boolean' ||
      p.special
    )
      return false
    const plan = calculatePlan(p)
    if (plan.error || plan.water !== p.water) return false
    const same = (a, b) =>
      a.length === b.length && a.every((x, i) => x === b[i])
    return (
      same(plan.goals, p.goals) &&
      same(plan.training.days, p.calculation.training.days) &&
      ['train', 'rest', 'goals'].every((k) => same(plan[k], p.calculation[k]))
    )
  })
const record = z.discriminatedUnion('kind', [
  entry,
  z.looseObject({
    kind: z.literal('water'),
    day: date,
    ml: z.number().min(-500).max(500),
  }),
  profile,
  z.object({
    kind: z.literal('goalChange'),
    day: date,
    at: z.int(),
    adjust: z.boolean(),
    previous: z.uuid().nullable(),
    snapshot: profile,
  }),
  z.looseObject({ kind: z.literal('measure'), day: date }),
  z.object({
    kind: z.literal('template'),
    name: z.string().trim().min(1).max(120),
    items: z.array(item).min(1).max(60),
    created: z.int(),
  }),
  food.extend({
    kind: z.literal('food'),
    items: z.array(item).max(60).optional(),
  }),
  z.looseObject({
    kind: z.literal('memory'),
    key: z.string().max(100),
    food: z.string(),
    g: number.positive(),
    samples: z
      .array(
        z.object({
          entryId: z.string().max(120),
          g: number.positive().max(20000),
        }),
      )
      .max(5)
      .optional(),
    originalId: z.string().max(100).optional(),
    at: z.int().optional(),
    noMass: z.boolean().optional(),
  }),
  z.looseObject({ kind: z.literal('star'), food: z.string() }),
  z.looseObject({ kind: z.literal('history'), day: date, at: z.int(), entry }),
  z.object({
    kind: z.literal('basket'),
    day: date,
    checked: z.array(z.string().max(120)).max(400),
  }),
  z.looseObject({
    kind: z.literal('plan'),
    day: date,
    ids: z.array(z.int().min(0).max(1000)).max(12),
    factors: z.array(z.number().min(0.1).max(3)).max(12).optional(),
    pins: z.array(z.int()).max(12).optional(),
    auto: z.boolean().optional(),
    count: z.int().min(0).max(12).optional(),
    pantry: z.string().max(300).optional(),
    checked: z.array(z.string()).max(100),
  }),
])
const change = z.object({
  id: z
    .string()
    .regex(/^[a-zA-Z0-9:-]{1,120}$/)
    .refine((k) => !Object.hasOwn(Object.prototype, k)),
  base: z.int().nonnegative(),
  op: z.uuid(),
  data: record.nullable().refine((v) => JSON.stringify(v).length <= 120000),
})
export const batch = z.object({
  cursor: z.int().nonnegative(),
  changes: z.array(change).max(25),
})
