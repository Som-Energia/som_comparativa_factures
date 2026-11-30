import react from "@vitejs/plugin-react"
import { readFileSync } from "node:fs"
import { defineConfig } from "vite"

const appVersion = (
  process.env.APP_VERSION ||
  readFileSync(new URL("../VERSION", import.meta.url), "utf8")
).trim()

export default defineConfig({
  plugins: [react()],
  define: {
    __APP_VERSION__: JSON.stringify(`v${appVersion}`),
  },
  server: {
    port: 5173,
    proxy: {
      "/api": "http://localhost:5000",
    },
  },
})
