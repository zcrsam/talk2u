import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Settings as SettingsIcon, Trash2, Shield } from 'lucide-react'
import ThemeToggle from '../components/ThemeToggle'
import { clearProfile, disconnect } from '../socket'
import { clearConvos } from '../chatStore'

export default function Settings() {
  const [confirmClear, setConfirmClear] = useState(false)
  const navigate = useNavigate()

  const clearSession = () => {
    clearProfile()
    clearConvos()
    disconnect()
    navigate('/')
  }

  return (
    <div className="page">
      <div className="nav">
        <Link to="/" className="logo">Mystery<em>Chat</em></Link>
        <Link to="/chat" style={{ color: 'var(--muted)', fontSize: 13, fontWeight: 600 }}>← Chats</Link>
      </div>
      <div className="container" style={{ paddingTop: 40, paddingBottom: 80, maxWidth: 640 }}>
        <div className="sec-label">Settings</div>
        <h1 className="page-title">Preferences</h1>

        <div className="settings-card">
          <div className="settings-row">
            <div>
              <div className="settings-label"><SettingsIcon size={15} /> Appearance</div>
              <div className="settings-desc">Switch between dark and light mode.</div>
            </div>
            <ThemeToggle />
          </div>
          <div className="settings-row">
            <div>
              <div className="settings-label"><Shield size={15} /> Safety</div>
              <div className="settings-desc">Community guidelines and how we keep chats safe.</div>
            </div>
            <Link to="/guidelines" className="btn btn-ghost btn-sm">Guidelines</Link>
          </div>
          <div className="settings-row danger-zone">
            <div>
              <div className="settings-label"><Trash2 size={15} /> Clear session</div>
              <div className="settings-desc">Remove your profile and conversation history from this device.</div>
            </div>
            {confirmClear ? (
              <div style={{ display: 'flex', gap: 8 }}>
                <button className="btn btn-danger btn-sm" onClick={clearSession}>Confirm</button>
                <button className="btn btn-ghost btn-sm" onClick={() => setConfirmClear(false)}>Cancel</button>
              </div>
            ) : (
              <button className="btn btn-ghost btn-sm" onClick={() => setConfirmClear(true)}>Clear</button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
