/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { defineConfig, searchForWorkspaceRoot } from 'vite'

export default defineConfig({
  plugins: [react()],
  server: {
    fs: {
      // Example mode (S1-16) loads a Score from the shared contract fixtures.
      allow: [
        searchForWorkspaceRoot(process.cwd()),
        '../../tests/fixtures/contracts',
      ],
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test-setup.ts'],
  },
})
