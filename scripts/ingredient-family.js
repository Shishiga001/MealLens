const groups = [
  ['chicken', 'chicken breast', 'drumstick', 'chicken thigh', 'chicken leg'],
  ['beef', 'steak', 'beef patty', 'ground beef'],
  ['broccoli', 'broccoli florets'],
  ['eggs', 'egg', 'scrambled eggs', 'boiled egg', 'fried egg', 'omelet'],
  ['white rice', 'rice', 'brown rice', 'country rice'],
  ['tomatoes', 'tomato', 'cherry tomatoes', 'cherry tomato'],
  ['cucumber', 'cucumbers'],
  ['nuts', 'mixed nuts'],
  [
    'mixed greens',
    'lettuce',
    'romaine',
    'arugula',
    'green leaf lettuce',
    'green leafy vegetables',
    'mixed greens salad',
  ],
  [
    'bell peppers',
    'bell pepper',
    'red pepper',
    'red bell pepper',
    'green bell pepper',
  ],
  ['bread', 'toast'],
  ['berries', 'mixed berries'],
  ['spinach (raw)', 'spinach'],
  ['fish', 'salmon', 'tilapia', 'cod'],
  ['cheese', 'cheddar', 'mozzarella', 'parmesan'],
  ['potatoes', 'potato', 'potato pieces'],
  ['mushroom', 'mushrooms', 'white mushrooms'],
  ['honeydew melons', 'honeydew melon', 'honeydew'],
  ['olive oil', 'oil'],
  ['olives', 'black olives', 'green olives'],
  ['bacon', 'bacon strips'],
  ['cabbage', 'red cabbage'],
  ['peas', 'green peas'],
  ['chickpeas', 'garbanzo beans'],
]
export function family(s) {
  let word = s
    .toLowerCase()
    .replace(
      /\b(boiled|cooked|raw|grilled|diced|roast|roasted|baked|chopped|steamed|fresh|sliced|pan-fried|fried|firm|slices|pieces|whole|chunks|wedges|florets|prepared|atlantic|crushed|lean)\b/g,
      '',
    )
    .replace(/\(\)|,/g, '')
    .trim()
    .replace(/\s+/g, ' ')
  word = groups.find((g) => g.includes(word))?.[0] || word
  return word.replace(/ies$/, 'y').replace(/es$/, 'e').replace(/s$/, '')
}
