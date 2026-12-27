import { Coverage } from './coverage'
import React from 'react'
import { useApp, fmt, Button } from './ui'
import { daysFor, avg, shift } from './nutrition'
import { maintenance, lineFit, trendsByDay } from './insights'
import { dailyGoals, planAt } from './planner'
export function Insights({ days }) {
  const {
    t,
    day,
    now,
    kcal,
    g,
    profile,
    all,
    names,
    open,
    trackingOnly,
    changes,
  } = useApp()
  const until = day > now ? now : day
  const week = daysFor(shift(until, -1), 7, all)
  const logged = week.filter((d) => d.slots)
  const average = avg(logged.map((d) => d.n[0]))
  const fit = lineFit(week.map((d) => d.weight))
  const budget = logged
    .map((d) => dailyGoals(planAt(profile, changes, d.date), d.date)?.[0])
    .filter(Boolean)
  const stats = trendsByDay(days),
    estimate = maintenance(all, until, profile)
  const measures = all
    .filter(
      (x) =>
        x.kind === 'measure' &&
        x.day >= days[0].date &&
        x.day <= day &&
        [x.waist, x.hips, x.chest].some(Boolean),
    )
    .sort((a, b) => b.day.localeCompare(a.day))
  return (
    <>
      <section className="card panel stack">
        <h2>{t('Итоги недели', 'Week in review')}</h2>
        <small>
          {week[0].date} — {week.at(-1).date} · {logged.length}/7{' '}
          {t('дней с едой', 'food logs')}
        </small>
        {logged.length > 0 && (
          <b>
            {fmt(average)} {kcal} {t('в среднем', 'on average')}{' '}
            {!trackingOnly &&
              budget.length === logged.length &&
              ' · ' + t('план ', 'target ') + fmt(avg(budget)) + ' ' + kcal}
          </b>
        )}
        {logged.length < 5 ? (
          <p>
            {t(
              'За неделю мало записей. Сравнение может быть неполным.',
              'Too few logs for a reliable comparison.',
            )}
          </p>
        ) : (
          !trackingOnly &&
          budget.length === logged.length && (
            <p>
              {Math.abs(average / avg(budget) - 1) <= 0.1
                ? t(
                    'Среднее за дни с записями в пределах 10% от плана.',
                    'Average logged intake is within 10% of target.',
                  )
                : t(
                    'Есть расхождение с планом. Проверьте незаписанные приёмы, соусы и размер порций.',
                    'Intake differs from plan. Review unlogged food, dressings and portions.',
                  )}
            </p>
          )
        )}
        {fit && week.filter((x) => x.weight).length >= 4 && (
          <small>
            {t('Тренд веса', 'Weight trend')} · {fmt(fit.slope * 7, 2)}{' '}
            {t('кг/нед', 'kg/week')}
          </small>
        )}
        {!trackingOnly && profile.calculation && (
          <details className="workout">
            <summary>
              {t('Оценка расхода по дневнику', 'Maintenance from diary')} ·{' '}
              {estimate ? '≈ ' + estimate + ' ' + kcal : '—'}
            </summary>
            <small>
              {t(
                'Экспериментальная оценка по среднему рациону при стабильном весе. Нужны 42 завершённых дня одного плана, от двух записанных приёмов ежедневно и пяти взвешиваний в неделю. Пропуски и колебания воды искажают результат. Цели не меняются.',
                'Experimental estimate based on intake at stable weight. Requires 42 completed days on one plan, at least two meals daily and five weigh-ins weekly. Missed meals and fluid shifts bias the estimate. Targets stay unchanged.',
              )}
            </small>
          </details>
        )}
        <details className="workout">
          <summary>
            {t('История замеров', 'Measurements')} · {measures.length}
          </summary>
          <small>
            {t('Талия / бёдра / грудь, см', 'Waist / hips / chest, cm')}
          </small>
          {measures.map((x) => (
            <Button
              key={x.id}
              onClick={() => open({ type: 'measure', date: x.day })}
            >
              {x.day} ·{' '}
              {[x.waist, x.hips, x.chest]
                .map((v) => fmt(v || null, 1))
                .join(' / ')}
            </Button>
          ))}
        </details>
      </section>
      <section className="card panel stack">
        <h2>{t('Состав рациона', 'Nutrition coverage')}</h2>
        <Coverage days={days} />
        <h3>{t('Тренировки и отдых', 'Training and rest')}</h3>
        {stats.activity.map((a, i) => (
          <div className="between" key={i}>
            <span>
              {t(['Тренировки', 'Отдых'], ['Training', 'Rest'])[i]} · {a.days}
            </span>
            <b>
              {fmt(a.values[0])} {kcal}
            </b>
            <small>
              {a.values
                .slice(1)
                .map((v) => fmt(v))
                .join(' / ')}{' '}
              {g}
            </small>
          </div>
        ))}
        <small>
          {t(
            'Средние КБЖУ по отметкам в замерах. В дни отдыха укажите 0 минут.',
            'Mean energy and P/F/C from logged workouts. Enter 0 minutes on rest days.',
          )}
        </small>
      </section>
    </>
  )
}
