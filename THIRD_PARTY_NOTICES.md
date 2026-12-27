# Сторонние компоненты / Third-party notices

Лицензия GPL-3.0-only относится к оригинальному программному коду MealLens. Сторонние материалы сохраняют свои собственные лицензии и уведомления. The GPL-3.0-only license applies to MealLens's original code; third-party materials retain their own licenses and notices.

| Компонент / Component | Источник и условия / Source and terms |
| --- | --- |
| USDA FoodData Central (SR Legacy, апрель 2018), `src/usda.json` | [USDA FoodData Central](https://fdc.nal.usda.gov/), [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). Отфильтрованные и переведённые записи; см. [архитектуру](docs/ARCHITECTURE.md). |
| Nutrition5k / Calorie Lens, данные и результаты оценки в `docs/results/` | [Nutrition5k, Thames et al., CVPR 2021](https://github.com/google-research-datasets/nutrition5k), [Calorie Lens dataset](https://huggingface.co/datasets/shalev396/calorie-lens-data), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Выборка, обработка и расчёт метрик MealLens описаны в [отчёте](docs/accuracy10.md). Исходные фотографии полного набора не включены. |
| Open Food Facts | [Open Food Facts](https://world.openfoodfacts.org/data), [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Доступ к данным через API; исходная база не включена. См. [архитектуру](docs/ARCHITECTURE.md). |
| Onest | [SIL Open Font License 1.1](public/Onest-LICENSE.txt). |
| Gradle Wrapper | [Gradle](https://github.com/gradle/gradle), [Apache-2.0](https://www.apache.org/licenses/LICENSE-2.0). |
| JavaScript и мобильные зависимости / JavaScript and mobile dependencies | Версии и объявленные лицензии npm-пакетов зафиксированы в [package-lock.json](package-lock.json). Сохраняйте лицензии и уведомления соответствующих пакетов при их распространении. |
| llama.cpp и модели Qwen | Загружаются отдельно; их собственные условия применяются независимо от лицензии MealLens. Ссылки находятся в [инструкции установки](GUIDE.ru.md#установка-с-нуля). |

