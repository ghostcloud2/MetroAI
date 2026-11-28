import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './e2e',
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 12_000 },
  use: {
    baseURL: 'http://127.0.0.1:8877',
    viewport: { width: 1440, height: 1000 },
    reducedMotion: 'reduce',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    launchOptions: {
      executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE,
      args: ['--enable-webgl', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
    },
  },
  webServer: {
    command: 'node --import tsx server/index.ts',
    url: 'http://127.0.0.1:8877/api/health',
    env: { HOST: '127.0.0.1', PORT: '8877', METROAI_VOICE_LOCAL_DEV: '0', GEMINI_API_KEY: '', GTFS_REALTIME_URL: '', VALHALLA_ROUTE_URL: '', METROAI_OPERATIONAL_DATA: '' },
    reuseExistingServer: false,
    timeout: 30_000,
  },
})
