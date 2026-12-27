import { save, uuid } from './store'
import { modes } from './planner'
export async function savePlan(p, plan, app, adjust = false) {
  const { now, all, profile } = app
  const next = {
    ...p,
    kind: 'profile',
    started: now,
    diaryOnly: !plan,
    calculation: plan ?? null,
    goals: plan?.goals,
    water: plan?.water,
    offset: p.offset || 0,
    target: plan && modes[p.goal].direction ? p.target : p.weight,
    rate: plan && modes[p.goal].direction ? p.rate : 0,
    initialWeight: adjust ? profile.initialWeight : p.weight,
  }
  if (!plan) {
    next.goal = 'diary'
    next.workouts = []
    next.split = false
  }
  if (next.goal !== 'custom') delete next.manual
  if (!next.bodyFat) delete next.bodyFat
  const id = uuid()
  const change = {
    kind: 'goalChange',
    day: now,
    at: Date.now(),
    snapshot: next,
    adjust,
    previous: profile.revision || null,
  }
  const writes = [
    ['profile', { ...next, revision: id }],
    [id, change],
  ]
  if (!adjust) {
    const current = all.find((x) => x.kind === 'measure' && x.day === now)
    writes.push([
      'measure:' + now,
      { ...current, day: now, kind: 'measure', weight: p.weight },
    ])
  }
  await save(...writes)
}
// Only follow the selected revision chain. An offline conflict can leave an
// unselected branch, which must not change targets on previous days.
export function changesFor(p, all) {
  const map = new Map(
    all.filter((x) => x.kind === 'goalChange').map((x) => [x.id, x]),
  )
  const changes = []
  let next = map.get(p.revision)
  while (next) {
    changes.push(next)
    map.delete(next.id)
    next = map.get(next.previous)
  }
  return changes
}
