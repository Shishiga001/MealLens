import { test, expect } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { dateKey, shift } from '../src/nutrition.js'
import { calculatePlan } from '../src/planner.js'
const click = (p, name) =>
  p.getByRole('button', { name, exact: true }).click({ timeout: 5000 })
const next = (p) => click(p, 'Далее')
const enter = async (p, age = 30, health = 'none') => {
  await p.goto('/', { waitUntil: 'domcontentloaded' })
  await expect(p.getByText('Знакомство с MealLens')).toBeVisible()
  await p.getByLabel('Пол для расчёта').selectOption('m')
  await p.getByLabel('Возраст').fill(String(age))
  await p.getByLabel('Рост, см').fill('180')
  await p.getByLabel('Текущий вес, кг').fill('80')
  await p.getByLabel('Жир, %').fill('20')
  await p.getByLabel('Ограничения для расчёта').selectOption(health)
  await next(p)
}
const fits = async (p) =>
  expect(
    await p.locator('dialog').evaluate((n) => n.scrollWidth - n.clientWidth),
  ).toBe(0)
const auth = async (p, user, register) => {
  if (register) {
    await p.locator('.account').click()
    await click(p, 'Регистрация')
  } else await click(p, 'Уже есть аккаунт')
  await p.locator('dialog input').first().fill(user)
  await p.locator('dialog input').last().fill('nutriq_test_xyz')
  await click(p, register ? 'Создать аккаунт' : 'Войти')
  await expect(p.locator('.account')).toContainText(user)
  await expect(p.locator('.sync')).toHaveText('Синхронизировано', {
    timeout: 10000,
  })
}
test('first-run wizard, split weekdays, measurements, profile revisions and real account sync', async ({
  page: p,
  browser,
  baseURL,
}) => {
  await enter(p)
  await expect(p.locator('.goals-grid button')).toHaveCount(8)
  await click(p, 'Снижение жировой массы')
  await p.getByLabel('Желаемый вес').fill('72')
  await p.getByLabel('Темп, кг').fill('2')
  await expect(p.getByRole('button', { name: 'Далее' })).toBeDisabled()
  await p.getByLabel('Темп, кг').fill('0.2')
  await next(p)
  await click(p, 'Добавить тренировку')
  await p.getByLabel('Минут за занятие').fill('60')
  for (const d of ['Пн', 'Ср', 'Пт']) await click(p, d)
  await p.getByText(/Перенести часть/).click()
  await next(p)
  await p
    .getByRole('combobox', { name: 'Питание', exact: true })
    .selectOption('vegan')
  await p.getByLabel('Исключить продукты').fill('орехи')
  await next(p)
  await expect(p.locator('.plan-hero')).toContainText('2 431')
  await expect(p.locator('.plan-hero')).toContainText('2 578')
  await expect(p.locator('.plan-hero')).toContainText('144')
  await click(p, 'Применить план')
  await expect(p.locator('.plan-card')).toContainText('72 кг')
  await p.locator('.calendar-plan summary').click()
  await expect(p.locator('.schedule-row')).toHaveCount(7)
  await expect(p.locator('.schedule-row svg')).toHaveCount(3)
  const day1 = await p.locator('.day-budget b').innerText()
  await click(p, 'Следующий день')
  if ((await p.locator('.day-budget b').innerText()) === day1)
    await click(p, 'Следующий день')
  await expect(p.locator('.day-budget b')).not.toHaveText(day1)
  await p.reload({ waitUntil: 'domcontentloaded' })
  await click(p, 'Записать вес')
  await p.getByLabel('Вес, кг').fill('79.7')
  await click(p, 'Сохранить')
  await expect(p.locator('.weight-head')).toContainText('79,7')
  const user = 'plan' + randomUUID().slice(0, 7)
  await auth(p, user, true)
  const b = await browser.newPage({ baseURL })
  try {
    await b.goto('/', { waitUntil: 'domcontentloaded' })
    await auth(b, user, false)
    await expect(b.locator('.plan-card')).toContainText('79,7')
    await click(b, 'Изменить план')
    await expect(b.getByLabel('Текущий вес, кг')).toHaveValue('79.7')
    await next(b)
    await click(b, 'Рекомпозиция тела')
    await next(b)
    await next(b)
    await expect(b.getByLabel('Исключить продукты')).toHaveValue('орехи')
    await next(b)
    await b.context().setOffline(true)
    await click(b, 'Применить план')
    await expect(b.locator('.plan-card')).toContainText('Рекомпозиция')
    await b.context().setOffline(false)
    await expect(b.locator('.sync')).toHaveText('Синхронизировано')
    await p.reload({ waitUntil: 'domcontentloaded' })
    await expect(p.locator('.plan-card')).toContainText('Рекомпозиция')
    await click(p, 'Динамика')
    await expect(p.locator('dialog details.workout')).toHaveCount(2)
  } finally {
    await b.close()
  }
})
test('protected profile keeps a diary without caloric targets or weight advice', async ({
  page: p,
}) => {
  await p.setViewportSize({ width: 320, height: 710 })
  await enter(p, 17)
  await fits(p)
  await next(p)
  await expect(p.locator('.plan-hero')).toHaveCount(0)
  await click(p, 'Вести дневник')
  await expect(p.locator('.balance')).not.toContainText('осталось')
  await expect(p.locator('.day-budget')).toHaveCount(0)
  await click(p, 'ИИ-помощник')
  await expect(p.getByText('Подобрать меню')).toHaveCount(0)
  await expect(p.getByText(/Используйте дневник/)).toBeVisible()
})
test('mobile manual goal rejects imbalanced energy and persists on reload', async ({
  page: p,
}) => {
  await p.setViewportSize({ width: 360, height: 800 })
  await enter(p)
  await fits(p)
  await click(p, 'Своя цель')
  await p.getByLabel('Калории, ккал').fill('2410')
  await expect(p.getByRole('button', { name: 'Далее' })).toBeDisabled()
  await p.getByLabel('Белки, г').fill('120')
  await p.getByLabel('Жиры, г').fill('80')
  await p.getByLabel('Углеводы, г').fill('300')
  await p.getByRole('button', { name: /Калории по БЖУ/ }).click()
  await next(p)
  await next(p)
  await next(p)
  await fits(p)
  await click(p, 'Применить план')
  await expect(p.locator('.day-budget')).toContainText('2 400')
  await p.reload({ waitUntil: 'domcontentloaded' })
  await expect(p.locator('.day-budget')).toContainText('2 400')
})
test('reviewing and rejecting a mature trend keeps every target, acceptance starts a new period', async ({
  page: p,
}) => {
  await p.goto('/', { waitUntil: 'domcontentloaded' })
  await click(p, 'Позже')
  const now = dateKey()
  const old = {
    kind: 'profile',
    sex: 'm',
    age: 30,
    weight: 80,
    initialWeight: 80,
    height: 180,
    activity: 1.4,
    goal: 'lose',
    rate: 0.25,
    target: 72,
    started: shift(now, -21),
    special: false,
  }
  const calculation = calculatePlan(old)
  const profile = {
    ...old,
    calculation,
    goals: calculation.goals,
    water: calculation.water,
  }
  const records = { profile: { data: profile } }
  for (let i = 1; i <= 21; i++) {
    const day = shift(now, -i)
    records['m' + i] = {
      data: { day, kind: 'measure', weight: 80, steps: 6000 },
    }
    records['food' + i] = {
      data: {
        day,
        kind: 'entry',
        slot: 0,
        time: '11:00',
        items: [
          {
            id: 'test-ration',
            name: 'fixture',
            g: 100,
            n: [...profile.goals, 9],
          },
        ],
      },
    }
  }
  await p.evaluate(async (records) => {
    const db = await new Promise((resolve) => {
      const r = indexedDB.open('nutriq')
      r.onsuccess = () => resolve(r.result)
    })
    const tx = db.transaction('accounts', 'readwrite')
    tx.objectStore('accounts').put({ cursor: 0, records }, 'guest')
    await new Promise((resolve) => (tx.oncomplete = resolve))
    db.close()
  }, records)
  await p.reload({ waitUntil: 'domcontentloaded' })
  const before = await p.locator('.day-budget b').innerText()
  await p.locator('.proposal').click()
  await expect(p.locator('dialog .evidence-table')).toContainText('21/21')
  await expect(p.locator('dialog .plan-delta')).toContainText('-80')
  await expect(p.locator('dialog .week-shifts')).toContainText('-0,25')
  await click(p, 'Оставить как есть')
  await expect(p.locator('.day-budget b')).toHaveText(before)
  await click(p, 'ИИ-помощник')
  await expect(p.locator('.pattern-card')).toContainText('Клетчатка')
  await expect(p.locator('.pattern-card')).toContainText('6/6')
  await click(p, 'Проверить порцию')
  await expect(p.locator('dialog .ingredient').first()).toBeVisible()
  await p.keyboard.press('Escape')
  await click(p, 'Дневник')
  await p.locator('.proposal').click()
  await click(p, 'Подтвердить изменение')
  await expect(p.locator('.day-budget b')).not.toHaveText(before)
  await expect(p.locator('.proposal')).toHaveCount(0)
})
test('diary-driven suggestions respect the nutrition plan, diet and exclusions', async ({
  page: p,
}) => {
  await enter(p)
  await next(p)
  await next(p)
  await p
    .getByRole('combobox', { name: 'Питание', exact: true })
    .selectOption('vegan')
  await p.getByLabel('Исключить продукты').fill('орехи, тофу')
  await next(p)
  await click(p, 'Применить план')
  await click(p, 'Добавить еду')
  await click(p, 'Текст')
  await p.locator('dialog input[placeholder*="150"]').fill('Рис 200 г')
  await click(p, 'Разобрать по справочнику')
  await click(p, 'Сохранить в дневник')
  await expect(p.locator('.advice')).toContainText('осталось')
  await click(p, 'ИИ-помощник')
  await p.locator('.food-ideas summary').click()
  await expect(p.locator('.food-ideas')).toContainText('Белки')
  await expect(p.locator('.food-ideas')).not.toContainText(
    /куриц|орех|тофу|яйцо|миндал/i,
  )
  await click(p, 'Добавить для Белки')
  await expect(p.locator('dialog .ingredient')).toHaveCount(1)
})
