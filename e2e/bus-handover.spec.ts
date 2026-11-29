import { expect, test } from '@playwright/test'

test('a mapped bus stop can be shared to a mobile companion without passenger data', async ({ page, context }, info) => {
  test.setTimeout(90_000)
  await page.goto('/')
  await page.getByRole('button', { name: /^Bus connections/ }).click()
  await expect(page.getByRole('heading', { name: 'Nearby mapped bus stops' })).toBeVisible()
  await page.getByRole('button', { name: /^Send to phone/ }).first().click()
  await expect(page.getByAltText('QR code for this bus stop')).toBeVisible()

  const link = page.getByRole('link', { name: 'Open shared bus stop' })
  await expect(link).toBeVisible()
  const url = new URL((await link.getAttribute('href'))!)
  expect(url.origin).toBe(new URL(page.url()).origin)
  expect([...url.searchParams.keys()]).toEqual(['bus'])
  expect(url.hash).toBe('')
  const [stationId, stopId] = url.searchParams.get('bus')!.split(',')
  expect(stationId).toBe('msheireb')
  expect(stopId).toMatch(/^(node|way|relation)\/\d+$/u)

  const phone = await context.newPage()
  await phone.setViewportSize({ width: 390, height: 844 })
  await phone.goto(url.href)
  await expect(phone.getByRole('heading', { name: 'Your bus connection' })).toBeVisible()
  await expect(phone.getByText('Shared bus stop', { exact: true })).toBeVisible()
  await expect(phone.getByText('Bus schedules and arrivals are unavailable')).toBeVisible()
  await expect(phone.getByRole('combobox', { name: 'Show a bus stop on the map' })).toHaveValue(stopId)
  expect(await phone.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  await phone.screenshot({ path: info.outputPath('mobile-bus-connection.png'), fullPage: true })
})

test('unrecognized bus selections leave the kiosk at its normal entry screen', async ({ page }) => {
  await page.goto('/?bus=msheireb%2Cnode%2F0')
  await expect(page.getByRole('heading', { name: 'Where are we going?' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Your bus connection' })).toHaveCount(0)
})
