import React, { createContext, useContext, useRef, useEffect } from 'react'
import { X } from 'lucide-react'
export const AppContext = createContext({})
export const useApp = () => useContext(AppContext)
export const fmt = (n, d = 0) =>
  n == null
    ? '—'
    : Number(n)
        .toLocaleString('ru-RU', { maximumFractionDigits: d })
        .replace(/^(\d)(\d{3})$/, '$1 $2')
export function Button({ icon: Icon, children, title, ...props }) {
  return (
    <button type="button" aria-label={title} title={title} {...props}>
      {Icon && <Icon size={19} strokeWidth={2} />}
      {children}
    </button>
  )
}
export function Modal({ title, children, onClose }) {
  const ref = useRef()
  useEffect(() => {
    const el = ref.current
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onClick={(e) => {
        if (e.target === ref.current) onClose()
      }}
    >
      <div className="dialogbody">
        <header>
          <h2>{title}</h2>
          <Button className="icon" title="×" icon={X} onClick={onClose} />
        </header>
        {children}
      </div>
    </dialog>
  )
}
export function Field({ label, value, onChange, options, ...props }) {
  const bind = {
    value: value ?? '',
    onChange: (e) =>
      onChange(
        props.type === 'number' && e.target.value !== ''
          ? Number(e.target.value)
          : e.target.value,
      ),
    ...props,
  }
  return (
    <label>
      {label}
      {options ? (
        <select {...bind}>
          {options.map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      ) : (
        <input {...bind} />
      )}
    </label>
  )
}
export function Tabs({ values, value, set }) {
  return (
    <div className="tabs">
      {values.map((v, i) => (
        <Button
          key={i}
          className={value === i ? 'chosen' : ''}
          onClick={() => set(i)}
        >
          {v}
        </Button>
      ))}
    </div>
  )
}
export function Summary({ n }) {
  const { names, units } = useApp()
  return (
    <div className="summary">
      {n.slice(0, 4).map((v, i) => (
        <div key={i}>
          <small>{names[i]}</small>
          <b>
            {fmt(v, i ? 1 : 0)} {units[i]}
          </b>
        </div>
      ))}
    </div>
  )
}
export function Stats({ n }) {
  const { names, units, t } = useApp()
  return (
    <>
      <Summary n={n} />
      <div className="list">
        {n.slice(4).map((v, i) => (
          <div className="between" key={i}>
            {names[i + 4]}
            <b>{v == null ? '—' : fmt(v, 2) + ' ' + units[i + 4]}</b>
          </div>
        ))}
      </div>
      <small>
        {t(
          'Прочерк означает, что данные неполные. Соль рассчитана из натрия для USDA.',
          'A dash indicates missing data. USDA salt is calculated from sodium.',
        )}
      </small>
    </>
  )
}
