import { expect, test } from '@playwright/test'

test.use({
  launchOptions: {
    executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE,
    args: ['--disable-gpu', '--disable-webgl'],
  },
})

test('renders the portrait and interactive local map without WebGL', async ({ page }, info) => {
  await page.goto('/')
  await expect(page.locator('.stage [data-scene-ready="true"] canvas')).toBeVisible()
  const portraitCoverage = await page.locator('.stage').evaluate(stage => stage.getBoundingClientRect().width / innerWidth)
  expect(portraitCoverage).toBeGreaterThan(0.68)
  await page.screenshot({ path: info.outputPath('photoreal-kiosk.png'), fullPage: true })
  await page.getByRole('button', { name: /^Plan a journey/ }).click()
  await page.getByRole('button', { name: 'Hamad International Airport', exact: true }).click()
  await expect(page.getByText('5 stops · Direct')).toBeVisible()
  await expect(page.getByRole('img', { name: 'Interactive local rail map' })).toBeVisible()
  await expect(page.locator('[data-map-fallback][data-osm-basemap="true"]')).toBeVisible()
  await expect(page.locator('.station-map-legend button')).toHaveCount(7)
  await expect(page.getByRole('button', { name: /^Red Line.*Airport and Al Wakra/ })).toBeVisible()
  await expect(page.getByRole('button', { name: /^Orange Line.*Partial service/ })).toBeVisible()
  await expect(page.getByRole('button', { name: /^Pink Line.*Suspended/ })).toBeVisible()
  await expect(page.getByRole('button', { name: /^Turquoise Line.*Suspended/ })).toBeVisible()
  const purple = page.getByRole('button', { name: /^Purple Line.*Planned/ })
  await expect(purple).toHaveAttribute('aria-pressed', 'true')
  await purple.click()
  await expect(purple).toHaveAttribute('aria-pressed', 'false')
  await purple.click()
  await page.getByLabel('Show a station on the map').selectOption('katara')
  await expect(page.getByRole('button', { name: 'Go here' })).toBeVisible()
  await expect(page.getByRole('link', { name: /OpenStreetMap contributors/ })).toBeVisible()
  await page.getByRole('button', { name: 'Zoom in' }).click()
  await page.screenshot({ path: info.outputPath('local-route-without-webgl.png'), fullPage: true })
})
