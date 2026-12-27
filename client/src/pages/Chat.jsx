import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams, useLocation, Link } from 'react-router-dom'
import {
  MessageCircle, Dices, Search, Heart, Video, Users, Settings, User,
  LogOut, MoreVertical, Flag, Ban, X,
  ChevronLeft, Search as SearchIcon, Smile, Paperclip, Send,
} from 'lucide-react'
import { connect, send, on, getProfile, clearProfile, disconnect, convoInfo, myId } from '../socket'
import {
  onConvos, getConvos, getConvo, upsertConvo, recordMessage, markRead,
  setConvoStatus, setActiveConvoId, getActiveConvoId, clearConvos,
} from '../chatStore'
import ThemeToggle from '../components/ThemeToggle'

const ICE = [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' }]
const EMOJIS = ['😀','😂','🥰','😎','🤔','😅','👍','👎','🙏','💪','🔥','✨','🎉','❤️','💔','😢','😡','🤝','☕','🍕','🎮','🎵','🌙','⭐','😴','🤫','👋','🙌','💯','🎯']

const NAV = [
  { to: '/chat', icon: MessageCircle, label: 'All Chats' },
  { to: '/setup?mode=random', icon: Dices, label: 'Random Chat' },
  { to: '/setup?mode=name', icon: Search, label: 'Find by Name' },
  { to: '/setup?mode=interest', icon: Heart, label: 'Interest Match' },
  { to: '/setup?mode=video', icon: Video, label: 'Video Chat' },
  { to: '/connections', icon: Users, label: 'Connections' },
  { to: '/settings', icon: Settings, label: 'Settings' },
  { to: '/profile', icon: User, label: 'Profile' },
]

function fmtTime(ts) {
  const d = new Date(ts)
  const today = new Date()
  const sameDay = d.toDateString() === today.toDateString()
  return sameDay
    ? d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : d.toLocaleDateString([], { month: 'short', day: 'numeric' })
}

function fmtDuration(ms) {
  const s = Math.floor(ms / 1000)
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60)
  return h > 0 ? `${h}h ${m}m` : `${m}:${String(s % 60).padStart(2, '0')}`
}

function Avatar({ name, size = 38 }) {
  return (
    <div className="c-avatar" style={{ width: size, height: size, fontSize: size * 0.42 }}>
      {(name || '?')[0].toUpperCase()}
    </div>
  )
}

// ---------- left navigation rail ----------
function SideNav({ onLogout }) {
  const { pathname, search } = useLocation()
  const here = pathname + search
  return (
    <nav className="rail">
      <Link to="/" className="rail-logo" title="MysteryChat — home">MC</Link>
      <div className="rail-items">
        {NAV.map(({ to, icon: Icon, label }) => {
          const active = to === '/chat' ? pathname.startsWith('/chat') : here === to
          return (
            <Link key={label} to={to} className={`rail-item ${active ? 'on' : ''}`} title={label}>
              <Icon size={19} strokeWidth={1.8} />
              <span>{label}</span>
            </Link>
          )
        })}
      </div>
      <div className="rail-foot">
        <ThemeToggle />
        <button className="rail-item rail-logout" onClick={onLogout} title="Log out">
          <LogOut size={19} strokeWidth={1.8} />
          <span>Log out</span>
        </button>
      </div>
    </nav>
  )
}

// ---------- conversation list column ----------
function ConvoList({ convos, activeId, onPick, query, setQuery }) {
  const q = query.trim().toLowerCase()
  const list = convos.filter((c) => !q || (c.partner?.name || '').toLowerCase().includes(q))
  return (
    <aside className="convo-col">
      <div className="convo-head">
        <h2>Chats</h2>
        <Link to="/setup?mode=random" className="convo-new" title="New chat"><Dices size={16} /></Link>
      </div>
      <div className="convo-search">
        <SearchIcon size={14} />
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search conversations" />
      </div>
      <div className="convo-list">
        {list.length === 0 && (
          <div className="convo-empty">
            <MessageCircle size={26} strokeWidth={1.5} />
            <p>No conversations yet.<br />Start a random chat or find someone by name.</p>
          </div>
        )}
        {list.map((c) => (
          <button key={c.id} className={`convo-item ${c.id === activeId ? 'on' : ''}`} onClick={() => onPick(c)}>
            <div className="convo-avatar-wrap">
              <Avatar name={c.partner?.name} size={44} />
              <span className={`presence-dot ${c.status === 'active' ? 'on' : ''}`} />
            </div>
            <div className="convo-meta">
              <div className="convo-top">
                <span className="convo-name">{c.partner?.name || 'Stranger'}</span>
                <span className="convo-time">{c.lastTs ? fmtTime(c.lastTs) : ''}</span>
              </div>
              <div className="convo-bottom">
                <span className="convo-preview">{c.lastText || 'Say hi 👋'}</span>
                {c.unread > 0 && <span className="unread-badge">{c.unread}</span>}
              </div>
            </div>
          </button>
        ))}
      </div>
    </aside>
  )
}

