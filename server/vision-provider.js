import sharp from 'sharp'
import { setTimeout as delay } from 'node:timers/promises'

// Keep at most two billed images per scan to fit the free token limit. Preserve all five angles as individual
// panels instead of dropping photos or counting the same serving twice.
export async function groqImages(images) {
  if (images.length <= 2) return images
  const size = Math.ceil(images.length / 2)
  const result = []
  for (let i = 0; i < images.length; i += size) {
    if (i + 1 === images.length) {
      result.push(images[i])
      break
    }
    const panels = await Promise.all(
      images.slice(i, i + size).map((url) =>
        sharp(Buffer.from(url.slice(url.indexOf(',') + 1), 'base64'), {
          limitInputPixels: 16000000,
        })
          .resize(640, 640, { fit: 'contain', background: '#ffffff' })
          .jpeg()
          .toBuffer(),
      ),
    )
    const buffer = await sharp({
      create: {
        width: panels.length * 640,
        height: 640,
        channels: 3,
        background: '#ffffff',
      },
    })
      .composite(panels.map((input, j) => ({ input, left: j * 640, top: 0 })))
      .jpeg({ quality: 85 })
      .toBuffer()
    result.push('data:image/jpeg;base64,' + buffer.toString('base64'))
  }
  return result
}

// Local requests stay on llama.cpp; the hosted instance uses Groq.
export async function complete({
  endpoint,
  cloud,
  mode,
  format,
  images,
  prompt,
  signal,
}) {
  const key = cloud && process.env.GROQ_API_KEY
  if (cloud && !key) throw Error('Cloud vision is not configured')
  const views = cloud ? await groqImages(images) : images
  const body = {
    temperature: 0,
    max_tokens: 1100,
    messages: [
      {
        role: 'user',
        content: [
          ...views.map((url) => ({ type: 'image_url', image_url: { url } })),
          {
            type: 'text',
            text:
              prompt +
              (views.length < images.length
                ? ' Some images contain multiple separate side-by-side photos of the same serving; consider every panel once.'
                : ''),
          },
        ],
      },
    ],
    response_format: {
      type: 'json_schema',
      json_schema: { name: mode, schema: format },
    },
  }
  if (cloud) {
    body.model = 'qwen/qwen3.8-27b'
    body.reasoning_effort = 'none'
    body.max_completion_tokens = body.max_tokens
    delete body.max_tokens
  }
  const request = () =>
    fetch(
      cloud
        ? 'https://api.groq.com/openai/v1/chat/completions'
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
  let r = await request()
  // Free Groq quota refills shortly. Retry one 429 within the original timeout,
  // honoring retry-after; never loop or retry a daily/exhausted quota.
  if (cloud && r.status === 429) {
    const header = r.headers.get('retry-after')
    const seconds = header === null ? 30 : Number(header)
    const wait = Number.isFinite(seconds)
      ? seconds * 1000
      : Date.parse(header) - Date.now()
    if (Number.isFinite(wait) && wait >= 0 && wait <= 60000) {
      console.info('meal-ai rate-limit wait', Math.ceil(wait / 1000))
      try {
        await delay(wait + 250, undefined, { signal })
        const next = await request()
        await r.body?.cancel().catch(() => {})
        r = next
      } catch (e) {
        if (!signal?.aborted) throw e
      }
    }
  }
  if (!r.ok) {
    let category = 'upstream'
    if (cloud) {
      // Only record fixed diagnostic categories; never log a user prompt, photo, or key.
      const error = await r.json().catch(() => ({}))
      const msg = String(error.error?.message || '').toLowerCase()
      if (/data policy|data collection|privacy|zero data retention/.test(msg))
        category = 'privacy'
      else if (/max_price|maximum price|pricing/.test(msg))
        category = 'price-filter'
      else if (/no endpoints|no providers|no available|not found/.test(msg))
        category = 'unavailable'
      else if (
        /schema|response_format|unsupported parameter|invalid parameter/.test(
          msg,
        )
      )
        category = 'format'
      else if (r.status === 401 || r.status === 403) category = 'credentials'
      else if (r.status === 429) category = 'rate-limit'
      else if (r.status === 402) category = 'credits'
    }
    throw Object.assign(Error('AI ' + r.status), { status: r.status, category })
  }
  return r
}
