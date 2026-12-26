// talk2u websocket client — singleton connection + pub/sub + profile storage

const listeners = new Map() // type -> Set<fn>
let ws = null
let connecting = null

// Backend base URL — empty in dev (Vite proxies /ws + /api), set via VITE_API_URL in prod
export const API_URL = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '')
export function apiUrl(path) { return `${API_URL}${path}` }

export const convoInfo = new Map() // convoId -> { partner, caller, mode }
export let myId = null
export function setMyId(id) { myId = id }

function emit(type, data) {
  listeners.get(type)?.forEach((fn) => { try { fn(data) } catch (e) { console.error(e) } })
  listeners.get('*')?.forEach((fn) => { try { fn(type, data) } catch {} })
}

export function on(type, fn) {
  if (!listeners.has(type)) listeners.set(type, new Set())
  listeners.get(type).add(fn)
  return () => listeners.get(type)?.delete(fn)
}

export function connect() {
  if (ws && ws.readyState <= 1) return Promise.resolve(ws)
  if (connecting) return connecting
  connecting = new Promise((resolve, reject) => {
    const wsUrl = API_URL
      ? `${API_URL.replace(/^http/, 'ws')}/ws`
      : `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`
    ws = new WebSocket(wsUrl)
    ws.onopen = () => { connecting = null; resolve(ws) }
    ws.onerror = (e) => { connecting = null; reject(e) }
    ws.onclose = () => { ws = null; emit('closed', {}) }
    ws.onmessage = (ev) => {
      let msg
      try { msg = JSON.parse(ev.data) } catch { return }
      if (msg.type === 'joined' && msg.userId) setMyId(msg.userId)
      if (msg.type === 'matched' && msg.convoId) {
        convoInfo.set(msg.convoId, { partner: msg.partner, caller: msg.caller, mode: msg.mode })
      }
      emit(msg.type, msg)
    }
  })
  return connecting
}

export function send(obj) {
  if (ws && ws.readyState === 1) ws.send(JSON.stringify(obj))
}

export function disconnect() {
  ws?.close()
  ws = null
}

// ---- profile (sessionStorage, survives refresh within tab) ----
const KEY = 'talk2u_profile'
export function getProfile() {
  try { return JSON.parse(sessionStorage.getItem(KEY)) } catch { return null }
}
export function setProfile(p) {
  sessionStorage.setItem(KEY, JSON.stringify(p))
}
export function clearProfile() { sessionStorage.removeItem(KEY) }
