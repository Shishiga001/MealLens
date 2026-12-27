<div align="center">

<img src="docs/brand/meallens-banner.svg" alt="MealLens · Nutrition diary" width="100%">

**A smarter food diary for everyday nutrition.**

Analyze meals from photos, track calories and macros, and adjust your nutrition to your goals.

[![Release](https://img.shields.io/github/v/release/Shishiga001/MealLens?style=flat-square&color=21573f)](https://github.com/Shishiga001/MealLens/releases/latest)
[![License](https://img.shields.io/github/license/Shishiga001/MealLens?style=flat-square&color=21573f)](LICENSE)
[![Build & tests](https://github.com/Shishiga001/MealLens/actions/workflows/checks.yml/badge.svg)](https://github.com/Shishiga001/MealLens/actions/workflows/checks.yml)
[![Node.js](https://img.shields.io/badge/Node.js-24%2B-21573f?style=flat-square)](https://nodejs.org/)
[![PWA](https://img.shields.io/badge/Platform-PWA-21573f?style=flat-square)](#desktop--mobile)

**English** · [Русский](README.ru.md)

[**Download latest release**](https://github.com/Shishiga001/MealLens/releases/latest) · [Quick start](#quick-start) · [Features](#features) · [Report an issue](https://github.com/Shishiga001/MealLens/issues)

</div>

## Desktop & mobile

<div align="center">
  <a href="docs/screenshots/desktop.png"><img src="docs/screenshots/desktop.png" alt="MealLens desktop dashboard with calories, macros, water and meals" width="71%"></a>
  <a href="docs/screenshots/iphone.png"><img src="docs/screenshots/iphone.png" alt="MealLens mobile diary" width="25%"></a>
  <p><sub>Desktop and mobile views with demo data. Click either screenshot to enlarge.</sub></p>
</div>

MealLens is a self-hostable, offline-capable nutrition tracker. Start with a photo or add food manually, review the ingredients and portion sizes, and keep everything in one diary.

## Features

| | Feature | What it does |
|---|---|---|
| 📷 | **AI food recognition** | Analyze up to five photos of the same meal, answer clarification questions, review and edit ingredients and portions. |
| 🍽️ | **Food diary** | Log meals, water, weight and measurements. Reuse past meals and favorites. |
| 🎯 | **Personal goals** | Calculate daily calorie and macro targets from profile, activity and goals, including weight loss, maintenance and muscle gain. |
| 🔎 | **Food database** | Search USDA FoodData Central, scan barcodes via Open Food Facts, read nutrition labels and create recipes. |
| 📊 | **Progress & planning** | Track calories and nutrients, review trends, plan meals and generate a shopping list. |
| 🔄 | **Offline & sync** | Install as a PWA on desktop and phone, keep an offline diary and sync through a configured server. Export JSON and CSV. |

## How photo analysis works

**1. Capture** one or several views of a meal → **2. Clarify** uncertain ingredients and portions → **3. Review** estimated calories and macros → **4. Save** to your diary.

Local recognition uses Qwen3-VL through llama.cpp. Food values are matched against nutrition databases; estimates are editable before saving. No paid AI API is required for the local setup. For an objective view of current performance, see the [benchmark and methodology](docs/accuracy10.md).

## Quick start

> Node.js 24 LTS or newer and a modern browser are required. The release includes source code, not a standalone installer.

Download the [latest release](https://github.com/Shishiga001/MealLens/releases/latest) and extract **Source code (zip)**, or clone this repository:

```bash
git clone https://github.com/Shishiga001/MealLens.git
cd MealLens
npm ci
npm run build
npm start
```

Open **http://127.0.0.1:4173**.

<details>
<summary><strong>Enable local photo recognition (Windows x64)</strong></summary>

After installing dependencies and building the app, run the following in PowerShell instead of `npm start`:

```powershell
.\scripts\setup-ai.ps1
npm.cmd run launch
```

The standard setup downloads the 4B model (about 3 GB). For a more compact 2B setup, pass `-Compact` to the setup script. See the [complete model and installation guide](GUIDE.ru.md#установка-с-нуля) for other operating systems and options.

</details>

<details>
<summary><strong>Use MealLens on your phone</strong></summary>

The app works as an installable progressive web app. Configure a reachable HTTPS server for phone access and account sync. Then open the server URL on your phone and use Add to Home Screen / Install app.

See [cloud deployment and synchronization](docs/cloud.md).

</details>

## Documentation

| Guide | Description |
|---|---|
| [Full user guide (RU)](GUIDE.ru.md) | Detailed setup, local models, usage and troubleshooting |
| [Architecture](docs/ARCHITECTURE.md) | Application structure, data and privacy |
| [Recognition benchmark](docs/accuracy10.md) | Evaluation methods and results |
| [Deployment](docs/cloud.md) | Server, connectivity and synchronization |
| [Updates & backups](docs/v10.md) | Upgrade and data backup instructions |
| [Changelog](CHANGELOG.md) | Release history |

## Under the hood

React · Vite · Node.js · SQLite / PostgreSQL · PWA · Qwen3-VL / llama.cpp

## Contributing

Have an idea or found a bug? [Open an issue](https://github.com/Shishiga001/MealLens/issues). Pull requests are welcome.

For development and verification, run `npm test` and `npm run build`.

## License

MealLens original code is licensed under [GNU GPL-3.0-only](LICENSE). Third-party licenses and data attribution are listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

<div align="center">
  <sub>MealLens · Open-source nutrition tracking</sub>
</div>
