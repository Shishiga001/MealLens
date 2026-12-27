import React, { useEffect, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Plus,
  X,
  Flame,
  Dumbbell,
  History,
  Activity,
  Target,
  Leaf,
  SlidersHorizontal,
  Scale,
  TrendingDown,
  TrendingUp,
  RefreshCw,
  HeartPulse,
} from 'lucide-react'
import { useApp, Modal, Button, Field, fmt } from './ui'
import {
  activityCost,
  calculatePlan,
  levels,
  met,
  modes,
  maxRate,
  validateGoal,
  validateBody,
  energy,
  shares,
} from './planner'
import { goalText, restriction } from './plan-text'
import { savePlan } from './plan-store'
import { latestWeight } from './trends'

const icons = [
  TrendingDown,
  Flame,
  Dumbbell,
  TrendingUp,
  Scale,
  RefreshCw,
  Activity,
  SlidersHorizontal,
]
export function PlanNumbers({ values }) {
  const { t, kcal, g } = useApp()
  return (
    <div className="plan-numbers">
      {values.map((v, i) => (
        <div key={i}>
          <small>
            {
              t(
                ['Энергия', 'Белки', 'Жиры', 'Углеводы'],
                ['Energy', 'Protein', 'Fat', 'Carbs'],
              )[i]
            }
          </small>
          <b>
            {fmt(v, 1)} <em>{i ? g : kcal}</em>
          </b>
          {i > 0 && <small>{fmt(shares(values)[i - 1], 1)}%</small>}
        </div>
      ))}
    </div>
  )
}
function Workouts({ p, set }) {
  const { t } = useApp()
  const labels = t(
    [
      'Силовая',
      'Интенсивная силовая',
      'Бег трусцой',
      'Велосипед',
      'Ходьба в среднем темпе',
    ],
    [
      'Resistance',
      'Vigorous resistance',
      'Jogging',
      'Cycling',
      'Moderate walking',
    ],
  )
  const rows = p.workouts
  const update = (i, patch) =>
    set({ workouts: rows.map((r, j) => (i === j ? { ...r, ...patch } : r)) })
  const count = rows.reduce((s, r) => s + r.days.length, 0)
  const days = new Set(rows.flatMap((r) => r.days)).size
  return (
    <>
      <Field
        label={t(
          'Движение в течение дня без тренировок',
          'Daily activity excluding exercise',
        )}
        options={levels.map((a, i) => [
          a,
          t(
            [
              'Сидячая работа',
              'Часто хожу пешком',
              'Большую часть дня на ногах',
              'Физическая работа',
            ],
            [
              'Mostly seated',
              'Regular walking',
              'Mostly on my feet',
              'Physical work',
            ],
          )[i],
        ])}
        value={p.activity}
        onChange={(v) => set({ activity: +v })}
      />
      <div className="between">
        <b>
          {t('Тренировки в неделю', 'Sessions per week')} · {count}
        </b>
        <Dumbbell size={19} />
      </div>
      {rows.map((r, i) => (
        <div className="workout" key={i}>
          <div className="between">
            <b>
              {t('Занятие ', 'Session ')}
              {i + 1}
            </b>
            <Button
              icon={X}
              className="textbtn"
              title={t('Удалить занятие', 'Remove session')}
              onClick={() => set({ workouts: rows.filter((_, j) => i !== j) })}
            />
          </div>
          <div className="fields">
            <Field
              label={t('Тип', 'Type')}
              options={Object.keys(met).map((k, j) => [k, labels[j]])}
              value={r.type}
              onChange={(type) => update(i, { type })}
            />
            <Field
              label={t('Минут за занятие', 'Minutes per session')}
              value={r.minutes}
              type="number"
              min={10}
              max={180}
              onChange={(minutes) => update(i, { minutes })}
            />
          </div>
          <div className="week-keys">
            {t(
              ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'],
              ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'],
            ).map((v, d) => (
              <Button
                key={d}
                aria-pressed={r.days.includes(d)}
                onClick={() =>
                  update(i, {
                    days: r.days.includes(d)
                      ? r.days.filter((x) => x !== d)
                      : [...r.days, d],
                  })
                }
              >
                {v}
              </Button>
            ))}
          </div>
        </div>
      ))}
      {rows.length < 7 && (
        <Button
          icon={Plus}
          onClick={() =>
            set({
              workouts: [...rows, { type: 'strength', minutes: 45, days: [] }],
            })
          }
        >
          {t('Добавить тренировку', 'Add training')}
        </Button>
      )}
      {days > 0 && days < 7 && (
        <label className="check">
          <input
            type="checkbox"
            checked={!!p.split}
            onChange={(e) => set({ split: e.target.checked })}
          />
          {t(
            'Перенести часть углеводов на тренировочные дни, сохранив недельные калории',
            'Shift some carbs to training days while keeping weekly calories unchanged',
          )}
        </label>
      )}
      <small>
        {t(
          'Отметьте дни занятий. Если не тренируетесь, оставьте список пустым.',
          'Choose workout days. Leave the list empty if you do not train.',
        )}
      </small>
    </>
  )
}

