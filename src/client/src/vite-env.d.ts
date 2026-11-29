/// <reference types="vite/client" />

// Typed environment variables; see "Client configuration" in the README.
interface ImportMetaEnv {
  readonly VITE_API_URL?: string
  readonly VITE_ACCESS_KEY?: string
  readonly VITE_EXAMPLE_SCORE?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
