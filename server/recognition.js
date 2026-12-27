import { labels } from '../src/labels.js'
import portions from '../src/portions.json' with { type: 'json' }

// Generic descriptions yield reviewable suggestions, never invented nutrient values.
const aliases = [
  [/chicken drumsticks?/, 173612],
  [/chicken legs?/, 173617],
  [/ground beef|minced beef/, 171794, 174030],
  [/pork tenderloin/, 167905],
  [/tilapia/, 175177, 175176],
  [/\bcod\b/, 171956],
  [/canned tuna|tuna in water/, 173709],
  [/fried tofu/, 172451],
  [/\bbarley\b/, 170285],
  [/bulgur/, 170287],
  [/millet/, 168871],
  [/white beans?/, 175203],
  [/pinto beans?/, 175200],
  [/yellow squash/, 168465, 168464],
  [/butternut squash/, 169296],
  [/\bbeets?\b|beetroot/, 169146],
  [/radish/, 169276],
  [/celery/, 169988],
  [/parsley/, 170416],
  [/\bdill\b/, 172233],
  [/\bpita\b/, 172816],
  [/\bnaan\b/, 171845],
  [/\bpecans?\b/, 170182],
  [/\bcashews?\b/, 170162],
  [/pistachio/, 170184],
  [/chia seeds?/, 170554],
  [/sesame seeds?/, 170150],
  [/pine nuts?/, 170591],
  [/flax ?seeds?/, 169414],
  [/pumpkin seeds?/, 169415],
  [/sunflower seeds?/, 170562],
  [/red pepper/, 170108],
  [
    /\bchicken (?:breast|fillet)s?\b|^chicken$|(?:roast\w*|grilled|fried|baked|cooked|steamed|raw|diced|shredded) chicken$/,
    171477,
    171077,
  ],
  [/chicken thighs?/, 172388],
  [/salmon/, 175168, 175167],
  [/turkey breast/, 171496, 171098],
  [/shrimp|prawns?/, 175180],
  [/sirloin steak|beef steak|grilled steak/, 174693],
  [/bacon/, 168322, 168277],
  [/scrambled eggs?/, 172187],
  [/omele[t]+e?/, 172185],
  [/fried eggs?|sunny.side/, 173423],
  [/\beggs?\b/, 173424, 171287],
  [/brown rice/, 169704, 169703],
  [/\brice\b/, 169757, 169756],
  [/quinoa/, 168917, 168874],
  [/buckwheat/, 170686, 170685],
  [/oatmeal|oats/, 173905, 169705],
  [/whole[- ]wheat pasta/, 168910],
  [/pasta|spaghetti|penne|macaroni|fusilli/, 168928, 168927],
  [/couscous/, 169700],
  [/sweet potato/, 168483],
  [/mashed potato/, 168555],
  [/french fries/, 169264],
  [/potato/, 170440, 170026],
  [/broccoli/, 169967, 170379],
  [/cauliflower/, 170397, 169986],
  [/asparagus/, 168390, 168389],
  [/brussels? sprouts?/, 169971],
  [/green beans?|snap beans?/, 169141, 169961],
  [/black beans?/, 173735],
  [/kidney beans?/, 175194],
  [/chickpeas?|garbanzo/, 173757],
  [/edamame/, 168411],
  [/lentils?/, 172421],
  [/green peas?|^peas$/, 170420],
  [/\bcorn\b/, 169999],
  [/tofu/, 172475],
  [/hummus/, 174289],
  [/avocado/, 171705],
  [/tomato/, 170457],
  [/pickles?/, 168558],
  [/cucumber/, 168409],
  [/romaine/, 169247],
  [/iceberg lettuce/, 169248],
  [/lettuce|mixed greens|leafy greens/, 169249],
  [/arugula|rocket/, 169387],
  [/kale/, 168421],
  [/red cabbage/, 169977],
  [/cabbage/, 169975],
  [/green bell pepper/, 170427],
  [/yellow bell pepper/, 169383],
  [/bell peppers?|sweet pepper/, 170108],
  [/green olives?/, 169096],
  [/olives?/, 169094],
  [/garlic/, 169230],
  [/strawberr/, 167762],
  [/blueberr/, 171711],
  [/raspberr/, 167755],
  [/\bgrapes?\b/, 174683],
  [/pineapple/, 169124],
  [/\bapples?\b/, 171688],
  [/watermelon/, 167765],
  [/honeydew/, 169911],
  [/cantaloupe/, 169092],
  [/peaches?|\bpeach\b/, 169928],
  [/bananas?/, 173944],
  [/blackberr/, 173946],
  [/cherr(y|ies)/, 171719],
  [/(^| )oranges?( slices?| wedges?)?$/, 169097],
  [/lemons?/, 167746],
  [/mango/, 169910],
  [/kiwi/, 168153],
  [/pears?/, 167776],
  [/greek yog[hu]+rt/, 171304],
  [/yog[hu]+rt/, 171284],
  [/granola/, 171646],
  [/cheddar/, 170899],
  [/parmesan/, 171247],
  [/feta/, 173420],
  [/mozzarella/, 170845],
  [/bread crumbs|breadcrumbs/, 174928],
  [/whole (?:grain|wheat) bread/, 172688],
  [/rye bread/, 172684],
  [/toast/, 172689],
  [/\bbread\b/, 174924],
  [/peanut butter/, 172470],
  [/peanuts?/, 173806],
  [/walnuts?/, 170187],
  [/almonds?/, 170567],
  [/mayonnaise/, 171009],
  [/ketchup/, 168556],
  [/marinara/, 171192],
]
const direct = new Map(
  Object.entries(labels).flatMap(([id, n]) =>
    n.slice(0, 2).map((s) => [s.toLowerCase(), id]),
  ),
)
const fresh = [
  [/carrots?/, 170393, 170394],
  [/onions?/, 170000, 170001],
  [/mushrooms?/, 169251, 169252],
  [/spinach/, 168462, 168463],
  [/zucchini/, 169291, 169292],
]
const units = {
  173423: 'large',
  173424: 'large',
  171287: 'large',
  168322: 'slice',
  167914: 'slice cooked',
  167755: 'raspberries',
  167762: 'medium',
  171711: 'berries',
  174683: 'grapes',
  170457: 'cherry',
  173944: 'medium',
  171688: 'medium',
}
// Match only whole phrases. A compound description still needs confirmation.
const variants = [
  [/^(?:fresh |peeled )?orange (?:segments?|wedges?|sections?)$/, '169097'],
  [/^(?:sliced ham|ham slices?|slices? of ham)$/, '173864'],
  [/^(?:fresh )?rasberries$/, '167755'],
  [/^(?:sliced |chopped )?green onions?(?: slices?)?$/, '170005'],
  [/^(?:mixed salad greens|green leaf lettuce leaves)$/, '169249'],
  [
    /^(?:sliced grilled steak|sliced cooked steak|grilled steak slices?)$/,
    '174693',
  ],
  [
    /^(?:sliced chicken|sliced cooked chicken|cooked chicken slices?)$/,
    '171477',
  ],
  [/^(?:caesar salad dressing|caesar sauce)$/, '169055'],
]
export function identify(description, extended = false) {
  const s = description.toLowerCase().trim().replace(/\s+/g, ' ')
  const exact = {
    'tortilla chips': 167558,
    'mixed nuts': 168599,
    'green onions': 170005,
    scallions: 170005,
    'mixed greens salad': 169249,
    'green leafy salad': 169249,
    'green leafy vegetables': 169249,
    'soy sauce': 174277,
    'ranch dressing': 173592,
    'italian salad dressing': 171019,
    'peanut butter': 172470,
    'chicken pieces': 171477,
    'chopped chicken': 171477,
    'steamed chicken pieces': 171477,
    'fried green plantains': 168199,
    'cooked eggplant': 169229,
    'boiled eggplant': 169229,
    'pizza slice with cheese': 170317,
    'slice of cheese pizza': 170317,
  }
  if (Object.hasOwn(exact, s)) return String(exact[s])
  if (extended) {
    const variant = variants.find(([pattern]) => pattern.test(s))
    if (variant) return variant[1]
  }
  const directId = direct.get(s)
  if (
    directId &&
    !(
      !extended &&
      [
        '173864',
        '173863',
        '174579',
        '174614',
        '174578',
        '169055',
        '167575',
        '168815',
        '172336',
      ].includes(directId)
    )
  )
    return directId
  if (
    /\b(smoked|dried|candied|juice|jam|sashimi|powder|flour|spreads?|syrup|croutons?|eggplant)\b/.test(
      s,
    )
  )
    return
  if (new Set(s.match(/\b(?:straw|rasp|black|blue)berr(?:ies|y)\b/g)).size > 1)
    return
  if (
    /\b(and|with|or|mix|salad|soup|sandwich|burger|wrap|pizza|curry|cake|juice|roll|sushi|flavored|chips|turkey bacon|fried rice|egg whites?|egg yolks?|rice noodles|green onions?|fried potatoes|chicken wings?|food|colored|like)\b|[+&/]/.test(
      s,
    )
  )
    return
  if (/\b(sauce|dressing|oil|butter)\b/.test(s)) {
    return new Map([
      ['tomato sauce', '171192'],
      ['spaghetti sauce', '171192'],
      ['butter', '173430'],
    ]).get(s)
  }
  const raw = /\b(raw|uncooked|dry|dried)\b/.test(s)
  const cooked =
    /\b(boiled|grilled|baked|steamed|cooked|roasted|sauteed)\b/.test(s)
  if (/chicken/.test(s)) {
    if (/breaded|battered/.test(s)) return '171475'
    if (/fried/.test(s) && !/thigh|leg|drumstick/.test(s)) return '171078'
    if (/stewed/.test(s)) return '171478'
  }
  if (/baked bacon/.test(s)) return '167914'
  if (/potato/.test(s) && /roast|baked/.test(s) && !s.includes('sweet'))
    return '170093'
  if (/green onion|spring onion|scallion/.test(s)) return '170005'
  if (/drumstick|chicken leg/.test(s) && !/roast|baked/.test(s)) return
  if (/yellow squash/.test(s) && !cooked) return '168464'
  const vegetable = fresh.find(([re]) => re.test(s))
  if (vegetable) return String(vegetable[cooked ? 2 : 1])
  const pair = aliases.find(([re]) => re.test(s))
  if (!pair) return
  const id = raw && pair[2] ? pair[2] : pair[1]
  if (
    raw &&
    !pair[2] &&
    /cooked|roast|baked|grilled|fried|boiled/i.test(labels[id][1])
  )
    return
  return String(id)
}

