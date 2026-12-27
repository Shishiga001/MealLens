import { openDB } from 'idb'
import { useSyncExternalStore } from 'react'
import { nativeIOS, nativeApi } from './native-api.js'
const db = await openDB('nutriq', 1, {
  upgrade(db) {
    db.createObjectStore('accounts')
    db.createObjectStore('photos')
  },
})
const channel =
  typeof BroadcastChannel !== 'undefined'
    ? new BroadcastChannel('nutriq')
    : null
const session = () => JSON.parse(localStorage.getItem('session') || 'null')
const key = () => session()?.id || 'guest'
const empty = () => ({ cursor: 0, records: {} })
const listeners = new Set()
let snapshot,
  status = session() ? 'loading' : '',
  working = false,
  syncRequested = false,
  leaving = false
function emit(state = snapshot?.state) {
  snapshot = { state, user: session(), status }
  for (const fn of listeners) fn()
}
async function refresh() {
  const id = key(),
    state = await db.get('accounts', id)
  if (id === key()) emit(state || empty())
}
await refresh()
if (channel) channel.onmessage = refresh
window.addEventListener('storage', (e) => {
  if (e.key === 'session') location.reload()
})
export const useStore = () =>
  useSyncExternalStore(
    (fn) => {
      listeners.add(fn)
      return () => listeners.delete(fn)
    },
    () => snapshot,
  )
async function mutate(fn, id = key()) {
  const tx = db.transaction('accounts', 'readwrite')
  const state = (await tx.store.get(id)) || empty()
  if (id !== key()) {
    await tx.done
    return
  }
  fn(state)
  await tx.store.put(state, id)
  await tx.done
  if (key() === id) emit(state)
  channel?.postMessage(id)
}
export async function api(path, body, signal) {
  if (nativeIOS) return nativeApi(path, body, signal)
  const res = await fetch('/api/' + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: signal ?? AbortSignal.timeout(path === 'ai' ? 95000 : 20000),
  })
  if (!res.ok) throw Object.assign(Error(), { status: res.status })
  return res.json()
}
export const uuid = () => crypto.randomUUID()
export async function save(...updates) {
  const logged = !!session()
  await mutate(({ records }) => {
    for (const [id, data] of updates) {
      if (JSON.stringify(data).length > 120000) throw Error('size')
      const prev = records[id]
      records[id] = {
        ...prev,
        rev: prev?.rev || 0,
        op: logged ? uuid() : null,
        data,
      }
    }
  })
  void sync()
}
export async function resolve(id, local) {
  await mutate(({ records }) => {
    const r = records[id]
    if (r.conflict)
      records[id] = local
        ? { data: r.data, rev: r.conflict.rev, op: uuid() }
        : r.conflict
  })
  void sync()
}
let watchController
function stopWatching(){
  watchController?.abort()
  watchController=null
}
async function watchUpdates(uid){
  if(watchController || document.hidden || !navigator.onLine || leaving || uid!==key() || status!=='ok')return
  const controller=new AbortController()
  watchController=controller
  const timeout=setTimeout(()=>controller.abort(),35000)
  let changed=false
  try{
    const cursor=snapshot.state.cursor
    const response=await api('watch',{uid,cursor},controller.signal)
    changed=response.changed
  }catch(error){
    // A standard sync on focus, reconnect or the periodic timer also recovers a broken watch.
    if(error.status!==401)return
    changed=true
  }finally{
    clearTimeout(timeout)
    if(watchController===controller)watchController=null
  }
  if(controller.signal.aborted || leaving || key()!==uid || document.hidden)return
  if(changed)void sync()
  else void watchUpdates(uid)
}

