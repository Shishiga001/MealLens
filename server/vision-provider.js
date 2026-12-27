// Local requests stay on llama.cpp; the hosted instance uses a fixed free model.
export async function complete({
  endpoint,
  cloud,
  mode,
  format,
  images,
  prompt,
  signal,
}) {
  const key = cloud && process.env.OPENROUTER_API_KEY
  if (cloud && !key) throw Error('Cloud vision is not configured')
  const body = {
    temperature: 0,
    max_tokens: 1100,
    messages: [
      {
        role: 'user',
        content: [
          ...images.map((url) => ({ type: 'image_url', image_url: { url } })),
          { type: 'text', text: prompt },
        ],
      },
    ],
    response_format: {
      type: 'json_schema',
      json_schema: { name: mode, schema: format },
    },
  }
  if (cloud)
    Object.assign(body, {
      model: 'nvidia/nemotron-3.5-super-vl:free',
      reasoning: { enabled: false },
      provider: {
        require_parameters: true,
        data_collection: 'deny',
        max_price: { prompt: 0, completion: 0, image: 0, request: 0 },
      },
    })
  const r = await fetch(
    cloud
      ? 'https://openrouter.ai/api/v1/chat/completions'
      : endpoint + '/v1/chat/completions',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(cloud ? { Authorization: 'Bearer ' + key } : {}),
      },
      redirect: 'error',
      signal,
      body: JSON.stringify(body),
    },
  )
  if (!r.ok) {
    let category = 'upstream'
    if (cloud) {
      // Only record fixed diagnostic categories; never log a user prompt, photo, or key.
      const error = await r.json().catch(() => ({}))
      const msg = String(error.error?.message || '').toLowerCase()
      if (/data policy|data collection|privacy|zero data retention/.test(msg)) category = 'privacy'
      else if (/max_price|maximum price|pricing/.test(msg)) category = 'price-filter'
      else if (/no endpoints|no providers|no available|not found/.test(msg)) category = 'unavailable'
      else if (/schema|response_format|unsupported parameter|invalid parameter/.test(msg)) category = 'format'
      else if (r.status === 401 || r.status === 403) category = 'credentials'
      else if (r.status === 429) category = 'rate-limit'
      else if (r.status === 402) category = 'credits'
    }
    throw Object.assign(Error('AI ' + r.status), { status: r.status, category })
  }
  return r
}
