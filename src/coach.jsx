import { Coverage, Pattern } from './coverage'
import React, { useState } from 'react'
import {
  Sparkles,
  Send,
  Plus,
  ChevronRight,
  RefreshCw,
  ShoppingBasket,
} from 'lucide-react'
import { Button, Field, Summary, useApp, fmt } from './ui'
import { sum, title, daysFor, norm, avg, shift } from './nutrition'
import { Menu, MatchInfo } from './menu.jsx'
import { habitSummary, pack, resolveMenu } from './menu.js'
import { weekday } from './planner'
import { api, save } from './store'
import { recommendations } from './suggestions.js'
export function directTopic(q) {
  const topics = [
    [
      'other',
      /диагноз|диабет|болезн|таблет|лечен|disorder|diabet|diagnos|medicat/,
    ],
    ['meal', /что (съесть|приготовить)|рецепт|предложи|recipe|suggest/],
    ['protein', /бел(ок|к)|протеин|protein/],
    ['fat', /жир|\bfat/],
    ['carbs', /углевод|carb/],
    ['fiber', /клетчат|fib(er|re)/],
    ['water', /вод[ыауе]|water/],
    ['progress', /прогресс|динамик|progress|weight/],
    ['energy', /ккал|калори|calori|kcal/],
  ]
  return topics.find(([, re]) => re.test(norm(q)))?.[0]
}
export function tip(app) {
  const { n, goals, profile, t } = app
  if (app.trackingOnly || profile.special || (profile.age && profile.age < 19))
    return t(
      'Используйте дневник для наблюдений. Индивидуальные цели лучше обсудить со специалистом.',
      'Use your diary for observations. Discuss personal targets with a professional.',
    )
  if (!n[0])
    return t(
      'Добавьте первый приём пищи, и я подскажу, как сбалансировать рацион на сегодня.',
      'Log your first meal for suggestions based on today’s nutrition.',
    )
  if (n[0] >= goals[0])
    return t(
      'Ориентир по энергии достигнут. Ориентируйтесь также на голод и самочувствие.',
      'Energy target reached. Pay attention to hunger and how you feel too.',
    )
  if (profile.calculation) {
    const keys = [1, 2, 3, ...(n[4] == null ? [] : [4])]
    const target = (i) => (i === 4 ? app.fiber : goals[i])
    const ratio = (i) => n[i] / target(i)
    const priority = (i) =>
      (i === 1 && ['preserve', 'muscle', 'recomp'].includes(profile.goal)) ||
      (i === 3 && profile.goal === 'sport')
        ? 0.12
        : 0
    const missing = keys
      .filter((i) => ratio(i) < n[0] / goals[0])
      .sort((a, b) => ratio(a) - priority(a) - ratio(b) + priority(b))[0]
    if (missing) {
      const choice = recommendations(app, '')
        .filter((r) => r.values[0] <= goals[0] - n[0] && r.values[missing] > 0)
        .sort(
          (a, b) =>
            b.values[missing] / target(missing) +
            b.score * 0.1 -
            a.values[missing] / target(missing) -
            a.score * 0.1,
        )[0]
      const name = app.names[missing]
      return (
        name +
        t(' · осталось ', ' · remaining ') +
        fmt(target(missing) - n[missing], 1) +
        ' ' +
        app.g +
        '. ' +
        (choice
          ? choice.name +
            ' — ' +
            fmt(choice.values[missing], 1) +
            ' ' +
            app.g +
            t(' из этого количества.', ' toward that target.')
          : t(
              'Сверьте состав при следующей записи.',
              'Review the ingredients in your next entry.',
            ))
      )
    }
  }
  if (n[1] / goals[1] < n[0] / goals[0])
    return t(
      'Белок пока отстаёт от темпа набора калорий. Учтите его при следующем приёме пищи.',
      'Protein is behind your calorie progress. Consider a protein source next time.',
    )
  if (n[4] != null && n[4] < (app.fiber * n[0]) / goals[0])
    return t(
      'Клетчатки пока немного. Добавьте к следующему блюду овощи или цельную крупу.',
      'Fiber is lagging. Consider vegetables or whole grains at the next meal.',
    )
  return t(
    'Сверьте порции и добавки. Масло и соусы могут заметно изменить итог дня.',
    'Check portions and extras. Oil and sauces can change your daily total.',
  )
}
function FoodIdeas({ app, options }) {
  const { n, goals, profile, t, names, g, kcal, en, add } = app
  if (!profile.calculation || !n[0] || n[0] >= goals[0]) return null
  const foods = [
    ...new Map(options.flatMap((r) => r.items).map((x) => [x.id, x])).values(),
  ]
  const gaps = [1, 2, 3, 4]
    .map((i) => {
      const target = i === 4 ? app.fiber : goals[i]
      if (n[i] == null || n[i] >= target) return null
      const missing = target - n[i]
      const candidates = foods
        .map((x) => ({ x, values: sum([x]) }))
        .filter(({ values }) => values[i] > 0 && values[0] <= goals[0] - n[0])
      const score = (v) => Math.min(v[i], missing) / (1 + v[0] / 250)
      const best = candidates.sort(
        (a, b) => score(b.values) - score(a.values),
      )[0]
      return best ? { i, missing, ratio: n[i] / target, ...best } : null
    })
    .filter(Boolean)
    .sort((a, b) => a.ratio - b.ratio)
  if (!gaps.length) return null
  return (
    <details className="workout food-ideas">
      <summary>
        {t('Чем дополнить рацион', 'Foods for your remaining targets')}
      </summary>
      <small>
        {t(
          'Варианты для каждого ориентира отдельно. Проверьте порции и ограничения перед добавлением.',
          'Each suggestion is independent. Check portions and restrictions before adding.',
        )}
      </small>
      {gaps.map(({ i, x, missing, values }) => (
        <div key={i} className="between">
          <span>
            <b>
              {names[i]} · {t('осталось ', 'remaining ')}
              {fmt(missing, 1)} {g}
            </b>
            <small>
              {title(x, en)} · {fmt(x.g)} {g}
            </small>
            <small>
              +{fmt(values[i], 1)} {g} · {fmt(values[0])} {kcal}
            </small>
          </span>
          <Button
            className="icon"
            title={t('Добавить для ', 'Add for ') + names[i]}
            icon={Plus}
            onClick={() => add({ items: [x] })}
          />
        </div>
      ))}
    </details>
  )
}
export function Coach() {
  const app = useApp(),
    {
      t,
      en,
      all,
      n,
      day,
      goals,
      profile,
      water,
      waterGoal,
      names,
      units,
      kcal,
      g,
      add,
    } = app
  const plan = all.find((f) => f.id === 'plan:' + day) || {}
  const [pantry, set] = useState(plan.pantry || ''),
    [q, ask] = useState(''),
    [answer, respond] = useState(''),
    [busy, wait] = useState(false)
  const [windowDays, period] = useState(7),
    [showMeals, reveal] = useState(false)
  const habits = habitSummary(all, day, windowDays)
  const options = recommendations({ ...app, windowDays }, pantry),
    remaining = goals[0] - n[0]
  const fits = options.filter((r) => r.values[0] <= remaining)
  const days = daysFor(day, windowDays, all),
    logged = days.filter((d) => d.slots),
    finished = daysFor(
      day >= app.now ? shift(app.now, -1) : day,
      windowDays,
      all,
    ),
    weekly = finished
      .slice(-7)
      .map((d) => d.weight)
      .filter(Number.isFinite),
    previousWeek = finished
      .slice(-14, -7)
      .map((d) => d.weight)
      .filter(Number.isFinite)
  const steps = avg(
    all
      .filter(
        (x) =>
          x.kind === 'measure' &&
          x.day <= day &&
          x.day >= shift(day, 1 - windowDays) &&
          x.steps != null,
      )
      .map((x) => x.steps),
  )
  const observations = [
    t(
      `За последние ${windowDays} дней заполнено ${logged.length} дн.`,
      `You logged ${logged.length} of the last ${windowDays} days.`,
    ),
    logged.length > 0 &&
      t('В среднем за день ', 'Daily average of ') +
        fmt(avg(logged.map((d) => d.n[0]))) +
        ' ' +
        kcal +
        '.',
    weekly.length >= 4 &&
      t(
        'Средний вес за последние 7 завершённых дней ',
        'Mean weight over the last 7 completed days ',
      ) +
        fmt(avg(weekly), 2) +
        t(' кг.', ' kg.'),
    finished.length >= 14 &&
      previousWeek.length >= 4 &&
      weekly.length >= 4 &&
      t('Разница двух недельных средних ', 'Change between weekly means ') +
        fmt(avg(weekly) - avg(previousWeek), 2) +
        t(' кг.', ' kg.'),
    steps != null &&
      t('В среднем шагов в день ', 'Average daily steps ') + fmt(steps) + '.',
  ]
  const progress =
    observations.filter(Boolean).join(' ') +
    ' ' +
    (steps > 10000 || profile.activity >= 1.6
      ? t(
          'Сверьте вес и активность в профиле. Дневная цель не меняется автоматически.',
          'Review weight and activity in your profile. Targets do not change automatically.',
        )
      : logged.length < 7
        ? t(
            'Для оценки привычек попробуйте вести дневник регулярнее.',
            'Log more days to see patterns.',
          )
        : '')
  function reply(topic) {
    reveal(topic === 'meal')
    if (app.trackingOnly && topic !== 'progress') return tip(app)
    const i = ['energy', 'protein', 'fat', 'carbs', 'fiber'].indexOf(topic)
    if (i >= 0) {
      const target = i === 4 ? app.fiber : goals[i]
      return n[i] == null
        ? t('Неполные данные продуктов.', 'Food data is incomplete.')
        : names[i] +
            ' · ' +
            fmt(n[i], 1) +
            ' / ' +
            target +
            ' ' +
            units[i] +
            '. ' +
            (n[i] >= target
              ? t('Ориентир достигнут.', 'Target reached.')
              : t('До ориентира ', 'Remaining ') +
                fmt(target - n[i], 1) +
                ' ' +
                units[i] +
                '.') +
            (i === 4 && profile.calculation
              ? ' DRI · 14 ' + g + ' / 1 000 ' + kcal
              : '')
    }
    if (topic === 'water')
      return fmt(water) + ' / ' + fmt(waterGoal) + ' ' + app.ml
    if (topic === 'progress') return progress
    if (topic === 'meal' && fits.length)
      return (
        fits[0].name +
        ' · ' +
        fmt(fits[0].values[0]) +
        ' ' +
        kcal +
        '. ' +
        fits[0].method
      )
    if (topic === 'meal')
      return t(
        'Подходящего блюда в пределах остатка и ограничений нет. Проверьте порции и ориентируйтесь на голод.',
        'No meal matches the remaining budget and restrictions. Check portions and consider your hunger.',
      )
    return t(
      'Я могу разобрать КБЖУ, воду, клетчатку, прогресс и следующий приём пищи. Медицинские вопросы обсудите с врачом.',
      'I can cover macros, energy, fiber, hydration, progress and meal ideas. Ask a clinician about medical issues.',
    )
  }
  const send = async () => {
    wait(true)
    try {
      const topic =
        directTopic(q) ||
        (await api('ai', { mode: 'question', question: q })).topic
      respond(reply(topic))
    } catch {
      respond(
        t(
          'ИИ недоступен. Выберите тему ниже для расчёта по дневнику.',
          'AI unavailable. Choose a topic for an offline summary.',
        ),
      )
    }
    wait(false)
  }
  const planned = resolveMenu(plan, options, goals, n)
  const review = async () => {
    wait(true)
    const week = logged
    reveal(false)
    const round = (v) => (v == null ? null : Math.round(v * 10) / 10)
    try {
      const summary = {
        windowDays,
        training: !!profile.calculation?.training.days.includes(weekday(day)),
        lastMealTime: habits.last?.time.slice(0, 5),
        today: n.slice(0, 5).map(round),
        targets: goals,
        daysLogged: week.length,
        meanSteps: steps,
        lastWeek: Array.from({ length: 5 }, (_, i) =>
          round(avg(week.map((d) => d.n[i]).filter((v) => v != null))),
        ),
        knownDays: Array.from(
          { length: 5 },
          (_, i) => week.filter((d) => Number.isFinite(d.n[i])).length,
        ),
        options: fits
          .slice(0, 12)
          .map((r) => [r.idx, ...r.values.slice(0, 5).map(round)]),
      }
      const result = await api('ai', { mode: 'review', summary })
      const focus = {
        protein: reply('protein'),
        fiber: reply('fiber'),
        energy: reply('energy'),
        balance: tip(app),
        activity: progress,
        consistency:
          t('Дней с записями · ', 'Logged days · ') +
          week.length +
          ' / ' +
          windowDays +
          '. ' +
          progress,
      }[result.focus]
      const meal = fits.slice(0, 12).find((r) => r.idx === result.recipe)
      respond(
        [
          focus,
          meal &&
            meal.name +
              ' · ' +
              fmt(meal.values[0]) +
              ' ' +
              kcal +
              '. ' +
              meal.method,
        ]
          .filter(Boolean)
          .join(' '),
      )
    } catch {
      respond(t('ИИ недоступен. ', 'AI unavailable. ') + tip(app))
    } finally {
      wait(false)
    }
  }
  if (app.trackingOnly)
    return (
      <div className="card panel stack">
        <h2>{t('Анализ дневника', 'Diary insights')}</h2>
        <p>{tip(app)}</p>
        <p>{observations.filter(Boolean).join(' ')}</p>
        <Summary n={n} />
      </div>
    )
  return (
    <div className="coachgrid">
      <div className="card panel stack review">
        <h2>
          <Sparkles />
          {t('Анализ дневника', 'Diary insights')}
        </h2>
        <p>{tip(app)}</p>
        <FoodIdeas app={app} options={options} />
        <div className="row topics">
          {[7, 14, 30].map((k) => (
            <Button
              key={k}
              aria-pressed={windowDays === k}
              onClick={() => {
                period(k)
                respond('')
                reveal(false)
              }}
            >
              {k} {t('дн.', 'days')}
            </Button>
          ))}
        </div>
        <p>{progress}</p>
        <Pattern days={days} fits={fits} />
        <Coverage days={days} compact />
        {!!logged.length && (
          <>
            <Summary n={goals.map((_, i) => avg(logged.map((d) => d.n[i])))} />
            <small>
              {t('Часто в дневнике', 'Frequently logged')} ·{' '}
              {habits.favorites.map((x) => title(x, en)).join(', ')}
              <br />
              {t('Последний приём', 'Last meal')} · {habits.last.day} ·{' '}
              {habits.last.time.slice(0, 5)}
            </small>
          </>
        )}
        <Button
          icon={Sparkles}
          disabled={
            busy ||
            !logged.length ||
            app.trackingOnly ||
            profile.special ||
            (!!profile.age && profile.age < 19)
          }
          onClick={review}
        >
          {windowDays === 7
            ? t('Разобрать неделю с ИИ', 'Review week with AI')
            : t('Разобрать с ИИ', 'Review with AI') + ' · ' + windowDays}
        </Button>
        <small>
          {t(
            'Для разбора модель на сервере приложения получит сводку КБЖУ, клетчатки, целей, шагов, тренировки и время последнего приёма.',
            'The model on the app server receives summarized macros, fiber, targets steps, training day and last meal time.',
          )}
        </small>
        <div className="row">
          <input
            placeholder={t(
              'Сколько белка осталось?',
              'How much protein is left?',
            )}
            value={q}
            maxLength={500}
            onKeyDown={(e) => e.key === 'Enter' && q.trim() && !busy && send()}
            onChange={(e) => ask(e.target.value)}
          />
          <Button
            className="primary"
            icon={Send}
            title={t('Спросить', 'Ask')}
            disabled={busy || !q.trim()}
            onClick={send}
          />
        </div>
        <div className="row wraprow topics">
          {[
            'energy',
            'protein',
            'fat',
            'carbs',
            'fiber',
            'water',
            'progress',
            'meal',
          ].map((topic, i) => (
            <Button key={topic} onClick={() => respond(reply(topic))}>
              {
                [
                  ...names.slice(0, 5),
                  t('Вода', 'Water'),
                  t('Прогресс', 'Progress'),
                  t('Что съесть?', 'Next meal?'),
                ][i]
              }
            </Button>
          ))}
        </div>
        {busy && <small>{t('Анализирую…', 'Analyzing…')}</small>}
        {answer && <p className="details">{answer}</p>}
        {answer &&
          showMeals &&
          fits.slice(0, 3).map((r) => (
            <details key={r.idx} className="workout">
              <summary>
                {r.name} · {fmt(r.values[0])} {kcal}
              </summary>
              <small>
                {r.items.map((x) => title(x, en) + ' ' + x.g + g).join(', ')}
              </small>
              <p>{r.method}</p>
              <Summary n={r.values} />
              <Button
                icon={Plus}
                onClick={() => add({ name: r.name, items: r.items })}
              >
                {t('Добавить блюдо', 'Log this dish')}
              </Button>
            </details>
          ))}
        <small>
          {t(
            'Сначала ищем ключевые слова, затем уточняем тему через ИИ. Выводы и числа рассчитываются по дневнику. Это не медицинская консультация.',
            'Keywords or AI identify the topic. Insights and numbers come from your diary. No medical advice.',
          )}
        </small>
      </div>
      <Menu {...{ options, pantry, set, recommendations }} />
      <h2>{t('Рецепты', 'Recipes')}</h2>
      {!fits.length && (
        <p>
          {t(
            'Нет вариантов в пределах ориентира с текущими ограничениями. Это не повод пропускать еду.',
            'No matches for remaining energy and restrictions. This is not a reason to skip a meal.',
          )}
        </p>
      )}
      {fits.map((r) => (
        <div className="card panel stack recipe" key={r.idx}>
          <h3>
            {r.name} · {fmt(r.values[0])} {kcal}
          </h3>
          <MatchInfo row={r} />
          <Summary n={r.values} />
          <small>
            {r.items.map((x) => title(x, en) + ' ' + x.g + g).join(', ')}
          </small>
          <p>{r.method}</p>
          <div className="row">
            <Button
              icon={Plus}
              onClick={() => add({ items: r.items, name: r.name })}
            >
              {t('В дневник', 'Log meal')}
            </Button>
            <Button
              disabled={
                planned.length >= 6 || planned.some((x) => x.idx === r.idx)
              }
              onClick={() =>
                save([
                  'plan:' + day,
                  pack(day, [...planned, { ...r, pin: true }], pantry, true),
                ])
              }
            >
              {t('В план', 'Plan')}
            </Button>
          </div>
        </div>
      ))}
    </div>
  )
}
