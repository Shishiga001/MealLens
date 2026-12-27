<div align="center">

<img src="docs/brand/meallens-banner.svg" alt="MealLens · Nutrition diary" width="100%">

**Дневник питания, который помогает видеть больше.**

Распознавай блюда по фото, отслеживай калории и КБЖУ, управляй питанием в соответствии со своими целями.

[![Release](https://img.shields.io/github/v/release/Shishiga001/MealLens?style=flat-square&color=21573f)](https://github.com/Shishiga001/MealLens/releases/latest)
[![License](https://img.shields.io/github/license/Shishiga001/MealLens?style=flat-square&color=21573f)](LICENSE)
[![Build & tests](https://github.com/Shishiga001/MealLens/actions/workflows/checks.yml/badge.svg)](https://github.com/Shishiga001/MealLens/actions/workflows/checks.yml)
[![Node.js](https://img.shields.io/badge/Node.js-24%2B-21573f?style=flat-square)](https://nodejs.org/)
[![PWA](https://img.shields.io/badge/Platform-PWA-21573f?style=flat-square)](#компьютер-и-телефон)

[English](README.md) · **Русский**

[**Последний релиз**](https://github.com/Shishiga001/MealLens/releases/latest) · [Быстрый запуск](#быстрый-запуск) · [Возможности](#возможности) · [Сообщить об ошибке](https://github.com/Shishiga001/MealLens/issues)

</div>

## Компьютер и телефон

<div align="center">
  <a href="docs/screenshots/desktop.png"><img src="docs/screenshots/desktop.png" alt="MealLens на компьютере — калории, КБЖУ, вода и приёмы пищи" width="71%"></a>
  <a href="docs/screenshots/iphone.png"><img src="docs/screenshots/iphone.png" alt="MealLens на телефоне" width="25%"></a>
  <p><sub>Интерфейс ПК и телефона с демонстрационными данными. Нажми на скриншот, чтобы увеличить.</sub></p>
</div>

MealLens — открытый дневник питания с возможностью локального запуска. Добавляй еду по фото или вручную, проверяй состав и вес порций и веди учёт в одном месте.

## Возможности

| | Функция | Что она даёт |
|---|---|---|
| 📷 | **Распознавание еды** | До пяти ракурсов блюда, уточняющие вопросы, проверка и редактирование ингредиентов и порций. |
| 🍽️ | **Дневник питания** | Приёмы пищи, вода, вес и замеры, повтор сохранённых блюд и избранное. |
| 🎯 | **Персональные цели** | Расчёт дневного КБЖУ с учётом профиля, активности и цели: похудение, поддержание веса, набор мышечной массы и другие. |
| 🔎 | **Каталог продуктов** | Поиск USDA, штрихкоды Open Food Facts, анализ этикеток и собственные рецепты. |
| 📊 | **Аналитика и планирование** | Отслеживание калорий и нутриентов, динамика веса, меню и список покупок. |
| 🔄 | **Офлайн и синхронизация** | PWA на ПК и телефоне, офлайн-дневник, синхронизация через настроенный сервер, экспорт JSON и CSV. |

## Как работает фотоанализ

**1. Сфотографируй** блюдо с одного или нескольких ракурсов → **2. Уточни** спорные ингредиенты и порции → **3. Проверь** оценку калорий и КБЖУ → **4. Сохрани** в дневник.

Распознавание выполняется локальной моделью Qwen3-VL через llama.cpp. Пищевая ценность определяется по справочникам, а оценку можно скорректировать перед сохранением. Для локального запуска платный ИИ API не нужен. Результаты измерений и их методика доступны в [отчёте о точности](docs/accuracy10.md).

## Быстрый запуск

> Нужен Node.js 24 LTS или новее и современный браузер. Релиз содержит исходники, а не готовый установщик.

Скачай [последний релиз](https://github.com/Shishiga001/MealLens/releases/latest) и распакуй **Source code (zip)** либо клонируй репозиторий:

```bash
git clone https://github.com/Shishiga001/MealLens.git
cd MealLens
npm ci
npm run build
npm start
```

Открой **http://127.0.0.1:4173**.

<details>
<summary><strong>Подключить локальное распознавание (Windows x64)</strong></summary>

После установки зависимостей и сборки приложения выполни в PowerShell вместо `npm start`:

```powershell
.\scripts\setup-ai.ps1
npm.cmd run launch
```

Обычная установка скачивает модель 4B (около 3 ГБ). Для компактной модели 2B передай скрипту параметр `-Compact`. Для других ОС и дополнительных настроек см. [полную инструкцию](GUIDE.ru.md#установка-с-нуля).

</details>

<details>
<summary><strong>Установить на телефон</strong></summary>

MealLens работает как PWA. Для доступа с телефона и синхронизации аккаунта настрой доступный HTTPS-сервер. Открой его адрес в браузере телефона и выбери «На экран Домой» / «Установить приложение».

[Подробная инструкция по развёртыванию](docs/cloud.md).

</details>

## Документация

| Раздел | Содержание |
|---|---|
| [Полное руководство](GUIDE.ru.md) | Установка, локальные модели, использование и настройки |
| [Архитектура](docs/ARCHITECTURE.md) | Устройство приложения, данные и приватность |
| [Оценка точности](docs/accuracy10.md) | Методика и результаты тестирования |
| [Развёртывание](docs/cloud.md) | Сервер, доступ с телефона и синхронизация |
| [Обновление и резервные копии](docs/v10.md) | Как перенести и сохранить данные |
| [История изменений](CHANGELOG.md) | Что менялось в версиях |

## Технологии

React · Vite · Node.js · SQLite / PostgreSQL · PWA · Qwen3-VL / llama.cpp

## Участие в проекте

Есть идеи, предложения или нашёл ошибку? [Создай Issue](https://github.com/Shishiga001/MealLens/issues). Pull requests приветствуются.

Для проверки изменений выполни `npm test` и `npm run build`.

## Лицензия

Оригинальный код MealLens распространяется по [GNU GPL-3.0-only](LICENSE). Лицензии сторонних компонентов и источников данных указаны в [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

<div align="center">
  <sub>MealLens · Открытый дневник питания</sub>
</div>
