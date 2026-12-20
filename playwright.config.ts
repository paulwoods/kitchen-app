import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: 'e2e',
  testMatch: '**/*.spec.ts',
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  expect: {
    // CI renders with the same font family (Noto Sans in the workflow) but a slightly different
    // build than a desktop machine; pixel diffs sit near 1% there. Keep the headroom small.
    toHaveScreenshot: { maxDiffPixelRatio: 0.02 },
  },
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: 'http://localhost:5173/',
    colorScheme: 'light',
  },
  webServer: {
    command: 'npm run dev -- --strictPort',
    url: 'http://localhost:5173/',
    reuseExistingServer: true,
  },
  projects: [
    { name: 'desktop', use: { viewport: { width: 1440, height: 900 } } },
    { name: 'phone', use: { viewport: { width: 390, height: 844 } } },
  ],
})
