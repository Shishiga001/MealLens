const cues = {
  preparation:
    /сыро|сырая|сырой|туш[её]|запеч|кляр|паниров|вар[её]|жарен|грил|на пару|\b(raw|uncooked|steamed|boiled|grilled|cooked|roasted|stewed|fried|baked|battered|breaded)\b/i,
  poultry: /кури|куря|грудк|индей|индюш|цыпл|chicken|turkey/i,
  oil: /масл|без жир|на сух|oil|butter|air.?fri|boil|steam|варён|варен|на пару/i,
  sauce: /соус|заправ|майонез|кетчуп|ранч|sauce|dressing|mayo|ketchup|ranch/i,
  plate: /диаметр|diameter|\d\s*(см|cm)/i,
  weight: /\d\s*(г|g|kg|кг|oz|мл|ml)|вес|масс[ау]|weigh/i,
}

export function mentioned(kind, text) {
  if (kind === 'rice')
    return /(?:рис|rice).{0,14}\d+\s*(?:г|g)|\d+\s*(?:г|g)\s*(?:рис|rice)/i.test(
      text,
    )
  if (kind === 'total')
    return (
      cues.plate.test(text) ||
      /(?:порци|всего|общ[ийая]+ вес|total|portion).{0,18}\d+\s*(?:г|g)/i.test(
        text,
      )
    )
  return !!cues[kind]?.test(text)
}

// Require an explicit total. Ingredient weights must not rescale the entire dish.
export function statedTotal(text) {
  const match =
    /(?:общий\s+вес|общая\s+масса|вес\s+порции|всего|total(?:\s+weight)?|net\s+weight)\s*[:=–-]?\s*(\d{1,5}(?:[.,]\d)?)\s*(?:г(?:рамм(?:ов|а)?)?|g(?:rams?)?)(?=\s*(?:$|[,.;!]))/i.exec(
      text,
    )
  const grams = Number(match?.[1].replace(',', '.'))
  return grams > 0 && grams <= 20000 ? grams : undefined
}
