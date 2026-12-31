// Runs before the first paint so the page never flashes in the other colour mode.
// The reader's choice wins; without one the device setting decides. See src/lib/theme.ts.
;(function () {
  var chosen = null
  try {
    chosen = localStorage.getItem('theme')
  } catch (e) {
    // Storage can be blocked; the device setting still applies.
  }
  var dark = chosen ? chosen === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches
  document.documentElement.dataset.theme = dark ? 'dark' : 'light'
})()