export async function sync() {
  const uid = session()?.id
  if (!uid || leaving) return
  // An online event or a save can arrive while a previous request is still failing.
  // Coalesce those notifications into one pass after this request settles.
  if (working) {
    syncRequested = true
    return
  }
  syncRequested = false
  working = true
  try {
    for (let pass = 0; pass < 50; pass++) {
      const { cursor, records } = (await db.get('accounts', uid)) || empty()
      const changes = Object.entries(records)
        .filter(([, r]) => r.op && !r.conflict)
        .slice(0, 20)
        .map(([id, r]) => ({ id, op: r.op, base: r.rev, data: r.data }))
      const result = await api('sync', { uid, cursor, changes })
      if (key() !== uid || leaving) return
      status = result.more ? 'loading' : 'ok'
      let pending
      await mutate((s) => {
        for (const [i, answer] of result.replies.entries()) {
          const { id, op, base } = changes[i],
            r = s.records[id]
          if (!r || r.rev !== base) continue
          if (answer.conflict) {
            r.conflict = answer.conflict
            continue
          }
          r.rev = answer.rev
          if (r.op === op) delete r.op
        }
        for (const row of result.rows) {
          const r = s.records[row.id]
          if (r && r.rev >= row.rev) continue
          if (r?.op) r.conflict = row
          else s.records[row.id] = row
        }
        s.cursor = Math.max(s.cursor, result.cursor)
        pending = Object.values(s.records).some((r) => r.op && !r.conflict)
      }, uid)
      if (!result.more && !pending) break
    }
  } catch (e) {
    status = e.status === 401 ? 'expired' : 'offline'
    emit()
  } finally {
    working = false
    if(status==='expired')stopWatching()
    if (syncRequested && status !== 'expired' && key() === uid && !leaving)
      void sync()
    else void watchUpdates(uid)
  }
}
export async function auth(login, password, register) {
  const user = await api('auth', { login, password, register })
  if (register) {
    const tx = db.transaction(['accounts', 'photos'], 'readwrite')
    const acc = tx.objectStore('accounts')
    const photos = tx.objectStore('photos')
    const guest = await acc.get('guest')
    if (guest) {
      for (const r of Object.values(guest.records)) r.op = uuid()
      await acc.put(guest, user.id)
      await acc.delete('guest')
      for (const k of await photos.getAllKeys())
        if (k.startsWith('guest:')) {
          await photos.put(
            await photos.get(k),
            k.replace('guest:', user.id + ':'),
          )
          await photos.delete(k)
        }
    }
    await tx.done
  }
  localStorage.setItem('session', JSON.stringify(user))
  location.reload()
}
export const photo = (id) => db.get('photos', key() + ':' + id)
export const putPhoto = (id, url) =>
  url
    ? db.put('photos', url, key() + ':' + id)
    : db.delete('photos', key() + ':' + id)
async function removePhotos(store, uid) {
  const prefix = uid + ':'
  for (const k of await store.getAllKeys())
    if (k.startsWith(prefix)) await store.delete(k)
}
export async function purgePhotos() {
  const tx = db.transaction('photos', 'readwrite')
  await removePhotos(tx.store, key())
  await tx.done
}
export async function leave(password) {
  const uid = key()
  if (password) await api('delete', { uid, password })
  else if (session() && status !== 'expired') await api('logout', { uid })
  leaving = true
  stopWatching()
  const tx = db.transaction(['accounts', 'photos'], 'readwrite')
  await removePhotos(tx.objectStore('photos'), uid)
  await tx.objectStore('accounts').delete(uid)
  await tx.done
  if (key() === uid) localStorage.removeItem('session')
  location.reload()
}
window.addEventListener('pagehide',stopWatching)
window.addEventListener('offline',stopWatching)
window.addEventListener('online', sync)
window.addEventListener('focus', sync)
window.addEventListener('pageshow', (e) => {
  if (e.persisted) void sync()
})
document.addEventListener('visibilitychange', () => {
  if (document.hidden)stopWatching()
  else void sync()
})
setInterval(() => {
  if (!document.hidden) void sync()
}, 20000)
void sync()
export async function restoreMissing(rows) {
  const logged = !!session()
  let count = 0
  await mutate(({ records }) => {
    for (const [id, data] of rows) {
      if (records[id]?.data || records[id]?.conflict) continue
      records[id] = {
        data,
        rev: records[id]?.rev || 0,
        op: logged ? uuid() : null,
      }
      count++
    }
  })
  void sync()
  return count
}
export async function undoEntry(entry, history) {
  const logged = !!session()
  await mutate(({ records }) => {
    if (records[entry.id]?.data || !records[history]?.data?.deleted)
      throw Error('changed')
    for (const [id, data] of [
      [entry.id, entry],
      [history, null],
    ]) {
      records[id] = { ...records[id], data, op: logged ? uuid() : null }
    }
  })
  void sync()
}
async function expireDrafts() {
  const prefix = key() + ':draft:'
  for (const k of await db.getAllKeys('photos')) {
    if (!k.startsWith(prefix)) continue
    const draft = await db.get('photos', k)
    if (draft?.at < Date.now() - 86400000) await db.delete('photos', k)
  }
}
void expireDrafts()
setInterval(expireDrafts, 3600000)
