import path from 'node:path'
import { defineConfig, devices } from '@playwright/test'

const chrome = { ...devices['Desktop Chrome'], channel: 'chrome' as const }
const fixtureEnv = {
  ...process.env,
  CONTENT_FIXTURE: path.resolve('tests/fixtures/ana-luis.json'),
  RSVP_STORE: path.resolve('data/e2e-confirmaciones.jsonl'),
  SONG_STORE: path.resolve('data/e2e-canciones.json'),
}
const heroEnv = {
  ...process.env,
  CONTENT_FIXTURE: path.resolve('tests/fixtures/ana-luis-photos.json'),
  RSVP_STORE: path.resolve('data/e2e-hero-confirmaciones.jsonl'),
  SONG_STORE: path.resolve('data/e2e-hero-canciones.json'),
}
const notionEnv = { ...process.env }
delete notionEnv.CONTENT_FIXTURE
notionEnv.RSVP_STORE = path.resolve('data/e2e-notion-confirmaciones.jsonl')
notionEnv.SONG_STORE = path.resolve('data/e2e-notion-canciones.json')

export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  expect: { timeout: 15_000 },
  use: {
    channel: 'chrome',
    trace: 'retain-on-failure',
  },
  webServer: [
    {
      command: 'pnpm exec nuxt preview --host 127.0.0.1 --port 4173',
      url: 'http://127.0.0.1:4173',
      reuseExistingServer: false,
      timeout: 60_000,
      env: fixtureEnv,
    },
    {
      command: 'pnpm exec nuxt preview --host 127.0.0.1 --port 4174',
      url: 'http://127.0.0.1:4174',
      reuseExistingServer: false,
      timeout: 60_000,
      env: notionEnv,
    },
    {
      command: 'pnpm exec nuxt preview --host 127.0.0.1 --port 4175',
      url: 'http://127.0.0.1:4175',
      reuseExistingServer: false,
      timeout: 60_000,
      env: heroEnv,
    },
  ],
  projects: [
    {
      name: 'chrome',
      testIgnore: ['**/filled-page.spec.ts', '**/hero-controls.spec.ts', '**/section-snap.spec.ts'],
      use: { ...chrome, baseURL: 'http://127.0.0.1:4173' },
    },
    {
      name: 'hero-controls',
      testMatch: ['**/hero-controls.spec.ts', '**/section-snap.spec.ts'],
      use: { ...chrome, baseURL: 'http://127.0.0.1:4175' },
    },
    {
      name: 'filled-page',
      testMatch: '**/filled-page.spec.ts',
      timeout: 240_000,
      use: { ...chrome, baseURL: 'http://127.0.0.1:4174' },
    },
  ],
})
