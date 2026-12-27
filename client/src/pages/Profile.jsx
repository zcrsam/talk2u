import { Link, useNavigate } from 'react-router-dom'
import { User as UserIcon, Pencil } from 'lucide-react'
import { getProfile } from '../socket'

const GENDER_LABEL = { female: 'Girl', male: 'Boy', other: 'Other', undisclosed: 'Prefer not to say' }
const AGE_LABEL = { '18+': '18 or older', '13-17': '13–17' }

export default function Profile() {
  const profile = getProfile()
  const navigate = useNavigate()

  return (
    <div className="page">
      <div className="nav">
        <Link to="/" className="logo">Mystery<em>Chat</em></Link>
        <Link to="/chat" style={{ color: 'var(--muted)', fontSize: 13, fontWeight: 600 }}>← Chats</Link>
      </div>
      <div className="container" style={{ paddingTop: 40, paddingBottom: 80, maxWidth: 640 }}>
        <div className="sec-label">Profile</div>
        <h1 className="page-title">Your identity</h1>
        <p className="page-sub">This is the nickname strangers see. You never have to share your real name.</p>

        {!profile ? (
          <div className="conn-empty">
            <UserIcon size={30} strokeWidth={1.4} />
            <p>No profile yet — set one up before chatting.</p>
            <Link to="/setup?mode=random" className="btn btn-primary btn-sm" style={{ marginTop: 8 }}>Set up profile</Link>
          </div>
        ) : (
          <div className="settings-card">
            <div className="profile-head">
              <div className="conn-avatar">{(profile.name || '?')[0].toUpperCase()}</div>
              <div>
                <div style={{ fontFamily: 'Fraunces, serif', fontSize: 22, fontWeight: 600 }}>{profile.name}</div>
                <div className="conn-meta">{GENDER_LABEL[profile.gender] || '—'} · {AGE_LABEL[profile.ageGroup] || profile.ageGroup}</div>
              </div>
            </div>
            <div className="settings-row">
              <div>
                <div className="settings-label">Looking for</div>
                <div className="settings-desc">{profile.lookingFor === 'girls' ? 'Girls' : profile.lookingFor === 'boys' ? 'Boys' : 'Anyone'}</div>
              </div>
            </div>
            <div className="settings-row">
              <div>
                <div className="settings-label">Interests</div>
                <div className="info-chips" style={{ marginTop: 8 }}>
                  {(profile.interests || []).length
                    ? profile.interests.map((i) => <span key={i} className="info-chip">{i}</span>)
                    : <span className="settings-desc">None selected</span>}
                </div>
              </div>
            </div>
            <div className="settings-row">
              <div>
                <div className="settings-label">Edit profile</div>
                <div className="settings-desc">Update your nickname, preferences, and interests.</div>
              </div>
              <button className="btn btn-ghost btn-sm" onClick={() => navigate('/setup?mode=profile')}><Pencil size={14} /> Edit</button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
