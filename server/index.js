import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { WebSocketServer } from 'ws'
import { randomUUID } from 'node:crypto'

const __dirname = fileURLToPath(new URL('.', import.meta.url))
const PORT = process.env.PORT || 3001
const CLIENT_DIST = join(__dirname, '..', 'client', 'dist')

// ---------- state ----------
const users = new Map()        // id -> user
const conversations = new Map() // id -> convo
const reports = []
let totalMatches = 0

const GENDERS = new Set(['male', 'female', 'other', 'undisclosed'])
const AGE_GROUPS = new Set(['13-17', '18+'])
const LOOKING_FOR = new Set(['girls', 'boys', 'anyone'])
const MODES = new Set(['random', 'name', 'interest'])
const MAX_MSG_LEN = 1000
const MSG_RATE = 15        // messages per window
const MSG_WINDOW_MS = 10_000

const server = createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`)

  if (url.pathname === '/api/stats') {
    const available = [...users.values()].filter((u) => u.status === 'available').length
    res.writeHead(200, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' })
    res.end(JSON.stringify({ online: users.size, available, matches: totalMatches }))
    return
  }

  // static client (production build)
  try {
    let path = url.pathname === '/' ? '/index.html' : url.pathname
    const file = join(CLIENT_DIST, path)
    if (!file.startsWith(CLIENT_DIST)) throw new Error('nope')
    const data = await readFile(file)
    const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json' }
    res.writeHead(200, { 'Content-Type': types[extname(file)] || 'application/octet-stream' })
    res.end(data)
  } catch {
    try {
      const data = await readFile(join(CLIENT_DIST, 'index.html'))
      res.writeHead(200, { 'Content-Type': 'text/html' })
      res.end(data)
    } catch {
      res.writeHead(404); res.end('Not found — run `npm run dev` in client/ for development')
    }
  }
})

const wss = new WebSocketServer({ server, path: '/ws' })

function send(ws, obj) {
  if (ws.readyState === 1) ws.send(JSON.stringify(obj))
}
function sendTo(user, obj) { if (user?.ws) send(user.ws, obj) }
function broadcast(obj, exceptId) {
  for (const u of users.values()) if (u.id !== exceptId) sendTo(u, obj)
}
function broadcastPresence() {
  const online = users.size
  const available = [...users.values()].filter((u) => u.status === 'available').length
  broadcast({ type: 'presence', online, available, matches: totalMatches })
}

// ---------- helpers ----------
function norm(s) { return String(s || '').trim().toLowerCase() }

function genderMatches(pref, gender) {
  if (!pref || pref === 'anyone') return true
  if (pref === 'girls') return gender === 'female'
  if (pref === 'boys') return gender === 'male'
  return true
}

// A searching user can still be matched if their own search would accept us.
function searchCompatible(user, candidate) {
  if (candidate.status !== 'searching' || !candidate.lastSearch) return true
  const s = candidate.lastSearch
  if (s.mode === 'name') return norm(s.targetName) === norm(user.name)
  if (s.mode === 'interest') return [...user.interests].some((i) => candidate.interests.has(i))
  return true // random accepts anyone
}

function eligible(user, candidate) {
  if (!candidate || candidate.id === user.id) return false
  if (candidate.status !== 'available' && candidate.status !== 'searching') return false
  if (!searchCompatible(user, candidate)) return false
  if (user.blocked.has(candidate.id) || candidate.blocked.has(user.id)) return false
  // brief cooldown so "next stranger" doesn't instantly rematch the same person
  if (user.cooldown?.id === candidate.id && Date.now() < user.cooldown.until) return false
  // age-group safety: minors only match minors; never cross-match
  if (user.ageGroup !== candidate.ageGroup) return false
  // mutual gender preference (each side's "who would you like to talk to")
  if (!genderMatches(user.lookingFor, candidate.gender)) return false
  if (!genderMatches(candidate.lookingFor, user.gender)) return false
  return true
}

function scoreCandidate(user, candidate, mode, targetName) {
  if (mode === 'name') {
    if (norm(candidate.name) !== norm(targetName)) return -1
  } else if (mode === 'interest') {
    const shared = [...user.interests].filter((i) => candidate.interests.has(i)).length
    if (shared === 0) return -1
    return shared * 10 + Math.random()
  }
  // interest overlap is a priority bonus in every mode
  const shared = [...user.interests].filter((i) => candidate.interests.has(i)).length
  return shared * 10 + Math.random()
}

function findMatch(user) {
  const s = user.lastSearch
  if (!s) return null
  const candidates = [...users.values()]
    .filter((c) => eligible(user, c))
    .map((c) => ({ c, score: scoreCandidate(user, c, s.mode, s.targetName) }))
    .filter((x) => x.score >= 0)
    .sort((a, b) => b.score - a.score)
  return candidates.length ? candidates[0].c : null
}

function createConversation(a, b, mode) {
  const id = randomUUID()
  const convo = {
    id,
    a: a.id,
    b: b.id,
    mode,
    callerId: a.id, // the searching user initiates the WebRTC offer
    messages: [],
    createdAt: Date.now(),
  }
  conversations.set(id, convo)
  totalMatches++
  for (const u of [a, b]) {
    u.status = 'chatting'
    u.convoId = id
    // keep lastSearch so "next stranger" can re-run the same search
  }
  sendTo(a, { type: 'matched', convoId: id, partner: { id: b.id, name: b.name, ageGroup: b.ageGroup, gender: b.gender, interests: [...b.interests] }, caller: true, mode })
  sendTo(b, { type: 'matched', convoId: id, partner: { id: a.id, name: a.name, ageGroup: a.ageGroup, gender: a.gender, interests: [...a.interests] }, caller: false, mode })
  broadcastPresence()
  return convo
}

function rematchAll() {
  // repeatedly match waiting searchers (a match frees/consumes availability)
  for (let i = 0; i < 10; i++) {
    const searcher = [...users.values()].find((u) => u.status === 'searching')
    if (!searcher) break
    const match = findMatch(searcher)
    if (!match) break
    createConversation(searcher, match, searcher.lastSearch?.mode || 'random')
  }
}

function endChat(user, next = false) {
  const convo = conversations.get(user.convoId)
  if (!convo) return
  const partnerId = convo.a === user.id ? convo.b : convo.a
  const partner = users.get(partnerId)

  conversations.delete(convo.id)
  user.convoId = null
  if (partner) {
    partner.convoId = null
    partner.status = 'available'
    sendTo(partner, { type: 'partner_left', reason: next ? 'next' : 'end' })
  }

  if (next && user.lastSearch) {
    user.cooldown = { id: partnerId, until: Date.now() + 30_000 }
    user.status = 'searching'
    sendTo(user, { type: 'searching', mode: user.lastSearch.mode, targetName: user.lastSearch.targetName })
    rematchAll()
  } else {
    user.status = 'available'
    user.lastSearch = null
    broadcastPresence()
    rematchAll()
  }
}

function cleanupUser(user) {
  if (user.convoId) {
    const convo = conversations.get(user.convoId)
    if (convo) {
      const partnerId = convo.a === user.id ? convo.b : convo.a
      const partner = users.get(partnerId)
      conversations.delete(convo.id)
      if (partner) {
        partner.convoId = null
        partner.status = 'available'
        sendTo(partner, { type: 'partner_left', reason: 'disconnect' })
      }
    }
  }
  users.delete(user.id)
  broadcastPresence()
  rematchAll()
}

// ---------- websocket ----------
wss.on('connection', (ws) => {
  let user = null
  const msgLog = []

  const throttleOk = () => {
    const now = Date.now()
    while (msgLog.length && now - msgLog[0] > MSG_WINDOW_MS) msgLog.shift()
    if (msgLog.length >= MSG_RATE) return false
    msgLog.push(now)
    return true
  }

  ws.on('message', (raw) => {
    let msg
    try { msg = JSON.parse(raw) } catch { return }
    if (!throttleOk()) { send(ws, { type: 'error', message: 'Slow down.' }); return }

    switch (msg.type) {
      case 'join': {
        const name = String(msg.name || '').trim().slice(0, 24)
        if (name.length < 2) { send(ws, { type: 'error', message: 'Name must be at least 2 characters.' }); return }
        const gender = GENDERS.has(msg.gender) ? msg.gender : 'undisclosed'
        const ageGroup = AGE_GROUPS.has(msg.ageGroup) ? msg.ageGroup : '18+'
        const lookingFor = LOOKING_FOR.has(msg.lookingFor) ? msg.lookingFor : 'anyone'
        const interests = new Set(
          (Array.isArray(msg.interests) ? msg.interests : [])
            .map((i) => String(i).toLowerCase().slice(0, 30)).slice(0, 10)
        )

        if (user) {
          // re-join on the same socket: refresh profile, keep identity
          Object.assign(user, { name, gender, ageGroup, lookingFor, interests })
          send(ws, { type: 'joined', userId: user.id, name: user.name })
          return
        }

        user = {
          id: randomUUID(), ws, name, gender, ageGroup, lookingFor, interests,
          status: 'available', convoId: null, lastSearch: null,
          blocked: new Set(), msgCount: 0,
        }
        users.set(user.id, user)
        send(ws, { type: 'joined', userId: user.id, name: user.name })
        broadcastPresence()
        break
      }

      case 'search': {
        if (!user || user.status === 'chatting') return
        const mode = MODES.has(msg.mode) ? msg.mode : 'random'
        const targetName = String(msg.targetName || '').trim().slice(0, 40)
        if (mode === 'name' && targetName.length < 2) {
          send(ws, { type: 'error', message: 'Enter a name to search for.' }); return
        }
        if (mode === 'interest' && user.interests.size === 0) {
          send(ws, { type: 'error', message: 'Pick at least one interest.' }); return
        }
        user.status = 'searching'
        user.lastSearch = { mode, targetName, ts: Date.now() }
        send(ws, { type: 'searching', mode, targetName })
        rematchAll()
        broadcastPresence()
        break
      }

      case 'cancel_search': {
        if (user?.status === 'searching') {
          user.status = 'available'
          user.lastSearch = null
          send(ws, { type: 'search_cancelled' })
          broadcastPresence()
        }
        break
      }

      case 'message': {
        const convo = user && conversations.get(user.convoId)
        if (!convo) return
        const text = String(msg.text || '').slice(0, MAX_MSG_LEN).trim()
        const image = typeof msg.image === 'string' && msg.image.startsWith('data:image/') && msg.image.length <= 700_000 ? msg.image : null
        if (!text && !image) return
        const entry = { from: user.id, name: user.name, text, image, ts: Date.now() }
        convo.messages.push(entry)
        if (convo.messages.length > 200) convo.messages.shift()
        const partnerId = convo.a === user.id ? convo.b : convo.a
        const partner = users.get(partnerId)
        sendTo(partner, { type: 'message', ...entry })
        break
      }

      case 'history': {
        const convo = user && conversations.get(user.convoId)
        if (convo) send(ws, { type: 'history', messages: convo.messages })
        break
      }

      case 'typing': {
        const convo = user && conversations.get(user.convoId)
        if (!convo) return
        const partnerId = convo.a === user.id ? convo.b : convo.a
        sendTo(users.get(partnerId), { type: 'typing', name: user.name })
        break
      }

      case 'next': {
        if (user?.status === 'chatting') endChat(user, true)
        break
      }

      case 'end': {
        if (user?.status === 'chatting') endChat(user, false)
        break
      }

      case 'rtc': {
        // WebRTC signaling relay (offer/answer/ice) — opaque payload
        const convo = user && conversations.get(user.convoId)
        if (!convo || !msg.data) return
        const partnerId = convo.a === user.id ? convo.b : convo.a
        sendTo(users.get(partnerId), { type: 'rtc', data: msg.data })
        break
      }

      case 'report': {
        if (!user) return
        const convo = user.convoId ? conversations.get(user.convoId) : null
        const partnerId = convo ? (convo.a === user.id ? convo.b : convo.a) : null
        const reported = partnerId ? users.get(partnerId) : null
        reports.push({
          id: randomUUID(), reporter: user.name, reported: reported?.name || 'unknown',
          reason: String(msg.reason || '').slice(0, 200), details: String(msg.details || '').slice(0, 1000),
          convoId: convo?.id || null, ts: Date.now(),
        })
        send(ws, { type: 'report_received' })
        break
      }

      case 'block': {
        if (!user) return
        const targetId = String(msg.userId || '')
        const target = users.get(targetId)
        if (!target) return
        user.blocked.add(targetId)
        target.blocked.add(user.id)
        if (user.convoId) endChat(user, false)
        else if (user.status === 'searching') { user.status = 'available'; user.lastSearch = null; broadcastPresence() }
        send(ws, { type: 'blocked' })
        break
      }
    }
  })

  ws.on('close', () => { if (user) cleanupUser(user) })
  ws.on('error', () => { if (user) cleanupUser(user) })
})

// expire stale idle sessions (30 min without any message)
setInterval(() => {
  const now = Date.now()
  for (const u of users.values()) {
    // presence ping keeps connection alive implicitly; close sockets idle > 30m
    if (u.ws && now - (u.lastSeen || now) > 30 * 60_000) u.ws.terminate()
  }
}, 60_000)

server.listen(PORT, () => {
  console.log(`talk2u server listening on http://localhost:${PORT} (ws: /ws)`)
})
