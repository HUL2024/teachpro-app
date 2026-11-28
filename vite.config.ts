import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

// A fresh id for every build. It is baked into the app code AND written to
// /version.json next to it, so an already-open copy of the app can ask the
// server "which build is live now?" and notice when it is running old code.
const BUILD_ID = Date.now().toString()

function versionFilePlugin(): Plugin {
  return {
    name: 'version-file',
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'version.json',
        source: JSON.stringify({ build: BUILD_ID }),
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), versionFilePlugin()],
  define: { __BUILD_ID__: JSON.stringify(BUILD_ID) },
})
