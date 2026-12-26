import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams, useLocation } from 'react-router-dom'
import { connect, send, on, getProfile, convoInfo, myId } from '../socket'

const ICE = [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' }]

export default function Chat() {
  const { convoId } = useParams()
  const location = useLocation()
  const navigate = useNavigate()
  const profile = getProfile()

  const info = convoInfo.get(convoId) || {}
  const [partner, setPartner] = useState(info.partner || { name: 'Stranger' })
  const [messages, setMessages] = useState([])
  const [text, setText] = useState('')
  const [typing, setTyping] = useState(null)
  const [left, setLeft] = useState(null) // 'end' | 'next' | 'disconnect'
  const [reportOpen, setReportOpen] = useState(false)
  const [reason, setReason] = useState('')
  const [details, setDetails] = useState('')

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
  const convoRef = useRef(convoId)
  convoRef.current = convoId

  const isMinorPair = profile?.ageGroup === '13-17' || partner.ageGroup === '13-17'

  // ---------- text chat wiring ----------
  useEffect(() => {
    connect().catch(() => {})
    send({ type: 'history' })

    const unsubs = [
      on('message', (m) => {
        if (m.convoId && m.convoId !== convoRef.current) return
        setMessages((prev) => [...prev, { mine: false, name: m.name, text: m.text, ts: m.ts }])
        setTyping(null)
      }),
      on('history', (m) => {
        setMessages((m.messages || []).map((x) => ({ mine: x.from === myId, name: x.name, text: x.text, ts: x.ts })))
      }),
      on('typing', (m) => {
        setTyping(m.name)
        clearTimeout(typingTimer.current)
        typingTimer.current = setTimeout(() => setTyping(null), 2500)
      }),
      on('partner_left', (m) => setLeft(m.reason || 'end')),
      on('matched', (m) => {
        // "next stranger" produced a new conversation
        convoInfo.set(m.convoId, { partner: m.partner, caller: m.caller, mode: m.mode })
        setPartner(m.partner)
        setLeft(null)
        setMessages([])
        setRemoteStream(null)
        navigate(`/chat/${m.convoId}`, { replace: true })
        send({ type: 'history' })
      }),
      on('rtc', (m) => handleSignal(m.data)),
    ]
    return () => unsubs.forEach((u) => u && u())
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // mark own messages: server echoes don't include ours; we add locally on send
  useEffect(() => {
    bodyRef.current?.scrollTo({ top: bodyRef.current.scrollHeight, behavior: 'smooth' })
  }, [messages, typing])

  const sendMsg = (e) => {
    e.preventDefault()
    const t = text.trim()
    if (!t) return
    send({ type: 'message', text: t })
    setMessages((prev) => [...prev, { mine: true, name: profile?.name || 'You', text: t, ts: Date.now() }])
    setText('')
  }

  const onType = (v) => {
    setText(v)
    send({ type: 'typing' })
  }

  const nextStranger = () => send({ type: 'next' })
  const endChat = () => send({ type: 'end' })

  const report = (e) => {
    e.preventDefault()
    send({ type: 'report', reason, details })
    setReportOpen(false)
    setReason(''); setDetails('')
  }

  const block = () => {
    if (!partner.id) return
    send({ type: 'block', userId: partner.id })
    setLeft('blocked')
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

  // reset video + transient state when moving to a new conversation (next stranger)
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

  const leftCopy = {
    end: 'Your stranger has ended the chat.',
    next: 'Your stranger has moved on to someone else.',
    disconnect: 'Your stranger has disconnected.',
    blocked: 'User blocked.',
  }[left] || 'Chat ended.'

  return (
    <div className="chat-page">
      <div className="chat-header">
        <div className="avatar">{(partner.name || '?')[0].toUpperCase()}</div>
        <div className="who">
          <h2>{partner.name || 'Stranger'}</h2>
          <span><span className="dot" style={{ width: 7, height: 7 }} /> Connected</span>
        </div>
        <div className="chat-actions">
          {!isMinorPair && !videoOn && (
            <button className="icon-btn" title="Start video call" onClick={startVideo}>📹</button>
          )}
          <button className="icon-btn" title="Next stranger" onClick={nextStranger}>⏭</button>
          <button className="icon-btn danger" title="Report" onClick={() => setReportOpen(true)}>⚑</button>
          <button className="icon-btn danger" title="End chat" onClick={endChat}>✕</button>
        </div>
      </div>

      {videoOn && (
        <div style={{ padding: '14px 20px 0' }}>
          <div className="video-stage" id="video-stage">
            {remoteStream
              ? <video ref={remoteVideoRef} autoPlay playsInline />
              : <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--muted)', fontSize: 14 }}>Waiting for {partner.name}’s camera…</div>}
            <div className="remote-label">{partner.name}</div>
            <div className="video-pip">
              <video ref={localVideoRef} autoPlay playsInline muted />
            </div>
          </div>
          <div className="video-bar">
            <button className={`vid-btn ${muted ? 'off' : ''}`} onClick={toggleMute} title="Mute">{muted ? '🔇' : '🎤'}</button>
            <button className={`vid-btn ${camOff ? 'off' : ''}`} onClick={toggleCam} title="Camera">{camOff ? '🚫' : '📷'}</button>
            <button className="vid-btn" onClick={fullscreen} title="Fullscreen">⛶</button>
            <button className="vid-btn end" onClick={stopVideo} title="End call">📵</button>
          </div>
          {videoErr && <p style={{ textAlign: 'center', color: 'var(--danger)', fontSize: 12, padding: '4px 0 8px' }}>{videoErr}</p>}
        </div>
      )}

      <div className="chat-body" ref={bodyRef}>
        <div className="msg system">{partner.name} has connected!</div>
        {messages.map((m, i) => (
          m.mine
            ? <div key={i} className="msg mine">{m.text}<div className="meta">{new Date(m.ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</div></div>
            : <div key={i} className="msg theirs"><strong style={{ fontSize: 11, color: 'var(--accent2)' }}>{m.name}</strong><br />{m.text}<div className="meta">{new Date(m.ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</div></div>
        ))}
        {typing && <div className="msg theirs"><span className="typing-dots"><span></span><span></span><span></span></span> <span style={{ fontSize: 11, color: 'var(--muted)' }}>{typing} is typing…</span></div>}
      </div>

      <form className="chat-input" onSubmit={sendMsg}>
        <input value={text} onChange={(e) => onType(e.target.value)} placeholder="Type a message… (Enter to send)" maxLength={1000} disabled={!!left} />
        <button className="btn btn-primary btn-sm" type="submit" disabled={!!left || !text.trim()}>Send</button>
      </form>

      {/* partner left overlay */}
      {left && (
        <div className="overlay">
          <div className="card">
            <h2>{left === 'disconnect' ? 'Disconnected' : 'Chat ended'}</h2>
            <p>{leftCopy}</p>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
              <button className="btn btn-primary" onClick={() => navigate('/search?mode=random')}>Find another stranger</button>
              <button className="btn btn-ghost" onClick={() => navigate('/')}>Back to home</button>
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

      {/* block user */}
      {partner.id && !left && (
        <button className="block-link" onClick={block} title="Block this user">
          Block user
        </button>
      )}
    </div>
  )
}
