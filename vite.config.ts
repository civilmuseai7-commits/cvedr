import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// GitHub Pages serves the site from /cvedr/ — base './' keeps all asset
// paths relative so the build works under any Pages sub-path.
export default defineConfig({
  plugins: [react()],
  base: './',
})