function Results({ p, plan }) {
  const { t, kcal, ml, g } = useApp()
  return (
    <>
      <div className="plan-hero">
        <small>
          {goalText(t)[p.goal][0]} · {t('в среднем в день', 'daily average')}
        </small>
        <PlanNumbers values={plan.goals} />
        <div className="macro-band" aria-hidden="true">
          {plan.percent.map((v, i) => (
            <i key={i} style={{ width: v + '%' }} />
          ))}
        </div>
        <div className="energy-strip">
          <span>
            {t('Обмен в покое', 'Resting')} · BMR{' '}
            <b>
              {fmt(plan.bmr)} {kcal}
            </b>
          </span>
          <span>
            {t('Расход за день', 'Daily burn')} · TDEE{' '}
            <b>
              {fmt(plan.tdee)} {kcal}
            </b>
          </span>
        </div>
      </div>
      {p.split &&
        plan.training.days.length > 0 &&
        plan.training.days.length < 7 &&
        (plan.train[0] !== plan.rest[0] ? (
          <div className="workout">
            <b>{t('Распределение недели', 'Weekly allocation')}</b>
            {[plan.train, plan.rest].map((v, i) => (
              <div className="between" key={i}>
                <span>
                  {t(['Тренировка', 'Отдых'], ['Training', 'Rest'])[i]}
                </span>
                <b>
                  {v[0]} {kcal} · {v[3]} {g} {t('угл.', 'carbs')}
                </b>
              </div>
            ))}
          </div>
        ) : (
          <small>
            {t(
              'Для соблюдения границ калорий и БЖУ план одинаковый каждый день.',
              'Calories stay level to meet energy and macro limits.',
            )}
          </small>
        ))}
      <div className="between">
        <b>
          {t('Клетчатка', 'Fiber')} · {plan.fiber} {g}
        </b>
        <b>
          {t('Напитки', 'Beverages')} · {fmt(plan.water)} {ml}
        </b>
      </div>
      <small>
        {t(
          'Включая воду из пищи, ориентир около ',
          'Including water in food, about ',
        )}
        {fmt(plan.totalWater)} {ml}.{' '}
        {t(
          'Потребность меняется с погодой и нагрузкой. Учитывайте жажду.',
          'Needs vary with heat and activity. Follow thirst cues.',
        )}
      </small>
      {plan.lean != null && (
        <small>
          {t('Оценка безжировой массы', 'Estimated lean mass')} ·{' '}
          {fmt(plan.lean, 1)} {t('кг', 'kg')}
        </small>
      )}
      <details className="method">
        <summary>{t('Как рассчитан план', 'How the plan works')}</summary>
        <p>
          {t(
            'Миффлин — Сан Жеор даёт оценку расхода в покое. Умножаем её на коэффициент повседневной активности и прибавляем среднюю нагрузку сверх покоя.',
            'Mifflin–St Jeor estimates resting expenditure. We multiply by daily activity and add average exercise above rest.',
          )}
        </p>
        <b>
          {fmt(plan.bmr)} × {fmt(p.activity, 2)} + {fmt(plan.training.extra)} ≈{' '}
          {fmt(plan.tdee)} {kcal}
        </b>
        <p>
          {t('Разница с расходом', 'Difference from daily expenditure')} ·{' '}
          {fmt(plan.goals[0] - plan.tdee)} {kcal}.{' '}
          {t(
            'На грамм белков и углеводов приходится по 4 ккал, жиров — 9 ккал. Процент жира нужен для оценки безжировой массы.',
            'Protein and carbs supply 4 kcal/g, fat 9. Body fat is used to estimate lean mass.',
          )}
        </p>
        <a
          href="https://www.niddk.nih.gov/health-information/weight-management/body-weight-planner"
          target="_blank"
          rel="noreferrer"
        >
          NIDDK
        </a>{' '}
        ·{' '}
        <a
          href="https://www.nal.usda.gov/human-nutrition-and-food-safety/dri-calculator"
          target="_blank"
          rel="noreferrer"
        >
          USDA DRI
        </a>
      </details>
      <small>
        {t(
          'Это стартовая оценка. Темп изменения веса не гарантирован. После трёх недель дневника MealLens проверит динамику. Любое изменение цели потребует подтверждения.',
          'This is a starting estimate. Your actual rate may differ. MealLens checks trends after three weeks. Every goal adjustment needs confirmation.',
        )}
      </small>
    </>
  )
}

