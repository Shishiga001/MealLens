export function goalText(t) {
  return {
    lose: [
      t('Снижение веса', 'Weight loss'),
      t(
        'Умеренный дефицит и постепенное снижение веса.',
        'A moderate deficit for gradual weight loss.',
      ),
    ],
    preserve: [
      t('Снижение жировой массы', 'Fat loss'),
      t(
        'Меньший дефицит и больше белка для сохранения мышц.',
        'Smaller deficit and more protein to help retain muscle.',
      ),
    ],
    muscle: [
      t('Набор мышечной массы', 'Muscle gain'),
      t(
        'Небольшой профицит и белок для силовых тренировок.',
        'Small surplus with protein to support strength training.',
      ),
    ],
    gain: [
      t('Набор общего веса', 'Weight gain'),
      t(
        'Постепенное увеличение энергии за счёт всех макронутриентов.',
        'Gradual energy increase across all macros.',
      ),
    ],
    maintain: [
      t('Поддержание веса', 'Maintenance'),
      t(
        'Ориентир на текущий расход энергии и стабильный вес.',
        'Match your expenditure to keep weight stable.',
      ),
    ],
    recomp: [
      t('Рекомпозиция тела', 'Body recomposition'),
      t(
        'Энергия около поддержания, акцент на белок и силовые нагрузки. Следите и за объёмами.',
        'Near maintenance, with more protein and resistance training. Track measurements too.',
      ),
    ],
    sport: [
      t('Спортивная работоспособность', 'Sports performance'),
      t(
        'Больше энергии из углеводов для тренировок и восстановления.',
        'Focus on carbohydrate availability for training and recovery.',
      ),
    ],
    custom: [
      t('Своя цель', 'Custom targets'),
      t(
        'Задайте калории и БЖУ вручную с проверкой баланса.',
        'Enter calories and macros with a balance check.',
      ),
    ],
    diary: [
      t('Только дневник', 'Tracking only'),
      t('Без расчёта калорийной цели.', 'No calculated energy target.'),
    ],
  }
}
export function reasonText(t, key) {
  return {
    data: t(
      'Для пересмотра нужны 3 полные недели на этом плане. Каждую неделю отмечайте вес хотя бы 4 раза и питание хотя бы 5 дней.',
      'A review needs 3 complete weeks on this plan, each with at least 4 weigh-ins and 5 days of food logs.',
    ),
    manual: t(
      'Автоподбор для этой цели отключён.',
      'Automatic suggestions are off for this goal.',
    ),
    reached: t(
      'Средний вес близок к цели или уже прошёл её. Пересмотрите план поддержания.',
      'Average weight is near or past your target. Review maintenance.',
    ),
    review: t(
      'Перепроверьте замеры, нагрузку и параметры плана со специалистом. Коррекция не предлагается.',
      'Review measurements, training and settings with a professional before changing intake.',
    ),
    adherence: t(
      'Пока питание заметно отличается от плана. Сначала проверьте полноту записей и размеры порций.',
      'Intake differs from the plan. Check portions and log coverage first.',
    ),
    coverage: t(
      'Недостаточно полных записей питания. Проверьте дни с единственным приёмом и низким итогом.',
      'Food logs look incomplete. Review days with a single meal and a low total.',
    ),
    missingActivity: t(
      'Не хватает данных о нагрузке. Каждую неделю отмечайте шаги хотя бы 4 дня или длительность тренировок все 7 дней. В день отдыха укажите 0 минут.',
      'More activity data is needed. Each week log steps on at least 4 days or training minutes on all 7 days. Enter 0 minutes on rest days.',
    ),
    activity: t(
      'Изменилось число шагов или время тренировок. Сначала уточните активность в профиле.',
      'Steps or training time have changed considerably. Review your activity setting first.',
    ),
    steady: t(
      'Устойчивого отклонения от цели пока нет. Продолжайте наблюдение.',
      'No persistent deviation from the target yet. Keep tracking.',
    ),
    adjust: t(
      'Два недельных изменения подряд отклоняются от цели в одну сторону при регулярном соблюдении плана.',
      'Two consecutive weekly changes depart from the goal in the same direction despite consistent logging and adherence.',
    ),
  }[key]
}
export const restriction = (t) =>
  t(
    'Стандартный расчёт доступен с 19 до 78 лет в пределах проверяемых параметров. При беременности, кормлении или медицинских ограничениях используйте дневник без целей и обсудите питание со специалистом.',
    'Standard estimates cover ages 19–78 within supported ranges. For pregnancy, breastfeeding or medical restrictions use tracking only and discuss intake with a care professional.',
  )
