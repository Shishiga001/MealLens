import { test, expect } from '@playwright/test'
import { skipIntro } from './skip-intro.js'
test.beforeEach(async ({ page }) => skipIntro(page))
import sharp from 'sharp'
const shot = 'tests/lunch.webp'
const click = (p, name) =>
  p.getByRole('button', { name, exact: true }).click({ timeout: 8000 })
const upload = (p) => p.locator('dialog input[type=file][multiple]')
const initial = [
  {
    description: 'grilled chicken breast',
    id: '171477',
    grams: 120,
    clarity: 'low',
  },
  { description: 'white rice', id: '169757', grams: 150, clarity: 'medium' },
]
const open = async (p) => {
  await p.goto('/', { waitUntil: 'domcontentloaded' })
  await click(p, 'Добавить еду')
  await click(p, 'Фото')
}
test.use({ serviceWorkers: 'block' })
test('one question at a time, multiple views, free response, retry and weighed result on mobile', async ({
  page: p,
}) => {
  const calls = []
  await p.route('**/api/ai', async (route) => {
    const body = route.request().postDataJSON()
    calls.push(body)
    if (calls.length === 1)
      return route.fulfill({
        json: {
          items: initial,
          questions: [
            { kind: 'view', angle: 'side' },
            { kind: 'oil' },
            { kind: 'total' },
          ],
        },
      })
    if (calls.length === 2) return route.fulfill({ status: 503, json: {} })
    return route.fulfill({ json: { items: initial } })
  })
  await p.setViewportSize({ width: 320, height: 740 })
  await open(p)
  await upload(p).setInputFiles([shot, shot])
  await expect(p.locator('.preview')).toHaveCount(2)
  await click(p, 'Удалить фото 2')
  await click(p, 'Распознать блюдо')
  await expect(p.locator('.question-card')).toContainText('сбоку')
  await expect(p.locator('.scan-totals')).toHaveCount(0)
  const buffer = await sharp(shot).resize(215).png().toBuffer()
  await upload(p).setInputFiles({
    buffer,
    name: 'second.png',
    mimeType: 'image/png',
  })
  await click(p, 'Учесть снимки')
  await expect(p.locator('.question-card')).toContainText('масла')
  await p.getByLabel('Свой ответ').fill('Сковорода без масла')
  await click(p, 'Ответить')
  await click(p, 'Диаметр тарелки, см')
  await p.getByLabel('Свой ответ').fill('100')
  await expect(p.getByTitle('Ответить')).toBeDisabled()
  await click(p, 'Вес, г')
  await p.getByLabel('Свой ответ').fill('310,5')
  expect(
    await p.locator('dialog').evaluate((n) => n.scrollWidth - n.clientWidth),
  ).toBe(0)
  await click(p, 'Ответить')
  await expect(p.getByRole('alert')).toBeVisible()
  await click(p, 'Повторить анализ')
  await expect(p.locator('.scan-totals')).toContainText('310,5')
  await expect(p.locator('.scenario')).toBeVisible()
  expect(calls.map((x) => [x.stage, x.images.length])).toEqual([
    ['preview', 1],
    ['refine', 2],
    ['refine', 2],
  ])
  expect(calls[2].answers.map((x) => x.value)).toEqual([
    'additional photo',
    'Сковорода без масла',
    '310.5',
  ])
  expect(calls[2]).toEqual(calls[1])
  await expect(p.locator('.ingredient')).toHaveCount(2)
  await expect(p.getByText('Было масло?')).toHaveCount(0)
  await click(p, 'Сохранить в дневник')
  await expect(p.locator('.entry')).toHaveCount(1)
})
test('limit five photos, choose and revise answers, skip unknowns and use plate scale', async ({
  page: p,
}) => {
  let final
  await p.route('**/api/ai', (route) => {
    const body = route.request().postDataJSON()
    if (body.stage === 'refine') final = body
    return route.fulfill({
      json: {
        items: initial,
        questions: final
          ? []
          : [{ kind: 'poultry' }, { kind: 'sauce' }, { kind: 'total' }],
      },
    })
  })
  await open(p)
  await upload(p).setInputFiles(Array(6).fill(shot))
  await expect(p.getByRole('alert')).toContainText('5 фото')
  await expect(p.locator('.preview')).toHaveCount(5)
  await click(p, 'Распознать блюдо')
  await click(p, 'Индейка')
  await click(p, 'Назад')
  await click(p, 'Куриная грудка')
  await click(p, 'Не знаю')
  await click(p, 'Диаметр тарелки, см')
  await click(p, '24 см')
  await expect(p.locator('.scan-photo img')).toHaveCount(5)
  expect(final.images.length).toBe(5)
  expect(final.plate).toBe(24)
  expect(final.answers.map((a) => a.value)).toEqual(['chicken', '?', '24'])
  await click(p, 'Ракурс 5')
  await expect(p.locator('.full-dish')).toBeVisible()
})
test('numbered groups past four, add to an existing meal, persist and copy as a new group', async ({
  page: p,
}) => {
  await p.goto('/', { waitUntil: 'domcontentloaded' })
  for (const i of [1, 2, 3, 4, 5, 2]) {
    await click(p, 'Добавить · Приём пищи ' + i)
    await click(p, 'Текст')
    await p.locator('dialog input[placeholder*="150"]').fill('Рис 100 г')
    await click(p, 'Разобрать по справочнику')
    await click(p, 'Сохранить в дневник')
  }
  await expect(p.locator('dialog')).toHaveCount(0)
  await p.reload({ waitUntil: 'domcontentloaded' })
  await expect(p.locator('.entry')).toHaveCount(6)
  await expect(p.locator('.meal').nth(1).locator('.entry')).toHaveCount(2)
  await expect(p.locator('.mealname b')).toHaveText(
    Array.from({ length: 6 }, (_, i) => 'Приём пищи ' + (i + 1)),
  )
  const day = await p.locator('input[type=date]').first().inputValue()
  await click(p, 'Копировать')
  await p.locator('dialog input[type=date]').fill(day)
  await p.locator('dialog .check').first().click()
  await click(p, 'Копировать на ' + day)
  await expect(p.locator('.meal').nth(5).locator('.entry')).toHaveCount(1)
})
test('live five different frames from four cameras of one Nutrition5k plate through the dialog', async ({
  page: p,
}) => {
  test.skip(!process.env.LIVE_MULTIVIEW)
  test.setTimeout(210000)
  const { asyncBufferFromFile, parquetReadObjects } = await import('hyparquet')
  const { compressors } = await import('hyparquet-compressors')
  const file = await asyncBufferFromFile('.models/test-00000.parquet')
  const rows = (
    await parquetReadObjects({ file, compressors, utf8: false })
  ).filter((x) => x.dish_id === 'dish_1550705288')
  const selected = ['A', 'B', 'C', 'D']
    .map((camera) => rows.find((x) => x.camera === camera))
    .concat(rows[1])
  const files = selected.map(({ image }, i) => ({
    name: i + '.jpg',
    mimeType: 'image/jpeg',
    buffer: Buffer.from(image.bytes),
  }))
  await open(p)
  await upload(p).setInputFiles(files)
  await expect(p.locator('.preview')).toHaveCount(5)
  const receive = () =>
    p.waitForResponse((r) => r.url().endsWith('/api/ai'), { timeout: 95000 })
  const start = receive()
  await click(p, 'Распознать блюдо')
  const first = await start
  expect(first.ok()).toBe(true)
  expect(new Set(first.request().postDataJSON().images).size).toBe(5)
  const { questions } = await first.json()
  expect(questions.length).toBeGreaterThan(0)
  const result = receive()
  for (const q of questions) {
    if (q.kind === 'total') {
      await p.getByLabel('Свой ответ').fill('100')
      await click(p, 'Ответить')
    } else await click(p, 'Не знаю')
  }
  const refined = await result
  expect(refined.ok()).toBe(true)
  expect(refined.request().postDataJSON().stage).toBe('refine')
  expect(refined.request().postDataJSON().images).toEqual(
    first.request().postDataJSON().images,
  )
  await expect(p.locator('.scan-photo img')).toHaveCount(5)
  await expect(p.locator('.ingredient')).toHaveCount(1)
  await expect(p.locator('.scan-totals')).toContainText('100 г')
  await click(p, 'Сохранить в дневник')
  await expect(p.locator('.entry')).toHaveCount(1)
})
