import React from 'react'
import { fmt, useApp, Button } from './ui'
import { patternFor, trendsByDay } from './insights'

export function Coverage({ days, compact = false }) {
  const { t, names, units } = useApp()
  const { coverage, logged } = trendsByDay(days)
  const row = ({ i, mean, known, missing }) => (
    <div key={i} className="nutrient-row" data-nutrient={i}>
      <span>{names[i]}</span>
      <b>{known ? fmt(mean, i === 0 ? 0 : 2) + ' ' + units[i] : '—'}</b>
      <span>
        {known}/{days.length} {t('дн.', 'days')}
      </span>
      <div aria-hidden="true">
        <i style={{ width: (100 * known) / days.length + '%' }} />
        <i style={{ width: (100 * missing) / days.length + '%' }} />
      </div>
    </div>
  )
  const contents = (
    <>
      <small>
        {t('Дни с едой', 'Food logs')} · {logged}/{days.length}.{' '}
        {t(
          'Средние только за дни, когда значение известно у всех записанных продуктов.',
          'Averages use days with data for every recorded food.',
        )}
      </small>
      <div className="nutrient-legend">
        <span>{t('Известно', 'Known')}</span>
        <span>{t('Неполный состав', 'Missing values')}</span>
        <span>{t('Нет записей', 'No food logs')}</span>
      </div>
      {coverage.slice(0, 7).map(row)}
      <details className="coverage-extra" open={compact || undefined}>
        <summary>{t('Витамины и минералы', 'Vitamins and minerals')}</summary>
        {coverage.slice(7).map(row)}
      </details>
      <small>
        {t(
          'Пропуски не заменяются нулями. Сахара включают естественные. По неполному составу нельзя судить о дефиците.',
          'Missing values are not zeros. Sugars include naturally occurring sugars. Incomplete logs cannot establish a deficiency.',
        )}
      </small>
    </>
  )
  return compact ? (
    <details className="coverage compact-coverage">
      <summary>
        {t('Данные по нутриентам', 'Nutrient coverage')} · {logged}/
        {days.length}
      </summary>
      {contents}
    </details>
  ) : (
    <div className="coverage">{contents}</div>
  )
}

export function Pattern({ days, fits }) {
  const { t, names, g, profile, now, kcal, add, day } = useApp()
  if (day > now) return null
  const p = patternFor(days, profile, now)
  if (!p) return null
  if (!p.i)
    return (
      <small className="pattern-info">
        {p.days < p.needed
          ? t(
              'Для сравнения с планом нужны завершённые дни с достаточными записями',
              'Completed days with enough food records needed',
            ) +
            ' · ' +
            p.days +
            '/' +
            p.needed
          : t(
              'По известным данным нет регулярного отставания от ориентиров по БЖУ и клетчатке.',
              'No recurring shortfall against macro or fiber targets in the available data.',
            )}
      </small>
    )
  const score = (r) =>
    Math.min(p.target - p.mean, r.values[p.i]) / (1 + r.values[0] / 500) +
    r.score * 0.1
  const pick = fits
    .filter((r) => r.values[p.i] > 0)
    .sort((a, b) => score(b) - score(a))[0]
  return (
    <div className="pattern-card">
      <b>
        {names[p.i]} · {fmt(p.mean, 1)} / {fmt(p.target, 1)} {g}
      </b>
      <small>
        {t(
          'Среднее за завершённые дни с известными значениями и средний ориентир. Ниже 90% цели',
          'Mean on completed days with known values vs mean target. Below 90% of target',
        )}{' '}
        · {p.low}/{p.days} {t('дн.', 'days')}
      </small>
      {pick && (
        <>
          <b>{pick.name}</b>
          <small>
            {fmt(pick.values[0])} {kcal} · {names[p.i]}{' '}
            {fmt(pick.values[p.i], 1)} {g}
          </small>
          <Button onClick={() => add({ name: pick.name, items: pick.items })}>
            {t('Проверить порцию', 'Review portion')}
          </Button>
        </>
      )}
    </div>
  )
}
