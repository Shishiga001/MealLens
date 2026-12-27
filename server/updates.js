// One server process per diary. Only wake the other sessions of this account.
// A reconnect checks the committed cursor before waiting for a notification.
import {transaction} from './db.js'
import {z} from 'zod'

const waiting = new Map()
const position = z.int().nonnegative()
export function announce(uid, sender) {
  for (const listener of waiting.get(uid) || []) {
    if(listener.token !== sender) listener.finish(true)
  }
}

export async function watch(req,res){
  const uid=req.user.id
  const cursor=position.parse(req.body.cursor)
  const listeners=waiting.get(uid) || new Set()
  if(listeners.size>=24)return res.sendStatus(429)
  if(res.destroyed)return
  const listener={token:req.token,finish}
  waiting.set(uid,listeners)
  listeners.add(listener)
  const timer=setTimeout(()=>finish(false),25000)
  function cleanup(){
    clearTimeout(timer)
    res.off('close',cleanup)
    listeners.delete(listener)
    if(!listeners.size)waiting.delete(uid)
  }
  function finish(changed){
    if(!listeners.has(listener))return
    cleanup()
    if(!res.destroyed)res.json({changed})
  }
  res.once('close',cleanup)
  try {
    const [account]=await transaction(q=>q('SELECT cursor FROM accounts WHERE id=?',uid))
    if(!account || account.cursor>cursor)finish(true)
  } catch(error) {
    if(!listeners.has(listener))return
    cleanup()
    throw error
  }
}
