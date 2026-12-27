import { test, expect } from '@playwright/test'
import { skipIntro } from './skip-intro.js'
test.beforeEach(async ({ page }) => skipIntro(page))
import bwipjs from 'bwip-js'
test('scan EAN-13 in browser, retrieve real product, confirm before adding', async ({
  page,
}) => {
  test.skip(!process.env.LIVE_OFF)
  const buffer = await bwipjs.toBuffer({
    bcid: 'ean13',
    text: '3017620422003',
    scale: 4,
    backgroundcolor: 'FFFFFF',
    padding: 12,
  })
  await page.goto('/')
  await page.locator('.tools .primary').click()
  const dialog = page.locator('dialog')
  await dialog.getByText('Штрихкод', { exact: true }).click()
  await dialog
    .locator('input[type=file]')
    .nth(1)
    .setInputFiles({ name: 'ean.png', mimeType: 'image/png', buffer })
  await expect(dialog.getByLabel('Название', { exact: true })).toHaveValue(
    /nutella/i,
    { timeout: 16000 },
  )
  await expect(
    dialog.getByText('На 100 г', { exact: false }).first(),
  ).toContainText('Open Food Facts')
  await expect(page.locator('.entry')).toHaveCount(0)
})
test('real vision on a synthetic label with known printed values', async ({
  page,
}) => {
  test.skip(!process.env.LIVE_AI)
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await page.locator('.tools .primary').click()
  const dialog = page.locator('dialog')
  await dialog.getByText('Штрихкод', { exact: true }).click()
  await dialog
    .locator('input[type=file]')
    .last()
    .setInputFiles('tests/label.png')
  await expect(dialog.getByLabel('Название', { exact: true })).toBeVisible({
    timeout: 30000,
  })
  const values = await dialog
    .locator('.fields input[type=number]')
    .evaluateAll((nodes) => nodes.slice(0, 7).map((n) => n.value))
  expect(values).toEqual(['65', '4', '3', '5.5', '0', '5', '0.1'])
})
