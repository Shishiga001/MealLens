import { packageFromOFF } from '../src/packaging.js'

const fields =
  'product_name,nutriments,ingredients_text,brands,nutrition_data_per,product_quantity_unit,serving_size,serving_quantity,serving_quantity_unit'

// One retry for a failed read. Never retry a rate limit or a missing product.
export async function lookupBarcode(code, contact, request = fetch) {
  const url =
    'https://world.openfoodfacts.org/api/v3/product/' +
    code +
    '?fields=' +
    fields
  const headers = {
    'User-Agent': 'MealLens/1.0.1 (' + (contact || 'localhost') + ')',
  }
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const r = await request(url, {
        headers,
        signal: AbortSignal.timeout(6000),
      })
      if (!r.ok) {
        await r.body?.cancel()
        if ([404, 429].includes(r.status)) return { status: r.status }
        if (r.status < 500 || r.headers.has('retry-after')) break
        continue
      }
      const { product } = await r.json()
      if (!product?.product_name) return { status: 404 }
      return { status: 200, product: packageFromOFF(product, code) }
    } catch {
      // Transport failures and truncated responses can be transient.
    }
  }
  return { status: 503 }
}
