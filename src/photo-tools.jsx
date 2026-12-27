import React, { useState, useRef, useEffect } from 'react'
import { ScanLine, Ruler } from 'lucide-react'
import { Button, Field, fmt, useApp } from './ui'
import { photo, api } from './store'
import { byId, title } from './nutrition'
import { chooseMass, chooseFood, volumeReference, tracedMass } from './estimate'

export function Thumb({ id }) {
  const [url, set] = useState()
  const { profile, modal } = useApp()
  useEffect(() => {
    let alive = true
    if (profile.photos && !modal)
      photo(id).then((x) => {
        if (alive) set(x)
      })
    return () => {
      alive = false
    }
  }, [id, profile.photos, modal])
  return profile.photos && url ? (
    <img className="thumb" alt="" loading="lazy" src={url} />
  ) : null
}
export function DetailTool({ images, x, update, items }) {
  const { t, en, g } = useApp()
  const [mode, select] = useState(''),
    [view, switchTo] = useState(0),
    [pts, set] = useState([]),
    [length, size] = useState(''),
    [depth, height] = useState(''),
    [ratio, aspect] = useState(1),
    [busy, wait] = useState(false),
    [matches, show] = useState(null)
  const img = useRef()
  if (!images.length) return null
  const reset = (k) => {
    select(k)
    set([])
    show(null)
  }
  const trace = mode === 'trace',
    source = images[view] || images[0]
  const mass = trace && tracedMass(x.id, pts, ratio, length, depth)
  const [[a, b] = [], [c, d] = []] = pts
  const valid =
    pts.length === 2 && Math.abs(c - a) > 0.04 && Math.abs(d - b) > 0.04
  async function run() {
    wait(true)
    try {
      const im = img.current,
        canvas = document.createElement('canvas'),
        w = im.naturalWidth,
        h = im.naturalHeight
      canvas.width = w * Math.abs(c - a)
      canvas.height = h * Math.abs(d - b)
      canvas
        .getContext('2d')
        .drawImage(im, -w * Math.min(a, c), -h * Math.min(b, d))
      const result = await api('ai', {
        mode: 'meal',
        stage: 'quick',
        images: [canvas.toDataURL('image/jpeg', 0.83)],
        note: 'Identify only the main ingredient in this crop.',
      })
      show(
        result.items.filter(
          (m) => byId[m.id] && !items.some((v) => v !== x && v.id === m.id),
        ),
      )
    } catch {
      show('error')
    } finally {
      wait(false)
    }
  }
  return (
    <div className="vision-tools">
      <div className="row wraprow">
        <Button
          icon={ScanLine}
          disabled={busy}
          aria-pressed={mode === 'crop'}
          onClick={() => reset(mode === 'crop' ? '' : 'crop')}
        >
          {t('Проверить фрагмент', 'Recheck area')}
        </Button>
        {volumeReference(x.id) && (
          <Button
            icon={Ruler}
            disabled={busy}
            aria-pressed={trace}
            onClick={() => reset(trace ? '' : 'trace')}
          >
            {t('По предмету', 'Use a reference')}
          </Button>
        )}
      </div>
      {mode && (
        <div className="stack">
          {images.length > 1 && (
            <div className="row">
              {images.map((_, i) => (
                <Button
                  key={i}
                  disabled={busy}
                  aria-pressed={i === view}
                  onClick={() => {
                    switchTo(i)
                    reset(mode)
                  }}
                >
                  {i + 1}
                </Button>
              ))}
            </div>
          )}
          <small>
            {trace
              ? t(
                  'На фото сверху отметьте концы линейки или предмета известной длины рядом с едой. Затем обведите продукт точками по порядку.',
                  'On a top view mark both ends of a known object next to the food. Then tap around the food in order.',
                )
              : t(
                  'Нажмите на два противоположных угла области. После проверки выберите продукт. Масса сохранится.',
                  'Tap two opposite corners. Choose a match after review. Weight stays the same.',
                )}
          </small>
          <div
            className="trace-box"
            onClick={(e) => {
              if (busy) return
              const r = e.currentTarget.getBoundingClientRect()
              const pt = [
                (e.clientX - r.left) / r.width,
                (e.clientY - r.top) / r.height,
              ]
              set(!trace && pts.length >= 2 ? [pt] : [...pts, pt])
              show(null)
            }}
          >
            <img
              src={source}
              ref={img}
              alt=""
              draggable={false}
              onLoad={(e) =>
                aspect(e.target.naturalWidth / e.target.naturalHeight)
              }
            />
            <svg viewBox="0 0 100 100" preserveAspectRatio="none">
              {trace ? (
                <>
                  <polyline
                    points={pts
                      .slice(0, 2)
                      .map((p) => p.map((v) => v * 100).join(','))
                      .join(' ')}
                  />
                  <polygon
                    points={pts
                      .slice(2)
                      .map((p) => p.map((v) => v * 100).join(','))
                      .join(' ')}
                  />
                </>
              ) : (
                valid && (
                  <rect
                    x={100 * Math.min(a, c)}
                    y={100 * Math.min(b, d)}
                    width={100 * Math.abs(a - c)}
                    height={100 * Math.abs(b - d)}
                  />
                )
              )}
              {pts.map(([x, y], i) => (
                <ellipse key={i} cx={100 * x} cy={100 * y} rx={1} ry={ratio} />
              ))}
            </svg>
          </div>
          <div className="between">
            <small>
              {t('Точек', 'Points')} · {pts.length}
            </small>
            <Button
              disabled={!pts.length || busy}
              onClick={() => {
                set(pts.slice(0, -1))
                show(null)
              }}
            >
              {t('Отменить точку', 'Undo point')}
            </Button>
          </div>
          {trace ? (
            <>
              <div className="fields">
                <Field
                  type="number"
                  step="any"
                  value={length}
                  label={t('Длина предмета, см', 'Reference, cm')}
                  onChange={size}
                />
                <Field
                  type="number"
                  step="any"
                  value={depth}
                  label={t('Средний слой, см', 'Mean depth, cm')}
                  onChange={height}
                />
              </div>
              <small>
                {mass
                  ? fmt(mass.area) +
                    ' см² × ' +
                    depth +
                    ' см · ' +
                    fmt(mass.density, 2) +
                    ' ' +
                    g +
                    '/cm³ · USDA'
                  : t(
                      'Нужны две точки масштаба и хотя бы три точки контура.',
                      'Use two reference points and at least three outline points.',
                    )}
              </small>
              <small>
                {t(
                  'Приближённо. Наклон, форма и плотность слоя влияют на результат.',
                  'Approximate. Tilt, shape and layer density affect the result.',
                )}
              </small>
              <Button
                disabled={!mass}
                onClick={() => {
                  update(chooseMass(x, mass.grams, 'plate'))
                  reset('')
                }}
              >
                {t('Применить оценку', 'Use estimate')}{' '}
                {mass ? '≈ ' + mass.grams + ' ' + g : ''}
              </Button>
            </>
          ) : (
            <>
              <Button disabled={!valid || busy} onClick={run}>
                {busy
                  ? t('Распознаю…', 'Checking…')
                  : t('Распознать фрагмент', 'Analyze selection')}
              </Button>
              {matches === 'error' ? (
                <small role="alert">
                  {t(
                    'Сервис недоступен. Повторите позже.',
                    'Service unavailable. Try again later.',
                  )}
                </small>
              ) : matches?.length === 0 ? (
                <small>
                  {t(
                    'Новых совпадений нет. Измените выделение.',
                    'No new matches. Adjust the selection.',
                  )}
                </small>
              ) : (
                matches?.map((m) => (
                  <Button
                    key={m.id}
                    onClick={() => {
                      update(chooseFood(x, byId[m.id]))
                      reset('')
                    }}
                  >
                    {title(byId[m.id], en)} · {fmt(x.g, 1)} {g}
                  </Button>
                ))
              )}
            </>
          )}
        </div>
      )}
    </div>
  )
}
