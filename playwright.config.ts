import { defineConfig } from '@playwright/test'

// The sweep opens the built screens with a backend behind the same address (README "화면 훑기").
export default defineConfig({
  testDir: 'e2e',
  workers: 1,
  forbidOnly: true,
  reporter: 'list',
  timeout: 5 * 60_000,
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'http://127.0.0.1:4173',
    channel: 'chrome',
  },
  projects: [
    { name: 'seed', testMatch: 'seed.setup.ts' },
    { name: 'screens', testMatch: '*.e2e.ts', dependencies: ['seed'] },
  ],
})
