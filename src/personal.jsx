import { Device } from './device'
import { Insights } from './insights.jsx'
import { lineFit } from './insights.js'
import { dailyGoals, planAt } from './planner'
import React, { useState } from 'react'
import {
  UserRound,
  Scale,
  Clock3,
  Download,
  Cloud,
  Trash2,
  Settings2,
  ChevronRight,
  RefreshCw,
  Sun,
  Languages,
  Camera,
  LogOut,
} from 'lucide-react'
import { useApp, Modal, Field, Button, Summary, Tabs, fmt } from './ui'
import { daysFor, avg, sum, title, shift } from './nutrition'
import {
  restoreMissing,
  save,
  auth,
  leave,
  purgePhotos,
  resolve,
  uuid,
  sync,
} from './store'
function download(name, data, type = 'application/json') {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([data], { type }))
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 3000)
}
function Restore() {
  const { t, all, user, notify, close } = useApp()
  const [rows, set] = useState([]),
    [error, fail] = useState(false),
    [busy, wait] = useState(false)
  const current = new Set(all.map((x) => x.id))
  const count = rows.filter(([id]) => !current.has(id)).length
  return (
    <details className="workout">
      <summary>{t('Восстановить из копии', 'Restore backup')} · JSON</summary>
      <small>
        {t(
          'Выберите собственный экспорт MealLens. Добавятся только отсутствующие записи, включая ранее удалённые. Текущие записи сохранятся.',
          'Select your own MealLens export. Adds missing records including deleted items. Existing items stay unchanged.',
        )}
        {user &&
          t(' Данные отправятся в аккаунт ', ' Will sync to ') + user.login}
      </small>
      <input
        aria-label={t('Файл резервной копии', 'Backup file')}
        type="file"
        accept=".json,application/json"
        disabled={busy}
        onChange={async (e) => {
          const file = e.target.files[0]
          e.target.value = ''
          if (!file) return
          fail(false)
          set([])
          wait(true)
          try {
            if (file.size > 32 * 1024 * 1024) throw Error()
            const { readBackup } = await import('./backup.js')
            set(readBackup(await file.text()))
          } catch {
            fail(true)
          } finally {
            wait(false)
          }
        }}
      />
      {error && (
        <small role="alert">
          {t(
            'Ошибка копии. Проверьте формат и размер до 32 МБ.',
            'Invalid backup. Check format and 32 MB limit.',
          )}
        </small>
      )}
      {!!rows.length && (
        <Button
          disabled={busy || !count}
          onClick={async () => {
            try {
              wait(true)
              const n = await restoreMissing(rows)
              close()
              notify(t('Восстановлено · ', 'Restored · ') + n)
            } catch {
              fail(true)
            } finally {
              wait(false)
            }
          }}
        >
          {t('Восстановить записи', 'Restore records')} · {count}
        </Button>
      )}
    </details>
  )
}
export function Settings() {
  const { t, open, close, theme, language, en, light, user, all, profile } =
    useApp()
  const [ask, set] = useState(false)
  return (
    <Modal title={t('Настройки', 'Settings')} onClose={close}>
      <Device />
      {[
        [UserRound, 'profile', t('Профиль и цели', 'Profile and targets')],
        [
          Cloud,
          'account',
          user?.login || t('Аккаунт и синхронизация', 'Account and sync'),
        ],
        [Scale, 'measure', t('Вес и замеры', 'Measurements')],
        [Clock3, 'history', t('История изменений', 'Edit history')],
      ].map(([icon, type, text]) => (
        <Button key={type} icon={icon} onClick={() => open({ type })}>
          {text}
          <ChevronRight size={16} />
        </Button>
      ))}
      <div className="row">
        <Button className="grow" icon={Sun} onClick={() => theme(!light)}>
          {light
            ? t('Тёмная тема', 'Dark theme')
            : t('Светлая тема', 'Light theme')}
        </Button>
        <Button icon={Languages} onClick={() => language(!en)}>
          {en ? 'Русский' : 'English'}
        </Button>
      </div>
      <label className="check">
        <input
          type="checkbox"
          checked={!!profile.photos}
          onChange={(e) =>
            save([
              'profile',
              { ...profile, kind: 'profile', photos: e.target.checked },
            ])
          }
        />
        {t('Хранить фото на устройстве', 'Keep photos on device')}
      </label>
      <label className="check">
        <input
          type="checkbox"
          checked={profile.remember !== false}
          onChange={(e) =>
            save([
              'profile',
              { ...profile, kind: 'profile', remember: e.target.checked },
            ])
          }
        />
        {t(
          'Запоминать правки и предлагать мои порции',
          'Remember corrections and suggest usual portions',
        )}
      </label>
      <Button
        icon={Camera}
        onClick={() => (ask ? purgePhotos().then(close) : set(true))}
      >
        {ask
          ? t('Подтвердить очистку', 'Confirm removal')
          : t('Удалить все фото на устройстве', 'Remove local photos')}
      </Button>
      <Button
        icon={Download}
        onClick={() =>
          download(
            'meallens.json',
            JSON.stringify({ version: 1, records: all }, null, 2),
          )
        }
      >
        {t('Экспорт данных без фото', 'Export data without photos')} · JSON
      </Button>
      <Restore />
      <small>
        <a href="https://fdc.nal.usda.gov/" target="_blank" rel="noreferrer">
          USDA FoodData Central · CC0
        </a>
        <br />
        <a
          href="https://world.openfoodfacts.org/data"
          target="_blank"
          rel="noreferrer"
        >
          Open Food Facts · ODbL
        </a>
        <br />
        {t(
          'Значения для взрослых ориентировочные. Приложение не заменяет консультацию врача.',
          'Adult estimates only. This app does not replace medical advice.',
        )}
      </small>
    </Modal>
  )
}
export function Account() {
  const { t, close, user, en, g, status, conflicts, pending, open, profile } =
    useApp()
  const [login, set] = useState(user?.login || ''),
    [pw, secret] = useState(''),
    [mode, change] = useState(0),
    [deleting, ask] = useState(false),
    [error, show] = useState(''),
    [busy, wait] = useState(false)
  const action = async (fn) => {
    wait(true)
    try {
      await fn()
    } catch (e) {
      show(
        {
          401: t('Проверьте логин и пароль', 'Check credentials'),
          403: t('Неверный пароль', 'Incorrect password'),
          409: t('Логин занят', 'Login taken'),
          429: t(
            'Слишком много попыток. Повторите позже.',
            'Too many attempts. Try later.',
          ),
        }[e.status] ||
          t('Ошибка соединения или ввода', 'Connection or input error'),
      )
    } finally {
      wait(false)
    }
  }
  const expired = status === 'expired'
  return (
    <Modal title={t('Мой профиль', 'My account')} onClose={close}>
      <Button
        className="primary"
        icon={UserRound}
        onClick={() => open({ type: 'profile' })}
      >
        {profile.name || t('Профиль и цели', 'Profile and goals')}
      </Button>
      <Button icon={Settings2} onClick={() => open({ type: 'settings' })}>
        {t('Настройки и экспорт', 'Settings and export')}
      </Button>
      {(!user || expired) && (
        <>
          {expired ? (
            <p>
              {t(
                'Сессия истекла. Войдите снова для синхронизации.',
                'Session expired. Sign in again.',
              )}
            </p>
          ) : (
            <Tabs
              values={t(['Вход', 'Регистрация'], ['Sign in', 'Register'])}
              value={mode}
              set={change}
            />
          )}
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault()
              action(() => auth(login, pw, !!mode))
            }}
          >
            <Field
              label={t(
                'Логин · латиница, от 3 знаков',
                'Login · 3+ Latin letters',
              )}
              value={login}
              onChange={set}
              required
              readOnly={expired}
              pattern="[a-zA-Z0-9_.@+\-]{3,100}"
              autoComplete="username"
            />
            <Field
              label={t('Пароль · от 10 знаков', 'Password · 10+ characters')}
              type="password"
              value={pw}
              onChange={secret}
              minLength={10}
              maxLength={200}
              required
              autoComplete={mode ? 'new-password' : 'current-password'}
            />
            <Button type="submit" className="primary" disabled={busy}>
              {mode
                ? t('Создать аккаунт', 'Create account')
                : t('Войти', 'Sign in')}
            </Button>
          </form>
          <small>
            {mode
              ? t(
                  'При регистрации локальный дневник перейдёт в новый аккаунт.',
                  'Registration transfers this local diary into your new account.',
                )
              : t(
                  'После входа гостевой дневник останется на этом устройстве отдельно.',
                  'The guest diary remains separate on this device.',
                )}
          </small>
        </>
      )}
      {user && !expired && (
        <>
          <b>{user.login}</b>
          {!!conflicts.length && (
            <small>
              {t(
                'Сравните версии. Выбранная заменит вторую после синхронизации. Перед выбором можно экспортировать локальные данные в настройках.',
                'Compare versions. Your choice replaces the other copy after sync. Export the device data in Settings first if needed.',
              )}
            </small>
          )}
          <Button icon={RefreshCw} onClick={sync}>
            {t('Синхронизировать', 'Sync now')} · {pending}
          </Button>
          {conflicts.map(([id, r]) => (
            <div key={id} className="stack warning">
              <b>{t('Выберите версию', 'Choose version')}</b>
              {[r.data, r.conflict.data].map((v, i) => (
                <div className="stack" key={i}>
                  <b>
                    {i
                      ? t('На сервере', 'On server')
                      : t('На устройстве', 'On device')}
                  </b>
                  {!v ? (
                    <small>{t('Удалено', 'Deleted')}</small>
                  ) : v.kind === 'entry' ? (
                    <>
                      <b>
                        {v.name || t('Приём пищи', 'Meal')} · {v.day} · {v.time}
                      </b>
                      <small>
                        {v.items
                          .map(
                            (x) => title(x, en) + ' ' + fmt(x.g, 1) + ' ' + g,
                          )
                          .join(', ')}
                      </small>
                      <Summary n={sum(v.items)} />
                    </>
                  ) : (
                    <details>
                      <summary>{v.name || v.day || v.kind}</summary>
                      <code>{JSON.stringify(v)}</code>
                    </details>
                  )}
                  <Button onClick={() => resolve(id, !i)}>
                    {i ? t('С сервера', 'Server') : t('С устройства', 'Device')}
                  </Button>
                </div>
              ))}
            </div>
          ))}
          <Button
            icon={LogOut}
            disabled={!!pending || busy}
            onClick={() => action(() => leave())}
          >
            {t(
              'Выйти и очистить локальную копию',
              'Sign out & clear device copy',
            )}
          </Button>
          <small>
            {t(
              'При выходе удаляются и локальные фото.',
              'Signing out also removes local photos.',
            )}
          </small>
        </>
      )}
      {deleting && user && !expired && (
        <Field
          type="password"
          label={t(
            'Введите пароль для удаления всех данных',
            'Password to permanently delete account',
          )}
          value={pw}
          onChange={secret}
        />
      )}
      {expired && (
        <Button
          className="danger"
          onClick={() => (deleting ? action(() => leave()) : ask(true))}
        >
          {deleting
            ? t(
                'Удалить локальную копию и несинхронизированные данные',
                'Remove local copy and pending changes',
              )
            : t('Выйти на устройстве', 'Sign out locally')}
        </Button>
      )}
      {!expired && (
        <Button
          disabled={busy || (deleting && user && !pw)}
          className="danger"
          icon={Trash2}
          onClick={() =>
            deleting ? action(() => leave(user ? pw : undefined)) : ask(true)
          }
        >
          {deleting
            ? t('Удалить безвозвратно', 'Delete permanently')
            : user
              ? t('Удалить аккаунт', 'Delete account')
              : t('Очистить локальный дневник', 'Clear guest diary')}
        </Button>
      )}
      {error && <p className="warning">{error}</p>}
    </Modal>
  )
}
export function Measures() {
  const { all, t, day: selected, close, modal, now } = useApp()
  const day = modal.date || selected
  const [p, set] = useState(
    all.find((x) => x.kind === 'measure' && x.day === day) || {},
  )
  return (
    <Modal title={t('Замеры', 'Measurements') + ' · ' + day} onClose={close}>
      {['weight', 'waist', 'hips', 'chest', 'steps', 'minutes'].map((k, i) => (
        <Field
          key={k}
          label={
            t(
              [
                'Вес, кг',
                'Талия, см',
                'Бёдра, см',
                'Грудь, см',
                'Шаги',
                'Тренировки, мин',
              ],
              [
                'Weight, kg',
                'Waist, cm',
                'Hips, cm',
                'Chest, cm',
                'Steps',
                'Training, min',
              ],
            )[i]
          }
          type="number"
          min={0}
          step="any"
          value={p[k]}
          onChange={(v) => set({ ...p, [k]: v })}
        />
      ))}
      <small>
        {day > now
          ? t(
              'Для замеров выберите сегодняшний или прошедший день.',
              'Use today or a past date for measurements.',
            )
          : t(
              'В день отдыха укажите 0 минут. Пустое поле означает, что данных нет.',
              'Enter 0 on rest days. Leave blank for unknown activity.',
            )}
      </small>
      <Button
        className="primary"
        disabled={
          day > now ||
          (p.weight !== undefined &&
            p.weight !== '' &&
            (p.weight < 5 || p.weight > 500)) ||
          !['weight', 'waist', 'hips', 'chest', 'steps', 'minutes'].some(
            (k) =>
              p[k] > 0 || ((k === 'minutes' || k === 'steps') && p[k] === 0),
          ) ||
          ['weight', 'waist', 'hips', 'chest', 'steps', 'minutes'].some(
            (k) => p[k] < 0 || p[k] > (k === 'steps' ? 200000 : 600),
          )
        }
        onClick={async () => {
          const updates = [['measure:' + day, { ...p, kind: 'measure', day }]]
          await save(...updates)
          close()
        }}
      >
        {t('Сохранить', 'Save')}
      </Button>
      {p.id && (
        <Button
          className="danger"
          onClick={() => save([p.id, null]).then(close)}
        >
          {t('Удалить', 'Delete')}
        </Button>
      )}
    </Modal>
  )
}
export function History() {
  const { t, all, close, en, mealLabel, kcal } = useApp()
  const rows = all
    .filter((x) => x.kind === 'history')
    .sort((a, b) => b.at - a.at)
  return (
    <Modal title={t('История изменений', 'Edit history')} onClose={close}>
      {!rows.length && (
        <p>
          {t(
            'Здесь появятся предыдущие версии записей.',
            'Previous versions will appear here.',
          )}
        </p>
      )}
      {rows.map(({ entry: e, at, deleted, id }) => (
        <div key={id} className="stack details">
          <b>
            {e.day} · {mealLabel(e)} · {fmt(sum(e.items)[0])} {kcal}
          </b>
          <small>
            {new Date(at).toLocaleString()} ·{' '}
            {deleted ? t('Удалено', 'Deleted') : t('Изменено', 'Edited')}
          </small>
          {e.items.map((x) => title(x, en) + ' ' + x.g).join(', ')}
          <Button
            onClick={() =>
              save([uuid(), { ...e, created: Date.now() }], [id, null]).then(
                close,
              )
            }
          >
            {t('Восстановить копию', 'Restore copy')}
          </Button>
          <Button onClick={() => save([id, null])}>
            {t('Забыть версию', 'Forget version')}
          </Button>
        </div>
      ))}
    </Modal>
  )
}
export function Analytics() {
  const {
    t,
    names,
    units,
    day,
    all,
    goals,
    open,
    profile,
    changes,
    trackingOnly,
  } = useApp()
  const targetAt = (date) =>
    dailyGoals(planAt(profile, changes, date), date) ??
    (!profile.started && !trackingOnly ? goals : null)
  const [period, choose] = useState(1),
    [metric, set] = useState(0)
  const count = [1, 7, 30, 365][period],
    days = daysFor(day, count, all),
    logged = days.filter((d) => d.slots)
  const average = goals.map((_, i) => avg(logged.map((d) => d.n[i])))
  const series = days.map((d) => (metric === 4 ? d.weight : d.n[metric])),
    values = series.filter((v) => v != null)
  const trend = metric === 4 && values.length >= 3 ? lineFit(series) : null
  const chartTargets = days.map((d) => targetAt(d.date)?.[metric])
  const high = Math.max(1, ...values, ...chartTargets.filter(Boolean)) * 1.1,
    low = metric === 4 && values.length ? Math.min(...values) * 0.95 : 0
  const y = (v) => 195 - ((v - low) / (high - low)) * 175
  const x = (i) => (count === 1 ? 350 : 12 + (i * 676) / (count - 1))
  const delta = values.length >= 2 ? values.at(-1) - values[0] : null
  const unit = units.slice(0, 4).concat(t('кг', 'kg'))[metric]
  const points = series.flatMap((v, i) =>
    v == null ? [] : [{ x: x(i), y: y(v) }],
  )
  const coords = points.map((p) => p.x + ',' + p.y).join(' ')
  const [selected, selectPoint] = useState(null)
  const recorded = series.flatMap((v, i) => (v == null ? [] : [i]))
  const rangeKey = [day, count, metric].join('/')
  const index =
    selected?.key === rangeKey && recorded.includes(selected.i)
      ? selected.i
      : recorded.at(-1)
  const point = recorded.indexOf(index)
  const pickPoint = (i) => selectPoint({ key: rangeKey, i })
  const csv = () =>
    download(
      'meallens-' + day + '.csv',
      [
        'date,kcal,protein_g,fat_g,carb_g,weight_kg,meal_slots,steps,training_minutes,target_kcal,target_protein_g,target_fat_g,target_carb_g,fiber_g,sugars_g,salt_g,calcium_mg,iron_mg,potassium_mg,vitamin_c_mg,vitamin_d_ug,vitamin_a_ug,vitamin_b12_ug,magnesium_mg',
        ...days.map((d) =>
          [
            d.date,
            ...d.n.slice(0, 4),
            d.weight,
            d.slots,
            d.steps,
            d.minutes,
            ...(targetAt(d.date) || Array(4).fill(null)),
            ...d.n.slice(4),
          ].join(','),
        ),
      ].join('\n'),
      'text/csv',
    )
  return (
    <div className="analytics">
      <div className="card panel stack">
        <header>
          <Tabs
            values={t(
              ['День', 'Неделя', 'Месяц', 'Год'],
              ['Day', 'Week', 'Month', 'Year'],
            )}
            value={period}
            set={choose}
          />
          <Button icon={Download} onClick={csv}>
            CSV
          </Button>
        </header>
        <h2>{t('Среднее за дни с записями', 'Average on logged days')}</h2>
        <Summary n={average} />
        <Tabs
          values={[...names.slice(0, 4), t('Вес', 'Weight')]}
          value={metric}
          set={set}
        />
        {values.length ? (
          <>
            <svg
              className={'chart metric-' + metric}
              viewBox="0 0 700 225"
              role="img"
              aria-label={metric === 4 ? t('Вес', 'Weight') : names[metric]}
              onClick={(event) => {
                const rect = event.currentTarget.getBoundingClientRect()
                const px = ((event.clientX - rect.left) / rect.width) * 700
                pickPoint(
                  recorded.reduce((a, b) =>
                    Math.abs(x(a) - px) < Math.abs(x(b) - px) ? a : b,
                  ),
                )
              }}
            >
              <line
                x1={x(index)}
                x2={x(index)}
                y1="20"
                y2="195"
                stroke="var(--plot)"
                opacity=".4"
              />
              <defs>
                <linearGradient id="chart-shade" x1="0" x2="0" y1="0" y2="1">
                  <stop stopColor="var(--plot)" stopOpacity=".25" />
                  <stop offset="1" stopColor="var(--plot)" stopOpacity=".015" />
                </linearGradient>
              </defs>
              {[0, 1, 2, 3].map((i) => (
                <path
                  key={i}
                  d={'M0 ' + (195 - i * 57) + 'h700'}
                  stroke="var(--line)"
                />
              ))}
              {metric < 4 &&
                chartTargets.map((v, i) =>
                  v != null ? (
                    <path
                      key={'target' + i}
                      d={
                        'M' +
                        (count === 1 ? 0 : x(i) - 338 / (count - 1)) +
                        ' ' +
                        y(v) +
                        'h' +
                        (count === 1 ? 700 : 676 / (count - 1))
                      }
                      stroke="var(--muted)"
                      strokeDasharray="5 6"
                    />
                  ) : null,
                )}
              {points.length > 1 && (
                <polygon
                  points={
                    points[0].x +
                    ',195 ' +
                    coords +
                    ' ' +
                    points.at(-1).x +
                    ',195'
                  }
                  fill="url(#chart-shade)"
                />
              )}
              <polyline
                stroke="var(--plot)"
                fill="none"
                strokeWidth="3"
                points={coords}
                strokeLinejoin="round"
                strokeLinecap="round"
              />
              {trend && (
                <line
                  x1={x(trend.first)}
                  x2={x(trend.last)}
                  y1={y(trend.at(trend.first))}
                  y2={y(trend.at(trend.last))}
                  stroke="var(--violet)"
                  strokeWidth="4"
                  strokeDasharray="9 6"
                />
              )}
              {series.map((v, i) =>
                v == null ? null : (
                  <g key={i}>
                    <circle
                      cx={x(i)}
                      cy={y(v)}
                      r={index === i ? 8 : count > 30 ? 2 : 5}
                      fill="var(--plot)"
                      stroke="var(--panel)"
                      strokeWidth={count > 30 ? 0 : 2}
                    >
                      <title>
                        {days[i].date} · {fmt(v, 1)} {unit}
                      </title>
                    </circle>
                    {count < 10 && (
                      <text
                        x={Math.min(652, Math.max(48, x(i)))}
                        y={y(v) - 13}
                        fill="currentColor"
                        textAnchor="middle"
                      >
                        {fmt(v, 1)}
                      </text>
                    )}
                  </g>
                ),
              )}
            </svg>
            <div className="between chart-reader">
              <Button
                className="icon"
                disabled={point <= 0}
                title={t('Предыдущее значение', 'Previous value')}
                onClick={() => pickPoint(recorded[point - 1])}
              >
                ‹
              </Button>
              <output aria-live="polite">
                <small>{days[index].date}</small>
                <b>
                  {fmt(series[index], 1)} {unit}
                </b>
              </output>
              <Button
                className="icon"
                disabled={point === recorded.length - 1}
                title={t('Следующее значение', 'Next value')}
                onClick={() => pickPoint(recorded[point + 1])}
              >
                ›
              </Button>
            </div>
            <div className="between">
              <small>{days[0].date}</small>
              <small>{day}</small>
            </div>
            <div>
              {t('Среднее', 'Average')} {fmt(avg(values), 1)} {unit}
              {delta != null && (
                <>
                  {' '}
                  · Δ {fmt(delta, 1)} {unit}
                </>
              )}
            </div>
          </>
        ) : (
          <p className="chart-empty">
            {t('За период данных пока нет.', 'No data for this period.')}
          </p>
        )}
        <small>
          {metric === 4
            ? t(
                'Пунктир — линейный тренд от трёх замеров.',
                'Dashes show a linear trend from three or more weights.',
              )
            : t(
                'Линия соединяет дни с данными. Пунктир — текущая цель.',
                'The line connects recorded days. Dashes mark the current target.',
              )}
        </small>
      </div>
      <div className="card panel stack">
        <h2>{t('Регулярность', 'Consistency')}</h2>
        <div className="streak">
          <strong>{logged.length}</strong>
          <span> / {count}</span>{' '}
          <small>{t('Дней с записями', 'Days logged')}</small>
        </div>
        <div className="bar">
          <i style={{ width: (100 * logged.length) / count + '%' }} />
        </div>
        <p>
          {t('Приёмов в день в среднем', 'Meal slots per day')} ·{' '}
          {fmt(avg(logged.map((d) => d.slots)), 1)}
          <br />
          {!trackingOnly && (
            <>
              {t('Дней в пределах ±10% от цели', 'Days within 10% of target')} ·{' '}
              {
                logged.filter(
                  (d) =>
                    Math.abs(d.n[0] / targetAt(d.date)?.[0] - 1) <= 0.100001,
                ).length
              }
            </>
          )}
        </p>
        <Button icon={Clock3} onClick={() => open({ type: 'planHistory' })}>
          {t('Вес и история целей', 'Weight and plan history')}
        </Button>
        <Button icon={Scale} onClick={() => open({ type: 'measure' })}>
          {t('Вес и замеры', 'Measurements')}
        </Button>
      </div>
      <Insights days={days} />
    </div>
  )
}
