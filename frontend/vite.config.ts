import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// In development the React app calls /api/... and Vite forwards it to Django, so no CORS is needed.
// In production the API address comes from VITE_API_URL (see .env.example).
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5180,
    proxy: { '/api': 'http://localhost:8000' },
  },
  build: {
    // MapLibre is ~1 MB on its own; it is loaded in its own chunk after the form is on screen.
    chunkSizeWarningLimit: 1100,
  },
  test: {
    environment: 'jsdom',
    globals: true, // lets Testing Library clean up after each test
    unstubGlobals: true,
  },
})
