import React, { useState } from 'react'
import {
  Scale,
  ArrowRight,
  Dumbbell,
  History,
  Settings2,
  Check,
  ChartNoAxesCombined,
} from 'lucide-react'
import { useApp, Modal, Button, fmt } from './ui'
import { assess, latestWeight } from './trends'
import { goalText, reasonText, restriction } from './plan-text'
import { savePlan } from './plan-store'
import { PlanNumbers } from './profile'
import { daily, weekday } from './planner'
import { daysFor, avg, shift } from './nutrition'

function WeekChart({ weeks }) {
  const { t } = useApp()
  return (
    <div className="trend-weeks">
      {weeks.map((w) => (
        <div key={w.from}>
          <small>{w.from.slice(8) + '.' + w.from.slice(5, 7)}</small>
          <b>
            {fmt(w.weight, 2)} {t('кг', 'kg')}
          </b>
          <small>
            {w.onPlan} / {w.logged} {t('в плане', 'on plan')}
          </small>
          <small>
            {fmt(w.calories)} {t('ккал', 'kcal')}
          </small>
          <small>
            {fmt(w.steps)} {t('шагов', 'steps')}
          </small>
          <small>
            {fmt(w.training)} {t('мин', 'min')}
          </small>
        </div>
      ))}
    </div>
  )
}
function Evidence({ info }) {
  const { t, kcal } = useApp()
  const { weeks, weeklyChanges, actual, expected } = info
  const signed = (v) => (v == null ? '—' : (v > 0 ? '+' : '') + fmt(v, 2))
  const total = (key) => weeks.reduce((n, w) => n + w[key], 0)
  return (
    <div className="trend-evidence">
      <div className="week-shifts">
        {weeklyChanges.map((v, i) => (
          <div key={i}>
            <small>
              {t('Недели', 'Weeks')} {i + 1} → {i + 2}
            </small>
            <b>
              {signed(v)} {t('кг', 'kg')}
            </b>
          </div>
        ))}
        <div>
          <small>{t('Цель за неделю', 'Weekly target')}</small>
          <b>
            {signed(expected)} {t('кг', 'kg')}
          </b>
        </div>
      </div>
      <details className="evidence-table" open={!!info.proposal}>
        <summary>
          {t('На чём основан расчёт', 'Data behind this review')}
        </summary>
        <div className="week-stat">
          <span>{t('Неделя', 'Week')}</span>
          {[1, 2, 3].map((x) => (
            <b key={x}>{x}</b>
          ))}
        </div>
        {[
          [t('Взвешивания', 'Weigh-ins'), 'count'],
          [t('Дни с едой', 'Food logs'), 'logged'],
          [t('Достаточно записей', 'Usable logs'), 'usable'],
          [t('В пределах ±10%', 'Within ±10%'), 'onPlan'],
          [t('Дни с шагами', 'Steps logged'), 'stepDays'],
          [t('Дни с минутами', 'Minutes logged'), 'trainingDays'],
        ].map(([label, key]) => (
          <div key={key} className="week-stat">
            <span>{label}</span>
            {weeks.map((w) => (
              <b key={w.from}>{w[key]}/7</b>
            ))}
          </div>
        ))}
        <div className="week-stat">
          <span>
            {t('План', 'Plan')} · {kcal}
          </span>
          {weeks.map((w) => (
            <b key={w.from}>{fmt(w.target)}</b>
          ))}
        </div>
        <small>
          {t(
            'Столбцы идут от первой недели к третьей. Для оценки нужны 4 взвешивания и 5 дней питания в неделю. Достаточными считаем дни с двумя приёмами или хотя бы 85% энергии дня. Это приблизительный критерий.',
            'Columns run from week one to three. Each week needs 4 weigh-ins and 5 food logs. Two meals or at least 85% of planned energy count as a usable day. This is a proxy.',
          )}
        </small>
        <small>
          {t('Шаги', 'Steps')} · {total('stepDays')}/21 ·{' '}
          {t('Тренировки и отдых', 'Training and rest')} ·{' '}
          {total('trainingDays')}/21
        </small>
        {info.proposal && (
          <small>
            {t('Сравнили', 'Compared')}{' '}
            {[
              weeks.every((w) => w.steps != null) && t('шаги', 'steps'),
              weeks.every((w) => w.training != null) &&
                t('время тренировок', 'training time'),
            ]
              .filter(Boolean)
              .join(' · ')}
            .{' '}
            {t(
              'Пропуски не считаются нулями.',
              'Missing data is not treated as zero.',
            )}
          </small>
        )}
      </details>
      {info.proposal && (
        <small>
          {t(
            'Оба изменения среднего веса и медианы отклонялись от цели в одну сторону более чем на ',
            'Both weekly means and medians departed from the target in the same direction by more than ',
          )}
          {fmt(info.band, 3)} {t('кг/нед.', 'kg/week.')}{' '}
          {actual > expected
            ? t(
                'Вес снижался медленнее или рос быстрее цели. Предлагаем уменьшить план на один шаг.',
                'The trend was above target. Consider one downward step.',
              )
            : t(
                'Динамика ниже цели. Предлагаем увеличить план на один шаг.',
                'The trend was below target. Consider one upward step.',
              )}{' '}
          {t(
            '80 ккал — фиксированный шаг приложения. БЖУ рассчитаны заново для вашей цели.',
            '80 kcal is a fixed app increment. Macros have been recalculated for your goal.',
          )}
        </small>
      )}
    </div>
  )
}
function Trend({ compact = false }) {
  const app = useApp()
  const { profile: p, all, t, now, open, kcal } = app
  const info = assess(p, all, now)
  if (compact && !info.proposal) return null
  return (
    <div className="insight">
      {!compact && (
        <>
          <h3>{t('Три прошедшие недели', 'Last three full weeks')}</h3>
          <small>
            {t(
              'Средний вес, калории и шаги за 7 дней. Тренировки в минутах за полную неделю. Дни в пределах ±10% от плана показаны относительно заполненных дней.',
              'Seven-day weight, calorie and step averages. Training minutes for fully logged weeks. Days within ±10% of target vs logged days.',
            )}
          </small>
          <WeekChart weeks={info.weeks} />
          {p.goal !== 'custom' && <Evidence info={info} />}
        </>
      )}
      {info.proposal ? (
        <Button
          className="proposal"
          icon={ArrowRight}
          onClick={() => open({ type: 'adjust' })}
        >
          {t('Обсудить корректировку', 'Review adjustment')} ·{' '}
          {info.proposal.goals[0] > p.goals[0] ? '+' : '−'}80 {kcal}
        </Button>
      ) : (
        <small>{reasonText(t, info.reason)}</small>
      )}
    </div>
  )
}

