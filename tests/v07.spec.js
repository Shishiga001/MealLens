import { test, expect } from '@playwright/test'
import sharp from 'sharp'
import { skipIntro } from './skip-intro.js'
const click = (p, name) =>
  p.getByRole('button', { name, exact: true }).click({ timeout: 5000 })
const add = (p, n = 1) => click(p, 'Добавить · Приём пищи ' + n)
const fits = async (dialog) =>
  expect(
    await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
  ).toBe(true)
test.beforeEach(async ({ page }) => {
  await skipIntro(page)
  await page.setViewportSize({ width: 360, height: 800 })
  await page.goto('/', { waitUntil: 'domcontentloaded' })
})
test('real vision separates both printed columns and reads serving weight', async ({
  page: p,
}) => {
  test.skip(!process.env.LIVE_AI)
  const rows = [
    ['NUTRITION', 'Per 100 g', 'Per serving'],
    ['Energy', '400 kcal', '200 kcal'],
    ['Protein', '10 g', '5 g'],
    ['Fat', '16 g', '8 g'],
    ['Carbohydrate', '54 g', '27 g'],
    ['Fiber', '6 g', '3 g'],
    ['Sugars', '12 g', '6 g'],
    ['Salt', '0.4 g', '0.2 g'],
  ]
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="760"><rect width="100%" height="100%" fill="white"/><g font-family="Arial" font-size="40"><text x="30" y="58" font-weight="bold">OAT BAR</text><text x="30" y="120">Serving size 50 g</text>' +
    rows
      .map(
        (row, i) =>
          '<path stroke="black" d="M25 ' +
          (151 + i * 74) +
          ' H978"/>' +
          row
            .map(
              (v, j) =>
                '<text x="' +
                [30, 425, 720][j] +
                '" y="' +
                (203 + i * 74) +
                '">' +
                v +
                '</text>',
            )
            .join(''),
      )
      .join('') +
    '</g></svg>'
  const buffer = await sharp(Buffer.from(svg)).png().toBuffer()
  await add(p)
  const d = p.locator('dialog')
  await click(d, 'Штрихкод')
  await d
    .locator('input[type=file]')
    .last()
    .setInputFiles({ name: 'two.png', mimeType: 'image/png', buffer })
  await expect(d.getByTitle('На порцию')).toBeVisible({ timeout: 35000 })
  const values = () =>
    d
      .locator('.fields input[type=number]')
      .evaluateAll((nodes) =>
        nodes.slice(0, 7).map((n) => Number(n.value) || n.value),
      )
  expect(await values()).toEqual([400, 10, 16, 54, 6, 12, 0.4])
  await click(d, 'На порцию')
  await expect(d.getByLabel('Вес порции с этикетки, г')).toHaveValue('50')
  expect(await values()).toEqual([200, 5, 8, 27, 3, 6, 0.2])
  await expect(d.locator('.summary').first()).toContainText('400')
  await expect(d.locator('.summary').last()).toContainText('200')
  await fits(d)
})
test('save an entire numbered meal, reuse last grams, edit a copy and remove only the template', async ({
  page: p,
}) => {
  const d = p.locator('dialog')
  const mass = d.getByLabel('Масса', { exact: true })
  for (const [i, g] of ['65', '115'].entries()) {
    await add(p)
    if (i === 1) await click(d, 'Недавние')
    else await d.locator('.search input').fill('банан')
    await click(d, 'Добавить Банан')
    if (i === 1) await expect(mass).toHaveValue('65')
    await mass.fill(g)
    await click(d, 'Сохранить в дневник')
    await expect(p.locator('.entry')).toHaveCount(i + 1)
  }
  await click(p, 'Сохранить · Приём пищи 1')
  await d.getByLabel('Название приёма').fill('На ходу')
  await click(d, 'Сохранить приём')
  await expect(d).toHaveCount(0)
  await p.reload()
  await add(p, 2)
  await click(d, 'Приёмы')
  await fits(d)
  await click(d, 'Повторить На ходу')
  await expect(mass).toHaveCount(2)
  expect(
    await mass.evaluateAll((nodes) => nodes.map((el) => el.value).sort()),
  ).toEqual(['115', '65'])
  await mass.first().fill('45')
  await click(d, 'Сохранить в дневник')
  await expect(p.locator('.entry')).toHaveCount(3)
  await click(p, 'Продукты')
  await click(p, 'Приёмы')
  await expect(
    p.locator('.repeat-item').filter({ hasText: 'Сохранено' }),
  ).toContainText('180 г')
  await click(p, 'Изменить приём На ходу')
  await click(d, 'Убрать из сохранённых')
  await click(d, 'Подтвердить удаление')
  await expect(d).toHaveCount(0)
  await expect(
    p.locator('.repeat-item').filter({ hasText: 'Сохранено' }),
  ).toHaveCount(0)
  await p.goto('/')
  await expect(p.locator('.entry')).toHaveCount(3)
})
test('scale a finished recipe and log a double portion', async ({
  page: p,
}) => {
  await p.setViewportSize({ width: 1280, height: 840 })
  const d = p.locator('dialog')
  await click(p, 'Продукты')
  await click(p, 'Создать рецепт')
  await d.locator('.search input').fill('банан')
  await click(d, 'Добавить Банан')
  await d.getByLabel('Название рецепта').fill('Фруктовое пюре')
  await d.getByLabel('Готовый вес, г').fill('80')
  await d.getByLabel('Порций', { exact: true }).fill('2')
  await d.getByText('Изменить количество ингредиентов').click()
  await d.getByLabel('Новый объём, порции').fill('4')
  await click(d, 'Пересчитать ингредиенты')
  await expect(d.getByLabel('Масса', { exact: true })).toHaveValue('200')
  await expect(d.getByLabel('Готовый вес, г')).toHaveValue('160')
  await click(d, 'Сохранить рецепт')
  await expect(d).toHaveCount(0)
  await p.goto('/')
  await add(p)
  await click(d, 'Рецепты')
  await click(d, 'Добавить Фруктовое пюре')
  await expect(d.getByLabel('Масса', { exact: true })).toHaveValue('40')
  await click(d, '2×')
  await expect(d.getByLabel('Масса', { exact: true })).toHaveValue('80')
  await expect(d.locator('.ingredient')).toContainText('89 ккал')
  await click(d, 'Сохранить в дневник')
  await expect(p.locator('.entry')).toContainText('89')
})
test('check barcode, compare label columns, confirm selected serving and reuse offline', async ({
  page: p,
}) => {
  await p.setViewportSize({ width: 320, height: 750 })
  const d = p.locator('dialog')
  await add(p)
  await click(d, 'Штрихкод')
  const code = d.getByLabel('EAN / UPC')
  await code.fill('96385075')
  await expect(d.getByText(/контрольную цифру/)).toBeVisible()
  await expect(
    d.getByRole('button', { name: /Open Food Facts/ }),
  ).toBeDisabled()
  await code.fill('96385074')
  await p.context().setOffline(true)
  await click(d, 'Найти · Open Food Facts')
  await expect(d.getByRole('alert')).toContainText('Open Food Facts недоступен')
  await expect(code).toHaveValue('96385074')
  await p.context().setOffline(false)
  await click(d, 'Ввести вручную')
  await d.getByLabel('Название', { exact: true }).fill('Батончик')
  const nums = d.locator('.fields input[type=number]')
  for (const [i, v] of [240, 10, 8, 22].entries())
    await nums.nth(i).fill(String(v))
  await click(d, 'На порцию')
  for (const [i, v] of [100, 5, 4, 11].entries())
    await nums.nth(i).fill(String(v))
  await expect(
    d.getByRole('button', { name: 'Сохранить продукт' }),
  ).toBeDisabled()
  await d.getByLabel('Вес порции с этикетки, г').fill('50')
  await expect(d.getByText(/Данные колонок расходятся/)).toBeVisible()
  await click(d, 'На 100 г')
  await expect(nums.first()).toHaveValue('240')
  await click(d, 'На порцию')
  await expect(d.locator('.summary').first()).toContainText('200')
  await fits(d)
  await click(d, 'Сохранить продукт')
  await expect(d.getByLabel('Масса', { exact: true })).toHaveValue('50')
  await expect(d.locator('.ingredient')).toContainText('100 ккал')
  await click(d, 'Сохранить в дневник')
  await expect(p.locator('.entry')).toHaveCount(1)
  await p.reload()
  await p.context().setOffline(true)
  await add(p, 2)
  await click(d, 'Штрихкод')
  await code.fill('96385074')
  await click(d, 'Добавить из моих продуктов · Батончик')
  await click(d, '2×')
  await expect(d.locator('.ingredient')).toContainText('200 ккал')
  await fits(d)
  await click(d, 'Сохранить в дневник')
  await expect(p.locator('.entry')).toHaveCount(2)
})
test('favorites use latest quantity and the selected preparation stays visible in mobile search', async ({
  page: p,
}) => {
  await add(p)
  const d = p.locator('dialog')
  const q = d.locator('.search input')
  await q.fill('варёного риса')
  const results = d.locator('.results')
  await expect(results).toContainText('Рис белый варёный')
  await expect(results).not.toContainText('сухой')
  await expect(results).toContainText('USDA SR Legacy')
  await results.locator('.star').first().click()
  await click(d, 'Добавить Рис белый варёный')
  await d.getByLabel('Масса', { exact: true }).fill('155')
  await click(d, 'Сохранить в дневник')
  await expect(p.locator('.entry')).toHaveCount(1)
  await add(p, 2)
  await d.locator('.food-picker .tabs').getByText('Избранное').click()
  await expect(results).toContainText('155 г')
  await click(d, 'Добавить Рис белый варёный')
  await expect(d.getByLabel('Масса', { exact: true })).toHaveValue('155')
  await fits(d)
})
