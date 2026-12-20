import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

// In dev the Projects API runs inside Vite's own server, so `npm run dev` is the whole app.
const api: Plugin = {
  name: 'projects-api',
  configureServer(server) {
    server.middlewares.use(async (req, res, next) => {
      const { handleApi } = await server.ssrLoadModule('/server/api.ts')
      if (!(await handleApi(req, res))) next()
    })
  },
}

// https://vite.dev/config/
export default defineConfig(({ isSsrBuild }) => ({
  plugins: [react(), api],
  // The server build bundles pg in, so the image needs no node_modules; public/ belongs to the app's build only.
  ssr: isSsrBuild ? { noExternal: true } : {},
  build: { copyPublicDir: !isSsrBuild },
}))
