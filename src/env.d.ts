// Settings Vite reads from .env files and the build environment.
// Docs: https://vite.dev/guide/env-and-mode
interface ImportMetaEnv {
  // Base address of the word-submission server, e.g. https://example.com
  readonly VITE_API_URL?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
