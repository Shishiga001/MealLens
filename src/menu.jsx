import React, { useState } from 'react'
import { Button, Field, Summary, useApp, fmt } from './ui'
import { Pin, RefreshCw, Plus, ShoppingBasket, X, Dumbbell } from 'lucide-react'
import { byId, sum, shift, title, daysFor } from './nutrition'
import {
  pack,
  distribute,
  alternatives,
  budgetKey,
  resolveMenu,
  shoppingList,
} from './menu'
import { pantryMatch } from './suggestions'
import { dailyGoals, planAt } from './planner'
import { save } from './store'

export function MatchInfo({ row }) {
  const { t, en } = useApp()
  if (!row.stocked?.length && !row.likes?.length) return null
  return (
    <small className="pantry-match">
      {[
        row.stocked.length
          ? t('Дома · ', 'At home · ') +
            row.stocked.map((id) => title(byId[id], en)).join(', ')
          : '',
        row.likes.length
          ? t('Нравится · ', 'Preference · ') + row.likes.join(', ')
          : '',
      ]
        .filter(Boolean)
        .join(' / ')}
    </small>
  )
}
export function Menu({ options, pantry, set, recommendations }) {
  const app = useApp()
  const { t, en, all, day, goals, profile, changes, kcal, g, add, setDay } = app
  const [comparing, compare] = useState(null)
  const [hideStock, hide] = useState(false)
  const [week, range] = useState(false)
  const [count, choose] = useState(
    () => all.find((e) => e.id === 'plan:' + day)?.count || 3,
  )
  const dates = daysFor(shift(day, 6), 7, all)
  const weekData = dates.map((d, i) => {
    const p = planAt(profile, changes, d.date)
    const target = dailyGoals(p, d.date) || (!profile.started ? goals : null)
    const plan = all.find((e) => e.id === 'plan:' + d.date) || {}
    const n = d.slots ? d.n : [0, 0, 0, 0, 0]
    const opts =
      i === 0
        ? options
        : target
          ? recommendations(
              { ...app, n, goals: target, day: d.date },
              plan.pantry || pantry,
            )
          : []
    const rows = resolveMenu(plan, opts, target, n)
    const pinned = rows.filter((r) => r.pin)
    return {
      date: d.date,
      n,
      opts,
      plan,
      rows,
      pinned,
      target,
      training: p?.calculation?.training.days.includes(
        (new Date(d.date + 'T12:00:00').getDay() + 6) % 7,
      ),
    }
  })
  const current = weekData[0],
    rows = current.rows
  const write = (list) =>
    save([
      'plan:' + day,
      pack(day, list, pantry, true, list.length, budgetKey(goals, current.n)),
    ])
  const selected = weekData.slice(0, week ? 7 : 1)
  const generate = async () => {
    compare(null)
    let last = []
    const changes = []
    for (const [i, d] of selected.entries()) {
      if (!d.target) continue
      const opts = recommendations(
        { ...app, n: d.n, goals: d.target, day: d.date },
        pantry,
      )
      const list = distribute(
        opts,
        d.target,
        d.n,
        Math.max(count, d.pinned.length),
        d.pinned,
        i,
        last,
      )
      last = list.map((r) => r.idx)
      changes.push([
        'plan:' + d.date,
        pack(d.date, list, pantry, true, count, budgetKey(d.target, d.n)),
      ])
    }
    await save(...changes)
  }
  const basket = shoppingList(selected).map((x) => ({
    ...x,
    home: pantryMatch(byId[x.id], pantry),
  }))
  const visible = basket.filter((x) => !hideStock || !x.home)
  const key = 'basket:' + day + ':' + selected.length,
    checked = all.find((x) => x.id === key)?.checked || []
  const values = sum(rows.flatMap((r) => r.items)),
    rest = goals[0] - current.n[0] - values[0]
  return (
    <div className="card panel stack menu">
      <header className="between">
        <h2>{t('Меню', 'Meal plan')}</h2>
        <div className="row topics">
          {[false, true].map((w) => (
            <Button
              key={String(w)}
              aria-pressed={week === w}
              onClick={() => range(w)}
            >
              {w ? t('7 дней', '7 days') : t('День', 'Day')}
            </Button>
          ))}
        </div>
      </header>
      <Field
        label={t(
          'Что есть дома? Укажите через запятую',
          'Available ingredients, comma-separated',
        )}
        value={pantry}
        maxLength={300}
        onChange={set}
      />
      <div className="between">
        <b>{t('Приёмов в меню', 'Planned meals')}</b>
        <div className="row topics">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <Button
              key={i}
              aria-pressed={count === i}
              onClick={() => choose(i)}
            >
              {i}
            </Button>
          ))}
        </div>
      </div>
      <small>
        {t(
          'Приоритет у продуктов из списка. Проверьте аллергены. Подбор заменит незакреплённые блюда. Порции подстраиваются под остаток дня.',
          'Pantry items get priority. Verify allergens. Generation replaces unpinned dishes. Portions adapt to diary changes.',
        )}
      </small>
      <Button
        className="primary"
        icon={RefreshCw}
        disabled={!options.length}
        onClick={generate}
      >
        {week
          ? t('Подобрать на неделю', 'Generate week')
          : t('Подобрать меню', 'Generate menu')}
      </Button>
      {week && (
        <div className="week-tiles">
          {selected.map((d) => (
            <Button
              key={d.date}
              aria-pressed={d.date === day}
              onClick={() => setDay(d.date)}
            >
              <b>
                {d.date.slice(8)}.{d.date.slice(5, 7)}{' '}
                {d.training && <Dumbbell size={14} />}
              </b>
              <small>
                {d.rows.length
                  ? fmt(sum(d.rows.flatMap((r) => r.items))[0]) + ' ' + kcal
                  : '—'}
              </small>
            </Button>
          ))}
        </div>
      )}
      {week && (
        <small>
          {t(
            'Дата открывает дневное меню. Период начинается с выбранного дня.',
            'Select a date to view its menu. The period starts on that day.',
          )}
        </small>
      )}
      {rows.map((r, i) => {
        const others = rows.filter((x) => x !== r)
        const swaps = alternatives(options, goals, current.n, rows, r)
        const replacement = swaps[0]
        const swap = async (chosen) => {
          if (!chosen || r.pin) return
          await write(rows.map((x) => (x === r ? chosen : x)))
          compare(null)
        }
        return (
          <div className="meal-choice" key={r.idx}>
            <small>
              {t('Приём пищи ', 'Meal ')}
              {app.slots.length + i} · {fmt(r.values[0])} {kcal}
            </small>
            <MatchInfo row={r} />
            <small className="row-macros">
              {t('Б / Ж / У', 'P / F / C')} ·{' '}
              {r.values
                .slice(1, 4)
                .map((v) => fmt(v, 1))
                .join(' / ')}{' '}
              {g}
            </small>
            <details>
              <summary>{r.name}</summary>
              <small>
                {r.items
                  .map((x) => title(x, en) + ' ' + fmt(x.g, 1) + g)
                  .join(', ')}
              </small>
              <p>{r.method}</p>
              <Summary n={r.values} />
            </details>
            <div className="row">
              <Button
                icon={Pin}
                aria-pressed={!!r.pin}
                title={
                  (r.pin
                    ? t('Открепить ', 'Unpin ')
                    : t('Закрепить ', 'Pin ')) + r.name
                }
                onClick={() =>
                  write(rows.map((x) => (x === r ? { ...x, pin: !r.pin } : x)))
                }
              />
              <Button
                icon={RefreshCw}
                disabled={!replacement || r.pin}
                title={t('Заменить ', 'Replace ') + r.name}
                onClick={() => swap(replacement)}
              />
              <Button
                icon={Plus}
                className="grow"
                onClick={() =>
                  add({ items: r.items, name: r.name, menuId: r.idx })
                }
              >
                {t('В дневник', 'Log')}
              </Button>
              <Button
                icon={X}
                title={t('Убрать ', 'Remove ') + r.name}
                onClick={() => write(others)}
              />
            </div>
            {!r.pin && !!swaps.length && (
              <>
                <Button
                  className="swap-toggle"
                  aria-expanded={comparing === r.idx}
                  title={t('Варианты для ', 'Options for ') + r.name}
                  onClick={() => compare(comparing === r.idx ? null : r.idx)}
                >
                  {comparing === r.idx
                    ? t('Скрыть варианты', 'Hide options')
                    : t('Сравнить замены', 'Compare alternatives')}
                </Button>
                {comparing === r.idx && (
                  <div className="swap-list">
                    <small>
                      {t(
                        'С учётом остального меню и дневника. Другие порции сохранятся.',
                        'Based on the diary and the rest of the menu. Other portions stay unchanged.',
                      )}
                    </small>
                    {swaps.slice(0, 4).map((candidate) => (
                      <div key={candidate.idx} className="swap-option">
                        <b>{candidate.name}</b>
                        <small>
                          {candidate.items
                            .map(
                              (x) => title(x, en) + ' ' + fmt(x.g, 1) + ' ' + g,
                            )
                            .join(', ')}
                        </small>
                        <MatchInfo row={candidate} />
                        <div className="swap-macros">
                          {candidate.values.slice(1, 4).map((v, j) => (
                            <span key={j}>
                              {app.names[j + 1]}{' '}
                              <b>
                                {fmt(v, 1)} {g}
                              </b>
                            </span>
                          ))}
                        </div>
                        <Button
                          onClick={() => swap(candidate)}
                          title={t('Выбрать ', 'Choose ') + candidate.name}
                        >
                          {t('Выбрать', 'Choose')} · {fmt(candidate.values[0])}{' '}
                          {kcal}
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        )
      })}
      {!!rows.length && (
        <>
          <b>{t('В меню', 'Planned')}</b>
          <Summary n={values} />
          <div className="after-menu">
            <b>{t('Баланс после меню', 'Remaining after menu')}</b>
            <Summary n={goals.map((v, i) => v - current.n[i] - values[i])} />
            <small>
              {t(
                'Минус означает превышение ориентира.',
                'A negative value means the target is exceeded.',
              )}
            </small>
          </div>
        </>
      )}
      {current.plan.ids && (
        <small>
          {rest >= 0
            ? t('Осталось распределить ', 'Unallocated ')
            : t('Сверх ориентира ', 'Over target ')}
          {fmt(Math.abs(rest))} {kcal}.{' '}
          {t(
            'Меню может быть неполным. Отсутствие варианта не повод пропускать еду.',
            'Menus can be partial. A missing match is no reason to skip a meal.',
          )}
        </small>
      )}
      {!!basket.length && (
        <details open className="workout basket">
          <summary>
            <ShoppingBasket size={16} /> {t('Покупки', 'Shopping')} ·{' '}
            {visible.length}
          </summary>
          <small>
            {t(
              'Массы в указанном виде. Сверьте с запасами дома.',
              'Weights as prepared. Check pantry quantities.',
            )}
          </small>
          {basket.some((x) => x.home) && (
            <label className="check">
              <input
                type="checkbox"
                checked={hideStock}
                onChange={(e) => hide(e.target.checked)}
              />
              {t('Скрыть то, что есть дома', 'Hide pantry ingredients')}
            </label>
          )}
          {visible.map(({ id, grams: v, token, home }) => {
            return (
              <label key={id} className="check">
                <input
                  type="checkbox"
                  checked={checked.includes(token)}
                  onChange={(e) =>
                    save([
                      key,
                      {
                        kind: 'basket',
                        day,
                        checked: e.target.checked
                          ? [...checked.slice(-399), token]
                          : checked.filter((k) => k !== token),
                      },
                    ])
                  }
                />
                {title(byId[id], en)} · {fmt(v, 1)} {g}
                {home && t(' · дома', ' · at home')}
              </label>
            )
          })}
        </details>
      )}
    </div>
  )
}
