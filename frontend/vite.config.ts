import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

const api = process.env.VITE_API_PROXY ?? 'http://localhost:4000'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    // Same-origin in dev: no CORS, and EventSource works through the proxy.
    proxy: {
      '/api': { target: api, changeOrigin: true },
      '/webhooks': { target: api, changeOrigin: true },
      '/mock-target': { target: api, changeOrigin: true },
    },
  },
})
