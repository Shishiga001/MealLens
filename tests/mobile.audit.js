import { test, expect } from '@playwright/test'
import { skipIntro } from './skip-intro.js'

const devices = [
  [320, 568],
  [375, 667],
  [390, 844],
  [393, 852],
  [430, 932],
  [768, 1024],
  [1024, 1366],
]
const tap = (page, name) =>
  page.getByRole('button', { name, exact: true }).tap()
const frame = (page) =>
  page.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  )

async function audit(p, info, state) {
  await frame(p)
  const issues = await p.evaluate(async () => {
    await document.fonts.ready
    const failures = []
    const dialog = document.querySelector('dialog[open]')
    const scope = dialog || document.body
    if (document.documentElement.scrollWidth > innerWidth + 1)
      failures.push('page overflow')
    const viewport = visualViewport
    if (dialog) {
      const rect = dialog.getBoundingClientRect()
      if (
        rect.top < viewport.offsetTop - 1 ||
        rect.bottom > viewport.height + viewport.offsetTop + 1
      )
        failures.push('dialog outside viewport')
    }
    for (const el of [scope, ...scope.querySelectorAll('*')]) {
      if (
        !(el instanceof HTMLElement) ||
        !el.clientWidth ||
        el.matches('option, .sr-only, .bowl, .berries, .waves')
      )
        continue
      const rect = el.getBoundingClientRect()
      const id =
        el.localName + '.' + el.className + ' ' + el.innerText.slice(0, 20)
      if (rect.left < -1 || rect.right > innerWidth + 1)
        failures.push('outside ' + id)
      // The only intentional overhangs are the two decorative still lifes.
      if (
        !el.matches('input,select,.balance,.advice') &&
        el.scrollWidth > el.clientWidth + 2
      )
        failures.push('overflow ' + id)
      if (
        el.matches('button, .entry b, .foodinfo b') &&
        el.scrollHeight > el.clientHeight + 2 &&
        !el.matches('.balance,.advice')
      )
        failures.push('clipped ' + id)
      if (
        el.matches('input:not([type=file],[type=checkbox]),select') &&
        parseFloat(getComputedStyle(el).fontSize) < 16
      )
        failures.push('small field ' + id)
    }
    return failures.slice(0, 10)
  })
  expect.soft(issues, state).toEqual([])
  if (process.env.MOBILE_SHOTS)
    await p.screenshot({
      path: info.outputPath(state + '.png'),
      animations: 'disabled',
    })
}

for (const [width, height] of devices) {
  test('mobile audit ' + width, async ({ page: p }, info) => {
    await skipIntro(p)
    await p.setViewportSize({ width, height })
    await p.goto('/', { waitUntil: 'domcontentloaded' })
    await expect(p.locator('.balance')).toBeVisible()
    const check = (s) => audit(p, info, s)
    const close = () => p.locator('dialog header .icon').first().tap()
    await check('diary')
    await p.locator('.account').tap()
    await check('login')
    await close()
    await p.locator('.mobileuser').tap()
    await check('settings')
    await tap(p, 'Профиль и цели')
    await check('profile')
    await close()
    await tap(p, 'Добавить еду')
    await check('search')
    await tap(p, 'Фото')
    await p
      .locator('dialog input[multiple]')
      .setInputFiles(Array(5).fill('tests/lunch.webp'))
    await expect(p.locator('.preview')).toHaveCount(5)
    await check('photos')
    await tap(p, 'Штрихкод')
    await p.getByLabel('EAN / UPC').fill('96385075')
    await check('invalid-barcode')
    await tap(p, 'Текст')
    await p
      .locator('dialog input[placeholder*="150"]')
      .fill('Рис 150 г, курица 120 г')
    await tap(p, 'Разобрать по справочнику')
    await p.getByLabel('Название блюда').fill('ДлинноеНазваниеБлюда'.repeat(5))
    await check('ingredients')
    await tap(p, 'Сохранить в дневник')
    await expect(p.locator('.entry')).toBeVisible()
    await p.locator('.entry').scrollIntoViewIfNeeded()
    await check('meal')
    await tap(p, 'Изменить порцию')
    await check('portion')
    await close()
    await tap(p, 'Продукты')
    await check('library')
    await tap(p, 'Свой продукт')
    await check('manual')
    await close()
    await tap(p, 'Создать рецепт')
    await check('recipe')
    await close()
    await tap(p, 'Аналитика')
    await expect(p.locator('.chart-reader output')).toContainText('ккал')
    await check('chart')
    await tap(p, 'Вес')
    await expect(p.locator('.chart-empty')).toBeVisible()
    await check('empty-weight')
    await tap(p, 'ИИ-помощник')
    await tap(p, 'Подобрать меню')
    await expect(p.locator('.meal-choice').first()).toBeVisible()
    await p.locator('.meal-choice').first().scrollIntoViewIfNeeded()
    await check('menu')
    const logButton = p.locator('.meal-choice > .row > .grow').first()
    expect(
      await logButton.evaluate(
        (button) =>
          button.clientHeight <
          2 * parseFloat(getComputedStyle(button).lineHeight) + 20,
      ),
    ).toBe(true)
    await p.locator('.mobileuser').tap()
    await p.addStyleTag({
      content: ':root {font-size:22.5px;--safe-top:47px;--safe-bottom:34px}',
    })
    await check('large-settings')
    await tap(p, 'Тёмная тема')
    await tap(p, 'English')
    await close()
    await tap(p, 'Diary')
    await expect(p.locator('nav')).toBeVisible()
    await check('large-dark')
    await tap(p, 'Add food')
    await check('large-search')
    await p.setViewportSize({ width: height, height: width })
    await p.addStyleTag({
      content:
        ':root {--safe-top:0px;--safe-bottom:21px;--safe-left:47px;--safe-right:47px;}',
    })
    await check('horizontal-editor')
    await close()
    await check('horizontal')
    await tap(p, 'Analytics')
    await check('horizontal-chart')
  })
}

