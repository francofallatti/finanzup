import { fileURLToPath } from 'node:url'
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { createApi } from './server/api.js'

// The port of `npm run dev`, apart from the one of the executable (4783, in server/exe.js), so
// both can be open at once. It is fixed: if it is taken, the dev server says so instead of
// moving to the next one, where the browser would not have what it remembers for this address.
const DEV_PORT = 5173

const at = (dir) => fileURLToPath(new URL(dir, import.meta.url))

// The local API (server/api.js) inside the dev server, over the documents in src/data.
// The key in .env.local is used until one is saved from the app.
function jsonStore(finnhubKey) {
  return {
    name: 'json-store',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use(createApi({ dataDir: at('./src/data'), safetyDir: at('./backups'), finnhubKey }))
    },
  }
}

export default defineConfig(({ mode }) => ({
  // Not while testing: Vitest starts a server of its own, and the API would create or change
  // the documents in src/data. The tests of the API use a temporary folder.
  plugins: [react(), !process.env.VITEST && jsonStore(loadEnv(mode, process.cwd()).VITE_FINNHUB_API_KEY)],
  server: { port: DEV_PORT, strictPort: true },
  // The component tests that draw hundreds of icons take several seconds when every file
  // runs at once: the default (5 s) cut them short on a busy machine.
  test: { testTimeout: 20000 },
  build: {
    // The charts library is most of the bundle and changes far less often than the app.
    rolldownOptions: {
      output: {
        codeSplitting: {
          // Without the priority, React ends up in `charts`, which also depends on it.
          groups: [
            // The PDF reader (importing a statement) is loaded only when a file is chosen.
            { name: 'pdf', test: /node_modules[\\/]pdfjs-dist[\\/]/, priority: 3 },
            { name: 'vendor', test: /node_modules[\\/](react|react-dom|scheduler|lucide-react)[\\/]/, priority: 2 },
            { name: 'charts', test: /node_modules/, priority: 1 },
          ],
        },
      },
    },
  },
}))
