import React, { useEffect, useState, useMemo } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/onest'
import './style.css'
import './review.css'
import './plan.css'
import './v05.css'
import './quick.css'
import './v08.css'
import './v09.css'
import './mobile.css'
import { useViewport } from './viewport'
import { SaveMeal } from './quick.jsx'
import { CalendarStrip, DiaryRow, Draft, PortionEdit } from './diary'
import { Profile } from './profile'
import { ProgressCard, PlanHistory, Adjustment } from './progress'
import { planAt, dailyGoals, fiberFor, protectedProfile } from './planner'
import { changesFor } from './plan-store'
import {
  BookOpen,
  Bookmark,
  Utensils,
  Apple,
  ChartNoAxesCombined,
  Sparkles,
  Settings2,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  CalendarDays,
  Camera,
  Plus,
  UserRound,
  CloudCheck,
  CloudOff,
  Flame,
  Beef,
  Droplet,
  Wheat,
  Copy,
  ArrowUpRight,
  Minus,
  Scale,
  Clock3,
  Sun,
  Moon,
  ChevronRight as Next,
} from 'lucide-react'
import { useStore, save, uuid, sync } from './store'
import {
  dateKey,
  shift,
  sum,
  title,
  foods,
  mass,
  loadFullCatalog,
} from './nutrition'
import { AppContext, Button, Field, Modal, Stats, useApp, fmt } from './ui'
import { Editor, Library, jpeg } from './editor'
import { Settings, Analytics, Measures, Account, History } from './personal'
import { Coach, tip } from './coach'
function App() {
  useViewport()
  const { state, user, status } = useStore()
  const [en, language] = useState(localStorage.lang === 'en'),
    [light, theme] = useState(localStorage.orchardTheme !== 'dark')
  const t = (ru, eng) => (en ? eng : ru)
  const [page, go] = useState(0),
    [modal, open] = useState(null),
    [day, setDay] = useState(dateKey()),
    [msg, notify] = useState(''),
    [now, tick] = useState(dateKey())
  useEffect(() => {
    const timer = setInterval(() => tick(dateKey()), 30000)
    return () => clearInterval(timer)
  }, [])
  useEffect(() => {
    if (msg) {
      const timer = setTimeout(() => notify(''), msg.undo ? 8500 : 3200)
      return () => clearTimeout(timer)
    }
  }, [msg])
  useEffect(() => {
    localStorage.lang = en ? 'en' : 'ru'
    localStorage.orchardTheme = light ? 'light' : 'dark'
    document.documentElement.lang = en ? 'en' : 'ru'
    document.title = 'MealLens · ' + t('Дневник питания', 'Food diary')
    document.querySelector('meta[name=theme-color]').content = light
      ? '#faf8f2'
      : '#101113'
  }, [en, light])
  useEffect(() => {
    notify('')
    window.scrollTo(0, 0)
  }, [page])
  const all = useMemo(
    () =>
      Object.entries(state.records)
        .filter(([, v]) => v.data)
        .map(([id, v]) => ({ ...v.data, id })),
    [state],
  )
  const [reference, load] = useState(foods)
  const expanded = page === 1 || modal?.type === 'editor'
  useEffect(() => {
    if (expanded && reference === foods)
      loadFullCatalog()
        .then(load)
        .catch(() =>
          notify(
            t('Доступен краткий справочник', 'Only common foods available'),
          ),
        )
  }, [expanded, reference])
  const catalog = useMemo(
    () => [...all.filter((x) => x.kind === 'food'), ...reference],
    [all, reference],
  )
  const profile = state.records.profile?.data || {}
  const changes = useMemo(
    () => changesFor(profile, all),
    [all, profile.revision],
  )
  const periodPlan = planAt(profile, changes, day)
  const trackingOnly =
    protectedProfile(profile) ||
    protectedProfile(periodPlan || {}) ||
    (!!profile.started && !periodPlan)
  const goals = (!trackingOnly && dailyGoals(periodPlan, day)) || [
    2000, 100, 68, 247,
  ]
  const fiber = periodPlan?.calculation ? fiberFor(goals[0]) : 25
  const waterGoal = periodPlan?.water || 2000
  useEffect(() => {
    if (
      !user &&
      !localStorage.getItem('nutriq.intro') &&
      !profile.started &&
      !profile.goals
    ) {
      open({ type: 'profile', first: true })
    }
  }, [])
  const list = all.filter((x) => x.day === day),
    entries = list
      .filter((x) => x.kind === 'entry')
      .sort((a, b) => a.time.localeCompare(b.time))
  const n = sum(entries.flatMap((e) => e.items))
  const water = Math.max(
    0,
    list.filter((x) => x.kind === 'water').reduce((s, w) => s + w.ml, 0),
  )
  // Keep the stored group keys, even for days logged with the old meal categories.
  const groups = (rows) =>
    [...new Set(rows.map((e) => e.slot))].sort((a, b) => a - b)
  const used = groups(entries)
  const nextSlot = (used.at(-1) ?? -1) + 1
  const mealName = (i) => t('Приём пищи ', 'Meal ') + (i + 1)
  const slots = [...used, nextSlot].map((id, i) => [id, mealName(i)])
  const mealLabel = (e) => {
    const ids = groups(all.filter((x) => x.kind === 'entry' && x.day === e.day))
    const index = ids.indexOf(e.slot)
    return mealName(index < 0 ? e.slot : index)
  }
  const names = t(
    [
      'Калории',
      'Белки',
      'Жиры',
      'Углеводы',
      'Клетчатка',
      'Сахара',
      'Соль',
      'Кальций',
      'Железо',
      'Калий',
      'Витамин C',
      'Витамин D',
      'Витамин A',
      'Витамин B12',
      'Магний',
    ],
    [
      'Calories',
      'Protein',
      'Fat',
      'Carbs',
      'Fiber',
      'Sugars',
      'Salt',
      'Calcium',
      'Iron',
      'Potassium',
      'Vitamin C',
      'Vitamin D',
      'Vitamin A',
      'Vitamin B12',
      'Magnesium',
    ],
  )
  const g = t('г', 'g'),
    kcal = t('ккал', 'kcal'),
    ml = t('мл', 'ml'),
    mg = t('мг', 'mg'),
    mcg = t('мкг', 'µg')
  const units = [kcal, g, g, g, g, g, g, mg, mg, mg, mg, mcg, mcg, mcg, mg]
  const close = () => open(null)
  const add = (opts = {}) => open({ type: 'editor', ...opts })
  const nav = [BookOpen, Apple, ChartNoAxesCombined, Sparkles].map(
    (Icon, i) => ({
      Icon,
      name: t(
        ['Дневник', 'Продукты', 'Аналитика', 'ИИ-помощник'],
        ['Diary', 'Foods', 'Analytics', 'AI assistant'],
      )[i],
    }),
  )
  const pending = Object.values(state.records).filter((r) => r.op).length,
    conflicts = Object.entries(state.records).filter(([, r]) => r.conflict)
  const label = !user
    ? t('На устройстве', 'On device')
    : status === 'expired'
      ? t('Войдите снова', 'Sign in again')
      : conflicts.length
        ? t('Конфликт версий', 'Conflict')
        : status === 'offline'
          ? t('Нет связи', 'Offline')
          : pending
            ? t('Ожидает отправки', 'Pending') + ' · ' + pending
            : status === 'loading'
              ? t('Синхронизация…', 'Syncing…')
              : t('Синхронизировано', 'Synced')
  const ctx = {
    t,
    en,
    language,
    theme,
    light,
    g,
    kcal,
    ml,
    names,
    units,
    all,
    catalog,
    slots,
    mealLabel,
    nextSlot,
    entries,
    n,
    goals,
    trackingOnly,
    periodPlan,
    changes,
    fiber,
    water,
    waterGoal,
    profile,
    day,
    setDay,
    now,
    user,
    status,
    pending,
    conflicts,
    go,
    add,
    open,
    close,
    notify,
    modal,
  }
  const camera = React.useRef(null)
  const scan = () => {
    if (matchMedia('(pointer:coarse)').matches) camera.current.click()
    else add({ mode: 1 })
  }
  const account = () => open({ type: 'account' })
  const toggle = () => theme(!light)
  return (
    <AppContext.Provider value={ctx}>
      <div className={'shell ' + (light ? 'light' : '')}>
        <aside>
          <div className="masthead">
            <button className="brand" onClick={() => go(0)}>
              <span className="brand-mark" aria-hidden="true" />
              MealLens
            </button>
            <nav aria-label={t('Разделы', 'Sections')}>
              {nav.map(({ Icon, name }, i) => (
                <React.Fragment key={i}>
                  {i === 2 && (
                    <Button
                      className="mobileadd primary"
                      icon={Plus}
                      onClick={() => add()}
                      title={t('Добавить еду', 'Add food')}
                    />
                  )}
                  <Button
                    aria-label={name}
                    aria-current={page === i ? 'page' : undefined}
                    className={page === i ? 'active' : ''}
                    icon={Icon}
                    onClick={() => go(i)}
                  >
                    <span className="nav-full">{name}</span>
                    <span className="nav-short">
                      {
                        t(
                          ['День', 'Еда', 'Итоги', 'ИИ'],
                          ['Diary', 'Foods', 'Stats', 'AI'],
                        )[i]
                      }
                    </span>
                  </Button>
                </React.Fragment>
              ))}
            </nav>
            <div className="utilities">
              {user && (
                <Button
                  className="sync textbtn"
                  title={label}
                  icon={status === 'ok' ? CloudCheck : Clock3}
                  onClick={() => sync()}
                >
                  {label}
                </Button>
              )}
              <Button
                className="icon measure"
                icon={Scale}
                title={t('Вес и замеры', 'Measurements')}
                onClick={() => open({ type: 'measure' })}
              />
              <Button
                className="icon theme"
                icon={light ? Moon : Sun}
                title={t('Сменить тему', 'Switch theme')}
                onClick={toggle}
              />

              <Button
                className="icon mobileuser"
                icon={Settings2}
                title={t('Настройки', 'Settings')}
                onClick={() => open({ type: 'settings' })}
              />
              <button
                className="account"
                title={
                  profile.name ||
                  user?.login ||
                  t('Мой профиль · Войти', 'My profile · Sign in')
                }
                onClick={account}
              >
                <span className="avatar">
                  {(profile.name || user?.login)?.[0]?.toUpperCase() || (
                    <UserRound size={20} />
                  )}
                </span>
                {user && <span className="sr-only">{user.login}</span>}
              </button>
            </div>
          </div>
        </aside>
        <main>
          <div className="wrap">
            <header className="top">
              <div className="headtitle">
                <h1>
                  {page === 0
                    ? t('Дневник питания', 'Food diary')
                    : nav[page].name}
                </h1>
                {page !== 1 && (
                  <div className="datebar">
                    <Button
                      icon={ChevronLeft}
                      className="icon"
                      title={t('Предыдущий день', 'Previous day')}
                      onClick={() => setDay(shift(day, -1))}
                    />
                    <label className="date">
                      <CalendarDays size={17} />
                      {day === now ? t('Сегодня, ', 'Today, ') : ''}
                      {new Date(day + 'T12:00:00').toLocaleDateString(
                        en ? 'en-GB' : 'ru',
                        {
                          day: 'numeric',
                          month: 'long',
                          year:
                            day.slice(0, 4) !== now.slice(0, 4)
                              ? 'numeric'
                              : undefined,
                        },
                      )}
                      <ChevronDown size={15} />
                      <input
                        aria-label={t('Дата', 'Date')}
                        type="date"
                        value={day}
                        onClick={(e) => e.target.showPicker?.()}
                        onChange={(e) =>
                          e.target.value && setDay(e.target.value)
                        }
                      />
                    </label>
                    <Button
                      icon={ChevronRight}
                      className="icon"
                      title={t('Следующий день', 'Next day')}
                      onClick={() => setDay(shift(day, 1))}
                    />
                    {day !== now && (
                      <Button className="textbtn" onClick={() => setDay(now)}>
                        {t('Сегодня', 'Today')}
                      </Button>
                    )}
                  </div>
                )}
              </div>
              <div className="row tools">
                <input
                  ref={camera}
                  hidden
                  type="file"
                  capture="environment"
                  accept="image/*"
                  onChange={async (e) => {
                    const file = e.target.files[0]
                    e.target.value = ''
                    if (!file) return
                    try {
                      add({ mode: 1, image: await jpeg(file) })
                    } catch {
                      notify(
                        t(
                          'Не удалось прочитать фото',
                          'Could not read the file',
                        ),
                      )
                    }
                  }}
                />
                <Button className="scan" icon={Camera} onClick={scan}>
                  {t('Сканировать', 'Scan food')}
                </Button>
                <Button className="primary" icon={Plus} onClick={() => add()}>
                  {t('Добавить еду', 'Add food')}
                </Button>
              </div>
            </header>
            {!!(
              conflicts.length ||
              status === 'expired' ||
              (pending && status === 'offline')
            ) && (
              <Button className="warning" icon={CloudOff} onClick={account}>
                {label}
              </Button>
            )}
            {page === 0 ? (
              <>
                <Balance />
                <Draft />
                <div className="columns">
                  <div className="meal-column">
                    <Meals />
                    <ProgressCard />
                  </div>
                  <div className="right">
                    <Water />
                    <Advice />
                  </div>
                </div>
              </>
            ) : page === 1 ? (
              <Library />
            ) : page === 2 ? (
              <Analytics />
            ) : (
              <Coach key={day} />
            )}
          </div>
        </main>
        {modal?.type === 'editor' && (
          <Editor key={modal.key || modal.base?.id} defaultSlot={nextSlot} />
        )}
        {modal?.type === 'portion' && <PortionEdit />}
        {modal?.type === 'stats' && (
          <Modal
            title={t('Нутриенты за день', 'Daily nutrients')}
            onClose={close}
          >
            <Stats n={n} />
            <Button icon={Settings2} onClick={() => open({ type: 'profile' })}>
              {t('Настроить цели', 'Edit goals')}
            </Button>
          </Modal>
        )}
        {modal?.type === 'profile' && <Profile />}
        {modal?.type === 'planHistory' && <PlanHistory />}
        {modal?.type === 'adjust' && <Adjustment />}
        {modal?.type === 'measure' && <Measures />}
        {modal?.type === 'settings' && <Settings />}
        {modal?.type === 'account' && <Account />}
        {modal?.type === 'history' && <History />}
        {modal?.type === 'copy' && <CopyDay />}
        {modal?.type === 'saveMeal' && <SaveMeal />}
        {msg && (
          <div className="toast" role="status">
            {msg.undo ? (
              <div className="row">
                {msg.text}
                <Button onClick={msg.undo}>{t('Отменить', 'Undo')}</Button>
              </div>
            ) : (
              msg
            )}
          </div>
        )}
      </div>
    </AppContext.Provider>
  )
}
function Balance() {
  const { n, goals, names, g, kcal, t, open, trackingOnly, periodPlan } =
    useApp()
  const remain = trackingOnly ? Math.round(n[0]) : Math.round(goals[0] - n[0]),
    fraction = Math.min(1, Math.max(0, 1 - n[0] / goals[0]))
  return (
    <button className="balance card" onClick={() => open({ type: 'stats' })}>
      <div
        className={
          'ring ' + (trackingOnly ? 'no-budget' : remain < 0 ? 'over' : '')
        }
      >
        <svg viewBox="0 0 220 220">
          <defs>
            <linearGradient id="warm-ring" x1="0%" y1="0%" x2="95%" y2="100%">
              <stop offset="0" stopColor="#ff974b" />
              <stop offset="1" stopColor="#ffd386" />
            </linearGradient>
          </defs>
          <circle className="track" cx="110" cy="110" r="99" />
          <circle
            className="arc"
            cx="110"
            cy="110"
            r="99"
            pathLength="100"
            strokeDasharray={100 * (remain < 0 ? 1 : fraction) + ' 100'}
          />
          <circle
            className="ticks"
            cx="110"
            cy="110"
            r="85"
            pathLength="360"
            strokeDasharray="0.6 5.4"
          />
        </svg>
        <Flame className="fire" fill="currentColor" />
        <strong
          className={Math.abs(remain) >= 10000 ? 'wide-value' : undefined}
        >
          {fmt(Math.abs(remain))}
        </strong>
        <span>
          {trackingOnly
            ? t('ккал съедено', 'kcal eaten')
            : remain < 0
              ? t('ккал сверх цели', 'kcal over goal')
              : t('ккал осталось', 'kcal left')}
        </span>
      </div>
      <div className="macros">
        <div className="between eaten">
          <b>
            {!trackingOnly && !periodPlan.goals
              ? t('Пример цели', 'Sample target')
              : t('Съедено', 'Eaten')}
          </b>
          <span>
            <b>{fmt(n[0])}</b>
            {!trackingOnly && ' / ' + fmt(goals[0])} {kcal}
          </span>
        </div>
        {[Beef, Droplet, Wheat].map((Icon, i) => (
          <div className={'macro m' + i} key={i}>
            <div className="between">
              <span>
                <Icon size={17} />
                {names[i + 1]}
              </span>
              <span>
                <b>{fmt(n[i + 1], 1)}</b>
                {!trackingOnly && ' / ' + fmt(goals[i + 1], 1)} {g}
              </span>
            </div>
            <div className="bar" hidden={trackingOnly}>
              <i
                style={{
                  width: Math.min(100, (n[i + 1] / goals[i + 1]) * 100) + '%',
                }}
              />
            </div>
          </div>
        ))}
      </div>
      <img className="bowl" src="/bowl.webp" fetchPriority="high" alt="" />
    </button>
  )
}
function Meals() {
  const { entries, slots, add, kcal, t, open, en, g } = useApp()
  return (
    <section className="card mealpanel">
      <header className="mealhead">
        <h2>{t('Приёмы пищи', 'Meals')}</h2>
        <Button
          className="textbtn"
          icon={Copy}
          onClick={() => open({ type: 'copy' })}
        >
          {t('Копировать', 'Copy meals')}
        </Button>
      </header>
      <CalendarStrip />
      <div className="meals">
        {slots.map(([i, s]) => {
          const items = entries.filter((e) => e.slot === i)
          return (
            <div key={s} className="meal">
              <div className="row">
                <button className="mealname" onClick={() => add({ slot: i })}>
                  <span className="meal-symbol">
                    <Utensils size={21} />
                  </span>
                  <span>
                    <b>{s}</b>
                    <small>
                      {items.length
                        ? fmt(sum(items.flatMap((e) => e.items))[0]) +
                          ' ' +
                          kcal
                        : t('Добавить еду', 'Add food')}
                    </small>
                  </span>
                </button>
                {items.length > 0 && (
                  <Button
                    title={t('Сохранить · ', 'Save · ') + s}
                    className="textbtn icon"
                    icon={Bookmark}
                    onClick={() => open({ type: 'saveMeal', entries: items })}
                  />
                )}
                <Button
                  className="addmeal icon"
                  title={t('Добавить', 'Add') + ' · ' + s}
                  icon={Plus}
                  onClick={() => add({ slot: i })}
                />
              </div>
              {items.map((e) => (
                <DiaryRow key={e.id} entry={e} />
              ))}
            </div>
          )
        })}
      </div>
    </section>
  )
}
function CopyDay() {
  const { t, all, day, nextSlot, mealLabel, en, close, kcal, notify } = useApp()
  const [from, set] = useState(shift(day, -1)),
    [selected, select] = useState([])
  const options = all.filter((x) => x.kind === 'entry' && x.day === from)
  return (
    <Modal title={t('Копировать приёмы', 'Copy meals')} onClose={close}>
      <Field
        label={t('Из дневника за', 'Copy from')}
        value={from}
        type="date"
        onChange={(v) => {
          set(v)
          select([])
        }}
      />
      {options.map((e) => (
        <label className="check" key={e.id}>
          <input
            type="checkbox"
            checked={selected.includes(e.id)}
            onChange={() =>
              select(
                selected.includes(e.id)
                  ? selected.filter((x) => x !== e.id)
                  : [...selected, e.id],
              )
            }
          />
          {mealLabel(e)} · {e.name || title(e.items[0], en)} ·{' '}
          {fmt(sum(e.items)[0])} {kcal}
        </label>
      ))}
      {!options.length && (
        <p>
          {t(
            'В этот день нет записей. Выберите другую дату.',
            'No meals. Choose another date.',
          )}
        </p>
      )}
      <Button
        className="primary"
        disabled={!selected.length}
        onClick={async () => {
          const chosen = options.filter((e) => selected.includes(e.id))
          const ids = [...new Set(chosen.map((e) => e.slot))].sort(
            (a, b) => a - b,
          )
          await save(
            ...chosen.map(({ id, ...e }) => [
              uuid(),
              {
                ...e,
                day,
                slot: nextSlot + ids.indexOf(e.slot),
                created: Date.now(),
              },
            ]),
          )
          close()
        }}
      >
        {t('Копировать на ', 'Copy to ') + day}
      </Button>
    </Modal>
  )
}
function Water() {
  const { t, day, water, waterGoal, ml, trackingOnly, periodPlan } = useApp()
  const [size, change] = useState(250)
  const update = (ml) => save([uuid(), { kind: 'water', day, ml }])
  const count = trackingOnly
    ? 0
    : Math.min(10, Math.max(4, Math.ceil(waterGoal / 250)))
  return (
    <section className="card water">
      <header>
        <h2>
          <Droplet fill="currentColor" />
          {periodPlan?.calculation
            ? t('Напитки', 'Beverages')
            : t('Вода', 'Water')}
        </h2>
        <span>
          <b>{fmt(water)}</b>
          {!trackingOnly && ' / ' + fmt(waterGoal)} {ml}
        </span>
      </header>
      <svg
        className="waves"
        viewBox="0 0 450 90"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path
          d="M0 40Q85 -10 210 36T450 25V90H0Z"
          fill="currentColor"
          opacity=".12"
        />
        <path
          d="M0 45Q84 82 206 42T450 54V90H0Z"
          fill="currentColor"
          opacity=".16"
        />
      </svg>
      <div className="glasses">
        {Array.from({ length: count }, (_, i) => (
          <svg key={i} viewBox="0 0 30 36">
            <path
              d="M3 3h24l-3.3 28q-.3 2-2.4 2H8.7q-2.1 0-2.4-2Z"
              fill="var(--glass)"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinejoin="round"
            />
            <clipPath id={'glass' + i}>
              <path d="M4 4h22l-3.5 28h-15Z" />
            </clipPath>
            <g clipPath={'url(#glass' + i + ')'}>
              <path
                className="liquid"
                transform={
                  'translate(0,' +
                  (1 -
                    Math.min(1, Math.max(0, (water / waterGoal) * count - i))) *
                    29 +
                  ')'
                }
                d="M0 6 Q7 2 15 6 T30 6 V36 H0Z"
                fill="var(--liquid)"
              />
            </g>
            <path
              d="M7.8 9L9 19"
              stroke="white"
              opacity=".88"
              strokeWidth="2"
              strokeLinecap="round"
            />
          </svg>
        ))}
      </div>
      <div className="row waterbtn">
        <Button
          icon={Minus}
          disabled={!water}
          title={t('Убрать воду', 'Remove water')}
          onClick={() => update(-Math.min(size, water))}
        />
        <Button className="drink" icon={Plus} onClick={() => update(size)}>
          {size} {ml}
        </Button>
        <label className="size">
          <ChevronDown size={18} />
          <select
            aria-label={t('Объём', 'Volume')}
            value={size}
            onChange={(e) => change(+e.target.value)}
          >
            {[50, 100, 150, 200, 250, 300, 330, 500].map((v) => (
              <option key={v} value={v}>
                {v} {ml}
              </option>
            ))}
          </select>
        </label>
      </div>
    </section>
  )
}
function Advice() {
  const app = useApp(),
    { t, go } = app
  return (
    <button className="card advice" onClick={() => go(3)}>
      <header>
        <h2>
          <Sparkles fill="currentColor" />
          {t('ИИ-помощник', 'AI assistant')}
        </h2>
      </header>
      <p>{tip(app)}</p>
      <span>
        {t('Задать вопрос', 'Ask a question')} <ArrowUpRight size={16} />
      </span>
      <img className="berries" src="/blueberry.webp" alt="" />
    </button>
  )
}
createRoot(document.getElementById('root')).render(<App />)
