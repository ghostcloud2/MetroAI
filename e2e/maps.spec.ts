import { expect, test } from '@playwright/test'

test('station search, MapLibre themes and QR handover preserve the journey', async ({ page, context }, info) => {
  test.setTimeout(120_000)
  const browserErrors: string[] = []
  page.on('pageerror', error => browserErrors.push(error.message))
  await page.goto('/')
  await page.getByRole('button', { name: /^Plan a journey/ }).click()

  const planner = page.getByRole('region', { name: 'Journey planner' })
  await expect(planner).toBeVisible()
  const destination = planner.getByRole('combobox', { name: 'To', exact: true })
  await destination.fill('airport')
  await expect(planner.getByRole('option', { name: /Hamad International Airport/ })).toBeVisible()
  await destination.press('Enter')

  await expect(planner.getByText('Msheireb to Hamad International Airport T1', { exact: true })).toBeVisible()
  await expect(planner.getByText('5 stops · Direct')).toBeVisible()
  await expect(planner.locator('canvas.maplibregl-canvas')).toBeVisible()
  await expect(planner.locator('[data-map-ready="true"][data-osm-basemap="true"]')).toBeVisible()
  await expect(planner.getByText(/Local rail map/)).toBeVisible()
  await planner.getByRole('button', { name: 'Switch map to day theme' }).click()
  await expect(planner.getByRole('button', { name: 'Switch map to night theme' })).toBeVisible()
  await expect(planner.getByRole('link', { name: 'OpenStreetMap contributors' })).toBeVisible()
  await expect(planner.locator('[data-map-ready="true"]')).toBeVisible()

  await planner.getByText('Take this journey with you').click()
  await expect(planner.getByAltText('QR code for this journey')).toBeVisible()
  const link = await planner.getByRole('link', { name: 'open the mobile journey' }).getAttribute('href')
  expect(link).toContain('journey=msheireb%2Chamad-international-airport-t1')

  await page.screenshot({ path: info.outputPath('kiosk-journey.png'), fullPage: true })
  expect(browserErrors).toEqual([])
  await page.close()

  const phone = await context.newPage()
  await phone.setViewportSize({ width: 390, height: 844 })
  await phone.goto(link!)
  const companion = phone.getByRole('region', { name: 'Mobile journey companion' })
  await expect(companion.getByText('Msheireb to Hamad International Airport T1', { exact: true })).toBeVisible()
  await expect(companion.getByRole('button', { name: 'Walk to Msheireb' })).toBeVisible()
  expect(await phone.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  await expect(companion.locator('[data-map-ready="true"]')).toBeVisible()
  await phone.screenshot({ path: info.outputPath('mobile-journey.png'), fullPage: true })
})
