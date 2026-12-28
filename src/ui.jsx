import React, { createContext, useContext, useRef, useEffect } from 'react'
import { X, ChevronDown } from 'lucide-react'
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
  const { t } = useApp()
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
        if (e.target !== ref.current) return
        const { left, right, top, bottom } = ref.current.getBoundingClientRect()
        if (
          e.clientX < left ||
          e.clientX > right ||
          e.clientY < top ||
          e.clientY > bottom
        )
          onClose()
      }}
    >
      <div className="dialogbody">
        <header>
          <h2>{title}</h2>
          <Button
            className="icon"
            title={t('Закрыть', 'Close')}
            icon={X}
            onClick={onClose}
          />
        </header>
        {children}
      </div>
    </dialog>
  )
}
// Keep the platform picker (including keyboard and VoiceOver) and let the
// chosen label wrap instead of relying on a single-line select renderer.
export function Choice({ children, ...props }) {
  const options = React.Children.toArray(children)
  const current = options.find(
    (opt) => String(opt.props.value) === String(props.value),
  )
  return (
    <span className="choice">
      <span aria-hidden="true" className="choice-value">
        <span>{(current ?? options[0])?.props.children}</span>
        <ChevronDown size={16} />
      </span>
      <select {...props}>{children}</select>
    </span>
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
    inputMode: props.type === 'number' ? 'decimal' : undefined,
    ...props,
  }
  return (
    <label>
      {label}
      {options ? (
        <Choice {...bind}>
          {options.map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </Choice>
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
          aria-pressed={value === i}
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
