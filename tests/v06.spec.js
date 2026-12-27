import { test, expect } from '@playwright/test'
import { skipIntro } from './skip-intro.js'
const click = (p, name) =>
  p.getByRole('button', { name, exact: true }).click({ timeout: 6000 })
test.use({ serviceWorkers: 'block' })
test('inline fixes, exclusion, preview cancellation and confirmation survive rescans', async ({
  page: p,
}) => {
  await skipIntro(p)
  await p.setViewportSize({ width: 320, height: 780 })
  const sausage = { description: 'sliced sausage', grams: 48, clarity: 'low' }
  const apple = {
    id: '171688',
    description: 'apple',
    grams: 100,
    clarity: 'high',
  }
  const rice = {
    id: '169757',
    description: 'white rice',
    grams: 70,
    clarity: 'low',
  }
  await p.route('**/api/ai', (r) =>
    r.fulfill({
      json: {
        items:
          r.request().postDataJSON().stage === 'components'
            ? [apple, sausage, rice]
            : [apple, sausage],
      },
    }),
  )
  await p.goto('/')
  await click(p, 'Добавить еду')
  await click(p, 'Фото')
  await p.locator('input[multiple]').setInputFiles('tests/lunch.webp')
  await click(p, 'Быстрый анализ')
  const rows = p.locator('.ingredient')
  await expect(rows.first()).toContainText('sliced sausage')
  await click(p, 'Проверить состав · 1')
  await rows
    .first()
    .getByRole('button', { name: /Колбаса из свинины/ })
    .click()
  await rows.first().getByLabel('Масса', { exact: true }).fill('52')
  await click(rows.last(), 'Удалить')
  await click(p, 'Разобрать по ингредиентам')
  await expect(p.locator('dialog')).toContainText('Рис белый')
  await click(p, 'Оставить прежний состав')
  await expect(rows).toHaveCount(1)
  await click(p, 'Разобрать по ингредиентам')
  await click(p, 'Применить состав')
  await expect(rows).toHaveCount(2)
  await expect(rows.last().getByLabel('Масса', { exact: true })).toHaveValue(
    '52',
  )
  await expect(rows.first()).toContainText('Рис белый')
  await click(rows.first(), 'Всё верно')
  await expect(p.locator('.check-jump')).toHaveCount(0)
  expect(
    await p.locator('dialog').evaluate((n) => n.scrollWidth - n.clientWidth),
  ).toBe(0)
  await click(p, 'Сохранить в дневник')
  await expect(p.locator('.entry')).toContainText('122 г')
})
test('explicit net weight from note applies even with unknown food and survives matching', async ({
  page: p,
}) => {
  await skipIntro(p)
  await p.route('**/api/ai', (r) =>
    r.fulfill({
      json: { items: [{ description: 'orange segment', grams: 100 }] },
    }),
  )
  await p.goto('/')
  await click(p, 'Добавить еду')
  await click(p, 'Фото')
  await p.locator('input[multiple]').setInputFiles('tests/lunch.webp')
  await p.getByLabel('Уточнения', { exact: true }).fill('общий вес 46,5 г')
  await click(p, 'Быстрый анализ')
  await expect(p.getByLabel('Масса', { exact: true })).toHaveValue('46.5')
  await p
    .locator('.match-choices')
    .getByRole('button', { name: /Апельсин/ })
    .first()
    .click()
  await expect(p.locator('.scan-totals')).toContainText('46,5')
  await click(p, 'Сохранить в дневник')
  await expect(p.locator('.entry')).toHaveCount(1)
})
test('live repeat analysis uses local model, review then keep prior serving', async ({
  page: p,
}) => {
  test.skip(!process.env.LIVE_AI)
  test.setTimeout(155000)
  await skipIntro(p)
  await p.goto('/')
  await click(p, 'Добавить еду')
  await click(p, 'Фото')
  await p.locator('input[multiple]').setInputFiles('tests/lunch.webp')
  await click(p, 'Быстрый анализ')
  await expect(p.locator('.scan-result')).toBeVisible({ timeout: 60000 })
  const before = await p.locator('.ingredient .foodinfo b').allTextContents()
  const response = p.waitForResponse((r) => r.url().endsWith('/api/ai'), {
    timeout: 80000,
  })
  await click(p, 'Разобрать по ингредиентам')
  const result = await response
  expect(result.ok()).toBe(true)
  expect(result.request().postDataJSON().stage).toBe('components')
  expect((await result.json()).items.length).toBeGreaterThan(0)
  await click(p, 'Оставить прежний состав')
  await expect(p.locator('.ingredient .foodinfo b')).toHaveText(before)
})
