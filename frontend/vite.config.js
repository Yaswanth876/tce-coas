import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig(({ command, mode }) => {
  const { VITE_API_BASE_URL: api } = loadEnv(mode, process.cwd(), 'VITE_')
  if (command === 'build') {
    let valid = false
    try {
      const url = new URL(api)
      valid = url.origin === api && url.protocol === 'https:' && !api.includes('*')
    } catch {}
    if (!valid) throw new Error('Set VITE_API_BASE_URL to the HTTPS API origin before building')
  }
  return {
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: ['favicon.ico', 'tce-logo.png', 'tce-banner.png'],
        manifest: {
          name: 'TCE CO Attainment System',
          short_name: 'TCE COAS',
          description: 'Course Outcome Attainment System for Thiagarajar College of Engineering',
          theme_color: '#7f1d1d',
          background_color: '#f8fafc',
          display: 'standalone',
          start_url: '/',
          icons: [
            {
              src: 'tce-logo.png',
              sizes: '192x192',
              type: 'image/png'
            },
            {
              src: 'tce-logo.png',
              sizes: '512x512',
              type: 'image/png'
            }
          ]
        }
      })
    ],
    server: {
      host: 'localhost',
      port: 3000,
    },
  }
})
