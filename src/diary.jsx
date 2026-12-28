import React, { useEffect, useState, useRef } from 'react'
import { Button, Field, fmt, useApp, Modal, Summary } from './ui'
import { X, ArrowRight, PencilLine, ChevronRight, ScanLine } from 'lucide-react'
import { Thumb } from './photo-tools'
import { shift, title, mass, sum } from './nutrition'
import { photo, putPhoto, save, uuid } from './store'
import { portionItems } from './estimate'
export function Draft() {
  const { t, day, add, modal, profile } = useApp()
  const [draft, set] = useState()
  useEffect(() => {
    let alive = true
    set(null)
    if (!modal && profile.photos)
      photo('draft:' + day).then((d) => {
        if (!alive || !d) return
        if (Date.now() - d.at < 86400000) set(d)
        else putPhoto('draft:' + day, null)
      })
    return () => {
      alive = false
    }
  }, [modal, day, profile.photos])
  if (!draft || !profile.photos) return null
  return (
    <div className="row draft-note">
      <Button
        icon={ScanLine}
        className="grow"
        onClick={() => add({ draft, mode: 1 })}
      >
        {t('Продолжить анализ', 'Continue analysis')} · {draft.images.length}
        <ArrowRight size={16} />
      </Button>
      <Button
        icon={X}
        title={t('Удалить черновик', 'Discard draft')}
        onClick={() => putPhoto('draft:' + day, null).then(() => set(null))}
      />
    </div>
  )
}
export function PortionEdit() {
  const {
    modal: { entry },
    close,
    t,
    g,
    notify,
    all,
  } = useApp()
  const [grams, set] = useState(+mass(entry.items).toFixed(1)),
    [saving, busy] = useState(false)
  const items = portionItems(entry.items, grams)
  const current = all.find((x) => x.id === entry.id)
  const stale = !current || current.updated !== entry.updated
  return (
    <Modal title={t('Изменить порцию', 'Edit portion')} onClose={close}>
      <Field
        autoFocus
        type="number"
        step="any"
        value={grams}
        label={t('Масса порции, ', 'Serving weight, ') + g}
        onChange={set}
      />
      {entry.items.length > 1 && (
        <small>
          {t(
            'Все ингредиенты меняются пропорционально.',
            'All ingredients change proportionally.',
          )}
        </small>
      )}
      {stale && (
        <small>
          {t(
            'Запись изменилась. Откройте её заново.',
            'Entry changed. Please reopen it.',
          )}
        </small>
      )}
      {items ? (
        <Summary n={sum(items)} />
      ) : (
        <small>
          {t(
            'Введите массу с точностью до 0,1 г. Каждый ингредиент должен весить хотя бы 0,1 г.',
            'Use tenths of a gram. Each ingredient must weigh at least 0.1 g.',
          )}
        </small>
      )}
      <Button
        className="primary"
        disabled={saving || stale || !items}
        onClick={async () => {
          busy(true)
          try {
            await save(
              [entry.id, { ...entry, items, updated: Date.now() }],
              [
                uuid(),
                { kind: 'history', day: entry.day, at: Date.now(), entry },
              ],
            )
            close()
            notify(t('Порция обновлена', 'Portion updated'))
          } finally {
            busy(false)
          }
        }}
      >
        {t('Применить', 'Apply')}
      </Button>
    </Modal>
  )
}
export function DiaryRow({ entry: e }) {
  const { t, g, en, kcal, open, add } = useApp()
  const start = useRef(),
    suppress = useRef(false)
  const quick = () => open({ type: 'portion', entry: e })
  return (
    <div
      className="diary-row"
      onTouchStart={(ev) => {
        const touch = ev.touches[0]
        start.current =
          ev.touches.length === 1 &&
          touch.clientX > 24 &&
          touch.clientX < window.innerWidth - 24
            ? touch
            : null
        suppress.current = false
      }}
      onTouchCancel={() => {
        start.current = null
      }}
      onTouchEnd={(ev) => {
        const a = start.current,
          b = ev.changedTouches[0]
        if (
          ev.touches.length ||
          !a ||
          !b ||
          Math.abs(a.clientY - b.clientY) > 35 ||
          Math.abs(a.clientX - b.clientX) < 65
        )
          return
        suppress.current = true
        if (b.clientX < a.clientX) quick()
        else add({ items: e.items, name: e.name })
      }}
    >
      <button
        className="entry between"
        onClick={() => {
          if (!suppress.current) add({ entry: e })
          suppress.current = false
        }}
      >
        <Thumb id={e.id} />
        <span>
          <small>
            {e.time} · {fmt(mass(e.items), 1)} {g}
          </small>
          <b>{e.name || e.items.map((x) => title(x, en)).join(', ')}</b>
          <small className="entry-macros">
            {t('Б / Ж / У', 'P / F / C')} ·{' '}
            {sum(e.items)
              .slice(1, 4)
              .map((n) => fmt(n, 1))
              .join(' / ')}{' '}
            {g}
          </small>
        </span>
        <small>
          {fmt(sum(e.items)[0])} {kcal}
        </small>
        <ChevronRight size={16} />
      </button>
      <Button
        className="icon"
        title={t('Изменить порцию', 'Edit portion')}
        icon={PencilLine}
        onClick={quick}
      />
    </div>
  )
}
export function CalendarStrip() {
  const { day, all, setDay, en, t, now } = useApp()
  const counts = new Map()
  for (const e of all)
    if (e.kind === 'entry') counts.set(e.day, (counts.get(e.day) || 0) + 1)
  const weekday = new Intl.DateTimeFormat(en ? 'en' : 'ru', {
    weekday: 'short',
  })
  return (
    <div
      role="group"
      className="calendar-strip"
      aria-label={t('Ближайшие дни', 'Nearby dates')}
    >
      {Array.from({ length: 7 }, (_, i) => {
        const d = shift(day, i - 3)
        return (
          <Button
            key={d}
            title={d}
            aria-current={d === now ? 'date' : undefined}
            aria-pressed={day === d}
            onClick={() => setDay(d)}
          >
            <small>{weekday.format(new Date(d + 'T12:00:00'))}</small>
            <b>{d.slice(-2)}</b>
            <i className={counts.has(d) ? 'has-log' : ''} />
          </Button>
        )
      })}
    </div>
  )
}
