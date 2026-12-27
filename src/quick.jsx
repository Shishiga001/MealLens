import React, { useState } from 'react'
import { Bookmark, History, Plus, PencilLine, Trash2 } from 'lucide-react'
import { Button, Field, Modal, Summary, fmt, useApp } from './ui'
import { sum, title, mass } from './nutrition'
import { canRepeat, mealSnapshot } from './quick'
import { save, uuid } from './store'

export function SaveMeal() {
  const { modal, close, notify, t, en, g } = useApp()
  const original = modal.saved
  const items = original?.items || mealSnapshot(modal.entries)
  const [name, edit] = useState(
    original?.name ||
      (modal.entries?.length === 1 && modal.entries[0].name) ||
      '',
  )
  const [busy, wait] = useState(false)
  const [confirm, ask] = useState(false)
  const [error, warn] = useState(false)
  async function commit(remove) {
    if (busy) return
    wait(true)
    try {
      const id = original?.id || uuid()
      await save([
        id,
        remove
          ? null
          : {
              kind: 'template',
              name: name.trim(),
              items,
              created: original?.created || Date.now(),
            },
      ])
      close()
      notify(
        remove
          ? t('Убрано из сохранённых', 'Removed from saved meals')
          : t('Приём сохранён', 'Meal saved'),
      )
    } catch {
      warn(true)
    } finally {
      wait(false)
    }
  }
  return (
    <Modal title={t('Сохранённый приём', 'Saved meal')} onClose={close}>
      <Field
        label={t('Название приёма', 'Meal name')}
        value={name}
        onChange={edit}
        maxLength={120}
        placeholder={t('Например, после тренировки', 'E.g. post-workout')}
      />
      <div className="list">
        {items.map((x, i) => (
          <div className="between" key={i}>
            <span>{title(x, en)}</span>
            <b>
              {fmt(x.g, 1)} {g}
            </b>
          </div>
        ))}
      </div>
      <Summary n={sum(items)} />
      {!canRepeat(items) && (
        <small role="alert">
          {t(
            'Можно сохранить до 60 ингредиентов.',
            'Save up to 60 ingredients.',
          )}
        </small>
      )}
      {error && (
        <small role="alert">
          {t(
            'Ошибка сохранения. Повторите попытку.',
            'Could not save. Try again.',
          )}
        </small>
      )}
      <Button
        className="primary"
        icon={Bookmark}
        disabled={!name.trim() || busy || !canRepeat(items)}
        onClick={() => commit(false)}
      >
        {t('Сохранить приём', 'Save meal')}
      </Button>
      {original && (
        <Button
          className="danger"
          icon={Trash2}
          disabled={busy}
          onClick={() => (confirm ? commit(true) : ask(true))}
        >
          {confirm
            ? t('Подтвердить удаление', 'Confirm removal')
            : t('Убрать из сохранённых', 'Remove from saved')}
        </Button>
      )}
    </Modal>
  )
}

export function RepeatList({ rows, choose, manage = false, count = 0 }) {
  const { t, en, kcal, g, open } = useApp()
  return (
    <div className="repeat-list">
      {rows.map((row) => {
        const name = row.name || row.items.map((x) => title(x, en)).join(', ')
        const saved = row.kind === 'template'
        const canAdd = canRepeat(row.items, count)
        const Icon = saved ? Bookmark : History
        return (
          <div className="repeat-item" key={row.id}>
            <div className="row">
              <Icon size={18} />
              <button
                className="foodinfo"
                disabled={!canAdd}
                onClick={() => choose(row)}
              >
                <b>{name}</b>
                <small>
                  {saved ? t('Сохранено', 'Saved') : row.day + ' · ' + row.time}{' '}
                  · {fmt(mass(row.items), 1)} {g} · {fmt(sum(row.items)[0])}{' '}
                  {kcal}
                </small>
              </button>
              {manage && saved && (
                <Button
                  className="textbtn icon"
                  title={t('Изменить приём ', 'Edit meal ') + name}
                  icon={PencilLine}
                  onClick={() => open({ type: 'saveMeal', saved: row })}
                />
              )}
              <Button
                className="icon addmeal"
                title={t('Повторить ', 'Repeat ') + name}
                disabled={!canAdd}
                icon={Plus}
                onClick={() => choose(row)}
              />
            </div>
            {!canAdd && (
              <small>
                {t(
                  'В сумме больше 60 ингредиентов.',
                  'More than 60 ingredients combined.',
                )}
              </small>
            )}
          </div>
        )
      })}
    </div>
  )
}

export function ServingOptions({ item, apply }) {
  const { t, g } = useApp()
  if (!(item.servingGrams > 0)) return null
  return (
    <div className="serving-options">
      <small>
        {t('Порция', 'Serving')} · {fmt(item.servingGrams, 2)} {g}
      </small>
      {[0.5, 1, 1.5, 2].map((n) => {
        const grams = item.servingGrams * n
        return (
          <Button
            key={n}
            disabled={grams > 20000}
            aria-pressed={Math.abs(grams - item.g) < 1e-6}
            onClick={() => apply(grams)}
          >
            {fmt(n, 1)}×
          </Button>
        )
      })}
    </div>
  )
}
