import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import path from 'path'

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
    },
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
  },
  server: {
    port: 3000,
    host: '127.0.0.1',
    fs: { deny: ['.env', '.env.*', '**/*.local', '**/keys.json', '**/.work/**', '**/.git/**', '**/*.private', '**/*.pem'] },
  },
})