test('mobile audit keyboard geometry and focus, compact landscape, Home indicator', async ({
  page: p,
}, info) => {
  await skipIntro(p)
  await p.setViewportSize({ width: 393, height: 852 })
  await p.goto('/', { waitUntil: 'domcontentloaded' })
  await p.addStyleTag({ content: ':root {--safe-top:59px;--safe-bottom:34px}' })
  await tap(p, 'Добавить еду')
  await tap(p, 'Фото')
  const notes = p.getByLabel('Уточнения', { exact: true })
  await notes.tap()
  for (const [height, offset] of [
    [410, 68],
    [270, 32],
    [500, 0],
  ]) {
    await p.evaluate(
      ([height, offset]) => {
        Object.defineProperties(visualViewport, {
          height: { value: height, configurable: true },
          offsetTop: { value: offset, configurable: true },
        })
        visualViewport.dispatchEvent(new Event('resize'))
      },
      [height, offset],
    )
    await audit(p, info, 'keyboard-' + height)
    const box = await notes.boundingBox()
    expect(box.y).toBeGreaterThanOrEqual(offset + 59)
    expect(box.y + box.height).toBeLessThanOrEqual(height + offset + 1)
    const action = p.getByRole('button', {
      name: 'Распознать блюдо',
      exact: true,
    })
    await action.scrollIntoViewIfNeeded()
    const rect = await action.boundingBox()
    expect(rect.y + rect.height).toBeLessThanOrEqual(height + offset + 1)
  }
})

test('mobile audit interrupted photo analysis, conversation, edit and swipe', async ({
  page: p,
}, info) => {
  await p.setViewportSize({ width: 375, height: 667 })
  await skipIntro(p)
  let resume,
    call = 0
  const gate = new Promise((resolve) => {
    resume = resolve
  })
  await p.goto('/', { waitUntil: 'domcontentloaded' })
  await expect(p.locator('.balance')).toBeVisible()
  await p.route('**/api/ai', async (route) => {
    call++
    const items = [
      {
        id: '171477',
        description: 'grilled chicken breast',
        grams: 150,
        clarity: 'low',
      },
    ]
    if (call === 1) {
      await gate
      return route.fulfill({ status: 503, json: {} })
    }
    return route.fulfill({
      json: {
        items,
        questions: call === 2 ? [{ kind: 'oil' }, { kind: 'total' }] : [],
      },
    })
  })
  await tap(p, 'Добавить еду')
  await tap(p, 'Фото')
  await p
    .locator('dialog input[multiple]')
    .setInputFiles(['tests/lunch.webp', 'tests/lunch.webp'])
  await expect(p.locator('.preview')).toHaveCount(2)
  await tap(p, 'Распознать блюдо')
  await expect(p.locator('.scan-busy')).toBeInViewport()
  await audit(p, info, 'waiting')
  resume()
  await expect(p.getByRole('alert')).toBeInViewport()
  await audit(p, info, 'retry')
  await tap(p, 'Распознать блюдо')
  await expect(p.locator('.question-card')).toContainText('масла')
  await tap(p, 'Не знаю')
  await expect(p.locator('.question-card')).toBeInViewport()
  await audit(p, info, 'question')
  await tap(p, 'Вес, г')
  await p.getByLabel('Свой ответ').fill('160')
  await tap(p, 'Ответить')
  await expect(p.locator('.scan-totals')).toBeInViewport()
  await audit(p, info, 'review')
  await tap(p, 'Сохранить в дневник')
  const row = p.locator('.entry')
  await row.scrollIntoViewIfNeeded()
  const swipe = (x, y) =>
    row.evaluate(
      (el, [x, y]) => {
        for (const [name, dx, dy] of [
          ['touchstart', x, 100],
          ['touchend', x - 82, y],
        ]) {
          const e = new Event(name, { bubbles: true })
          const t = { clientX: dx, clientY: dy }
          Object.assign(e, {
            touches: name === 'touchstart' ? [t] : [],
            changedTouches: [t],
          })
          el.dispatchEvent(e)
        }
      },
      [x, y],
    )
  await swipe(16, 100)
  await swipe(180, 204)
  await expect(p.locator('dialog')).toHaveCount(0)
  await swipe(180, 109)
  await expect(p.getByRole('dialog', { name: 'Изменить порцию' })).toBeVisible()
})