export function recognize(
  data,
  { images = [], plate, note = '', extended = false } = {},
) {
  const seen = new Set(),
    items = []
  for (const x of data.items) {
    const description = x.description.trim()
    const id = identify(description, extended)
    const key = id || description.toLowerCase()
    if (
      !description ||
      seen.has(key) ||
      x.grams <= 0 ||
      /\b(plate|cutlery|packaging|napkin|fork|phone|tray|qr code|screwdriver|knife|utensils?)\b/i.test(
        description,
      )
    )
      continue
    seen.add(key)
    const item = { description, id, grams: x.grams }
    if (images.length) {
      item.clarity =
        !id ||
        x.uncertain ||
        /sliced chicken|cooked steak|mixed salad greens|ham slice|sliced ham/i.test(
          description,
        ) ||
        /mixed nuts|green.*salad|chicken pieces|chopped chicken|green leafy vegetables|yellow squash|ground beef|fried plantain/i.test(
          description,
        ) ||
        /breaded|mixed greens|^chicken$|^rice$|^eggs?$|^bread$|fries|steak|^pasta$|^bacon$|^salmon$|potato|^broccoli$|^cauliflower$|^green beans?$/i.test(
          description,
        )
          ? 'low'
          : direct.has(description.toLowerCase())
            ? 'high'
            : 'medium'
      const unit = units[id]
      const count = x.wholePieces
      if (
        unit &&
        count > 0 &&
        !/\d+\s*(?:g|г)/i.test(note) &&
        (id !== '170457' || /cherry/i.test(description)) &&
        !/chopped|halves|diced|sliced|wedges|chunks/i.test(
          description.replace(/sliced bacon/i, 'bacon'),
        )
      ) {
        const size = portions[id]?.find(([, name]) => name.startsWith(unit))
        if (size) {
          item.count = count
          item.grams = Math.round((10 * count * size[2]) / size[0]) / 10
        }
      }
      if (plate && x.areaPercent > 0 && x.heightCm > 0)
        item.geometry = {
          diameter: plate,
          area: x.areaPercent,
          height: x.heightCm,
          side: images.length >= 2,
        }
    }
    items.push(item)
  }
  return { items }
}
