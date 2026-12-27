import { Capacitor, CapacitorHttp } from '@capacitor/core'

export const nativeIOS = Capacitor.getPlatform() === 'ios'

export async function nativeApi(path, body, signal) {
  const configured = import.meta.env.VITE_MEALLENS_API_ORIGIN
  if (!configured) throw Error('MealLens iOS API URL is not configured')
  const url = new URL(configured)
  if (url.protocol !== 'https:' || url.origin !== configured || !/^[a-z][a-z0-9-]*$/.test(path))
    throw Error('Invalid MealLens iOS API endpoint')
  signal?.throwIfAborted()
  const timeout = path === 'watch' ? 35000 : 95000
  // Native URLSession retains the server's secure, HttpOnly session cookie.
  // Never save or expose that cookie in JavaScript/localStorage.
  const response = await CapacitorHttp.request({
    url: url.origin + '/api/' + path,
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: url.origin },
    data: body,
    responseType: 'json',
    connectTimeout: timeout,
    readTimeout: timeout,
    disableRedirects: true,
  })
  signal?.throwIfAborted()
  if (response.status < 200 || response.status >= 300)
    throw Object.assign(Error(), { status: response.status })
  return response.data
}
