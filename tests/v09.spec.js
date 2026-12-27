import { test, expect, devices, chromium } from '@playwright/test'
import sharp from 'sharp'
import { skipIntro } from './skip-intro.js'

const click = (p, name) =>
  p.getByRole('button', { name, exact: true }).click({ timeout: 6000 })
const open = async (p) => {
  await skipIntro(p)
  await p.goto('/', { waitUntil: 'domcontentloaded' })
  await expect(p.locator('.balance')).toBeVisible()
  await p.evaluate(() => navigator.serviceWorker.ready.then(() => true))
}
const fit = async (p) =>
  expect(
    await p
      .locator('dialog')
      .evaluate((d) => d.scrollWidth <= d.clientWidth + 1),
  ).toBe(true)

test('offline shell, manifest, icon sizes and installability', async ({
  page: p,
  browserName,
}) => {
  await open(p)
  const manifest = await p.evaluate(() =>
    fetch(document.querySelector('link[rel=manifest]').href).then((r) =>
      r.json(),
    ),
  )
  await expect(p).toHaveTitle(/^MealLens/)
  expect(manifest).toMatchObject({
    short_name: 'MealLens',
    display: 'standalone',
    scope: '/',
    start_url: '/',
    id: '/',
  })
  for (const size of [180, 192, 512]) {
    const file = await p.request.get('/icon-' + size + '.png')
    expect(await sharp(await file.body()).metadata()).toMatchObject({
      width: size,
      height: size,
    })
  }
  if (browserName === 'chromium') {
    // A normal Playwright context is incognito, where the install prompt is unavailable.
    const clean = await chromium.launchPersistentContext('', {
      channel: process.env.BROWSER_CHANNEL || 'chrome',
      headless: true,
    })
    try {
      const tab = clean.pages()[0]
      await tab.goto(p.url())
      await tab.evaluate(() => navigator.serviceWorker.ready.then(() => true))
      const c = await clean.newCDPSession(tab)
      await c.send('Page.enable')
      await expect
        .poll(
          async () =>
            (await c.send('Page.getInstallabilityErrors')).installabilityErrors,
        )
        .toEqual([])
    } finally {
      await clean.close()
    }
  }
  await click(p, 'Настройки')
  await expect(p.locator('.device-card')).toContainText('MealLens')
  await expect(p.locator('.device-card')).toContainText('Офлайн-дневник готов')
  await p.keyboard.press('Escape')
  expect(
    await p.evaluate(async () => {
      const name = (await caches.keys()).find((k) => k.startsWith('nutriq-'))
      return (await caches.open(name)).delete('/icon-180.png')
    }),
  ).toBe(true)
  await click(p, 'Настройки')
  await expect(p.locator('.device-card')).toContainText(
    'Часть файлов отсутствует',
  )
  await click(p, 'Проверить обновления')
  await expect(p.locator('.device-card')).toContainText('Офлайн-дневник готов')
  expect(
    await p.evaluate(async () => !!(await caches.match('/icon-180.png'))),
  ).toBe(true)
  await p.keyboard.press('Escape')
  await p.context().setOffline(true)
  await p.reload({ waitUntil: 'domcontentloaded' })
  await expect(p.locator('.calendar-strip')).toBeVisible()
  await click(p, 'Настройки')
  await expect(p.locator('.device-card')).toContainText('Офлайн-дневник готов')
  await click(p, 'Проверить обновления')
  await expect(p.locator('.device-card')).toContainText(
    'Не удалось проверить обновления',
  )
  await fit(p)
})

