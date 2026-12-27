import { test, expect } from '@playwright/test'
import { skipIntro } from './skip-intro.js'
import { randomUUID } from 'node:crypto'
const click = (p, name) =>
  p.getByRole('button', { name, exact: true }).click({ timeout: 5000 })
const fits = async (p) =>
  expect(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  ).toBe(true)
test.beforeEach(async ({ page }) => {
  await skipIntro(page)
  await page.setViewportSize({ width: 375, height: 812 })
  await page.goto('/', { waitUntil: 'domcontentloaded' })
})
test('weekly menu, pinned replacement, shopping, logging and recalculation', async ({
  page: p,
}) => {
  await click(p, 'ИИ-помощник')
  await click(p, '14 дн.')
  await click(p, '7 дней')
  await p
    .locator('.menu')
    .getByLabel(/Что есть дома/)
    .fill('рис')
  await click(p, 'Подобрать на неделю')
  await expect(p.locator('.week-tiles button')).toHaveCount(7)
  const choices = p.locator('.meal-choice')
  await expect(choices).toHaveCount(3)
  await fits(p)
  const first = await choices.first().locator('summary').innerText()
  await choices
    .first()
    .getByTitle(/^Закрепить/)
    .click()
  await click(p, 'Подобрать на неделю')
  await expect(choices.first().locator('summary')).toHaveText(first)
  const second = await choices.nth(1).locator('summary').innerText()
  await choices
    .nth(1)
    .getByTitle(/^Заменить/)
    .click()
  await expect(choices.nth(1).locator('summary')).not.toHaveText(second)
  await p.locator('.basket input').first().click()
  await expect(p.locator('.basket input').first()).toBeChecked()
  await click(choices.first(), 'В дневник')
  await click(p, 'Сохранить в дневник')
  await expect(choices).toHaveCount(2)
  await click(p, 'Дневник')
  await expect(p.locator('.entry')).toHaveCount(1)
  await click(p, 'Изменить порцию')
  await p.getByLabel('Масса порции, г').fill('240')
  await click(p, 'Применить')
  await expect(p.locator('.entry')).toContainText('240 г')
  await p.locator('.entry').click()
  await click(p, 'Удалить запись')
  await click(p, 'Подтвердить удаление')
  await click(p, 'Отменить')
  await expect(p.locator('.entry')).toHaveCount(1)
  await click(p, 'Аналитика')
  await expect(p.getByText('Итоги недели')).toBeVisible()
  await fits(p)
})
test('restore only missing records, handle duplicate imports and reject malformed files', async ({
  page: p,
}) => {
  await p.locator('.mobileuser').click()
  await p
    .locator('dialog details summary')
    .filter({ hasText: 'Восстановить' })
    .click()
  const records = [
    { id: randomUUID(), day: '2026-01-02', kind: 'water', ml: 250 },
  ]
  const upload = (entries) =>
    p.getByLabel('Файл резервной копии').setInputFiles({
      name: 'food.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify({ version: 1, records: entries })),
    })
  await upload([...records, ...records])
  await expect(p.locator('dialog [role=alert]')).toBeVisible()
  await upload(records)
  await click(p, 'Восстановить записи · 1')
  await expect(p.locator('.toast')).toContainText('Восстановлено · 1')
  await p.locator('.mobileuser').click()
  await p
    .locator('dialog details summary')
    .filter({ hasText: 'Восстановить' })
    .click()
  await upload(records)
  await expect(
    p.getByRole('button', { name: 'Восстановить записи · 0' }),
  ).toBeDisabled()
})
test.describe('isolated vision fixture', () => {
  // Prevent the PWA worker from bypassing the controlled response in WebKit.
  test.use({ serviceWorkers: 'block' })
  test('local draft recovery, crop, scale and preserving other items', async ({
    page: p,
  }) => {
    const results = [
      [
        { description: 'rice', id: '169757', grams: 130 },
        { description: 'banana', id: '173944', grams: 77 },
      ],
      [{ description: 'oats', id: '173905', grams: 30 }],
    ]
    await p.route('**/api/ai', (r) =>
      r.fulfill({ json: { items: results.shift() } }),
    )
    await p.locator('.mobileuser').click()
    await p.getByLabel('Хранить фото на устройстве').click()
    await expect(p.getByLabel('Хранить фото на устройстве')).toBeChecked()
    await p.keyboard.press('Escape')
    await click(p, 'Добавить еду')
    await click(p, 'Фото')
    await p.locator('input[multiple]').setInputFiles('tests/lunch.webp')
    await click(p, 'Быстрый анализ')
    await expect(p.locator('.ingredient')).toHaveCount(2)
    await expect
      .poll(() =>
        p.evaluate(async () => {
          const req = indexedDB.open('nutriq')
          const db = await new Promise(
            (r) => (req.onsuccess = () => r(req.result)),
          )
          const read = db.transaction('photos').objectStore('photos').getAll()
          const rows = await new Promise(
            (r) => (read.onsuccess = () => r(read.result)),
          )
          db.close()
          return rows.some((d) => d.review)
        }),
      )
      .toBe(true)
    await p.reload({ waitUntil: 'domcontentloaded' })

    await click(p, 'Продолжить анализ · 1')
    const row = p.locator('.ingredient').first()
    await click(row, 'По предмету')
    const area = row.locator('.trace-box')
    for (const [x, y] of [
      [10, 10],
      [110, 10],
      [10, 20],
      [110, 20],
      [110, 90],
      [10, 90],
    ])
      await area.click({ position: { x, y } })
    await p.getByLabel('Длина предмета, см').fill('10')
    await p.getByLabel('Средний слой, см').fill('2')
    await row.getByRole('button', { name: /Применить оценку/ }).click()
    await expect(row.getByLabel('Масса', { exact: true })).toHaveValue('93')
    await click(row, 'Проверить фрагмент')
    for (const [x, y] of [
      [20, 20],
      [130, 100],
    ])
      await area.click({ position: { x, y } })
    await click(row, 'Распознать фрагмент')
    await row.getByRole('button', { name: /Овсянка на воде · 93/ }).click()
    await expect(
      p.locator('.ingredient').last().getByLabel('Масса', { exact: true }),
    ).toHaveValue('77')
    await click(p, 'Сохранить в дневник')
    await expect(p.locator('.entry .thumb')).toBeVisible()
    await expect(p.locator('.draft-note')).toHaveCount(0)
  })
})
test('label kJ conversion, serving size, typo lookup and recipe yield', async ({
  page: p,
}) => {
  await click(p, 'Продукты')
  await click(p, 'Свой продукт')
  await p.getByLabel('Название', { exact: true }).fill('Проба')
  const nums = p.locator('dialog .fields input[type=number]')
  for (const [i, v] of [418.4, 5, 4, 11].entries())
    await nums.nth(i).fill(String(v))
  await p.getByText('Пересчитать с упаковки', { exact: true }).click()
  await click(p, 'Энергия из кДж в ккал')
  await p.getByLabel('Вес порции с этикетки, г').fill('50')
  await click(p, 'Из порции на 100 г')
  await expect(nums.first()).toHaveValue('200')
  await expect(nums.nth(1)).toHaveValue('10')
  await p.keyboard.press('Escape')
  await click(p, 'Создать рецепт')
  const dialog = p.locator('dialog')
  await dialog.locator('.search input').fill('банна')
  await click(dialog, 'Добавить Банан')
  await dialog.getByLabel('Название рецепта').fill('Порции банана')
  await dialog.getByLabel('Готовый вес, г').fill('80')
  await dialog.getByLabel('Порций').fill('2')
  await click(dialog, 'Сохранить рецепт')
  await expect(dialog).toHaveCount(0)
  await click(p, 'Мои')
  await p
    .locator('.results .foodinfo')
    .filter({ hasText: 'Порции банана' })
    .click()
  await click(p, 'Изменить рецепт')
  await expect(dialog.getByLabel('Готовый вес, г')).toHaveValue('80')
  await dialog.getByLabel('Порций').fill('4')
  await click(dialog, 'Сохранить рецепт')
  await expect(dialog).toHaveCount(0)
  await expect(p.locator('.results')).toContainText('4 × 20 г')
  await expect(p.locator('.foodinfo')).toHaveCount(1)
})