function WeekPlan() {
  const { profile, day, now, setDay, t, kcal, g } = useApp()
  const c = profile.calculation
  if (!c) return null
  const names = t(
    ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'],
    ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'],
  )
  return (
    <details className="calendar-plan">
      <summary>{t('План на 7 дней', 'Next seven days')}</summary>
      <small>
        {t('Обмен в покое', 'Resting')} · {c.bmr} {kcal} · TDEE {c.tdee} {kcal}
      </small>
      <small>
        {t('В среднем за день', 'Daily average')} · {c.goals[0]} {kcal}.{' '}
        {t('Выберите день для записи.', 'Select a day to log food.')}
      </small>
      {Array.from({ length: 7 }, (_, i) => {
        const date = shift(now, i),
          d = weekday(date),
          budget = daily(c, date)
        return (
          <Button
            key={date}
            aria-pressed={day === date}
            className="schedule-row"
            onClick={() => setDay(date)}
          >
            <span>
              {names[d]} · {date.slice(8)}.{date.slice(5, 7)}{' '}
              {c.training.days.includes(d) && (
                <Dumbbell size={15} aria-label={t('Тренировка', 'Training')} />
              )}
            </span>
            <span>
              {fmt(budget[0])} {kcal}
              <small>
                {t('Б / Ж / У', 'P / F / C')} ·{' '}
                {budget
                  .slice(1)
                  .map((a) => fmt(a, 1))
                  .join(' / ')}{' '}
                {g}
              </small>
            </span>
          </Button>
        )
      })}
    </details>
  )
}
export function ProgressCard() {
  const {
    profile: p,
    t,
    open,
    day,
    now,
    all,
    periodPlan: active,
    kcal,
    goals,
    fiber,
    n,
    g,
  } = useApp()
  if (!p.started)
    return (
      <Button
        className="setup-cta"
        icon={Settings2}
        onClick={() => open({ type: 'profile' })}
      >
        {t('Настроить личный план', 'Set up a personal plan')}
      </Button>
    )
  const kg = t('кг', 'kg')
  const weight = latestWeight(all, now) ?? p.weight
  const average = avg(
    daysFor(now, 7, all)
      .map((d) => d.weight)
      .filter(Boolean),
  )
  const start = p.initialWeight || p.weight
  const target = p.target
  const progress =
    target !== start && Number.isFinite(target)
      ? Math.min(100, Math.max(0, (100 * (weight - start)) / (target - start)))
      : null
  const c = active?.calculation
  const on = c?.training.days.includes(weekday(day))
  return (
    <section className="card plan-card">
      <div className="between">
        <h2>{goalText(t)[p.goal]?.[0]}</h2>
        <Button
          icon={Settings2}
          className="icon"
          title={t('Изменить план', 'Edit plan')}
          onClick={() => open({ type: 'profile' })}
        />
      </div>
      {c && (
        <div className="between day-budget">
          <span>
            {c.training.count > 0 ? (
              on ? (
                <>
                  <Dumbbell size={16} /> {t('Тренировка', 'Training')}
                </>
              ) : (
                t('День отдыха', 'Rest day')
              )
            ) : (
              t('План дня', 'Daily plan')
            )}
          </span>
          <b>
            {fmt(goals[0])} {kcal}
          </b>
        </div>
      )}
      {c && (
        <div className="between">
          <span>{t('Клетчатка', 'Fiber')}</span>
          <b>
            {fmt(n[4], 1)} / {fiber} {g}
          </b>
        </div>
      )}
      <WeekPlan />
      <div className="weight-head">
        <span>
          {t('Текущий вес', 'Current weight')}
          <b>
            {fmt(weight, 1)} {kg}
          </b>
        </span>
        <span>
          {t('Средний за 7 дней', '7-day average')}
          <b>
            {fmt(average, 1)} {kg}
          </b>
        </span>
        {!p.diaryOnly && (
          <span>
            {t('Цель', 'Target')}
            <b>
              {fmt(target, 1)} {kg}
            </b>
          </span>
        )}
      </div>
      {progress !== null ? (
        <div className="stack-compact">
          <div className="bar">
            <i style={{ width: progress + '%' }} />
          </div>
          <small>
            {fmt(progress)}% · {t('Старт', 'Start')} {fmt(start, 1)} {kg}
          </small>
        </div>
      ) : (
        <small>
          {t('Изменение с начала', 'Change from start')} ·{' '}
          {fmt(weight - start, 1)} {kg}
        </small>
      )}
      {p.diaryOnly ? <small>{restriction(t)}</small> : <Trend compact />}
      <div className="plan-footer">
        <Button
          icon={Scale}
          onClick={() => open({ type: 'measure', date: now })}
        >
          {t('Записать вес', 'Log weight')}
        </Button>
        <Button
          className="textbtn"
          icon={ChartNoAxesCombined}
          onClick={() => open({ type: 'planHistory' })}
        >
          {t('Динамика', 'Trends')}
        </Button>
      </div>
    </section>
  )
}

