import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { localRelay } from './relay/local.ts'

// https://vite.dev/config/
export default defineConfig({
  // Relative paths, so the build runs from any folder: GitHub Pages, itch.io or a USB stick with a local server.
  base: './',
  plugins: [react(), localRelay()],
})
