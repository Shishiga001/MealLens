import { mentioned } from './photo-cues'
import React, { useState, useEffect, useLayoutEffect, useRef } from 'react'
import { ArrowLeft, ArrowRight, Sparkles, Check } from 'lucide-react'
import { Button, useApp } from './ui'

function wording({ kind, angle, subject }, t) {
  const view = {
    above: t(
      'Добавите снимок сверху, чтобы в кадр вошла вся тарелка?',
      'Could you add an overhead shot of the entire plate?',
    ),
    side: t(
      'Сложно оценить высоту порции. Покажете блюдо сбоку, на уровне края тарелки?',
      'Could you take a side view at the rim of the plate to show the height?',
    ),
    closer: t(
      'Не хватает деталей. Добавите крупный план при хорошем освещении?',
      'Could you add a well-lit close-up to show more detail?',
    ),
  }
  return {
    view: view[angle],
    ingredients: t(
      'Не удалось подобрать продукт для «' +
        subject +
        '». Подскажете название или состав?',
      'Could you describe the ingredients or name of “' + subject + '”?',
    ),
    preparation: t(
      'В каком виде указана масса грудки?',
      'How was the chicken breast weighed?',
    ),
    poultry: t(
      'Не уверен, что за птица в блюде. Узнаёте филе?',
      'Which type of poultry is this?',
    ),
    sauce: t('Какой соус в блюде?', 'What sauce is in the dish?'),
    oil: t(
      'Сколько масла добавили именно в вашу порцию?',
      'How much cooking oil went into your serving?',
    ),
    total: t(
      'Знаете вес всей порции без посуды?',
      'Do you know the total weight without the plate?',
    ),
    rice: t(
      'Сколько весит рис на тарелке?',
      'How much does the plated rice weigh?',
    ),
  }[kind]
}
function options(kind, t) {
  return (
    {
      preparation: [
        ['roasted', t('Запечённая', 'Roasted')],
        ['stewed', t('Тушёная', 'Stewed')],
        ['fried', t('Жареная', 'Fried')],
        ['battered', t('В кляре', 'Battered')],
        ['raw', t('Сырая', 'Raw')],
      ],
      poultry: [
        ['chicken', t('Куриная грудка', 'Chicken breast')],
        ['turkey', t('Индейка', 'Turkey breast')],
      ],
      oil: [
        ['none', t('Без масла', 'No oil')],
        ['olive 5 g', t('Оливковое · 5 г', 'Olive · 5 g')],
        ['olive 10 g', t('Оливковое · 10 г', 'Olive · 10 g')],
        ['sunflower 5 g', t('Подсолнечное · 5 г', 'Sunflower · 5 g')],
      ],
      sauce: [
        ['none', t('Без соуса', 'No sauce')],
        ['mayo', t('Майонез', 'Mayonnaise')],
        ['ranch', t('Ранч', 'Ranch')],
        ['tomato', t('Маринара', 'Marinara')],
        ['ketchup', t('Кетчуп', 'Ketchup')],
      ],
      rice: [100, 150, 200].map((x) => [String(x), x + t(' г', ' g')]),
      plate: [20, 24, 28].map((x) => [String(x), x + t(' см', ' cm')]),
    }[kind] || []
  )
}
export function Dialogue({
  session,
  persist,
  photos,
  images,
  busy,
  warning,
  reading,
  back,
  finish,
}) {
  const { t } = useApp()
  const [history, update] = useState(session.history || []),
    [input, edit] = useState(''),
    [plate, toggle] = useState(false)
  useEffect(() => {
    persist?.(history)
  }, [history])
  const [submitted, submit] = useState(false)
  const next = (rows) =>
    session.questions.find(
      (question) =>
        !rows.some(
          (r) =>
            r.question.kind === question.kind ||
            mentioned(question.kind, r.value),
        ),
    )
  const q = !submitted && next(history)
  const kind = plate ? 'plate' : q?.kind
  const numeric = ['total', 'rice', 'plate'].includes(kind)
  const value = numeric ? input.trim().replace(',', '.') : input.trim()
  const valid = numeric
    ? /^\d{1,5}(\.\d)?$/.test(value) &&
      (plate ? +value >= 5 && +value <= 80 : +value > 0 && +value <= 20000)
    : !!value
  const more = images.some((x) => !session.original.includes(x))
  const last = q && !next([...history, { question: q, value: '?' }])
  const unit = plate ? t(' см', ' cm') : numeric ? t(' г', ' g') : ''
  const unknown = t('Не знаю', 'Not sure')
  const question = useRef(null)
  useLayoutEffect(() => {
    const card = question.current
    if (!history.length) card.closest('dialog')?.scrollTo(0, 0)
    else card.scrollIntoView({ block: 'start' })
    if (warning) card.nextElementSibling?.scrollIntoView({ block: 'nearest' })
  }, [history, warning, busy])
  const send = (rows) => {
    submit(true)
    finish(rows.map(({ kind, value }) => ({ kind, value })))
  }
  function answer(value, label, skip = false) {
    const rows = [...history, { kind, value, label, question: q }]
    edit('')
    toggle(false)
    update(rows)
    if (!next(rows) || skip) send(rows)
  }
  return (
    <div className="conversation">
      <div className="between">
        <Button
          className="textbtn"
          icon={ArrowLeft}
          disabled={busy || reading}
          onClick={() => {
            if (!history.length) return back()
            submit(false)
            update(history.slice(0, -1))
            edit('')
            toggle(false)
          }}
        >
          {t('Назад', 'Back')}
        </Button>
        <small>
          {images.length} / 5 {t('фото', 'photos')}
        </small>
      </div>
      {history.map((a, i) => (
        <div className="exchange" key={i}>
          <small>{wording(a.question, t)}</small>
          <b>{a.label}</b>
        </div>
      ))}
      {!history.length && kind !== 'view' && (
        <div className="conversation-photos">
          {images.map((url, i) => (
            <img key={i} src={url} alt={t('Ракурс ', 'View ') + (i + 1)} />
          ))}
        </div>
      )}
      <section ref={question} className="question-card" aria-live="polite">
        <div className="ai-sign">
          <Sparkles size={16} /> MealLens AI
        </div>
        <h3>
          {busy
            ? t('Сверяю снимки и ответы…', 'Checking photos and answers…')
            : q
              ? wording(q, t)
              : t('Проверим ещё раз?', 'Ready to retry?')}
        </h3>
        {!busy && q?.kind === 'oil' && (
          <small>
            {t(
              'Учитывайте масло, которое осталось в еде. 10 г оливкового масла добавят около 88 ккал.',
              'Count only oil left in your serving. 10 g of olive oil adds about 88 kcal.',
            )}
          </small>
        )}
        {!busy && q?.kind === 'total' && (
          <small>
            {t(
              'Если вес неизвестен, диаметр тарелки поможет оценить масштаб.',
              'If unsure, the plate diameter can help estimate scale.',
            )}
          </small>
        )}
      </section>
      {warning && (
        <p className="warning" role="alert">
          {warning}
        </p>
      )}
      {!busy && q && (
        <>
          {kind === 'view' && photos}
          {kind === 'view' && more && (
            <Button
              className="primary"
              icon={Check}
              disabled={reading}
              onClick={() =>
                answer('additional photo', t('Добавлен ракурс', 'Added a view'))
              }
            >
              {t('Учесть снимки', 'Use photos')}
            </Button>
          )}
          {['total', 'rice'].includes(q.kind) && (
            <div className="choices">
              <Button
                aria-pressed={!plate}
                onClick={() => {
                  toggle(false)
                  edit('')
                }}
              >
                {t('Вес, г', 'Weight, g')}
              </Button>
              <Button
                aria-pressed={plate}
                onClick={() => {
                  toggle(true)
                  edit('')
                }}
              >
                {t('Диаметр тарелки, см', 'Plate diameter, cm')}
              </Button>
            </div>
          )}
          <div className="choices">
            {options(kind, t).map(([v, label]) => (
              <Button key={v} onClick={() => answer(v, label)}>
                {label}
              </Button>
            ))}
          </div>
          <form
            className="row"
            onSubmit={(e) => {
              e.preventDefault()
              if (valid && !reading) answer(value, value + unit)
            }}
          >
            <input
              aria-label={t('Свой ответ', 'Your answer')}
              placeholder={
                numeric
                  ? plate
                    ? t('От 5 до 80 см', '5 to 80 cm')
                    : t('Введите вес, г', 'Enter weight, g')
                  : t('Свой ответ', 'Your answer')
              }
              inputMode={numeric ? 'decimal' : 'text'}
              maxLength={160}
              value={input}
              onChange={(e) => edit(e.target.value)}
            />
            <Button
              className="primary icon"
              type="submit"
              icon={ArrowRight}
              title={t('Ответить', 'Reply')}
              disabled={!valid || reading}
            />
          </form>
          <div className="between">
            <Button disabled={reading} onClick={() => answer('?', unknown)}>
              {unknown}
            </Button>
            {!last && (
              <Button
                disabled={reading}
                className="textbtn"
                onClick={() => answer('?', unknown, true)}
              >
                {t('К результату', 'Finish now')}
              </Button>
            )}
          </div>
        </>
      )}
      {!busy && !q && (
        <Button className="primary" onClick={() => send(history)}>
          {t('Повторить анализ', 'Retry analysis')}
        </Button>
      )}
    </div>
  )
}