test('touch profile: iPhone on WebKit or Pixel on Chromium, native picker, gallery and draft after offline reload', async ({
  browser,
  browserName,
  baseURL,
}) => {
  const ios = browserName === 'webkit'
  const profile = devices[ios ? 'iPhone 13' : 'Pixel 7']
  const p = await browser.newPage({ ...profile, baseURL })
  try {
    await open(p)
    await p.locator('.mobileuser').click()
    const device = p.locator('.device-card')
    await device.locator('summary').click()
    await expect(device).toContainText(ios ? 'Safari' : 'Chrome')
    await fit(p)
    await p.getByLabel('Хранить фото на устройстве').click()
    await expect(p.getByLabel('Хранить фото на устройстве')).toBeChecked()
    await p.keyboard.press('Escape')
    const [picker] = await Promise.all([
      p.waitForEvent('filechooser', { timeout: 5000 }),
      p.locator('.tools .scan').click(),
    ])
    expect(await picker.element().getAttribute('capture')).toBe('environment')
    await picker.setFiles('tests/lunch.webp')
    const d = p.locator('dialog')
    await expect(d.locator('.view-strip img')).toHaveCount(1)
    await d
      .locator('input[multiple]')
      .setInputFiles(['tests/lunch.webp', 'tests/label.png'])
    await expect(d.locator('.view-strip img')).toHaveCount(3)
    await click(d, 'Удалить фото 3')
    await d.getByLabel(/Диаметр тарелки/).fill('26')
    await expect(d.locator('.draft-status')).toContainText('24 ч')
    await fit(p)
    await p.context().setOffline(true)
    await p.reload({ waitUntil: 'domcontentloaded' })
    await click(p, 'Продолжить анализ · 2')
    await expect(d.getByLabel(/Диаметр тарелки/)).toHaveValue('26')
    await expect(d.locator('.view-strip img')).toHaveCount(2)
    await p.keyboard.press('Escape')
    await click(p, 'Удалить черновик')
    await expect(p.locator('.draft-note')).toHaveCount(0)
    const drafts = () =>
      p.evaluate(async () => {
        const db = await new Promise((resolve, reject) => {
          const r = indexedDB.open('nutriq')
          r.onsuccess = () => resolve(r.result)
          r.onerror = () => reject(r.error)
        })
        try {
          return await new Promise((resolve, reject) => {
            const r = db
              .transaction('photos')
              .objectStore('photos')
              .getAllKeys()
            r.onsuccess = () =>
              resolve(r.result.filter((k) => k.includes(':draft:')))
            r.onerror = () => reject(r.error)
          })
        } finally {
          db.close()
        }
      })
    expect(await drafts()).toEqual([])
    await p.reload({ waitUntil: 'domcontentloaded' })
    await expect(p.locator('.calendar-strip')).toBeVisible()
    expect(await drafts()).toEqual([])
    await expect(p.locator('.draft-note')).toHaveCount(0)
  } finally {
    await p.close()
  }
})

test('Chromium virtual camera releases tracks after capture and when hidden', async ({
  browserName,
  baseURL,
}) => {
  test.skip(browserName !== 'chromium', 'Chrome virtual video input')
  const b = await chromium.launch({
    channel: process.env.BROWSER_CHANNEL || 'chrome',
    args: [
      '--use-fake-device-for-media-stream',
      '--use-fake-ui-for-media-stream',
    ],
  })
  try {
    const p = await b.newPage({ baseURL })
    await open(p)
    await click(p, 'Сканировать')
    const d = p.locator('dialog')
    for (const action of ['capture', 'hide']) {
      await click(d, 'Камера')
      await expect(
        d.getByRole('button', { name: 'Сделать снимок' }),
      ).toBeEnabled({ timeout: 9000 })
      const track = await d
        .locator('video')
        .evaluateHandle((el) => el.srcObject.getVideoTracks()[0])
      expect(await track.evaluate((x) => x.readyState)).toBe('live')
      if (action === 'capture') await click(d, 'Сделать снимок')
      else await p.evaluate(() => window.dispatchEvent(new Event('pagehide')))
      await expect(d.locator('video')).toHaveCount(0)
      expect(await track.evaluate((x) => x.readyState)).toBe('ended')
      await expect(d.locator('.view-strip img')).toHaveCount(1)
    }
    await expect(d.locator('.draft-status')).toContainText('выключен')
    await p.reload()
    await expect(p.locator('.draft-note')).toHaveCount(0)
  } finally {
    await b.close()
  }
})

test('a denied camera still allows file upload', async ({ page: p }) => {
  await p.addInitScript(() =>
    Object.defineProperty(navigator, 'mediaDevices', {
      value: {
        getUserMedia: () =>
          Promise.reject(new DOMException('Denied', 'NotAllowedError')),
      },
    }),
  )
  await open(p)
  await click(p, 'Сканировать')
  const d = p.locator('dialog')
  await click(d, 'Камера')
  await expect(d.getByRole('alert')).toContainText('Камера недоступна')
  await d.locator('input[multiple]').setInputFiles('tests/lunch.webp')
  await expect(d.locator('.view-strip img')).toHaveCount(1)
})
