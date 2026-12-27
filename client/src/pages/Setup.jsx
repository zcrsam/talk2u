import { useState } from 'react'
import { useNavigate, useSearchParams, Link } from 'react-router-dom'
import { connect, send, on, setProfile, getProfile } from '../socket'
import ThemeToggle from '../components/ThemeToggle'

const GENDERS = [
  { v: 'female', l: 'Girl' }, { v: 'male', l: 'Boy' },
  { v: 'other', l: 'Other' }, { v: 'undisclosed', l: 'Prefer not to say' },
]
const LOOKING = [
  { v: 'girls', l: 'Girls' }, { v: 'boys', l: 'Boys' }, { v: 'anyone', l: 'Anyone' },
]
const AGE_GROUPS = [
  { v: '18+', l: '18 or older' }, { v: '13-17', l: '13–17 (teen chat only)' },
]
const INTERESTS = ['Music', 'Movies', 'Gaming', 'Anime', 'Travel', 'Food', 'Sports', 'School', 'Technology', 'Random conversations']

const MODE_LABEL = { random: 'Random Chat', name: 'Find Someone by Name', interest: 'Interest Match', video: 'Video Chat', profile: 'Profile' }

export default function Setup() {
  const [params] = useSearchParams()
  const mode = params.get('mode') || 'random'
  const existing = getProfile()
  const [name, setName] = useState(params.get('name') || existing?.name || '')
  const [gender, setGender] = useState(existing?.gender || 'undisclosed')
  const [ageGroup, setAgeGroup] = useState(existing?.ageGroup || '18+')
  const [lookingFor, setLookingFor] = useState(params.get('pref') || existing?.lookingFor || 'anyone')
  const [interests, setInterests] = useState(new Set(existing?.interests || []))
  const [targetName, setTargetName] = useState(params.get('target') || '')
  const [err, setErr] = useState('')
  const navigate = useNavigate()

  const toggleInterest = (i) => {
    const next = new Set(interests)
    next.has(i) ? next.delete(i) : next.add(i)
    setInterests(next)
  }

  const submit = async (e) => {
    e.preventDefault()
    if (name.trim().length < 2) { setErr('Please enter a name (2+ characters).'); return }
    if (mode === 'name' && targetName.trim().length < 2) { setErr('Enter the name of the person you want to talk to.'); return }
    if (mode === 'interest' && interests.size === 0) { setErr('Pick at least one interest.'); return }

    const profile = { name: name.trim(), gender, ageGroup, lookingFor, interests: [...interests] }
    setProfile(profile)

    try { await connect() } catch { setErr('Could not connect to server. Try again.'); return }
    send({ type: 'join', ...profile })

    if (mode === 'profile') { navigate('/profile'); return }

    const searchMode = mode === 'video' ? 'random' : mode
    navigate(`/search?mode=${searchMode}&target=${encodeURIComponent(mode === 'name' ? targetName.trim() : '')}&video=${mode === 'video' ? 1 : 0}`, {
      state: { profile },
    })
  }

  return (
    <div className="page">
      <div className="nav">
        <Link to="/" className="logo">Mystery<em>Chat</em></Link>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <ThemeToggle />
          <Link to="/" style={{ color: 'var(--muted)', fontSize: 13, fontWeight: 600 }}>← Back</Link>
        </div>
      </div>
      <div className="container" style={{ paddingTop: 36, paddingBottom: 60 }}>
        <div className="card" style={{ maxWidth: 560, margin: '0 auto' }}>
          <h1 style={{ fontFamily: 'Sora, sans-serif', fontSize: 24, fontWeight: 800, letterSpacing: '-0.02em', marginBottom: 8 }}>Before you start</h1>
          <p style={{ color: 'var(--muted)', fontSize: 14, marginBottom: 26, lineHeight: 1.6 }}>
            Mode: <strong style={{ color: 'var(--accent2)' }}>{MODE_LABEL[mode]}</strong> — pick a nickname. You never have to share your real name.
          </p>

          <form onSubmit={submit}>
            <div className="field">
              <label>Your name</label>
              <input value={name} onChange={(e) => setName(e.target.value)} maxLength={24}
                placeholder="e.g. Sarah, Alex, NightOwl…" autoFocus />
              <p className="hint">This is what your chat partner will see. Nicknames are fine.</p>
            </div>

            {mode === 'name' && (
              <div className="field">
                <label>Who do you want to talk to?</label>
                <input value={targetName} onChange={(e) => setTargetName(e.target.value)} maxLength={40}
                  placeholder="Enter a name (e.g., Sarah, Alex, Daniel)…" />
                <p className="hint">We'll connect you with an available user using that name — case-insensitive.</p>
              </div>
            )}

            <div className="field">
              <label>Your gender <span style={{ textTransform: 'none', fontWeight: 400 }}>(self-declared, optional)</span></label>
              <div className="radio-row">
                {GENDERS.map((g) => (
                  <button type="button" key={g.v} className={`radio ${gender === g.v ? 'on' : ''}`} onClick={() => setGender(g.v)}>{g.l}</button>
                ))}
              </div>
            </div>

            <div className="field">
              <label>Who would you like to talk to?</label>
              <div className="radio-row">
                {LOOKING.map((l) => (
                  <button type="button" key={l.v} className={`radio ${lookingFor === l.v ? 'on' : ''}`} onClick={() => setLookingFor(l.v)}>{l.l}</button>
                ))}
              </div>
            </div>

            <div className="field">
              <label>Age group</label>
              <div className="radio-row">
                {AGE_GROUPS.map((a) => (
                  <button type="button" key={a.v} className={`radio ${ageGroup === a.v ? 'on' : ''}`} onClick={() => setAgeGroup(a.v)}>{a.l}</button>
                ))}
              </div>
              <p className="hint">Teens (13–17) are only matched with other teens, and video chat is disabled for minors.</p>
            </div>

            {(mode === 'interest' || mode === 'name' || mode === 'random' || mode === 'profile') && (
              <div className="field">
                <label>Interests {mode !== 'interest' && <span style={{ textTransform: 'none', fontWeight: 400 }}>(optional — used to prioritize matches)</span>}</label>
                <div className="chips">
                  {INTERESTS.map((i) => (
                    <button type="button" key={i} className={`chip ${interests.has(i) ? 'on' : ''}`} onClick={() => toggleInterest(i)}>{i}</button>
                  ))}
                </div>
              </div>
            )}

            {err && <p style={{ color: 'var(--danger)', fontSize: 13, marginBottom: 14 }}>{err}</p>}

            <button className="btn btn-primary btn-block" type="submit" style={{ marginTop: 8 }}>
              {mode === 'name' ? 'Find them' : mode === 'profile' ? 'Save profile' : 'Start chatting'}
            </button>
          </form>
        </div>
      </div>
    </div>
  )
}