// ---------- right info panel ----------
function InfoPanel({ partner, profile, mode, startedAt, ended, onReport, onBlock, onClose }) {
  const shared = partner?.interests?.length
    ? [...new Set((profile?.interests || []).filter((i) => partner.interests.includes(i)))]
    : []
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    if (!startedAt || ended) return
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [startedAt, ended])

  return (
    <aside className="info-col">
      <div className="info-head">
        <h3>Chat details</h3>
        {onClose && <button className="icon-btn-sm" onClick={onClose}><X size={15} /></button>}
      </div>
      <div className="info-body">
        <div className="info-avatar"><Avatar name={partner?.name} size={72} /></div>
        <h4>{partner?.name || 'Stranger'}</h4>
        <span className={`info-status ${ended ? '' : 'on'}`}>{ended ? 'Disconnected' : 'Online'}</span>
        <span className="info-tag">Stranger chat · {mode || 'random'}</span>
        {startedAt && <span className="info-tag">{fmtDuration(now - startedAt)} together</span>}

        {shared.length > 0 && (
          <div className="info-section">
            <div className="info-label">Shared interests</div>
            <div className="info-chips">
              {shared.map((i) => <span key={i} className="info-chip">{i}</span>)}
            </div>
          </div>
        )}
        {partner?.interests?.length > 0 && shared.length === 0 && (
          <div className="info-section">
            <div className="info-label">Their interests</div>
            <div className="info-chips">
              {partner.interests.map((i) => <span key={i} className="info-chip dim">{i}</span>)}
            </div>
          </div>
        )}

        <div className="info-section info-actions">
          <button className="info-btn" onClick={onReport}><Flag size={14} /> Report</button>
          <button className="info-btn danger" onClick={onBlock}><Ban size={14} /> Block user</button>
        </div>
        <p className="info-note">Only display names are shared. No real names, emails, or IP addresses are visible.</p>
      </div>
    </aside>
  )
}

