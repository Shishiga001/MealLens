import React, { useState } from 'react'
import { ArrowLeft, Check } from 'lucide-react'
import { Button, Field, Summary, useApp, fmt } from './ui'
import { save, uuid } from './store'
import { perHundred } from './packaging'

export function Custom({ initial, done, back }) {
  const { names, t, g, units, all } = useApp()
  const fields = (n) => names.map((_, i) => n?.[i] ?? '')
  const [name, set] = useState(initial.name || '')
  const [ingredients, edit] = useState(initial.ingredients || '')
  const [columns, update] = useState(() => [
    fields(initial.n),
    fields(initial.serving),
  ])
  const [column, select] = useState(
    !initial.n?.some((x) => x != null) &&
      initial.serving?.some((x) => x != null)
      ? 1
      : 0,
  )
  const [basis, base] = useState(initial.grams || '')
  const [converted, mark] = useState([false, false])
  const [busy, wait] = useState(false)
  const [error, warn] = useState('')
  const n = columns[column]
  const values = (next) =>
    update(columns.map((v, i) => (i === column ? next : v)))
  const normalized = perHundred(n, column ? basis : 100)
  const valid =
    name.trim() && normalized && (basis === '' || (basis > 0 && basis <= 20000))
  const source = initial.source || t('вручную', 'manual')
  const mismatch =
    normalized &&
    Math.abs(
      normalized[0] - 4 * normalized[1] - 9 * normalized[2] - 4 * normalized[3],
    ) > Math.max(20, 0.15 * normalized[0])
  const fromLabel = !!initial.source && !initial.id
  const other = perHundred(columns[1 - column], column ? 100 : basis)
  const disagree =
    normalized &&
    other &&
    normalized
      .slice(0, 4)
      .some(
        (v, i) => Math.abs(v - other[i]) > Math.max(i === 0 ? 10 : 1, v * 0.1),
      )
  const previous =
    initial.code &&
    all.find((x) => x.kind === 'food' && x.code === initial.code)
  async function submit() {
    if (!valid || busy) return
    wait(true)
    try {
      const f = {
        id: initial.id || previous?.id || uuid(),
        kind: 'food',
        name: name.trim(),
        n: normalized,
        ingredients,
        source: initial.source || 'Manual',
        code: initial.code,
        grams: basis || undefined,
      }
      await save([f.id, f])
      done(f)
    } catch {
      warn(
        t(
          'Ошибка сохранения. Проверьте свободное место.',
          'Could not save. Check available storage.',
        ),
      )
    } finally {
      wait(false)
    }
  }
  return (
    <>
      <Button icon={ArrowLeft} onClick={back}>
        {t('Назад', 'Back')}
      </Button>
      <Field
        label={t('Название', 'Name')}
        value={name}
        onChange={set}
        maxLength={160}
      />
      <Field
        label={t('Состав', 'Ingredients')}
        value={ingredients}
        onChange={edit}
        maxLength={1800}
      />
      <div className="label-basis">
        {[t('На 100 г', 'Per 100 g'), t('На порцию', 'Per serving')].map(
          (title, i) => (
            <Button
              title={title}
              key={i}
              aria-pressed={i === column}
              onClick={() => select(i)}
            >
              {title}
              <small>
                {i === 0
                  ? source
                  : basis
                    ? fmt(basis, 2) + ' ' + g
                    : t('Указать вес', 'Enter weight')}
              </small>
            </Button>
          ),
        )}
      </div>
      {initial.code && <small>EAN / UPC · {initial.code}</small>}
      {previous && previous.id !== initial.id && (
        <small className="warning" role="alert">
          {t(
            'Сохранение обновит продукт с этим кодом',
            'Saving will update the product with this code',
          )}{' '}
          · {previous.name}
        </small>
      )}
      {initial.volume && (
        <p className="warning">
          {t(
            'Упаковка указана в миллилитрах. Введите значения на известную массу в граммах.',
            'Volume label. Enter values for a known weight in grams.',
          )}
        </p>
      )}
      {fromLabel && (
        <small>
          {t(
            'Сверьте с упаковкой. Сохранится выбранная колонка в пересчёте на 100 г.',
            'Verify the label. The selected column will be saved per 100 g.',
          )}
        </small>
      )}
      <details className="workout" open={column === 1 || undefined}>
        <summary>
          {t('Пересчитать с упаковки', 'Convert label amounts')}
        </summary>
        <Field
          label={t('Вес порции с этикетки, г', 'Label serving, g')}
          value={basis}
          type="number"
          step="any"
          min={0.1}
          max={20000}
          onChange={base}
        />
        <Button
          disabled={!(n[0] > 0) || converted[column]}
          onClick={() => {
            values([+(n[0] / 4.184).toFixed(4), ...n.slice(1)])
            mark(converted.map((v, i) => (i === column ? true : v)))
          }}
        >
          {t('Энергия из кДж в ккал', 'Convert kJ to kcal')}
        </Button>
        {column === 0 &&
          !initial.source &&
          !columns[1].some((v) => v !== '') && (
            <Button
              disabled={!perHundred(n, basis) || basis === 100}
              onClick={() => {
                update([perHundred(n, basis).map((v) => v ?? ''), n])
                mark([converted[0], converted[0]])
              }}
            >
              {t('Из порции на 100 г', 'Convert serving to 100 g')}
            </Button>
          )}
      </details>
      <div className="fields">
        {n.map((v, i) => (
          <Field
            key={i}
            label={names[i] + ', ' + units[i] + (i < 4 ? ' *' : '')}
            type="number"
            step="any"
            min={0}
            value={v}
            onChange={(a) => {
              values(n.map((x, j) => (j === i ? a : x)))
              if (i === 0)
                mark(converted.map((v, j) => (column === j ? false : v)))
            }}
          />
        ))}
      </div>
      {normalized && (
        <>
          <b>{t('Проверка на 100 г', 'Review per 100 g')}</b>
          <Summary n={normalized} />
          {basis > 0 && basis <= 20000 && (
            <>
              <b>
                {t('Порция', 'Serving')} · {fmt(basis, 2)} {g}
              </b>
              <Summary
                n={normalized.map((v) =>
                  v == null ? null : (v * basis) / 100,
                )}
              />
            </>
          )}
        </>
      )}
      {mismatch && (
        <small className="warning" role="alert">
          {t(
            'Энергия отличается от оценки по БЖУ. Проверьте ккал, кДж и массу. Влиять могут клетчатка и полиолы.',
            'Energy differs from macros. Check kcal, kJ and weight. Fiber and polyols can affect totals.',
          )}
        </small>
      )}
      {disagree && (
        <small role="alert" className="warning">
          {t(
            'Данные колонок расходятся. Сверьте выбранные значения с упаковкой.',
            'Columns disagree. Check the selected values on the package.',
          )}
        </small>
      )}
      {!valid && (
        <small>
          {t(
            'Укажите название, КБЖУ и вес для порционной колонки. Сумма БЖУ на 100 г с учётом округления до 103 г.',
            'Enter name, calories, macros and a weight for serving data. Allow up to 103 g of macros per 100 g after rounding.',
          )}
        </small>
      )}
      {error && <small role="alert">{error}</small>}
      <Button
        disabled={!valid || busy}
        className="primary"
        icon={Check}
        onClick={submit}
      >
        {t('Сохранить продукт', 'Save food')}
      </Button>
    </>
  )
}
