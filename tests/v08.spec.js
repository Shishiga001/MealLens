import { test, expect } from '@playwright/test'
import { skipIntro } from './skip-intro.js'
const click = (p, name) =>
  p.getByRole('button', { name, exact: true }).click({ timeout: 5000 })
test.beforeEach(async ({ page: p }) => {
  await skipIntro(p)
  await p.setViewportSize({ width: 360, height: 800 })
  await p.goto('/', { waitUntil: 'domcontentloaded' })
})
const fits = async (p) =>
  expect(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  ).toBe(true)
test('pantry, swap preview, changes to shopping list, reload and offline pin protection', async ({
  page: p,
}) => {
  await click(p, 'ИИ-помощник')
  await p
    .locator('.menu')
    .getByLabel(/Что есть дома/)
    .fill('рис, огурец, авокадо')
  await click(p, 'Подобрать меню')
  const rows = p.locator('.meal-choice')
  await expect(rows).toHaveCount(3)
  await rows
    .first()
    .getByTitle(/^Закрепить/)
    .click()
  await expect(rows.first().getByTitle(/^Открепить/)).toBeVisible()
  const pin = await rows.first().locator('summary').innerText()
  const shopping = p.locator('.basket')
  const hide = shopping.getByLabel('Скрыть то, что есть дома')
  await expect(hide).toBeVisible()
  const ingredients = shopping.locator('.check')
  const count = await ingredients.count()
  await hide.check()
  expect(await ingredients.count()).toBeLessThan(count)
  await hide.uncheck()
  const basket = await shopping.innerText()
  const before = await p.locator('.after-menu').innerText()
  await rows
    .nth(1)
    .getByTitle(/^Варианты для/)
    .click()
  const opts = p.locator('.swap-option')
  await expect(opts).toHaveCount(4)
  await fits(p)
  const name = await opts.last().locator('> b').innerText()
  const macros = await opts.last().locator('.swap-macros b').allTextContents()
  await opts.last().getByRole('button').click()
  const choice = rows.nth(1)
  await expect(choice.locator('summary')).toHaveText(name)
  await expect(rows.first().locator('summary')).toHaveText(pin)
  await expect(shopping).not.toHaveText(basket)
  await expect(p.locator('.after-menu')).not.toHaveText(before)
  await choice.locator('summary').click()
  expect(
    (await choice.locator('details .summary b').allTextContents()).slice(1),
  ).toEqual(macros)
  await p.evaluate(() => navigator.serviceWorker.ready.then(() => true))
  await p.context().setOffline(true)
  await p.reload({ waitUntil: 'domcontentloaded' })
  await click(p, 'ИИ-помощник')
  await expect(rows.first().locator('summary')).toHaveText(pin)
  await expect(choice.locator('summary')).toHaveText(name)
  await expect(rows.first().getByTitle(/^Варианты для/)).toHaveCount(0)
  await fits(p)
})
test('coverage for all 15 nutrients counts missing values separately and exports blank CSV fields', async ({
  page: p,
}) => {
  await click(p, 'Добавить · Приём пищи 1')
  await click(p, 'Свой продукт')
  const d = p.locator('dialog')
  await d.getByLabel('Название', { exact: true }).fill('Тестовый продукт')
  const nums = d.locator('.fields input[type=number]')
  for (const [i, v] of [200, 9, 8, 23, 0].entries())
    await nums.nth(i).fill(String(v))
  await click(d, 'Сохранить продукт')
  await click(d, 'Сохранить в дневник')
  await expect(d).toHaveCount(0)
  await click(p, 'Аналитика')
  const c = p.locator('.coverage')
  await c.locator('.coverage-extra summary').click()
  await expect(c.locator('.nutrient-row')).toHaveCount(15)
  await expect(c.locator('[data-nutrient="4"]')).toContainText('0 г')
  await expect(c.locator('[data-nutrient="4"]')).toContainText('1/7')
  await expect(c.locator('[data-nutrient="13"]')).toContainText('0/7')
  await expect(c.locator('[data-nutrient="13"] b')).toHaveText('—')
  await fits(p)
  const file = p.waitForEvent('download')
  await click(p, 'CSV')
  const fs = await import('node:fs/promises')
  const csv = await fs.readFile(await (await file).path(), 'utf8')
  const lines = csv.trim().split(/\r?\n/)
  expect(lines[0]).toContain('vitamin_b12_ug')
  expect(lines.at(-1).split(',').slice(-11)).toEqual([
    '0',
    ...Array(10).fill(''),
  ])
  await click(p, 'ИИ-помощник')
  await p.locator('.compact-coverage>summary').click()
  await expect(p.locator('.compact-coverage .nutrient-row')).toHaveCount(15)
  await expect(p.locator('.pattern-card')).toHaveCount(0)
  await fits(p)
})
