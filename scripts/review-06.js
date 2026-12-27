// Run against two built clients with the same deterministic response.
import express from 'express'
import { once } from 'node:events'
import { chromium, expect } from '@playwright/test'
import { skipIntro } from '../tests/skip-intro.js'
if (!process.argv[2]) throw Error('Provide the 0.5 dist directory')
const server = express()
  .use('/old', express.static(process.argv[2]))
  .use(express.static('dist'))
  .listen(0, '127.0.0.1')
await once(server, 'listening')
const origin = 'http://127.0.0.1:' + server.address().port
const browser = await chromium.launch({ channel: 'chrome' })
async function run(width, old) {
  const page = await browser.newPage({
    viewport: { width, height: 820 },
    serviceWorkers: 'block',
  })
  try {
    page.setDefaultTimeout(6000)
    await skipIntro(page)
    if (old)
      await page.route('**/assets/*', (r) =>
        r.continue({
          url: r
            .request()
            .url()
            .replace(origin, origin + '/old'),
        }),
      )
    await page.route('**/api/ai', (r) =>
      r.fulfill({
        json: {
          items: [{ description: 'sliced sausage', grams: 48, clarity: 'low' }],
        },
      }),
    )
    await page.goto(origin + (old ? '/old/' : '/'))
    let actions = 0
    const click = async (name) => {
      await page
        .getByRole('button', { name, exact: typeof name === 'string' })
        .click()
      actions++
    }
    await click('Добавить еду')
    await click('Фото')
    await page.locator('input[multiple]').setInputFiles('tests/lunch.webp')
    actions++
    await click('Быстрый анализ')
    await expect(page.locator('.ingredient')).toBeVisible()
    const before = actions
    const start = performance.now()
    if (old) {
      await click('Найти в базе')
      await page
        .locator('.ingredient .search input')
        .fill('Sausage, pork and beef, fresh, cooked')
      actions++
      await click('Добавить Sausage, pork and beef, fresh, cooked')
    } else await click(/Колбаса из свинины/)
    await click('Сохранить в дневник')
    await expect(page.locator('.entry')).toContainText('190')
    return {
      width,
      version: old ? '0.5' : '0.6',
      actions,
      review: actions - before,
      ms: Math.round(performance.now() - start),
    }
  } finally {
    await page.close()
  }
}
try {
  for (const width of [375, 1366])
    for (let n = 0; n < 3; n++)
      for (const old of [true, false])
        console.log(JSON.stringify(await run(width, old)))
} finally {
  await browser.close()
  server.close()
}
