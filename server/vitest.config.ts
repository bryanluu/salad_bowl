import { defineConfig } from 'vitest/config'

// Without this file, Vitest would use the frontend's ../vite.config.ts.
export default defineConfig({
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
    env: { ALLOWED_ORIGINS: 'https://allowed.example' },
  },
})
