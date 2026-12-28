import React, { useState } from 'react'
import {
  ScanLine,
  History,
  Ruler,
  Plus,
  Check,
  Scale,
  Camera,
} from 'lucide-react'
import { mentioned } from './photo-cues'
import { Button, Choice, Field, fmt, useApp } from './ui'
import { byId, title, line, mass, range, sum } from './nutrition'
import {
  platePortion,
  volumeReference,
  chooseMass,
  chooseFood,
  previousCorrection,
  rescale,
} from './estimate'

export function ReviewHeader({ images, items, valid, onRefine, onComponents }) {
  const { t, g, kcal } = useApp()
  const [detail, expand] = useState(null)
  const n = valid ? sum(items) : null
  const bounds = valid ? range(items) : null
  const checks = items.filter(
    (x) => !x.n || (x.estimate && x.clarity === 'low' && !x.foodEdited),
  ).length
  const unmapped = items.filter((x) => !x.n).length
  const scaled = items.some((x) => x.basis === 'scaled')
  return (
    <section className="scan-result">
      <div className="scan-hero">
        {images.length > 0 && (
          <div className={'scan-photo' + (images.length > 2 ? ' mosaic' : '')}>
            {images.map((url, i) => (
              <button
                key={i}
                aria-expanded={detail === url}
                onClick={() => expand(detail === url ? null : url)}
              >
                <img
                  src={url}
                  alt={
                    i
                      ? t('Ракурс ', 'View ') + (i + 1)
                      : t('Снимок блюда', 'Meal photo')
                  }
                />
              </button>
            ))}
          </div>
        )}
        <div className="scan-totals" aria-live="polite">
          <span>
            <ScanLine size={16} />
            {t('Оценка по фото', 'Photo estimate')}
          </span>
          {n ? (
            <>
              <strong>
                ≈ {fmt(n[0])} <em>{kcal}</em>
              </strong>
              <small>
                {fmt(mass(items), 1)} {g} · {t('Б / Ж / У', 'P / F / C')}{' '}
                {n
                  .slice(1, 4)
                  .map((v) => fmt(v, 1))
                  .join(' / ')}{' '}
                {g}
              </small>
            </>
          ) : (
            <b>
              {unmapped
                ? t('Выберите продукты из базы', 'Match foods to the catalog')
                : t('Уточните массу', 'Check the weights')}
            </b>
          )}
        </div>
      </div>
      {checks > 0 && (
        <Button
          className="check-jump"
          onClick={() => {
            const first = document.querySelector(
              'dialog .ingredient[data-check]',
            )
            first?.scrollIntoView({ block: 'start' })
            first?.querySelector('button')?.focus({ preventScroll: true })
          }}
        >
          {t('Проверить состав', 'Review ingredients')} · {checks}
        </Button>
      )}
      {onComponents && (
        <Button icon={ScanLine} onClick={onComponents}>
          {t('Разобрать по ингредиентам', 'Break down ingredients')}
        </Button>
      )}
      {detail && images.includes(detail) && (
        <button className="full-dish" onClick={() => expand(null)}>
          <img src={detail} alt={t('Свернуть снимок', 'Collapse image')} />
        </button>
      )}
      {valid && bounds[0] !== bounds[1] && (
        <details className="scenario">
          <summary>
            {t('Возможный разброс', 'Weight scenario')} · {fmt(bounds[0])}–
            {fmt(bounds[1])} {kcal}
          </summary>
          <small>
            {scaled
              ? t(
                  'При заданном весе меняем доли оценённых ингредиентов до ±25%, сохраняя их суммарную массу. Реальная ошибка может быть больше.',
                  'Estimated portions vary by up to ±25% while their total stays fixed. Actual error may be larger.',
                )
              : t(
                  'Меняем массу каждой оценённой порции на 25–55% в обе стороны. Это пример чувствительности расчёта. Ошибка может быть больше, особенно при неверном составе.',
                  'Varies estimated weights by ±25–55% as a sensitivity check. Real errors can be larger, especially for incorrect ingredients.',
                )}
          </small>
        </details>
      )}
      {scaled && (
        <small>
          {t(
            'Общий вес задан. Соотношение ингредиентов остаётся приблизительным.',
            'Total weight set. Ingredient proportions are still estimates.',
          )}
        </small>
      )}
      <Button className="textbtn" icon={Camera} onClick={onRefine}>
        {images.length === 1
          ? t('Добавить ракурс или уточнение', 'Add side view or details')
          : t(
              'Уточнить снимки и размер тарелки',
              'Review images and plate size',
            )}
      </Button>
    </section>
  )
}

