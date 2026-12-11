import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    // The API has no CORS headers, so the browser would block calls from localhost:5173 to localhost:3000.
    // In dev the Vite server forwards /api/... to the API (same origin for the browser). VITE_API_URL=/api
    proxy: {
      '/api': {
        target: 'http://localhost:3000',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api/, ''),
      },
    },
  },
})
