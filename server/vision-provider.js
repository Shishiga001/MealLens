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
  if (!r.ok) throw Object.assign(Error('AI ' + r.status), { status: r.status })
  return r
}
