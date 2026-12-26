const KEY = 'mc_theme'

export function getTheme() {
  return localStorage.getItem(KEY) || 'dark'
}

export function setTheme(t) {
  localStorage.setItem(KEY, t)
  document.documentElement.dataset.theme = t
}

export function toggleTheme() {
  setTheme(getTheme() === 'dark' ? 'light' : 'dark')
}

export function initTheme() {
  document.documentElement.dataset.theme = getTheme()
}
