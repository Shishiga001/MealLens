import React, { useEffect, useState } from 'react'
import { Download, Smartphone, RefreshCw, Check, WifiOff } from 'lucide-react'
import { version } from '../package.json'
import { useApp, Button } from './ui'
import { nativeIOS } from './native-api.js'
let promptEvent
let justInstalled = false
let registration
const sw = navigator.serviceWorker
const standalone = matchMedia('(display-mode: standalone)')
const installed = () =>
  nativeIOS || justInstalled || standalone.matches || navigator.standalone === true
const signal = () => window.dispatchEvent(new Event('nutriq-device'))
window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault()
  promptEvent = event
  signal()
})
window.addEventListener('appinstalled', () => {
  justInstalled = true
  promptEvent = null
  signal()
})
if (!nativeIOS && import.meta.env.PROD && sw)
  registration = sw
    .register('/sw.js', { updateViaCache: 'none' })
    .catch(() => null)

async function status(repair = false) {
  if (nativeIOS) return 'ready'
  if (!registration || !sw) return 'unavailable'
  const reg = await registration
  if (!reg) return 'unavailable'
  const active = reg.active
  if (!active) return 'waiting'
  return new Promise((resolve) => {
    const channel = new MessageChannel()
    const finish = (state) => {
      clearTimeout(timer)
      channel.port1.close()
      resolve(state)
    }
    const timer = setTimeout(() => finish('waiting'), repair ? 15000 : 3500)
    channel.port1.onmessage = ({ data }) =>
      finish(
        data.release !== version ? 'new' : data.ready ? 'ready' : 'partial',
      )
    try {
      active.postMessage(repair ? 'nutriq-repair' : 'nutriq-status', [
        channel.port2,
      ])
    } catch {
      finish('waiting')
    }
  })
}

export function Device() {
  const { t } = useApp()
  const [state, set] = useState('waiting')
  const [, refresh] = useState(0)
  const [notice, notify] = useState('')
  const [busy, wait] = useState(false)
  const ios =
    /iphone|ipad|ipod/i.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  const android = /android/i.test(navigator.userAgent)
  useEffect(() => {
    let active = true
    const inspect = () => {
      refresh((x) => x + 1)
      status().then((s) => active && set(s))
    }
    inspect()
    sw?.ready.then(() => {
      if (active) inspect()
    })
    window.addEventListener('nutriq-device', inspect)
    sw?.addEventListener('controllerchange', inspect)
    standalone.addEventListener?.('change', inspect)
    return () => {
      active = false
      window.removeEventListener('nutriq-device', inspect)
      sw?.removeEventListener('controllerchange', inspect)
      standalone.removeEventListener?.('change', inspect)
    }
  }, [])
  const messages = {
    ready: t('Офлайн-дневник готов', 'Diary ready offline'),
    waiting: t('Проверяем офлайн-доступ', 'Checking offline availability'),
    new: t('Доступно обновление', 'Update ready'),
    partial: t(
      'Часть файлов отсутствует. Подключитесь к сети и нажмите «Проверить обновления».',
      'Some files are missing. Go online and tap Check for updates.',
    ),
    unavailable: t(
      'Офлайн-режим недоступен. Проверьте HTTPS и настройки браузера.',
      'Offline mode unavailable. Check HTTPS and browser settings.',
    ),
  }
  const launch = async () => {
    const event = promptEvent
    if (!event) return
    promptEvent = null
    try {
      await event.prompt()
      await event.userChoice
    } catch {
    } finally {
      refresh((x) => x + 1)
    }
  }
  return (
    <div className="device-card">
      <div className="row">
        <Smartphone size={19} />
        <b>MealLens · {version}</b>
        {!nativeIOS && <Button
          className="textbtn icon"
          disabled={busy}
          icon={RefreshCw}
          title={t('Проверить обновления', 'Check for updates')}
          onClick={async () => {
            wait(true)
            notify('')
            try {
              const reg = await registration
              if (!reg) {
                set('unavailable')
                return
              }
              if (!navigator.onLine) {
                notify('error')
                return
              }
              await reg.update()
              const next = await status(true)
              set(next)
              if (next === 'ready' && !reg.installing && !reg.waiting)
                notify('checked')
            } catch {
              notify('error')
            } finally {
              wait(false)
            }
          }}
        />}
      </div>
      <small role="status">
        {state === 'ready' ? <Check size={16} /> : <WifiOff size={16} />}
        {messages[state]}
      </small>
      {state !== 'new' && (notice || busy) && (
        <small aria-live="polite">
          {busy
            ? t('Проверяем файлы…', 'Checking files…')
            : notice === 'error'
              ? t(
                  'Не удалось проверить обновления. Проверьте соединение.',
                  'Could not check for updates. Check your connection.',
                )
              : state === 'ready'
                ? t('Установлена последняя версия', 'App is up to date')
                : null}
        </small>
      )}
      {state === 'new' && (
        <Button onClick={() => location.reload()}>
          {t('Обновить приложение', 'Reload app')}
        </Button>
      )}
      {!installed() && promptEvent && (
        <Button icon={Download} onClick={launch}>
          {t('Установить MealLens', 'Install MealLens')}
        </Button>
      )}
      <details>
        <summary>
          {installed()
            ? t('Приложение установлено', 'App installed')
            : t('Как установить MealLens', 'How to install MealLens')}
        </summary>
        {!installed() && (
          <p>
            {ios
              ? t(
                  'В Safari откройте «Поделиться» и выберите «На экран Домой». Если есть переключатель «Открывать как веб-приложение», включите его.',
                  'In Safari tap Share, then Add to Home Screen. Enable Open as Web App if offered.',
                )
              : android
                ? t(
                    'В Chrome откройте меню ⋮ и выберите «Добавить на главный экран» или «Установить приложение».',
                    'Open the Chrome menu and choose Add to Home screen or Install app.',
                  )
                : t(
                    'Откройте сайт в Edge или Chrome. Нажмите значок установки в адресной строке или выберите установку в меню браузера.',
                    'Open this site in Edge or Chrome. Use the install icon in the address bar or the browser menu.',
                  )}
          </p>
        )}
        <p>
          {t(
            'Для работы на другом устройстве войдите в тот же аккаунт на том же сайте. Дождитесь синхронизации при открытом приложении. Фото и черновики остаются на устройстве.',
            'Use the same account and site on each device. Keep MealLens open until sync finishes. Photos and drafts stay on this device.',
          )}
        </p>
      </details>
    </div>
  )
}
