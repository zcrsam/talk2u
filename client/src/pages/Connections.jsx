import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Users, Dices, Search, Video } from 'lucide-react'
import { getConvos, onConvos } from '../chatStore'

export default function Connections() {
  const [convos, setConvos] = useState(getConvos())
  useEffect(() => onConvos(setConvos), [])

  // unique partners from real conversation history
  const seen = new Set()
  const partners = convos
    .filter((c) => c.partner?.id && !seen.has(c.partner.id) && seen.add(c.partner.id))
    .map((c) => ({ ...c.partner, lastTs: c.lastTs, status: c.status }))

  return (
    <div className="page">
      <div className="nav">
        <Link to="/" className="logo">Mystery<em>Chat</em></Link>
        <Link to="/chat" style={{ color: 'var(--muted)', fontSize: 13, fontWeight: 600 }}>← Chats</Link>
      </div>
      <div className="container" style={{ paddingTop: 40, paddingBottom: 80, maxWidth: 720 }}>
        <div className="sec-label">Connections</div>
        <h1 className="page-title">People you've chatted with</h1>
        <p className="page-sub">Strangers you matched with this session. Connections are temporary — there are no permanent friends here.</p>

        {partners.length === 0 ? (
          <div className="conn-empty">
            <Users size={30} strokeWidth={1.4} />
            <p>No connections yet. Start a chat and who you meet will show up here.</p>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap', marginTop: 8 }}>
              <Link to="/setup?mode=random" className="btn btn-primary btn-sm"><Dices size={14} /> Random chat</Link>
              <Link to="/setup?mode=name" className="btn btn-ghost btn-sm"><Search size={14} /> Find by name</Link>
              <Link to="/setup?mode=video" className="btn btn-ghost btn-sm"><Video size={14} /> Video chat</Link>
            </div>
          </div>
        ) : (
          <div className="conn-grid">
            {partners.map((p) => (
              <Link key={p.id} to="/chat" className="conn-card">
                <div className="conn-avatar">{(p.name || '?')[0].toUpperCase()}</div>
                <div>
                  <div className="conn-name">{p.name}</div>
                  <div className="conn-meta">{p.status === 'active' ? 'Active now' : 'Previous chat'}</div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
