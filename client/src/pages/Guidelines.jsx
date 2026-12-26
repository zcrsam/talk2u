import { Link } from 'react-router-dom'
import ThemeToggle from '../components/ThemeToggle'

export default function Guidelines() {
  return (
    <div className="page">
      <div className="nav">
        <Link to="/" className="logo">Mystery<em>Chat</em></Link>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <ThemeToggle />
          <Link to="/" style={{ color: 'var(--muted)', fontSize: 13, fontWeight: 600 }}>← Back</Link>
        </div>
      </div>
      <div className="container guidelines" style={{ paddingTop: 36, paddingBottom: 60, maxWidth: 640 }}>
        <h1 style={{ fontSize: 26, marginBottom: 6 }}>Community Guidelines</h1>
        <p style={{ color: 'var(--muted)', fontSize: 14, marginBottom: 8 }}>talk2u connects strangers. Keep it kind, keep it safe.</p>

        <h2>Be respectful</h2>
        <ul>
          <li>No harassment, bullying, hate speech, or threats.</li>
          <li>No sexual content, solicitation, or inappropriate behavior — especially toward minors.</li>
          <li>No spam, scams, phishing links, or impersonation.</li>
        </ul>

        <h2>Your privacy</h2>
        <ul>
          <li>Use a nickname — never share your real name, address, school, workplace, or social media handles.</li>
          <li>Don't share photos or videos that could identify you or others.</li>
          <li>We never display your IP address or account data to other users.</li>
        </ul>

        <h2>Age rules</h2>
        <ul>
          <li>Users aged 13–17 are only matched with other teens and cannot use video chat.</li>
          <li>Adults (18+) cannot be matched with minors.</li>
          <li>Do not misrepresent your age group.</li>
        </ul>

        <h2>Reporting & blocking</h2>
        <ul>
          <li>Use the report button for harassment, inappropriate content, spam, or underage users.</li>
          <li>Use block to instantly prevent a user from matching with you again.</li>
          <li>Repeated violations may result in removal from the platform.</li>
        </ul>

        <h2>Good conversations</h2>
        <ul>
          <li>Be genuine — fake personas and catfishing erode trust.</li>
          <li>If someone makes you uncomfortable, end the chat and report them.</li>
          <li>Meet offline? Always choose public places and tell a friend.</li>
        </ul>
      </div>
    </div>
  )
}
