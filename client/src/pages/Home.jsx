import { useEffect, useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { connect, on, getProfile, apiUrl } from '../socket'
import ThemeToggle from '../components/ThemeToggle'

const OPTIONS = [
  { mode: 'random', icon: '◌', title: 'Random chat', desc: 'Meet someone completely new — no names, no filters.' },
  { mode: 'interest', icon: '✳', title: 'Interest match', desc: 'Get paired with people who share what you care about.' },
  { mode: 'video', icon: '◉', title: 'Video chat', desc: 'Face-to-face conversations, live.' },
]

export default function Home() {
  const [online, setOnline] = useState(null)
  const [available, setAvailable] = useState(null)
  const [matches, setMatches] = useState(null)
  const [navOpen, setNavOpen] = useState(false)
  const [myName, setMyName] = useState('')
  const [targetName, setTargetName] = useState('')
  const [pref, setPref] = useState('anyone')
  const [err, setErr] = useState('')
  const navigate = useNavigate()
  const profile = getProfile()

  useEffect(() => {
    setMyName(profile?.name || '')
    connect().catch(() => {})
    const un1 = on('presence', (m) => { setOnline(m.online); setAvailable(m.available); setMatches(m.matches ?? null) })
    fetch(apiUrl('/api/stats')).then((r) => r.json()).then((d) => {
      setOnline(d.online); setAvailable(d.available); setMatches(d.matches ?? null)
    }).catch(() => {})
    return un1
  }, [])

  const goSetup = (mode, extra = {}) => {
    const p = new URLSearchParams({ mode, ...extra })
    navigate(`/setup?${p}`)
  }

  const findByName = (e) => {
    e.preventDefault()
    if (myName.trim().length < 2) { setErr('Enter your display name first.'); return }
    if (targetName.trim().length < 2) { setErr('Enter who you want to meet.'); return }
    goSetup('name', { name: myName.trim(), target: targetName.trim(), pref })
  }

  const pick = (mode) => {
    goSetup(mode, profile?.name ? { name: profile.name } : {})
  }

  return (
    <div className="page">
      {/* nav */}
      <nav className="nav">
        <Link to="/" className="logo">Mystery<em>Chat</em></Link>
        <div className={`nav-links ${navOpen ? 'open' : ''}`}>
          <a href="#how">How it works</a>
          <Link to="/guidelines">Safety</Link>
          <a href="#about">About</a>
          <Link to="/setup?mode=random" className="cta">Guest access</Link>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <ThemeToggle />
          <button className="nav-toggle" onClick={() => setNavOpen(!navOpen)} aria-label="Menu">{navOpen ? '✕' : '☰'}</button>
        </div>
      </nav>

      <main className="container">
        {/* hero */}
        <section className="home-hero">
          <div>
            <div className="eyebrow">Anonymous by design</div>
            <h1>Meet someone<br />you <em>haven't</em> met.</h1>
            <p className="sub">
              Random conversations. Unexpected connections. Find someone by name
              or simply see who you meet — no accounts, no real names required.
            </p>
            <div className="hero-stats">
              <div className="stat">
                <div className="n live">{online == null ? '—' : online}</div>
                <div className="l">people online now</div>
              </div>
              <div className="stat">
                <div className="n">{available == null ? '—' : available}</div>
                <div className="l">available to chat</div>
              </div>
              <div className="stat">
                <div className="n">{matches == null ? '—' : matches}</div>
                <div className="l">matches made</div>
              </div>
            </div>
          </div>

          {/* name-search centerpiece */}
          <div className="find-panel">
            <div className="panel-head">
              <h2>Find someone by name</h2>
              <span className="tag">Signature feature</span>
            </div>
            <form onSubmit={findByName}>
              <div className="panel-body">
                <div className="field">
                  <label>Your display name</label>
                  <input value={myName} onChange={(e) => { setMyName(e.target.value); setErr('') }}
                    placeholder="e.g. Sarah, Alex, NightOwl…" maxLength={24}
                    autoComplete="off" spellCheck={false} />
                </div>
                <div className="field">
                  <label>Who do you want to meet?</label>
                  <input value={targetName} onChange={(e) => { setTargetName(e.target.value); setErr('') }}
                    placeholder="Enter a name…" maxLength={40}
                    autoComplete="off" spellCheck={false} />
                </div>
                <div className="pref-row">
                  <div className="field" style={{ marginBottom: 0 }}>
                    <div className="mini-label">Preference</div>
                    <div className="seg">
                      {[['girls', 'Girls'], ['boys', 'Boys'], ['anyone', 'Anyone']].map(([v, l]) => (
                        <button type="button" key={v} className={pref === v ? 'on' : ''} onClick={() => setPref(v)}>{l}</button>
                      ))}
                    </div>
                  </div>
                </div>
                {err && <p style={{ color: 'var(--danger)', fontSize: 12.5, marginTop: 12 }}>{err}</p>}
              </div>
              <div className="panel-foot">
                <button className="btn btn-warm btn-block" type="submit">Find someone</button>
                <p className="hint">We'll connect you with an available user using that name.</p>
              </div>
            </form>
            <div className="divider">or start random</div>
          </div>
        </section>

        {/* other modes — editorial list */}
        <section className="options" id="modes">
          {OPTIONS.map((o) => (
            <button key={o.mode} className="opt-row" onClick={() => pick(o.mode)}>
              <span className="opt-ico">{o.icon}</span>
              <span className="opt-txt">
                <h3>{o.title}</h3>
                <p>{o.desc}</p>
              </span>
              <span className="opt-arrow">→</span>
            </button>
          ))}
        </section>

        {/* how it works */}
        <section className="how" id="how">
          <div className="sec-label">How it works</div>
          <h2>Three steps between you and a stranger.</h2>
          <div className="steps">
            <div className="step">
              <div className="n">01</div>
              <h3>Pick a name</h3>
              <p>Choose any nickname — real or invented. That's all your partner ever sees.</p>
            </div>
            <div className="step">
              <div className="n">02</div>
              <h3>Say who you're looking for</h3>
              <p>Search by name, browse interests, or just let the queue decide.</p>
            </div>
            <div className="step">
              <div className="n">03</div>
              <h3>Talk</h3>
              <p>Text or video, instantly. Skip, block, or report anytime — it's your call.</p>
            </div>
          </div>
        </section>
      </main>

      <footer className="foot container" id="about">
        <Link to="/" className="logo">Mystery<em>Chat</em></Link>
        <div className="links">
          <Link to="/guidelines">Safety</Link>
          <a href="#how">How it works</a>
          <Link to="/setup?mode=random">Guest access</Link>
        </div>
        <div className="copy">© {new Date().getFullYear()} Mystery Chat</div>
      </footer>
    </div>
  )
}
