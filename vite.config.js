import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
export default defineConfig({
  plugins: [react()],
  server: {
    fs: {
      deny: [
        '.env',
        '.env.*',
        '**/.git/**',
        '**/.models/**',
        '**/.data/**',
        '**/*.sqlite*',
        '**/*.{crt,pem}',
      ],
    },
    proxy: { '/api': 'http://127.0.0.1:4173' },
  },
  build: { target: 'es2022' },
})
