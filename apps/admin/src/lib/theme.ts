// Light/dark switch. Dark is the default (same as the mobile app); the choice is kept in this browser only.
export type Theme = 'dark' | 'light'
const KEY = 'goldmate-admin-theme'

export function getTheme(): Theme {
  try {
    return localStorage.getItem(KEY) === 'light' ? 'light' : 'dark'
  } catch {
    return 'dark'
  }
}

export function applyTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme
  try {
    localStorage.setItem(KEY, theme)
  } catch {
    // storage can be blocked; the theme still applies for this visit
  }
}
