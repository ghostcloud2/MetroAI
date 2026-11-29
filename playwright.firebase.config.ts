import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './src/operator/e2e',
  outputDir: './test-results/firebase',
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  use: {
    baseURL: 'http://127.0.0.1:4181',
    viewport: { width: 1320, height: 940 },
    reducedMotion: 'reduce',
    launchOptions: {
      executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE,
      args: ['--enable-webgl', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
    },
  },
  webServer: {
    command: './node_modules/.bin/vite --host 127.0.0.1 --port 4181 --strictPort',
    url: 'http://127.0.0.1:4181/operator',
    env: {
      VITE_USE_FIREBASE_EMULATORS: 'true',
      VITE_FIREBASE_API_KEY: 'demo-api-key',
      VITE_FIREBASE_AUTH_DOMAIN: 'demo-metroai.firebaseapp.com',
      VITE_FIREBASE_PROJECT_ID: 'demo-metroai',
      VITE_FIREBASE_APP_ID: 'demo-metroai',
    },
    timeout: 30_000,
  },
})