export function MatchInfo({ item: x, update }) {
  const { t, en, all, catalog, g, profile } = useApp()
  const memory =
    profile.remember === false ? null : previousCorrection(x, all, catalog)
  const level = x.foodEdited ? 'user' : x.clarity || 'low'
  const label = {
    user: t('Ваш выбор', 'Your choice'),
    high: t('Высокая', 'High'),
    medium: t('Средняя', 'Medium'),
    low: t('Низкая', 'Low'),
  }[level]
  return (
    <>
      <div className="match-line">
        <span className={'certainty ' + level}>
          {level === 'user'
            ? label
            : t('Уверенность', 'Confidence') + ' · ' + label}
        </span>
        <small>
          {x.basis === 'manual'
            ? t('Введено вручную', 'Entered')
            : x.basis === 'scaled'
              ? t('По пропорции', 'Proportional')
              : x.basis === 'measure'
                ? t('Мера USDA', 'USDA measure')
                : x.basis === 'usual'
                  ? t('Ваша порция', 'Usual portion')
                  : x.basis === 'plate'
                    ? t('По тарелке', 'Plate estimate')
                    : x.basis === 'count'
                      ? x.count + ' × ' + fmt(x.g / x.count, 1) + ' ' + g
                      : x.low != null
                        ? (x.fromPhoto ? t('По фото · ', 'Photo · ') : '') +
                          '≈ ' +
                          fmt(x.low) +
                          '–' +
                          fmt(x.high) +
                          ' ' +
                          g
                        : t('Оценка', 'Estimate')}
        </small>
      </div>
      {x.basis === 'count' && x.count > 0 && (
        <div className="piece-count">
          <small>{t('Сколько штук?', 'How many pieces?')}</small>
          {[x.count - 1, x.count, x.count + 1]
            .filter((n) => n > 0 && n <= 200)
            .map((n) => (
              <Button
                key={n}
                aria-pressed={x.count === n}
                onClick={() => {
                  const per = x.unitMass ?? x.g / x.count
                  update(
                    chooseMass(
                      { ...x, count: n, unitMass: per },
                      Math.round(per * n * 10) / 10,
                      'count',
                    ),
                  )
                }}
              >
                {n}
              </Button>
            ))}
        </div>
      )}
      {memory && (
        <Button
          className="previous-match"
          icon={History}
          onClick={() => {
            const next =
              memory.food.id === x.id ? x : chooseFood(x, memory.food)
            update(memory.g ? chooseMass(next, memory.g, 'usual') : next)
          }}
        >
          {t('Как раньше', 'Use previous')} · {title(memory.food, en)}{' '}
          {memory.g ? fmt(memory.g, 1) + ' ' + g : ''}
          {memory.samples > 1 && (
            <small>
              {' '}
              · {memory.samples} × ({fmt(memory.low, 1)}–{fmt(memory.high, 1)}{' '}
              {g})
            </small>
          )}
        </Button>
      )}
    </>
  )
}

export function PlateControl({ item, update }) {
  const { t, g } = useApp()
  const [geo, set] = useState(item.geometry)
  if (!geo || !volumeReference(item.id)) return null
  const estimate = platePortion(item.id, geo)
  return (
    <details className="plate-control">
      <summary>
        <Ruler size={15} /> {t('По диаметру тарелки', 'Plate diameter')} ·{' '}
        {geo.diameter} {t('см', 'cm')}
      </summary>
      <small>
        {t(
          'Для ровного слоя на круглой тарелке. Проверьте долю площади и среднюю толщину еды. Высоту лучше видно сбоку.',
          'For a level layer on a round plate. Verify coverage and average depth. A side view helps judge height.',
        )}
      </small>
      <div className="fields">
        <Field
          label={t('Площадь, %', 'Area, %')}
          type="number"
          step="any"
          min={0.1}
          max={100}
          value={geo.area}
          onChange={(area) => set({ ...geo, area })}
        />
        <Field
          label={t('Толщина, см', 'Depth, cm')}
          type="number"
          step="any"
          min={0.1}
          max={30}
          value={geo.height}
          onChange={(height) => set({ ...geo, height })}
        />
      </div>
      {estimate && (
        <small>
          USDA · {fmt(estimate.cup, 1)} {g} / 237 {t('мл', 'ml')} ·{' '}
          {t(
            {
              cup: 'чашка',
              'cup, chopped': 'нарезка',
              'cup, chopped or diced': 'нарезка',
              'cup, cubes': 'кубики',
              'cup, sliced': 'ломтики',
              'cup shredded': 'шинковка',
            }[estimate.shape],
            estimate.shape,
          )}
        </small>
      )}
      <Button
        disabled={!estimate}
        onClick={() =>
          update(
            chooseMass({ ...item, geometry: geo }, estimate.grams, 'plate'),
          )
        }
      >
        {estimate
          ? t('Применить ≈ ', 'Apply ≈ ') + estimate.grams + ' ' + g
          : t('Проверьте размеры', 'Check dimensions')}
      </Button>
    </details>
  )
}

