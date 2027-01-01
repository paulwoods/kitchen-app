import { defineConfig } from '@playwright/test'

// The tests run against a fresh build, on a port of its own: a page loads far faster than from the dev server, which sends
// every module by itself. CI builds with React's development version, slower, so that its warnings fail the tests there.
const URL = 'http://localhost:5180/'
const OUT = 'node_modules/.e2e'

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
    baseURL: URL,
    colorScheme: 'light',
  },
  webServer: {
    command: `node e2e/freshDatabase.ts && vite build --outDir ${OUT}/dist && vite build --ssr server/index.ts --outDir ${OUT}/dist-server && exec node ${OUT}/dist-server/index.js`,
    url: `${URL}api/projects`, // answers once the database does too
    env: {
      NODE_ENV: process.env.CI ? 'development' : 'production',
      PORT: '5180',
      PGHOST: process.env.PGHOST ?? 'localhost',
      PGUSER: process.env.PGUSER ?? 'postgres',
      PGPASSWORD: process.env.PGPASSWORD ?? 'postgres',
      PGDATABASE: 'kitchenapp_e2e', // whatever the shell says: that is where the real Projects are
    },
  },
  projects: [
    { name: 'desktop', use: { viewport: { width: 1440, height: 900 } } },
    { name: 'phone', use: { viewport: { width: 390, height: 844 } } },
  ],
})
