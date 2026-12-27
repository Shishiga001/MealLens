import fs from 'node:fs'
import { parse } from 'csv-parse'
import { labels } from '../src/labels.js'
const read = (name) =>
  fs
    .createReadStream((process.argv[2] || '.models') + '/' + name + '.csv')
    .pipe(parse({ columns: true, skip_empty_lines: true }))
const ids = [
  1008, 1003, 1004, 1005, 1079, 2000, 1093, 1087, 1089, 1092, 1162, 1114, 1106,
  1178, 1090,
]
const foods = {}
for await (const r of read('food'))
  foods[r.fdc_id] = [r.description, Array(ids.length).fill(null)]
for await (const r of read('food_nutrient')) {
  const i = ids.indexOf(+r.nutrient_id)
  if (i >= 0 && r.amount !== '')
    foods[r.fdc_id][1][i] =
      i === 6 ? Number((+r.amount * 0.0025).toFixed(5)) : +r.amount
}
for (const [id, [, n]] of Object.entries(foods))
  if (n.slice(0, 4).includes(null)) delete foods[id]
for (const id of Object.keys(labels)) if (!foods[id]) throw Error(id)
const portions = {}
for await (const r of read('food_portion')) {
  if (!labels[r.fdc_id] || !r.modifier || !(+r.gram_weight > 0)) continue
  ;(portions[r.fdc_id] ??= []).push([+r.amount, r.modifier, +r.gram_weight])
}
fs.writeFileSync('src/portions.json', JSON.stringify(portions))
console.log(Object.keys(foods).length, foods[171477], foods[169757])
fs.writeFileSync('src/usda.json', JSON.stringify(foods))
fs.writeFileSync(
  'src/common.json',
  JSON.stringify(
    Object.fromEntries(Object.keys(labels).map((id) => [id, foods[id]])),
  ),
)
