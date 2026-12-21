/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  base: "/salad_bowl/",
  server: {
    host: "127.0.0.1",
    allowedHosts: ["main-framework.shire-tegu.ts.net"],
    // In development, the page calls /api/... on its own address, and Vite
    // forwards those requests to the server in server/. The browser only
    // talks to Vite, so no CORS is involved, and it also works when the dev
    // server is opened from another device.
    proxy: {
      "/api": {
        target: "http://127.0.0.1:3000",
        rewrite: (path) => path.replace(/^\/api/, ""),
      },
    },
  },
  plugins: [react()],
  test: {
    globals: true,
    include: ['src/**/*.test.{ts,tsx}'],
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
  },
})