export function PlanHistory() {
  const { t, all, changes, profile: p, open, now, close, kcal } = useApp()
  const kg = t('кг', 'kg')
  const weights = all
    .filter((x) => x.kind === 'measure' && x.weight > 0 && x.day <= now)
    .sort((a, b) => a.day.localeCompare(b.day))
  const points = weights.slice(-30)
  const values = points.map((x) => x.weight)
  const min = Math.min(...values),
    max = Math.max(...values)
  const x = (i) => 12 + (376 * i) / Math.max(1, points.length - 1)
  const y = (v) => (max === min ? 55 : 96 - (80 * (v - min)) / (max - min))
  return (
    <Modal
      title={t('Вес и история целей', 'Weight and plan history')}
      onClose={close}
    >
      {points.length > 0 && (
        <div className="workout">
          <div className="between">
            <b>{t('Последние замеры', 'Recent weights')}</b>
            <b>
              {fmt(values.at(-1), 1)} {kg}
            </b>
          </div>
          <svg
            viewBox="0 0 400 112"
            className="weight-curve"
            role="img"
            aria-label={t('График веса по замерам', 'Weight by measurement')}
          >
            {[16, 56, 96].map((v) => (
              <path key={v} d={'M0 ' + v + 'h400'} stroke="var(--line)" />
            ))}
            <polyline
              stroke="var(--accent)"
              fill="none"
              strokeWidth="3"
              points={points.map((a, i) => x(i) + ',' + y(a.weight)).join(' ')}
            />
            {points.map((a, i) => (
              <circle
                cx={x(i)}
                cy={y(a.weight)}
                r={4}
                fill="var(--accent)"
                key={a.day}
              >
                <title>
                  {a.day} · {a.weight} {kg}
                </title>
              </circle>
            ))}
          </svg>
          <div className="between">
            <small>{points[0].day}</small>
            <small>{points.at(-1).day}</small>
          </div>
          <details>
            <summary>
              {t('Журнал веса', 'Weight log')} · {weights.length}
            </summary>
            {weights
              .slice()
              .reverse()
              .map((w) => (
                <Button
                  className="weight-row"
                  key={w.id}
                  onClick={() => open({ type: 'measure', date: w.day })}
                >
                  <span>{w.day}</span>
                  <b>
                    {fmt(w.weight, 2)} {kg}
                  </b>
                </Button>
              ))}
          </details>
        </div>
      )}
      {p.calculation && <Trend />}
      <Button icon={Scale} onClick={() => open({ type: 'measure', date: now })}>
        {t('Записать вес', 'Log weight')}
      </Button>
      <h3>
        <History size={17} /> {t('История целей', 'Plan history')}
      </h3>
      {changes.map(({ snapshot: s, at, id, day, adjust }) => (
        <details key={id} className="workout">
          <summary>
            {day} · {new Date(at).toTimeString().slice(0, 5)} ·{' '}
            {goalText(t)[s.goal]?.[0]}{' '}
            {adjust ? ' · ' + t('коррекция', 'adjustment') : ''}
          </summary>
          {s.goals && <PlanNumbers values={s.goals} />}
          <small>
            {s.age} {t('лет', 'years')} · {s.height} {t('см', 'cm')} ·{' '}
            {fmt(s.weight, 1)} {kg}{' '}
            {s.calculation && (
              <>
                → {fmt(s.target, 1)} {kg} · {fmt(s.rate, 2)} {kg}/
                {t('нед', 'wk')} · TDEE {s.calculation.tdee} {kcal}
              </>
            )}
          </small>
        </details>
      ))}
      <Button onClick={() => open({ type: 'profile' })}>
        {t('Изменить план', 'Edit plan')}
      </Button>
    </Modal>
  )
}

