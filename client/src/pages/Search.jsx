import { useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { connect, send, on, getProfile, clearProfile } from '../socket'

const MESSAGES = {
  random: ['Looking for someone…', 'Finding your next conversation…', 'Searching for available strangers…'],
  name: ['Looking for someone…', 'Waiting for an available user with that name…', 'Checking the queue…'],
  interest: ['Looking for someone with similar interests…', 'Finding your next conversation…', 'Scanning available strangers…'],
}

export default function Search() {
  const [params] = useSearchParams()
  const mode = params.get('mode') || 'random'
  const target = params.get('target') || ''
  const wantVideo = params.get('video') === '1'
  const navigate = useNavigate()
  const [msgIdx, setMsgIdx] = useState(0)
  const [err, setErr] = useState('')
  const started = useRef(false)
  const profile = getProfile()

  const msgs = MESSAGES[mode] || MESSAGES.random

  useEffect(() => {
    if (!profile) { navigate('/'); return }
    if (started.current) return
    started.current = true

    let unsubs = []
    connect()
      .then(() => {
        // ensure joined (re-send join is idempotent on the server)
        send({ type: 'join', ...profile })
        send({ type: 'search', mode, targetName: target })

        unsubs = [
          on('matched', (m) => {
            navigate(`/chat/${m.convoId}`, { replace: true, state: { video: wantVideo } })
          }),
          on('error', (m) => setErr(m.message)),
          on('search_cancelled', () => navigate('/', { replace: true })),
          on('partner_left', () => navigate('/search?mode=random', { replace: true })),
          on('closed', () => navigate('/', { replace: true })),
        ]
      })
      .catch(() => setErr('Could not connect. Check your connection and try again.'))

    const t = setInterval(() => setMsgIdx((i) => (i + 1) % msgs.length), 2600)
    return () => { clearInterval(t); unsubs.forEach((u) => u && u()) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const cancel = () => {
    send({ type: 'cancel_search' })
    navigate('/', { replace: true })
  }

  const leave = () => {
    clearProfile()
    send({ type: 'end' })
    navigate('/', { replace: true })
  }

  return (
    <div className="search-wrap">
      <div className="radar">
        <div className="ring"></div>
        <div className="ring"></div>
        <div className="ring"></div>
        <div className="sweep"></div>
        <div className="core">{mode === 'name' ? '🔍' : mode === 'interest' ? '✨' : '🎲'}</div>
      </div>
      <div className="search-msg">{err || msgs[msgIdx]}</div>
      <div className="search-sub">
        {mode === 'name' && target
          ? <>Waiting for an available user named <strong style={{ color: 'var(--accent2)' }}>"{target}"</strong>. Live search — you'll be connected automatically.</>
          : 'Live matchmaking — you\'ll be connected the moment someone compatible appears.'}
      </div>
      {err && <p style={{ color: 'var(--danger)', fontSize: 13, marginBottom: 16 }}>{err}</p>}
      <div style={{ display: 'flex', gap: 12 }}>
        <button className="btn btn-ghost" onClick={cancel}>Cancel Search</button>
        <button className="btn btn-danger btn-sm" onClick={leave}>Leave</button>
      </div>
    </div>
  )
}
