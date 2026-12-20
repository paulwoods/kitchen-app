import { defineConfig } from 'vitest/config'

// The e2e Playwright specs live in e2e/; vitest only runs the unit tests in src/.
export default defineConfig({
  test: { exclude: ['e2e/**', 'node_modules/**'] },
})
