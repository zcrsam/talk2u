// Conversation list store — session-persisted, real data only.
// Tracks convos visited this session: partner, messages, last message, status.

const KEY = 'talk2u_convos'
const ACTIVE_KEY = 'talk2u_active_convo'
const listeners = new Set()

function load() {
  try { return JSON.parse(sessionStorage.getItem(KEY)) || [] } catch { return [] }
}

let convos = load() // [{ id, partner, mode, messages[], lastText, lastTs, status, unread }]

export function getActiveConvoId() {
  try { return sessionStorage.getItem(ACTIVE_KEY) } catch { return null }
}
export function setActiveConvoId(id) {
  try {
    if (id) sessionStorage.setItem(ACTIVE_KEY, id)
    else sessionStorage.removeItem(ACTIVE_KEY)
  } catch {}
}

function persist() {
  try { sessionStorage.setItem(KEY, JSON.stringify(convos.slice(0, 50))) } catch {}
  listeners.forEach((fn) => { try { fn(convos) } catch {} })
}

export function onConvos(fn) {
  listeners.add(fn)
  fn(convos)
  return () => listeners.delete(fn)
}

export function getConvos() { return convos }
export function getConvo(id) { return convos.find((c) => c.id === id) }

export function upsertConvo(id, patch) {
  const i = convos.findIndex((c) => c.id === id)
  if (i >= 0) convos[i] = { ...convos[i], ...patch }
  else convos.unshift({ id, partner: null, mode: 'random', messages: [], lastText: '', lastTs: Date.now(), status: 'active', unread: 0, ...patch })
  convos.sort((a, b) => (b.lastTs || 0) - (a.lastTs || 0))
  persist()
}

export function recordMessage(id, msg) {
  const c = convos.find((x) => x.id === id)
  if (!c) return
  // strip large image data from persisted history (sessionStorage ~5MB cap)
  const keepImage = msg.image && msg.image.length <= 40000
  const stored = {
    ...msg,
    image: keepImage ? msg.image : null,
    text: msg.image && !keepImage && !msg.text ? '[Photo]' : msg.text,
  }
  c.messages = [...(c.messages || []), stored].slice(-60)
  c.lastText = msg.image ? '📷 Photo' : msg.text
  c.lastTs = msg.ts || Date.now()
  if (!msg.mine) c.unread = (c.unread || 0) + 1
  persist()
}

export function markRead(id) {
  const c = getConvo(id)
  if (c && c.unread) { c.unread = 0; persist() }
}

export function setConvoStatus(id, status) {
  const c = getConvo(id)
  if (c) { c.status = status; if (status !== 'active') setActiveConvoId(null); persist() }
}

export function clearConvos() {
  convos = []
  setActiveConvoId(null)
  persist()
}
