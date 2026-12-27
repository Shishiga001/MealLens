import { test, expect } from '@playwright/test'
import { skipIntro } from './skip-intro.js'
test.beforeEach(async ({ page }) => skipIntro(page))
import { randomUUID } from 'node:crypto'
const shot = 'tests/lunch.webp'
test('real local model accepts two frames of one plate at known diameter', async ({
  page,
}) => {
  test.skip(!process.env.LIVE_AI)
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await click(page, 'Добавить еду')
  await click(page, 'Фото')
  for (let i = 0; i < 2; i++) {
    await page.locator('dialog input[type=file]').last().setInputFiles(shot)
    await expect(page.locator('.preview img')).toHaveCount(i + 1)
  }
  await page.getByLabel(/Диаметр тарелки/).fill('24')
  const response = page.waitForResponse((r) => r.url().endsWith('/api/ai'), {
    timeout: 45000,
  })
  await click(page, 'Быстрый анализ')
  const r = await response
  expect(r.request().postDataJSON().images).toHaveLength(2)
  expect(r.ok()).toBe(true)
  const { items } = await r.json()
  expect(items.length).toBeGreaterThan(0)
  const ids = items.map((x) => x.id).filter(Boolean)
  expect(new Set(ids).size).toBe(ids.length)
  await expect(page.locator('.scan-photo img')).toHaveCount(2)
  await expect(page.locator('.ingredient')).toHaveCount(items.length)
})
const click = (p, name) =>
  p.getByRole('button', { name, exact: true }).click({ timeout: 5000 })
const result = [
  {
    description: 'roast chicken breast',
    id: '171477',
    grams: 130,
    clarity: 'high',
  },
  {
    description: 'white rice',
    id: '169757',
    grams: 100,
    clarity: 'low',
    geometry: { diameter: 24, area: 25, height: 2, side: false },
  },
]
test.describe('repeatable editor inputs', () => {
  test.use({ serviceWorkers: 'block' })
  test('review controls with fixture data, two views, weights, memory and sync', async ({
    page: p,
    browser,
    baseURL,
  }) => {
    let calls = 0
    const account = 'scan' + randomUUID().slice(0, 8)
    const visit = async (page, register) => {
      await page.route('**/api/ai', async (route) => {
        const body = route.request().postDataJSON()
        calls++
        expect(body.mode).toBe('meal')
        if (calls === 2) expect(body.images.length).toBe(2)
        return route.fulfill({ json: { items: result } })
      })
      await page.goto('/', { waitUntil: 'domcontentloaded' })
      await page.locator('.account').click()
      if (register) await click(page, 'Регистрация')
      await page.locator('dialog input').first().fill(account)
      await page.locator('dialog input').last().fill('nutriq_test_xyz')
      await click(page, register ? 'Создать аккаунт' : 'Войти')
      await expect(page.locator('.sync')).toHaveText('Синхронизировано')
    }
    const scan = async (page) => {
      await click(page, 'Добавить еду')
      await click(page, 'Фото')
      await page.locator('dialog input[type=file]').last().setInputFiles(shot)
      await page.getByLabel(/Диаметр тарелки/).fill('24')
      await click(page, 'Распознать блюдо')
      await expect(page.locator('.scan-result')).toBeVisible()
    }
    await visit(p, true)
    await p.setViewportSize({ width: 320, height: 780 })
    await scan(p)
    await expect(p.locator('.certainty.low')).toHaveCount(1)
    await click(p, 'Снимок блюда')
    await expect(p.locator('.full-dish')).toBeVisible()
    await click(p, 'Свернуть снимок')
    const rows = p.locator('.ingredient')
    const grams = p.getByLabel('Масса', { exact: true })
    const chicken = rows
      .filter({ hasText: 'Куриная грудка' })
      .getByLabel('Масса', { exact: true })
    const rice = rows.filter({ hasText: 'Рис белый' })
    await expect(rows.first()).toContainText('Рис белый')
    await chicken.fill('120')
    await click(p, 'Добавить ракурс или уточнение')
    await p.locator('dialog input[type=file]').last().setInputFiles(shot)
    await click(p, 'Распознать блюдо')
    await expect(p.locator('.scan-photo img')).toHaveCount(2)
    await expect(rows).toHaveCount(2)
    await expect(chicken).toHaveValue('120')
    await rice.locator('.portion-options > summary').click()
    await rice.locator('.plate-control > summary').click()
    await click(p, 'Применить ≈ 151 г')
    await expect(rice.getByLabel('Масса', { exact: true })).toHaveValue('151')
    await p.getByRole('button', { name: /1 ч. л./ }).click()
    await expect(rows).toHaveCount(3)
    await p.getByRole('button', { name: /1 ст. л./ }).click()
    await expect(rows).toHaveCount(3)
    await expect(grams.nth(2)).toHaveValue('13.5')
    await grams.nth(2).fill('10')
    await p.getByPlaceholder('Общая масса, г').fill('280')
    await click(p, 'Пересчитать')
    await expect(rice.getByLabel('Масса', { exact: true })).toHaveValue('150')
    await expect(p.locator('.scan-totals')).toContainText('481')
    await expect(p.locator('.scenario')).toHaveCount(0)
    expect(
      await p.locator('dialog').evaluate((n) => n.scrollWidth - n.clientWidth),
    ).toBe(0)
    await click(p, 'Сохранить в дневник')
    await expect(p.locator('.entry')).toHaveCount(1)
    await expect(p.locator('.sync')).toHaveText('Синхронизировано')
    const second = await browser.newPage({
      baseURL,
      serviceWorkers: 'block',
    })
    try {
      await skipIntro(second)
      await visit(second, false)
      await expect(second.locator('.entry')).toHaveCount(1)
      await scan(second)
      const memory = second
        .locator('.previous-match')
        .filter({ hasText: 'Куриная грудка' })
      await expect(memory).toContainText('120')
      await expect(
        second
          .locator('.ingredient')
          .filter({ hasText: 'Куриная грудка' })
          .getByLabel('Масса', { exact: true }),
      ).toHaveValue('130')
      await memory.click()
      await expect(
        second
          .locator('.ingredient')
          .filter({ hasText: 'Куриная грудка' })
          .getByLabel('Масса', { exact: true }),
      ).toHaveValue('120')
    } finally {
      await second.close()
    }
  })
  test('unmatched food blocks totals and saving until user resolves it', async ({
    page: p,
  }) => {
    await p.route('**/api/ai', (route) =>
      route.fulfill({
        json: {
          items: [
            ...result,
            { description: 'mystery', grams: 45, clarity: 'low' },
          ],
        },
      }),
    )
    await p.goto('/', { waitUntil: 'domcontentloaded' })
    await click(p, 'Добавить еду')
    await click(p, 'Фото')
    await p.locator('dialog input[type=file]').last().setInputFiles(shot)
    await click(p, 'Распознать блюдо')
    await expect(p.getByText('Сохранить в дневник')).toBeDisabled()
    await expect(p.locator('.scan-totals')).not.toContainText('ккал')
    await p.getByText('mystery', { exact: false }).first().click()
    const row = p.locator('.ingredient').first()
    await expect(row).toContainText('mystery')
    await row.locator('.search input').fill('банан')
    await click(row, 'Добавить Банан')
    await expect(p.getByText('Сохранить в дневник')).toBeEnabled()
    await expect(p.locator('.scan-totals')).toContainText('ккал')
  })
})
