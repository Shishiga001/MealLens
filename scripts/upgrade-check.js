// Use a disposable browser context and a single origin for both builds.
import express from 'express'
import { chromium, expect } from '@playwright/test'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { once } from 'node:events'
if (!process.argv[2] || !existsSync(join(process.argv[2], 'sw.js')))
  throw Error('Provide path to previous dist')
const previous = express.static(process.argv[2]),
  current = express.static('dist')
const from =
  process.argv[3] ||
  (existsSync(join(process.argv[2], '../package.json'))
    ? JSON.parse(readFileSync(join(process.argv[2], '../package.json'), 'utf8'))
        .version
    : '0.9.0')
const release = JSON.parse(readFileSync('package.json', 'utf8')).version
const [major, minor] = from.split('.').map(Number)
const fromPlan = major > 0 || minor >= 4
const fromMenu = major > 0 || minor >= 5
const fromSwaps = major > 0 || minor >= 8
let upgraded = false
const server = express()
  .use((req, res, next) => (upgraded ? current : previous)(req, res, next))
  .listen(0, '127.0.0.1')
await once(server, 'listening')
const b = await chromium.launch({ channel: 'chrome' })
try {
  const p = await b.newPage()
  const click = (name) =>
    p.getByRole('button', { name, exact: true }).click({ timeout: 6000 })
  await p.goto('http://127.0.0.1:' + server.address().port)
  if (fromPlan) {
    await p.getByLabel('Пол для расчёта').selectOption('m')
    for (const [label, value] of [
      ['Возраст', '30'],
      ['Рост, см', '180'],
      ['Текущий вес, кг', '80'],
    ])
      await p.getByLabel(label).fill(value)
    await p.getByLabel('Ограничения для расчёта').selectOption('none')
    await click('Далее')
    await click('Снижение жировой массы')
    await p.getByLabel('Желаемый вес').fill('72')
    await p.getByLabel('Темп, кг').fill('0.2')
    for (let i = 0; i < 3; i++) await click('Далее')
    await click('Применить план')
    await expect(p.locator('.plan-card')).toContainText('72 кг')
  }
  await click('250 мл')
  await click(
    fromPlan
      ? 'Добавить еду'
      : from === '0.3.1'
        ? 'Добавить · Приём пищи 1'
        : 'Добавить · Обед',
  )
  await click('Текст')
  await p.locator('dialog input[placeholder*="150"]').fill('Рис 150 г')
  await click('Разобрать по справочнику')
  await click('Сохранить в дневник')
  await expect(p.locator('.entry')).toContainText('195')
  const rows = p.locator('.meal-choice')
  let original
  if (fromMenu) {
    await click('ИИ-помощник')
    await click('Подобрать меню')
    await expect(rows).toHaveCount(3)
    await rows
      .first()
      .getByTitle(/^Закрепить/)
      .click()
    await expect(rows.first().getByTitle(/^Открепить/)).toBeVisible()
    original = await rows.first().locator('summary').innerText()
    await click('Дневник')
  }
  let backup
  if (fromMenu) {
    await click('Настройки')
    const file = p.waitForEvent('download')
    await click('Экспорт данных без фото · JSON')
    backup = await (await file).path()
    await p.keyboard.press('Escape')
  }
  const checkBackup = async () => {
    await click('Настройки')
    await p
      .locator('dialog details summary')
      .filter({ hasText: 'Восстановить' })
      .click()
    await p.getByLabel('Файл резервной копии').setInputFiles(backup)
    await expect(
      p.getByRole('button', { name: 'Восстановить записи · 0' }),
    ).toBeDisabled()
    await p.keyboard.press('Escape')
  }
  const oldAssets = await p.locator('script[src]').first().getAttribute('src')
  await p.evaluate(() => navigator.serviceWorker.ready.then(() => true))
  upgraded = true
  await p.evaluate(async () => {
    const reg = await navigator.serviceWorker.ready
    const change = new Promise((resolve) =>
      navigator.serviceWorker.addEventListener(
        'controllerchange',
        () => resolve(true),
        { once: true },
      ),
    )
    await reg.update()
    return change
  })
  await p.context().setOffline(true)
  if (oldAssets.startsWith('/assets/'))
    expect(
      await p.evaluate(async (url) => (await fetch(url)).ok, oldAssets),
    ).toBe(true)
  await p.reload({ waitUntil: 'domcontentloaded' })
  await expect(p.locator('script[src]').first()).not.toHaveAttribute(
    'src',
    oldAssets,
  )
  if (!fromPlan) await click('Позже')
  if (backup) await checkBackup()
  await expect(p.locator('.water b')).toHaveText('250')
  if (fromPlan) {
    await expect(p.locator('.plan-card')).toContainText('72 кг')
    await click('Изменить план')
    await expect(p.getByLabel('Текущий вес, кг')).toHaveValue('80')
    await p.keyboard.press('Escape')
    await expect(p.locator('dialog')).toHaveCount(0)
  }
  await expect(p).toHaveTitle(/^MealLens/)
  await expect(p.locator('.calendar-strip')).toBeVisible()
  await expect(p.locator('.entry')).toContainText('195')
  if (fromMenu) {
    await click('ИИ-помощник')
    await expect(rows.first().locator('summary')).toHaveText(original)
    await expect(rows.first().getByTitle(/^Открепить/)).toBeVisible()
    if (fromSwaps)
      await expect(rows.nth(1).getByTitle(/^Варианты для/)).toBeVisible()
  }
  await click('Продукты')
  await p.locator('.search input').fill('chayote')
  await expect(p.locator('.results')).toContainText(/chayote/i)
  console.log(from, '->', release, 'offline upgrade OK')
} finally {
  await b.close()
  server.close()
}
