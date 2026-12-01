import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  return {
    plugins: [react()],
    server: {
      // Em desenvolvimento, /api vai para o backend. Assim o frontend não precisa saber a porta dele, e não há CORS.
      proxy: { '/api': { target: env.VITE_API_PROXY || 'http://localhost:3333', changeOrigin: true } },
    },
  }
})