// ---------- main chat page / messenger shell ----------
export default function Chat() {
  const { convoId } = useParams()
  const location = useLocation()
  const navigate = useNavigate()
  const profile = getProfile()

  const stored = convoId ? getConvo(convoId) : null
  const info = convoInfo.get(convoId) || {}
  const [partner, setPartner] = useState(info.partner || stored?.partner || { name: 'Stranger' })
  const [messages, setMessages] = useState(stored?.messages || [])
  const [text, setText] = useState('')
  const [typing, setTyping] = useState(null)
  const [left, setLeft] = useState(null)
  const [reportOpen, setReportOpen] = useState(false)
  const [reason, setReason] = useState('')
  const [details, setDetails] = useState('')
  const [convos, setConvos] = useState(getConvos())
  const [listQuery, setListQuery] = useState('')
  const [chatQuery, setChatQuery] = useState('')
  const [showChatSearch, setShowChatSearch] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [infoOpen, setInfoOpen] = useState(false)
  const [emojiOpen, setEmojiOpen] = useState(false)
  const [startedAt, setStartedAt] = useState(stored?.startedAt || null)
  const [now, setNow] = useState(Date.now())
  const [attachErr, setAttachErr] = useState('')

  // video state
  const [videoOn, setVideoOn] = useState(!!location.state?.video)
  const [localStream, setLocalStream] = useState(null)
  const [remoteStream, setRemoteStream] = useState(null)
  const [muted, setMuted] = useState(false)
  const [camOff, setCamOff] = useState(false)
  const [videoErr, setVideoErr] = useState('')

  const bodyRef = useRef(null)
  const pcRef = useRef(null)
  const localVideoRef = useRef(null)
  const remoteVideoRef = useRef(null)
  const pendingIce = useRef([])
  const typingTimer = useRef(null)
  const fileRef = useRef(null)
  const convoRef = useRef(convoId)
  convoRef.current = convoId

  const isMinorPair = profile?.ageGroup === '13-17' || partner.ageGroup === '13-17'
  // only the server's active convo is live; everything else opens read-only
  const ended = !!convoId && convoId !== getActiveConvoId()

  // ---------- conversation list subscription ----------
  useEffect(() => onConvos(setConvos), [])

  // ---------- text chat wiring ----------
  useEffect(() => {
    connect()
      .then(() => { if (profile) send({ type: 'join', ...profile }) })
      .catch(() => {})
    if (convoId) send({ type: 'history' })

    const unsubs = [
      on('message', (m) => {
        if (m.convoId && m.convoId !== convoRef.current) return
        const msg = { mine: false, name: m.name, text: m.text, image: m.image, ts: m.ts }
        setMessages((prev) => [...prev, msg])
        setTyping(null)
        if (convoRef.current) {
          recordMessage(convoRef.current, msg)
          markRead(convoRef.current)
        }
      }),
      on('history', (m) => {
        setMessages((m.messages || []).map((x) => ({ mine: x.from === myId, name: x.name, text: x.text, image: x.image, ts: x.ts })))
      }),
      on('typing', (m) => {
        setTyping(m.name)
        clearTimeout(typingTimer.current)
        typingTimer.current = setTimeout(() => setTyping(null), 2500)
      }),
      on('partner_left', (m) => {
        setLeft(m.reason || 'end')
        if (convoRef.current) setConvoStatus(convoRef.current, 'ended')
      }),
      on('matched', (m) => {
        convoInfo.set(m.convoId, { partner: m.partner, caller: m.caller, mode: m.mode })
        upsertConvo(m.convoId, { partner: m.partner, mode: m.mode, status: 'active', startedAt: Date.now() })
        setActiveConvoId(m.convoId)
        setPartner(m.partner)
        setLeft(null)
        setMessages([])
        setRemoteStream(null)
        setStartedAt(Date.now())
        navigate(`/chat/${m.convoId}`, { replace: true })
        send({ type: 'history' })
      }),
      on('rtc', (m) => handleSignal(m.data)),
    ]
    return () => unsubs.forEach((u) => u && u())
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // when route changes to a stored (possibly ended) convo, load its data
  useEffect(() => {
    const c = convoId ? getConvo(convoId) : null
    if (c) {
      setPartner(c.partner || { name: 'Stranger' })
      setMessages(c.messages || [])
      setStartedAt(c.startedAt || null)
      setLeft(null)
      markRead(convoId)
    } else {
      setMessages([]); setPartner({ name: 'Stranger' }); setStartedAt(null); setLeft(null)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [convoId])

  useEffect(() => {
    bodyRef.current?.scrollTo({ top: bodyRef.current.scrollHeight, behavior: 'smooth' })
  }, [messages, typing])

  // duration ticker
  useEffect(() => {
    if (!startedAt || ended) return
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [startedAt, ended])

  const pushLocal = (msg) => {
    setMessages((prev) => [...prev, msg])
    if (convoRef.current) { recordMessage(convoRef.current, msg); markRead(convoRef.current) }
  }

  const sendMsg = (e) => {
    e.preventDefault()
    const t = text.trim()
    if (!t) return
    send({ type: 'message', text: t })
    pushLocal({ mine: true, name: profile?.name || 'You', text: t, ts: Date.now() })
    setText('')
    setEmojiOpen(false)
  }

  const sendImage = (file) => {
    if (!file || !file.type.startsWith('image/')) { setAttachErr('Please choose an image file.'); return }
    if (file.size > 500 * 1024) { setAttachErr('Image too large (max ~500KB).'); return }
    setAttachErr('')
    const reader = new FileReader()
    reader.onload = () => {
      const image = reader.result
      send({ type: 'message', text: '', image })
      pushLocal({ mine: true, name: profile?.name || 'You', text: '', image, ts: Date.now() })
    }
    reader.readAsDataURL(file)
  }

  const onType = (v) => {
    setText(v)
    send({ type: 'typing' })
  }

  const pickConvo = (c) => {
    setListQuery('')
    navigate(`/chat/${c.id}`) // ended convos open read-only
  }

  const nextStranger = () => {
    if (convoRef.current) setConvoStatus(convoRef.current, 'ended')
    send({ type: 'next' })
  }
  const endChat = () => {
    if (convoRef.current) setConvoStatus(convoRef.current, 'ended')
    setActiveConvoId(null)
    send({ type: 'end' })
    setLeft('end')
  }

  const report = (e) => {
    e.preventDefault()
    send({ type: 'report', reason, details })
    setReportOpen(false); setMenuOpen(false)
    setReason(''); setDetails('')
  }

  const block = () => {
    if (!partner.id) return
    if (convoRef.current) setConvoStatus(convoRef.current, 'ended')
    setActiveConvoId(null)
    send({ type: 'block', userId: partner.id })
    setLeft('blocked')
    setMenuOpen(false)
  }

  const logout = () => {
    send({ type: 'end' })
    disconnect()
    clearProfile()
    clearConvos()
    navigate('/')
  }

  // ---------- WebRTC ----------
  const cleanupVideo = () => {
    pcRef.current?.close(); pcRef.current = null
    localStream?.getTracks().forEach((t) => t.stop())
    setLocalStream(null); setRemoteStream(null)
    pendingIce.current = []
  }

  const handleSignal = async (data) => {
    const pc = pcRef.current
    if (!pc) return
    try {
      if (data.description) {
        await pc.setRemoteDescription(new RTCSessionDescription(data.description))
        pendingIce.current.forEach((c) => pc.addIceCandidate(c).catch(() => {}))
        pendingIce.current = []
        if (data.description.type === 'offer') {
          const answer = await pc.createAnswer()
          await pc.setLocalDescription(answer)
          send({ type: 'rtc', data: { description: pc.localDescription } })
        }
      } else if (data.candidate) {
        if (pc.remoteDescription) await pc.addIceCandidate(new RTCIceCandidate(data.candidate))
        else pendingIce.current.push(new RTCIceCandidate(data.candidate))
      }
    } catch (err) { console.error('rtc', err) }
  }

  const startVideo = async () => {
    if (isMinorPair) { setVideoErr('Video chat is disabled for users under 18.'); return }
    setVideoErr('')
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true })
      setLocalStream(stream)
      const pc = new RTCPeerConnection({ iceServers: ICE })
      pcRef.current = pc
      stream.getTracks().forEach((t) => pc.addTrack(t, stream))
      pc.onicecandidate = (e) => {
        if (e.candidate) send({ type: 'rtc', data: { candidate: e.candidate } })
      }
      pc.ontrack = (e) => {
        if (e.streams[0]) setRemoteStream(e.streams[0])
      }
      const info2 = convoInfo.get(convoRef.current) || {}
      if (info2.caller) {
        const offer = await pc.createOffer()
        await pc.setLocalDescription(offer)
        send({ type: 'rtc', data: { description: pc.localDescription } })
      }
      setVideoOn(true)
    } catch {
      setVideoErr('Camera/mic permission denied or unavailable.')
    }
  }

  const stopVideo = () => { cleanupVideo(); setVideoOn(false) }

  useEffect(() => {
    if (localVideoRef.current && localStream) localVideoRef.current.srcObject = localStream
    if (remoteVideoRef.current && remoteStream) remoteVideoRef.current.srcObject = remoteStream
  }, [localStream, remoteStream])

  useEffect(() => () => cleanupVideo(), [])

  useEffect(() => {
    cleanupVideo()
    setRemoteStream(null)
    setTyping(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [convoId])

  const toggleMute = () => {
    const next = !muted
    localStream?.getAudioTracks().forEach((t) => { t.enabled = !next })
    setMuted(next)
  }
  const toggleCam = () => {
    const next = !camOff
    localStream?.getVideoTracks().forEach((t) => { t.enabled = !next })
    setCamOff(next)
  }
  const fullscreen = () => {
    document.getElementById('video-stage')?.requestFullscreen?.().catch(() => {})
  }

  const q = chatQuery.trim().toLowerCase()
  const visibleMessages = q ? messages.filter((m) => (m.text || '').toLowerCase().includes(q)) : messages

  const leftCopy = {
    end: 'Your stranger has ended the chat.',
    next: 'Your stranger has moved on to someone else.',
    disconnect: 'Your stranger has disconnected.',
    blocked: 'User blocked.',
  }[left] || 'Chat ended.'

  const showChat = !!convoId

  return (
    <div className={`shell ${showChat ? 'chat-open' : ''} ${infoOpen ? 'info-open' : ''}`}>
      <SideNav onLogout={logout} />

      <ConvoList convos={convos} activeId={convoId} onPick={pickConvo} query={listQuery} setQuery={setListQuery} />

      {/* center: active chat */}
      <main className="chat-col">
        {!convoId ? (
          <div className="chat-empty">
            <MessageCircle size={40} strokeWidth={1.2} />
            <h2>Select a conversation</h2>
            <p>Or start a new one — random, by name, by interest, or video.</p>
            <div className="chat-empty-actions">
              <Link to="/setup?mode=random" className="btn btn-primary btn-sm">Random chat</Link>
              <Link to="/setup?mode=name" className="btn btn-ghost btn-sm">Find by name</Link>
            </div>
          </div>
        ) : (
          <>
            <div className="chat-topbar">
              <button className="icon-btn-sm mobile-back" onClick={() => navigate('/chat')} title="Back"><ChevronLeft size={18} /></button>
              <Avatar name={partner.name} size={40} />
              <div className="chat-who">
                <h2>{partner.name || 'Stranger'}</h2>
                <span className={ended ? 'dim' : 'live'}>{ended ? 'Disconnected' : 'Connected'} · Stranger chat{startedAt && !ended ? ` · ${fmtDuration(now - startedAt)}` : ''}</span>
              </div>
              <div className="chat-top-actions">
                <button className={`icon-btn-sm ${showChatSearch ? 'on' : ''}`} title="Search in conversation" onClick={() => { setShowChatSearch(!showChatSearch); setChatQuery('') }}><SearchIcon size={16} /></button>
                {!isMinorPair && !videoOn && !ended && (
                  <button className="icon-btn-sm" title="Video call" onClick={startVideo}><Video size={17} /></button>
                )}
                <button className={`icon-btn-sm ${infoOpen ? 'on' : ''}`} title="Chat details" onClick={() => setInfoOpen(!infoOpen)}><Users size={16} /></button>
                <div className="more-wrap">
                  <button className="icon-btn-sm" title="More" onClick={() => setMenuOpen(!menuOpen)}><MoreVertical size={16} /></button>
                  {menuOpen && (
                    <>
                      <div className="menu-backdrop" onClick={() => setMenuOpen(false)} />
                      <div className="menu-pop">
                        <button onClick={() => { setShowChatSearch(true); setMenuOpen(false) }}><SearchIcon size={14} /> Search in chat</button>
                        <button onClick={() => { setReportOpen(true); setMenuOpen(false) }}><Flag size={14} /> Report user</button>
                        <button className="danger" onClick={block} disabled={!partner.id || ended}><Ban size={14} /> Block user</button>
                        <button onClick={nextStranger} disabled={ended}><Dices size={14} /> Next stranger</button>
                        <button className="danger" onClick={endChat} disabled={ended}><X size={14} /> End chat</button>
                      </div>
                    </>
                  )}
                </div>
              </div>
            </div>

            {showChatSearch && (
              <div className="chat-searchbar">
                <SearchIcon size={14} />
                <input autoFocus value={chatQuery} onChange={(e) => setChatQuery(e.target.value)} placeholder="Search in conversation…" />
                {chatQuery && <span className="chat-search-count">{visibleMessages.length} result{visibleMessages.length === 1 ? '' : 's'}</span>}
                <button className="icon-btn-sm" onClick={() => { setShowChatSearch(false); setChatQuery('') }}><X size={14} /></button>
              </div>
            )}

            {videoOn && (
              <div className="video-zone">
                <div className="video-stage" id="video-stage">
                  {remoteStream
                    ? <video ref={remoteVideoRef} autoPlay playsInline />
                    : <div className="video-waiting">Waiting for {partner.name}’s camera…</div>}
                  <div className="remote-label">{partner.name}</div>
                  <div className="video-pip"><video ref={localVideoRef} autoPlay playsInline muted /></div>
                </div>
                <div className="video-bar">
                  <button className={`vid-btn ${muted ? 'off' : ''}`} onClick={toggleMute} title="Mute">{muted ? '🔇' : '🎤'}</button>
                  <button className={`vid-btn ${camOff ? 'off' : ''}`} onClick={toggleCam} title="Camera">{camOff ? '🚫' : '📷'}</button>
                  <button className="vid-btn" onClick={fullscreen} title="Fullscreen">⛶</button>
                  <button className="vid-btn end" onClick={stopVideo} title="End call">📵</button>
                </div>
                {videoErr && <p className="video-err">{videoErr}</p>}
              </div>
            )}

            <div className="chat-body" ref={bodyRef}>
              <div className="msg system">{partner.name} has connected!</div>
              {visibleMessages.map((m, i) => (
                <div key={i} className={`msg ${m.mine ? 'mine' : 'theirs'}`}>
                  {!m.mine && <strong className="msg-name">{m.name}</strong>}
                  {m.image && <img className="msg-img" src={m.image} alt="shared" />}
                  {m.text && <span>{m.text}</span>}
                  <div className="meta">{fmtTime(m.ts)}</div>
                </div>
              ))}
              {q && visibleMessages.length === 0 && <div className="msg system">No messages match “{chatQuery}”.</div>}
              {typing && (
                <div className="msg theirs">
                  <strong className="msg-name">{typing}</strong>
                  <span className="typing-dots"><span></span><span></span><span></span></span>
                </div>
              )}
            </div>

            {ended && (
              <div className="ended-banner">
                <span>{leftCopy}</span>
                <button className="btn btn-primary btn-sm" onClick={() => navigate(`/search?mode=${info.mode || 'random'}`)}>Find another stranger</button>
              </div>
            )}

            <form className="chat-input" onSubmit={sendMsg}>
              <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => { sendImage(e.target.files?.[0]); e.target.value = '' }} />
              <button type="button" className="icon-btn-sm" title="Send photo" onClick={() => fileRef.current?.click()} disabled={ended}><Paperclip size={17} /></button>
              <div className="composer-wrap">
                <input
                  value={text} onChange={(e) => onType(e.target.value)}
                  placeholder={ended ? 'Chat ended' : 'Type a message…'} maxLength={1000} disabled={ended}
                  onFocus={() => setEmojiOpen(false)}
                />
                <button type="button" className="icon-btn-sm" title="Emoji" onClick={() => setEmojiOpen(!emojiOpen)} disabled={ended}><Smile size={17} /></button>
                {emojiOpen && (
                  <>
                    <div className="menu-backdrop" onClick={() => setEmojiOpen(false)} />
                    <div className="emoji-pop">
                      {EMOJIS.map((e) => (
                        <button key={e} type="button" onClick={() => { setText((t) => t + e); setEmojiOpen(false) }}>{e}</button>
                      ))}
                    </div>
                  </>
                )}
              </div>
              <button className="btn btn-primary btn-sm send-btn" type="submit" disabled={ended || !text.trim()}><Send size={15} /></button>
            </form>
            {attachErr && <p className="attach-err">{attachErr}</p>}
          </>
        )}
      </main>

      {/* right: stranger info */}
      {convoId && (
        <div className={`info-overlay ${infoOpen ? 'open' : ''}`} onClick={() => setInfoOpen(false)} />
      )}
      {convoId && (
        <InfoPanel
          partner={partner}
          profile={profile}
          mode={info.mode || stored?.mode}
          startedAt={startedAt}
          ended={ended}
          onReport={() => setReportOpen(true)}
          onBlock={block}
          onClose={() => setInfoOpen(false)}
        />
      )}

      {/* partner left overlay */}
      {left && convoId && (
        <div className="overlay">
          <div className="card">
            <h2>{left === 'disconnect' ? 'Disconnected' : 'Chat ended'}</h2>
            <p>{leftCopy}</p>
            <div className="btn-row" style={{ display: 'flex', gap: 10, justifyContent: 'center' }}>
              <button className="btn btn-primary" onClick={() => navigate(`/search?mode=${info.mode || stored?.mode || 'random'}`)}>Find another stranger</button>
              <button className="btn btn-ghost" onClick={() => navigate('/chat')}>Back to chats</button>
            </div>
          </div>
        </div>
      )}

      {/* report modal */}
      {reportOpen && (
        <div className="overlay" onClick={() => setReportOpen(false)}>
          <div className="card" onClick={(e) => e.stopPropagation()}>
            <h2>Report {partner.name}</h2>
            <form onSubmit={report}>
              <div className="field">
                <label>Reason</label>
                <select value={reason} onChange={(e) => setReason(e.target.value)}>
                  <option value="">Select…</option>
                  <option>Harassment or bullying</option>
                  <option>Inappropriate content</option>
                  <option>Spam or scam</option>
                  <option>Underage user</option>
                  <option>Other</option>
                </select>
              </div>
              <div className="field">
                <label>Details (optional)</label>
                <textarea rows={3} value={details} onChange={(e) => setDetails(e.target.value)} maxLength={1000} />
              </div>
              <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setReportOpen(false)}>Cancel</button>
                <button type="submit" className="btn btn-danger btn-sm">Submit report</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
