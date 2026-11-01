// End-to-end tests drive the production build at phone size, with Supabase
// replaced by the fake in e2e/fakeSupabase.ts.
//
//   npm run e2e       the suite (also runs in the deploy workflow)
//   npm run screens   a screenshot of every screen, into screens/

import { defineConfig } from '@playwright/test'
import { SUPABASE_KEY, SUPABASE_URL } from './e2e/fakeSupabase'

// Not 4173, which `npm run preview` takes by default: the two can run at once. E2E_PORT lets two
// checkouts run their suites side by side.
const PORT = Number(process.env.E2E_PORT ?? 4183)

export default defineConfig({
  testDir: 'e2e',
  testMatch: '*.e2e.ts',
  outputDir: 'test-results',
  fullyParallel: true,
  forbidOnly: process.env.CI !== undefined,
  reporter: process.env.CI === undefined ? 'list' : [['list'], ['github']],
  use: {
    baseURL: `http://localhost:${PORT}/first-course/`,
    browserName: 'chromium',
    // An iPhone-sized phone, in the cook's own time zone.
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
    timezoneId: 'America/Chicago',
    locale: 'en-US',
    trace: 'retain-on-failure',
    // The app shell's service worker (src/sw/) would answer the page's own requests, out of the fake's
    // sight. Only the tests of opening with no signal (offline.e2e.ts) let it register.
    serviceWorkers: 'block',
  },
  projects: [
    { name: 'phone', testIgnore: 'screens.e2e.ts' },
    { name: 'screens', testMatch: 'screens.e2e.ts' },
  ],
  webServer: {
    // Its own build, so the deploy build keeps the real Supabase URL.
    command: `npx vite build --outDir dist-e2e --emptyOutDir --logLevel warn && npx vite preview --outDir dist-e2e --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}/first-course/`,
    reuseExistingServer: false,
    timeout: 120_000,
    env: { VITE_SUPABASE_URL: SUPABASE_URL, VITE_SUPABASE_ANON_KEY: SUPABASE_KEY },
  },
})
