/** The colour mode. `public/theme.js` sets it on `<html>` before the first paint. */
export type Theme = 'light' | 'dark'

export function currentTheme(): Theme {
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'
}

/** Applies the mode the reader chose and remembers it for the next visit. */
export function chooseTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme
  try {
    localStorage.setItem('theme', theme)
  } catch {
    // Storage can be blocked; the choice then lasts until the page is reloaded.
  }
}