const extras = {
  oil: [171413, 171017, 173430],
  sauce: [171009, 174277, 168556, 173592, 171192, 174524],
  crumbs: [174928],
}
function Extra({ kind, items, setItems }) {
  const { t, en, kcal, g } = useApp()
  const choices = extras[kind]
  const [id, pick] = useState(String(choices[0]))
  const [skip, omit] = useState(false)
  const idx = items.findIndex((x) => choices.includes(+x.id))
  const current = items[idx]
  const food = byId[current?.id || id]
  const oil = kind === 'oil' && food.id !== '173430'
  const sizes = oil ? [4.5, food.id === '171413' ? 13.5 : 13.6] : [5, 10, 15]
  const setSize = (grams) => {
    const next = items.filter((x) => x.extra !== kind)
    omit(!grams)
    setItems(grams ? [...next, { ...line(food, grams), extra: kind }] : next)
  }
  const question = {
    oil: t('Было масло?', 'Any cooking oil?'),
    sauce: t('Был соус или заправка?', 'Any sauce or dressing?'),
    crumbs: t('Была панировка?', 'Any breading?'),
  }[kind]
  if (current && !current.extra)
    return (
      <small>
        {title(current, en)} · {t('уже в составе', 'already listed')}
      </small>
    )
  return (
    <div className="extra">
      <div className="between">
        <b>{question}</b>
        {(current || skip) && <Check size={16} />}
      </div>
      {choices.length > 1 && (
        <Choice
          aria-label={question}
          value={food.id}
          onChange={(e) => {
            const id = e.target.value
            pick(id)
            omit(false)
            if (current)
              setItems(
                items.map((x) =>
                  x === current ? { ...line(byId[id], x.g), extra: kind } : x,
                ),
              )
          }}
        >
          {choices.map((id) => (
            <option key={id} value={id}>
              {title(byId[id], en)}
            </option>
          ))}
        </Choice>
      )}
      <div className="dose">
        <Button aria-pressed={skip} onClick={() => setSize(0)}>
          {t('Нет', 'None')}
        </Button>
        {sizes.map((v, i) => (
          <Button
            key={v}
            aria-pressed={current?.g === v}
            onClick={() => setSize(v)}
          >
            {oil
              ? i
                ? t('1 ст. л.', '1 tbsp')
                : t('1 ч. л.', '1 tsp')
              : v + ' ' + g}
            <small>
              +{fmt((food.n[0] * v) / 100)} {kcal}
            </small>
          </Button>
        ))}
      </div>
    </div>
  )
}
export function Clarify({ items, setItems, valid, answered = [], note = '' }) {
  const { t, g } = useApp()
  const [target, setTarget] = useState('')
  const isFried = items.some((x) =>
    ['171475', '171078', '173423', '168322', '169264', '168555'].includes(x.id),
  )
  const savory = items.some(
    (x) =>
      !x.extra &&
      (!x.id ||
        (!/^fruits|^yogurt|^milk|^beverages|^cereals|^nuts|^seeds/i.test(
          byId[x.id]?.full || '',
        ) &&
          !/berries|grapes|apple|banana|melon|peach|kiwi|cherries|mango|pineapple|orange|pear|plum|apricot/i.test(
            byId[x.id]?.full || '',
          ))),
  )
  const canScale =
    !answered.includes('total') &&
    !mentioned('total', note) &&
    items.some((x) => x.estimate && !x.massEdited)
  const scaled = items.every((x) => +x.g > 0) && rescale(items, target)
  return (
    <section className="review-checks">
      {canScale && (
        <div className="weigh">
          <h3>
            <Scale size={18} />
            {t('Взвесили порцию?', 'Weighed your meal?')}
          </h3>
          <small>
            {t(
              'Укажите вес всей еды без посуды. Введённые вручную граммы останутся прежними.',
              'Use net food weight. Manually entered weights stay fixed.',
            )}
          </small>
          <div className="row">
            <input
              type="number"
              step="0.1"
              min="0.1"
              max="20000"
              placeholder={t('Общая масса, г', 'Total weight, g')}
              aria-label={t('Общая масса, г', 'Total weight, g')}
              value={target}
              onChange={(e) => setTarget(e.target.value)}
            />
            <Button
              disabled={!scaled}
              onClick={() => {
                setItems(scaled)
                setTarget('')
              }}
            >
              {t('Пересчитать', 'Rescale')}
            </Button>
          </div>
          {valid && target && !scaled && (
            <small>
              {t(
                'Введите вес с точностью до 0,1 г. Он должен превышать вес фиксированных ингредиентов и быть не больше 20 000 ',
                'Enter tenths of a gram. Total must exceed fixed portions and be at most 20,000 ',
              )}
              {g}.
            </small>
          )}
        </div>
      )}
      <details open={savory && !isFried && !answered.length && !note}>
        <summary>
          <Plus size={17} />{' '}
          {t('Масло, соусы и панировка', 'Oils, sauces & breading')}
        </summary>
        <small>
          {isFried
            ? t(
                'Жир или панировка уже могут входить в готовый продукт.',
                'The prepared product may already include fat or breading.',
              )
            : t(
                'На снимке их легко пропустить.',
                'They can be hard to see.',
              )}{' '}
          {t(
            'Добавляйте только съеденную часть сверх указанного состава.',
            'Add only the extra amount actually consumed.',
          )}
        </small>
        {Object.keys(extras)
          .filter((k) => !answered.includes(k) && !mentioned(k, note))
          .map((k) => (
            <Extra kind={k} key={k} items={items} setItems={setItems} />
          ))}
      </details>
    </section>
  )
}