export function Profile() {
  const app = useApp()
  const {
    t,
    all,
    profile,
    close,
    now,
    modal,
    open,
    language,
    en,
    changes,
    notify,
  } = app
  const [p, edit] = useState(() => {
    const current = latestWeight(all, now) ?? profile.weight
    const goal = Object.hasOwn(modes, profile.goal) ? profile.goal : 'maintain'
    return {
      ...profile,
      weight: current,
      goal,
      activity: levels.includes(+profile.activity) ? +profile.activity : 1.4,
      manual: profile.manual || profile.goals || [2000, 110, 64, 246],
      workouts: profile.workouts || [],
      diet: profile.diet || '',
      rate: profile.rate || 0.2,
      offset: 0,
      diaryOnly: false,
      special: profile.special === true ? 'medical' : (profile.special ?? ''),
    }
  })
  const [step, move] = useState(0),
    [saving, wait] = useState(false),
    [error, fail] = useState('')
  const set = (patch) => edit({ ...p, ...patch })
  const goal = modes[p.goal]
  const body = validateBody(p)
  const limited = body === 'restricted'
  const pages = limited ? [0, 3, 4] : [0, 1, 2, 3, 4]
  const index = pages.indexOf(step)
  const plan = calculatePlan(p)
  const field = (k, label, options = {}) => (
    <Field
      label={label}
      value={p[k]}
      onChange={(v) => set({ [k]: v })}
      {...options}
    />
  )
  const number = (k, label) =>
    field(k, label, { type: 'number', step: 'any', inputMode: 'decimal' })
  const custom = p.goal === 'custom'
  const calories = energy(p.manual)
  const tracking = limited || plan.error === 'restricted'
  const bad =
    step === 0
      ? p.special === ''
        ? 'declare'
        : !limited && body
      : step === 1
        ? validateGoal(p) ||
          (custom && plan.error === 'macros' ? 'macros' : null)
        : step === 2 && !activityCost(p)
          ? 'activity'
          : step === 4 && !tracking
            ? plan.error
            : null
  const why = {
    body: t(
      'Укажите возраст, пол, рост и текущий вес. Возраст укажите целым числом.',
      'Enter sex, age in whole years, height and current weight.',
    ),
    bodyFat: t(
      'Введите процент жира от 3 до 70 или оставьте поле пустым.',
      'Enter body fat between 3 and 70% or leave blank.',
    ),
    declare: t(
      'Выберите подходящий вариант в разделе ограничений.',
      'Select the health option that applies to you.',
    ),
    direction:
      goal.direction < 0
        ? t(
            'Укажите желаемый вес ниже текущего.',
            'Set a target below your current weight.',
          )
        : t(
            'Укажите желаемый вес выше текущего.',
            'Set a target above your current weight.',
          ),
    target: t(
      'Такой вес выходит за рамки автоматического плана. Выберите более близкую цель или обсудите её со специалистом.',
      'This weight is outside automatic planning limits. Choose a closer target or consult a professional.',
    ),
    rate:
      t('Выберите темп от 0,05 до ', 'Choose a rate from 0.05 to ') +
      fmt(maxRate(p), 2) +
      t(' кг в неделю.', ' kg/week.'),
    activity: t(
      'Выберите дни и длительность от 10 до 180 минут. Максимум 3 часа в день и 14 часов в неделю.',
      'Pick days and 10–180 minutes per session. Maximum 3 hours/day and 14 hours/week.',
    ),
    bounds:
      t(
        'Для этого профиля доступен диапазон ',
        'For this profile the supported range is ',
      ) +
      plan.floor +
      '–' +
      plan.ceiling +
      t(' ккал. Проверьте вес и цель.', ' kcal. Check weight and goal.'),
    macros: t(
      'Проверьте баланс. Белки 10–35% и 0,8–2 г/кг, жиры 20–35%, углеводы 45–65% и от 130 г. Калории должны совпадать с суммой БЖУ.',
      'Check balance. Protein 10–35% and 0.8–2 g/kg, fat 20–35%, carbs 45–65% and at least 130 g. Energy must match the macro sum.',
    ),
    restricted: restriction(t),
    manual: t('Измените параметры цели.', 'Adjust your targets.'),
  }
  useEffect(() => {
    document.querySelector('dialog')?.scrollTo(0, 0)
    fail('')
  }, [step])
  const done = () => {
    localStorage.setItem('nutriq.intro', '1')
    close()
  }
  const commit = async () => {
    if (saving || bad) return
    if (
      p.revision !== app.profile.revision ||
      app.conflicts.some(([id]) => id === 'profile')
    ) {
      fail(
        t(
          'Профиль изменён на другом устройстве. Проверьте синхронизацию и откройте анкету заново.',
          'The profile changed on another device. Check sync and reopen setup.',
        ),
      )
      return
    }
    wait(true)
    try {
      await savePlan(p, tracking ? null : plan, app)
      done()
      notify(t('Профиль сохранён', 'Profile saved'))
    } catch {
      fail(
        t(
          'Не удалось сохранить. Попробуйте ещё раз.',
          'Unable to save. Try again.',
        ),
      )
    } finally {
      wait(false)
    }
  }
  const titles = t(
    [
      'Расскажите о себе',
      'Чего хотите достичь?',
      'Ваш ритм недели',
      'Что вам нравится?',
      'Ваш план',
    ],
    [
      'About you',
      'Your goal',
      'Your week',
      'Your food preferences',
      'Your plan',
    ],
  )
  const Icon = [HeartPulse, Target, Activity, Leaf, Check][step]
  return (
    <Modal
      title={
        modal.first
          ? t('Знакомство с MealLens', 'Welcome to MealLens')
          : t('Профиль и цели', 'Profile and goals')
      }
      onClose={done}
    >
      <div className="setup">
        <div className="step-track" aria-hidden="true">
          {pages.map((n, i) => (
            <i key={n} className={i <= index ? 'active' : ''} />
          ))}
        </div>
        <div className="step-title">
          <span>
            <Icon size={22} />
          </span>
          <h2>{titles[step]}</h2>
          <small>
            {index + 1} / {pages.length}
          </small>
        </div>
        {step === 0 && (
          <>
            <small>
              {t(
                'Заполните анкету, чтобы рассчитать дневную норму. Данные и история сохранятся в дневнике. При входе они синхронизируются с вашим сервером.',
                'Build a daily plan. Your profile and history are stored with your diary and sync to your server when signed in.',
              )}
            </small>
            <div className="fields">
              {field('name', t('Имя (необязательно)', 'Name (optional)'), {
                maxLength: 40,
              })}
              {field('sex', t('Пол для расчёта', 'Sex for formula'), {
                options: [
                  ['', '—'],
                  ['f', t('Женский', 'Female')],
                  ['m', t('Мужской', 'Male')],
                ],
              })}
              {number('age', t('Возраст', 'Age'))}
              {number('height', t('Рост, см', 'Height, cm'))}
              {number('weight', t('Текущий вес, кг', 'Current weight, kg'))}
              {number(
                'bodyFat',
                t('Жир, % (если известен)', 'Body fat, % (optional)'),
              )}
            </div>
            <Field
              label={t('Ограничения для расчёта', 'Health considerations')}
              value={p.special === false ? 'none' : p.special}
              onChange={(v) => set({ special: v === 'none' ? false : v })}
              options={[
                ['', t('Выберите вариант', 'Choose one')],
                ['none', t('Нет перечисленных ограничений', 'None of these')],
                ['pregnancy', t('Беременность', 'Pregnancy')],
                ['nursing', t('Грудное вскармливание', 'Breastfeeding')],
                [
                  'medical',
                  t('Медицинские противопоказания', 'Medical restrictions'),
                ],
              ]}
            />
            {limited && <small className="notice">{restriction(t)}</small>}
            {changes.length > 0 && (
              <Button
                icon={History}
                onClick={() => open({ type: 'planHistory' })}
              >
                {t('История целей', 'Plan history')} · {changes.length}
              </Button>
            )}
          </>
        )}
        {step === 1 && (
          <>
            <div className="goals-grid">
              {Object.keys(modes).map((id, i) => {
                const [title, description] = goalText(t)[id],
                  Glyph = icons[i]
                return (
                  <button
                    key={id}
                    aria-pressed={p.goal === id}
                    aria-label={title}
                    onClick={() => {
                      if (id !== p.goal)
                        set({
                          goal: id,
                          rate: Math.min(0.2, maxRate({ ...p, goal: id })),
                          target: '',
                        })
                    }}
                  >
                    <Glyph size={19} />
                    <span>
                      <b>{title}</b>
                      <small>{description}</small>
                    </span>
                  </button>
                )
              })}
            </div>
            {goal.direction !== 0 && (
              <>
                <div className="fields">
                  {number('target', t('Желаемый вес, кг', 'Target weight, kg'))}
                  {number('rate', t('Темп, кг в неделю', 'Rate, kg/week'))}
                </div>
                <small>
                  {t(
                    'Верхний предел для вашего плана',
                    'Upper limit for your plan',
                  )}{' '}
                  · {fmt(maxRate(p), 2)} {t('кг в неделю', 'kg/week')}
                </small>
              </>
            )}
            {custom && (
              <>
                <div className="fields">
                  {p.manual.map((v, i) => (
                    <Field
                      key={i}
                      label={app.names[i] + ', ' + app.units[i]}
                      type="number"
                      step="any"
                      value={v}
                      onChange={(x) =>
                        set({
                          manual: p.manual.map((n, j) => (j === i ? x : n)),
                        })
                      }
                    />
                  ))}
                </div>
                <Button
                  disabled={!calories}
                  onClick={() =>
                    set({
                      manual: [
                        Math.round(calories * 100) / 100,
                        ...p.manual.slice(1),
                      ],
                    })
                  }
                >
                  {t('Калории по БЖУ', 'Use macro energy')} · {fmt(calories, 2)}{' '}
                  {app.kcal}
                </Button>
              </>
            )}
          </>
        )}
        {step === 2 && <Workouts p={p} set={set} />}
        {step === 3 && (
          <>
            <small>
              {t(
                'Необязательно. Эти настройки учитываются при подборе меню.',
                'Optional. Used when suggesting meals.',
              )}
            </small>
            {field('diet', t('Питание', 'Diet'), {
              options: [
                ['', t('Без ограничений', 'Unrestricted')],
                ['vegetarian', t('Вегетарианское', 'Vegetarian')],
                ['vegan', t('Веганское', 'Vegan')],
              ],
            })}
            {field(
              'prefer',
              t(
                'Любимые продукты через запятую',
                'Preferred foods, comma-separated',
              ),
              { maxLength: 300 },
            )}
            {field(
              'exclude',
              t(
                'Исключить продукты через запятую',
                'Exclude foods, comma-separated',
              ),
              { maxLength: 300 },
            )}
            <small>
              {t(
                'Фильтр по названиям не гарантирует безопасность при аллергии.',
                'Name filters cannot guarantee allergy safety.',
              )}
            </small>
          </>
        )}
        {step === 4 &&
          (tracking ? (
            <div className="notice">
              <b>
                {t('Дневник без персональных норм', 'Tracking without targets')}
              </b>
              <p>{restriction(t)}</p>
            </div>
          ) : !bad ? (
            <Results p={p} plan={plan} />
          ) : (
            <Button onClick={() => move(1)}>
              {t('Изменить цель', 'Change goal')}
            </Button>
          ))}
        {step === 4 && (
          <small>
            {t(
              'Вес сохранится в замерах за сегодня. Новая версия плана действует с сегодняшнего дня.',
              'Weight will be logged for today. This plan takes effect today.',
            )}
          </small>
        )}
        {bad && bad !== 'declare' && (
          <small className="notice" role="status">
            {why[bad]}
          </small>
        )}
        {error && <p role="alert">{error}</p>}
        <div className="plan-actions">
          {index > 0 ? (
            <Button icon={ArrowLeft} onClick={() => move(pages[index - 1])}>
              {t('Назад', 'Back')}
            </Button>
          ) : (
            <Button className="textbtn" onClick={done}>
              {modal.first ? t('Позже', 'Later') : t('Отмена', 'Cancel')}
            </Button>
          )}
          <Button
            disabled={!!bad || saving}
            className="primary"
            icon={step === 4 ? Check : ArrowRight}
            onClick={() => (step === 4 ? commit() : move(pages[index + 1]))}
          >
            {step === 4
              ? tracking
                ? t('Вести дневник', 'Track only')
                : t('Применить план', 'Apply plan')
              : t('Далее', 'Continue')}
          </Button>
        </div>
        {modal.first && step === 0 && (
          <div className="between">
            <Button
              className="textbtn"
              onClick={() => {
                done()
                open({ type: 'account' })
              }}
            >
              {t('Уже есть аккаунт', 'Sign in instead')}
            </Button>
            <Button className="textbtn" onClick={() => language(!en)}>
              {t('English', 'Русский')}
            </Button>
          </div>
        )}
      </div>
    </Modal>
  )
}
