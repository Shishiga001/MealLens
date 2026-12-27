export function validCode(code) {
  if (
    typeof code !== 'string' ||
    !/^(?:\d{8}|\d{12,14})$/.test(code) ||
    /^0+$/.test(code)
  )
    return false
  let sum = 0
  for (let i = 0; i < code.length; i++)
    sum += Number(code[code.length - 1 - i]) * (i % 2 ? 3 : 1)
  return sum % 10 === 0
}

export function perHundred(values, grams = 100, kj = false) {
  if (!(grams > 0 && grams <= 20000)) return null
  const n = values.map((v, i) =>
    v === '' || v == null
      ? null
      : (Number(v) * 100) / grams / (kj && i === 0 ? 4.184 : 1),
  )
  if (
    n.length < 4 ||
    n.some((v, i) =>
      v == null
        ? i < 4
        : !Number.isFinite(v) ||
          v < 0 ||
          v > (i === 0 ? 950 : i <= 6 ? 100 : 100000),
    )
  )
    return null
  if (n[1] + n[2] + n[3] > 103) return null
  return n
}

export function packageFromOFF(p, code) {
  const num = (v) =>
    (typeof v === 'number' || (typeof v === 'string' && v.trim())) &&
    Number.isFinite(+v) &&
    +v >= 0
      ? +v
      : null
  const volume =
    /^100\s*ml$/i.test(p.nutrition_data_per) ||
    [p.product_quantity_unit, p.serving_quantity_unit].some((unit) =>
      /^(?:ml|cl|dl|l)$/i.test(unit),
    ) ||
    /\d\s*(?:ml|cl|dl|l|мл|л)(?![a-zа-я])/i.test(p.serving_size || '')
  const column = (suffix) =>
    [
      'energy-kcal',
      'proteins',
      'fat',
      'carbohydrates',
      'fiber',
      'sugars',
      'salt',
    ].map((k) => num(p.nutriments?.[k + '_' + suffix]))
  const n = volume ? [] : column('100g')
  const serving = volume ? [] : column('serving')
  const grams = volume ? null : num(p.serving_quantity)
  return {
    name: [p.product_name, p.brands].filter(Boolean).join(' · ').slice(0, 160),
    n,
    serving,
    grams: grams > 0 && grams <= 20000 ? grams : null,
    ingredients: p.ingredients_text?.slice(0, 1800),
    source: 'Open Food Facts · ODbL',
    code,
    volume,
  }
}
