import { test, expect } from '@playwright/test'
import { skipIntro } from './skip-intro.js'
test.beforeEach(async ({ page }) => skipIntro(page))
import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { readBackup } from '../src/backup.js'
const button = (p, name) => p.getByRole('button', { name, exact: true })
const click = (p, name) => button(p, name).click({ timeout: 5000 })
const open = async (p) => {
  await p.goto('/', { waitUntil: 'domcontentloaded' })
  await expect(p.locator('.balance')).toBeVisible()
  await p.evaluate(() => navigator.serviceWorker.ready.then(() => true))
}
const login = async (p, user, register) => {
  await p.locator('.account').click()
  if (register) await click(p, 'Регистрация')
  await p.locator('dialog input').first().fill(user)
  await p.locator('dialog input').last().fill('nutriq_test_xyz')
  await click(p, register ? 'Создать аккаунт' : 'Войти')
  await expect(p.locator('.account')).toContainText(user)
  await expect(p.locator('.sync')).toHaveText('Синхронизировано')
}
const log = async (p) => {
  await click(p, 'Добавить · Приём пищи 1')
  await click(p, 'Текст')
  await p
    .locator('dialog input[placeholder*="150"]')
    .fill('Рис 150 г, курица 120 г, оливковое масло 10 г')
  await click(p, 'Разобрать по справочнику')
  await expect(p.locator('.summary')).toContainText('481')
  await click(p, 'Сохранить в дневник')
  await expect(p.locator('.entry')).toHaveCount(1)
}
test('guest, real auth, offline reload, reconnection and second browser', async ({
  page: p,
  browser,
}) => {
  const user = 'tester' + randomUUID().slice(0, 7)
  await open(p)
  await click(p, '250 мл')
  await login(p, user, true)
  const b = await browser.newPage()
  await skipIntro(b)
  await open(b)
  await login(b, user, false)
  await expect(b.locator('.water b')).toHaveText('250')
  await p.context().setOffline(true)
  await p.reload()
  await log(p)
  await click(p, 'Сохранить · Приём пищи 1')
  await p.getByLabel('Название приёма').fill('После тренировки')
  await click(p, 'Сохранить приём')
  await expect(p.locator('dialog')).toHaveCount(0)
  await p.reload()
  await expect(p.locator('.entry')).toContainText('481')
  await p.context().setOffline(false)
  await expect(p.locator('.sync')).toHaveText('Синхронизировано', {
    timeout: 24000,
  })
  await b.locator('.sync').click()
  await expect(b.locator('.entry')).toContainText('481')
  await b.locator('.entry').click()
  await b.getByLabel('Масса', { exact: true }).first().fill('200')
  await click(b, 'Сохранить в дневник')
  await expect(b.locator('.entry')).toContainText('546')
  await click(b, 'Добавить · Приём пищи 2')
  await click(b, 'Приёмы')
  await click(b, 'Повторить После тренировки')
  await expect(b.locator('dialog .summary')).toContainText('481')
  await expect(b.getByLabel('Масса', { exact: true }).first()).toHaveValue(
    '150',
  )
  await b.keyboard.press('Escape')
  await expect(b.locator('dialog')).toHaveCount(0)
  await click(b, 'Настройки')
  await click(b, 'История изменений')
  await expect(b.locator('dialog')).toContainText('481')
  await b.keyboard.press('Escape')
  await expect(b.locator('dialog')).toHaveCount(0)
  await expect(b.locator('.sync')).toHaveText('Синхронизировано')
  await p.locator('.sync').click()
  await expect(p.locator('.entry')).toContainText('546')
  await p.context().setOffline(true)
  async function edit(page, grams) {
    await page.locator('.entry').click()
    await page.getByLabel('Масса', { exact: true }).first().fill(grams)
    await click(page, 'Сохранить в дневник')
    await expect(page.locator('dialog')).toHaveCount(0)
  }
  await edit(p, '100')
  await edit(b, '250')
  await expect(b.locator('.sync')).toHaveText('Синхронизировано')
  await p.context().setOffline(false)
  await expect(p.locator('.sync')).toHaveText('Конфликт версий', {
    timeout: 24000,
  })
  await p.locator('.account').click()
  await click(p, 'С сервера')
  await p.keyboard.press('Escape')
  await expect(p.locator('.entry')).toContainText('611')
  await b.close()
})
test('mobile layout, manual search, recipe, water, measurements, analytics, preferences', async ({
  page: p,
}) => {
  await p.setViewportSize({ width: 390, height: 844 })
  await open(p)
  const fits = async () =>
    expect(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBeTruthy()
  await log(p)
  await fits()
  await click(p, 'Продукты')
  await click(p, 'Создать рецепт')
  await p.locator('dialog .search input').fill('Банан')
  await click(p.locator('dialog'), 'Добавить Банан')
  await p.locator('input[placeholder*="боул"]').fill('Банан порционный')
  await p.getByLabel('Порций').fill('2')
  await expect(p.locator('.summary').last()).toContainText('45')
  await click(p, 'Сохранить рецепт')
  await expect(p.locator('dialog')).toHaveCount(0)
  await click(p, 'Мои')
  await expect(p.locator('.results')).toContainText('Банан порционный')
  await click(p, 'Аналитика')
  await fits()
  await click(p.locator('.analytics'), 'Вес и замеры')
  await p.getByLabel('Вес, кг').fill('72.3')
  await click(p, 'Сохранить')
  await click(p, 'Вес')
  await expect(p.locator('.chart')).toBeVisible()
  await p.locator('.mobileuser').click()
  await click(p, 'Тёмная тема')
  await click(p, 'English')
  await p.keyboard.press('Escape')
  await click(p, 'Diary')
  await expect(p.locator('h1')).toContainText('Food diary')
  await fits()
})
test('API failure is recoverable, unknown ingredient cannot be saved', async ({
  page: p,
}) => {
  await open(p)
  await p.context().setOffline(true)
  await click(p, 'Добавить еду')
  await click(p, 'Текст')
  await p.locator('dialog input[placeholder*="150"]').fill('Unknownzz 80')
  await click(p, 'Разобрать с ИИ')
  await expect(p.getByRole('alert')).toBeVisible()
  await click(p, 'Разобрать по справочнику')
  await expect(button(p, 'Сохранить в дневник')).toBeDisabled()
})
test('local vision through browser to diary, sync, export and account deletion', async ({
  page: p,
  browser,
  baseURL,
}) => {
  test.skip(!process.env.LIVE_AI)
  test.setTimeout(120000)
  await open(p)
  await click(p, 'Настройки')
  const keepPhotos = p.getByLabel('Хранить фото на устройстве')
  await keepPhotos.click()
  await expect(keepPhotos).toBeChecked()
  await p.keyboard.press('Escape')
  const loginName = 'ai' + randomUUID().slice(0, 8)
  await login(p, loginName, true)
  await click(p, 'Сканировать')
  await p
    .locator('dialog input[type=file]')
    .last()
    .setInputFiles('tests/lunch.webp')
  await click(p, 'Быстрый анализ')
  await expect(p.locator('.ingredient').first()).toBeVisible({ timeout: 45000 })
  const list = p.locator('.ingredient')
  for (let i = (await list.count()) - 1; i >= 0; i--) {
    const row = list.nth(i)
    if ((await row.innerText()).includes('Выберите соответствие'))
      await row.getByTitle('Удалить').click()
  }
  await p.getByLabel('Масса', { exact: true }).first().fill('130')
  await click(p, 'Сохранить в дневник')
  await expect(p.locator('.entry')).toBeVisible()
  await expect(p.locator('.sync')).toHaveText('Синхронизировано')
  await click(p, 'ИИ-помощник')
  await p
    .getByPlaceholder('Сколько белка осталось?')
    .fill('Сколько белка я съел?')
  await click(p, 'Спросить')
  await expect(p.locator('.details')).toContainText('Белки', { timeout: 15000 })
  await click(p, 'Разобрать неделю с ИИ')
  await expect(button(p, 'Разобрать неделю с ИИ')).toBeEnabled({
    timeout: 20000,
  })
  await expect(p.locator('.details')).not.toContainText('ИИ недоступен')
  await click(p, 'Подобрать меню')
  await expect(p.locator('.check').first()).toBeVisible()
  await click(p, 'Дневник')
  const second = await browser.newPage({ baseURL })
  try {
    await skipIntro(second)
    await open(second)
    await login(second, loginName, false)
    await expect(second.locator('.entry')).toHaveCount(1)
    await click(second, 'Настройки')
    const downloaded = second.waitForEvent('download')
    await click(second, 'Экспорт данных без фото · JSON')
    const json = await readFile(await (await downloaded).path(), 'utf8')
    expect(json).not.toContain('data:image')
    const entries = readBackup(json).filter(([, v]) => v.kind === 'entry')
    expect(entries).toHaveLength(1)
    expect(Number(entries[0][1].items[0].g)).toBe(130)
    await second.keyboard.press('Escape')
    const countPhotos = () =>
      p.evaluate(async () => {
        const db = await new Promise((resolve, reject) => {
          const request = indexedDB.open('nutriq')
          request.onsuccess = () => resolve(request.result)
          request.onerror = () => reject(request.error)
        })
        try {
          return await new Promise((resolve, reject) => {
            const request = db
              .transaction('photos')
              .objectStore('photos')
              .count()
            request.onsuccess = () => resolve(request.result)
            request.onerror = () => reject(request.error)
          })
        } finally {
          db.close()
        }
      })
    expect(await countPhotos()).toBe(1)
    await p.locator('.account').click()
    await click(p, 'Удалить аккаунт')
    await p
      .getByLabel('Введите пароль для удаления всех данных')
      .fill('nutriq_test_xyz')
    await click(p, 'Удалить безвозвратно')
    await expect(p.locator('.account')).not.toContainText(loginName)
    expect(await countPhotos()).toBe(0)
    await second.locator('.sync').click()
    await expect(second.locator('.sync')).toHaveText('Войдите снова')
  } finally {
    await second.close()
  }
})
test.describe('sync transport', () => {
  // WebKit can route fetches through the service worker before Playwright can intercept them.
  // The multi-device tests above exercise the real PWA worker.
  test.use({ serviceWorkers: 'block' })
  test('online during an in-flight sync retries pending data immediately without duplication', async ({
    page: p,
  }) => {
    await p.goto('/', { waitUntil: 'domcontentloaded' })
    await expect(p.locator('.balance')).toBeVisible()
    await login(p, 'queue' + randomUUID().slice(0, 8), true)
    let intercept = true
    let resume
    const release = new Promise((resolve) => {
      resume = resolve
    })
    let notify
    const started = new Promise((resolve) => {
      notify = resolve
    })
    await p.route('**/api/sync', async (route) => {
      if (intercept && route.request().postDataJSON().changes.length) {
        intercept = false
        notify()
        await release
        return route.abort('failed')
      }
      return route.continue()
    })
    await click(p, '250 мл')
    await started
    await p.evaluate(() => window.dispatchEvent(new Event('online')))
    resume()
    await expect(p.locator('.sync')).toHaveText('Синхронизировано', {
      timeout: 4500,
    })
    await p.reload({ waitUntil: 'domcontentloaded' })
    await expect(p.locator('.water b')).toHaveText('250')
    await expect(p.locator('.sync')).toHaveText('Синхронизировано')
  })
})
test.describe('server receipt recovery', () => {
  test.use({ serviceWorkers: 'block' })
  test('lost response after commit replays the same operation once', async ({
    page: p,
  }) => {
    await p.goto('/')
    await login(p, 'lost' + randomUUID().slice(0, 8), true)
    let resume
    const blocked = new Promise((resolve) => {
      resume = resolve
    })
    await p.route(
      '**/api/sync',
      async (r) => {
        await blocked
        await r.continue()
      },
      { times: 1 },
    )
    await p.reload()
    try {
      await expect(p.locator('.sync')).toHaveText('Синхронизация…')
    } finally {
      resume()
    }
    await expect(p.locator('.sync')).toHaveText('Синхронизировано')
    const attempts = []
    await p.route('**/api/sync', async (r) => {
      const changes = r.request().postDataJSON().changes
      if (!changes.length) return r.continue()
      const response = await r.fetch()
      const data = await response.json()
      attempts.push([changes[0].op, data.replies[0].rev, data.cursor])
      if (attempts.length === 1) return r.abort('failed')
      return r.fulfill({ response })
    })
    await click(p, '250 мл')
    await expect.poll(() => attempts.length).toBe(1)
    await p.locator('.sync').click()
    await expect.poll(() => attempts.length).toBe(2)
    expect(attempts[0]).toEqual(attempts[1])
    await expect(p.locator('.sync')).toHaveText('Синхронизировано')
    await p.reload()
    await expect(p.locator('.water b')).toHaveText('250')
  })
})
test('two devices: offline changes, choose local conflict, restore actual JSON and delete test account', async ({
  page: p,
  browser,
  baseURL,
}) => {
  const name = 'mobile' + randomUUID().slice(0, 8)
  const b = await browser.newPage({ baseURL })
  const synced = async (page) =>
    expect(page.locator('.sync')).toHaveText('Синхронизировано', {
      timeout: 24000,
    })
  const edit = async (page, grams) => {
    await page.locator('.entry').click()
    await page.getByLabel('Масса', { exact: true }).first().fill(grams)
    await click(page, 'Сохранить в дневник')
    await expect(page.locator('dialog')).toHaveCount(0)
  }
  try {
    await open(p)
    await login(p, name, true)
    await log(p)
    await synced(p)
    await skipIntro(b)
    await open(b)
    await login(b, name, false)
    await expect(b.locator('.entry')).toHaveCount(1)
    await p.context().setOffline(true)
    await edit(p, '100')
    await click(p, '250 мл')
    await edit(b, '250')
    await synced(b)
    await p.reload({ waitUntil: 'domcontentloaded' })
    await expect(p.locator('.entry')).toContainText('416')
    await p.context().setOffline(false)
    await expect(p.locator('.sync')).toHaveText('Конфликт версий', {
      timeout: 24000,
    })
    await p.locator('.account').click()
    await expect(p.locator('dialog .warning')).toContainText('100 г')
    await expect(p.locator('dialog .warning')).toContainText('250 г')
    await click(p, 'С устройства')
    await p.keyboard.press('Escape')
    await synced(p)
    await b.locator('.sync').click()
    await expect(b.locator('.entry')).toContainText('416')
    await expect(b.locator('.water b')).toHaveText('250')
    await click(b, 'Настройки')
    const download = b.waitForEvent('download')
    await click(b, 'Экспорт данных без фото · JSON')
    const backup = await download
    expect(backup.suggestedFilename()).toBe('meallens.json')
    const file = await backup.path()
    await b.keyboard.press('Escape')
    await b.locator('.entry').click()
    await click(b, 'Удалить запись')
    await click(b, 'Подтвердить удаление')
    await expect(b.locator('.entry')).toHaveCount(0)
    await synced(b)
    await p.locator('.sync').click()
    await expect(p.locator('.entry')).toHaveCount(0)
    await click(p, 'Настройки')
    await p
      .locator('dialog details summary')
      .filter({ hasText: 'Восстановить' })
      .click()
    await p.getByLabel('Файл резервной копии').setInputFiles(file)
    await click(p, 'Восстановить записи · 1')
    await expect(p.locator('.entry')).toHaveCount(1)
    await synced(p)
    await b.locator('.sync').click()
    await expect(b.locator('.entry')).toHaveCount(1)
    await expect(b.locator('.entry')).toContainText('416')
    await expect(b.locator('.water b')).toHaveText('250')
    await p.locator('.account').click()
    await click(p, 'Удалить аккаунт')
    await p
      .getByLabel('Введите пароль для удаления всех данных')
      .fill('nutriq_test_xyz')
    await click(p, 'Удалить безвозвратно')
    await expect(p.locator('.entry')).toHaveCount(0)
    await expect(p.locator('.account')).not.toContainText(name)
    await b.locator('.sync').click()
    await expect(b.locator('.sync')).toHaveText('Войдите снова')
    await b.locator('.account').click()
    await click(b, 'Выйти на устройстве')
    await click(b, 'Удалить локальную копию и несинхронизированные данные')
    await expect(b.locator('.entry')).toHaveCount(0)
  } finally {
    await b.close()
  }
})
