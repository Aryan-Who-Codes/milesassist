// Runs before the first paint, so a dark page never flashes white. The rest of the theme is in src/lib/mapMode.ts.
try {
  if (localStorage.getItem('map-mode') === 'dark') document.documentElement.dataset.theme = 'dark'
} catch {
  // storage is blocked: the page stays light
}