test('mobile audit large Russian text, custom food, signed-in sync and second screen', async ({
  page: p,
  browser,
  baseURL,
}, info) => {
  await p.setViewportSize({ width: 320, height: 568 })
  await skipIntro(p)
  await p.goto('/', { waitUntil: 'domcontentloaded' })
  const name = 'phone' + Date.now()
  const login = async (page, create) => {
    await page.locator('.account').tap()
    if (create) await tap(page, 'Регистрация')
    await page.locator('dialog input').first().fill(name)
    await page.locator('dialog input').last().fill('local_mobile_fixture')
    await tap(page, create ? 'Создать аккаунт' : 'Войти')
    await expect(page.locator('.sync')).toHaveText('Синхронизировано', {
      timeout: 15000,
    })
  }
  await login(p, true)
  await p.evaluate(() => (document.documentElement.style.fontSize = '22.5px'))
  await expect(p.locator('html')).toHaveCSS('font-size', '22.5px')
  await audit(p, info, 'signed-in')
  await tap(p, 'Продукты')
  await tap(p, 'Свой продукт')
  await p
    .getByLabel('Название', { exact: true })
    .fill('Длинное название продукта с добавками')
  const nums = p.locator('dialog .fields input[type=number]')
  for (const [i, v] of [140, 10, 4, 16].entries())
    await nums.nth(i).fill(String(v))
  await audit(p, info, 'nutrients')
  await tap(p, 'Сохранить продукт')
  await tap(p, 'Добавить Длинное название продукта с добавками')
  await expect(p.locator('.ingredient')).toBeVisible()
  await audit(p, info, 'custom-saved')
  await tap(p, 'Сохранить в дневник')
  await tap(p, 'Дневник')
  await expect(p.locator('.entry')).toContainText('Длинное название')
  await expect(p.locator('.sync')).toHaveText('Синхронизировано', {
    timeout: 10000,
  })
  const pc = await browser.newPage({
    baseURL,
    viewport: { width: 1366, height: 900 },
    hasTouch: true,
  })
  try {
    await skipIntro(pc)
    await pc.goto('/', { waitUntil: 'domcontentloaded' })
    await login(pc, false)
    await expect(pc.locator('.entry')).toContainText('Длинное название')
    await pc.locator('.drink').click()
    await expect(pc.locator('.sync')).toHaveText('Синхронизировано', {
      timeout: 12000,
    })
    await p.locator('.sync').tap()
    await expect(p.locator('.water b')).toHaveText('250', { timeout: 12000 })
    await audit(pc, info, 'desktop')
    await audit(p, info, 'synced')
  } finally {
    await pc.close()
  }
})

test('mobile audit wizard and chart controls with separate days', async ({
  page: p,
}, info) => {
  await p.setViewportSize({ width: 320, height: 568 })
  await p.goto('/', { waitUntil: 'domcontentloaded' })
  await expect(p.locator('.setup')).toBeVisible()
  await audit(p, info, 'welcome')
  await p.getByLabel('Пол для расчёта').selectOption('m')
  await p.getByLabel('Возраст').fill('30')
  await p.getByLabel('Рост, см').fill('180')
  await p.getByLabel('Текущий вес, кг').fill('80')
  await p.getByLabel('Ограничения для расчёта').selectOption('none')
  await tap(p, 'Далее')
  await audit(p, info, 'goals')
  await tap(p, 'Далее')
  await tap(p, 'Добавить тренировку')
  await p.getByLabel('Минут за занятие').fill('45')
  for (const day of ['Пн', 'Ср', 'Пт']) await tap(p, day)
  await audit(p, info, 'activity')
  await tap(p, 'Далее')
  await audit(p, info, 'preferences')
  await tap(p, 'Далее')
  await audit(p, info, 'targets')
  await tap(p, 'Применить план')
  await expect(p.locator('dialog')).toHaveCount(0)
  await audit(p, info, 'personal')
  await tap(p, 'Предыдущий день')
  const log = async (weight) => {
    await tap(p, 'Добавить еду')
    await tap(p, 'Текст')
    await p
      .locator('dialog input[placeholder*="150"]')
      .fill('Рис ' + weight + ' г')
    await tap(p, 'Разобрать по справочнику')
    await tap(p, 'Сохранить в дневник')
    await expect(p.locator('.entry')).toHaveCount(1)
  }
  await log(100)
  await tap(p, 'Сегодня')
  await log(200)
  await tap(p, 'Аналитика')
  const reading = p.locator('.chart-reader output')
  await expect(reading).toContainText('260 ккал')
  await tap(p, 'Предыдущее значение')
  await expect(reading).toContainText('130 ккал')
  await tap(p, 'Следующее значение')
  await expect(reading).toContainText('260 ккал')
  await p.locator('.chart').tap({ position: { x: 12, y: 25 } })
  await expect(reading).toContainText('130 ккал')
  for (const period of ['День', 'Месяц', 'Год']) {
    await tap(p, period)
    await expect(reading).toContainText('260 ккал')
    await audit(p, info, period)
  }
})