export function Adjustment() {
  const app = useApp(),
    { t, all, profile: p, now, close, notify, kcal } = app
  const [saving, wait] = useState(false)
  const info = assess(p, all, now)
  const { proposal: q, weeks } = info
  const actual = info.actual
  return (
    <Modal title={t('Пересмотр плана', 'Review your plan')} onClose={close}>
      <WeekChart weeks={weeks} />
      <Evidence info={info} />
      <p>{reasonText(t, info.reason)}</p>
      {q && (
        <>
          <b>
            {t('Изменение за неделю', 'Weekly change')} · {fmt(actual, 2)}{' '}
            {t('кг при цели ', 'kg vs target ')}
            {fmt(info.expected, 2)} {t('кг', 'kg')}
          </b>
          <small>{t('Сейчас в среднем', 'Current daily average')}</small>
          <PlanNumbers values={p.goals} />
          <small>
            {t('Предложение', 'Suggested')} ·{' '}
            {q.goals[0] > p.goals[0] ? '+' : '−'}80 {kcal}
          </small>
          <PlanNumbers values={q.goals} />
          <div className="plan-delta">
            {q.goals.map((v, i) => (
              <span key={i}>
                {app.names[i]}{' '}
                <b>
                  {v > p.goals[i] ? '+' : ''}
                  {fmt(v - p.goals[i], 1)} {app.units[i]}
                </b>
              </span>
            ))}
          </div>
          {q.train[0] !== q.rest[0] && (
            <small>
              {t('Тренировки', 'Training')} · {fmt(q.train[0])} {kcal} ·{' '}
              {t('Отдых', 'Rest')} · {fmt(q.rest[0])} {kcal}
            </small>
          )}
          <small>
            {t(
              'Проверьте полноту дневника и изменения нагрузки. Коррекция вступит в силу сегодня, только если вы её подтвердите. Следующий анализ через три недели.',
              'Review log completeness and activity. Changes start today only if accepted. Next review in three weeks.',
            )}
          </small>
          <Button
            className="primary"
            icon={Check}
            disabled={saving}
            onClick={async () => {
              wait(true)
              try {
                await savePlan({ ...p, offset: info.offset }, q, app, true)
                close()
                notify(t('План обновлён', 'Plan updated'))
              } catch {
                notify(t('Не удалось сохранить', 'Could not save'))
              } finally {
                wait(false)
              }
            }}
          >
            {t('Подтвердить изменение', 'Confirm change')}
          </Button>
        </>
      )}
      <Button onClick={close}>
        {t('Оставить как есть', 'Keep current plan')}
      </Button>
    </Modal>
  )
}
