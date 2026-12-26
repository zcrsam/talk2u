import { useEffect, useState } from 'react'
import { getTheme, toggleTheme } from '../theme'

export default function ThemeToggle() {
  const [theme, setTheme] = useState(getTheme())

  useEffect(() => {
    const onStorage = () => setTheme(getTheme())
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  return (
    <button
      className="theme-toggle"
      onClick={() => { toggleTheme(); setTheme(getTheme()) }}
      title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
      aria-label="Toggle theme"
    >
      {theme === 'dark' ? '☀' : '☾'}
    </button>
  )
}
