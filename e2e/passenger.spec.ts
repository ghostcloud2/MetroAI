import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

test('kiosk renders the Qatar clock, 3D scene and touch services', async ({ page }, info) => {
  const pageErrors: string[] = []
  page.on('pageerror', error => pageErrors.push(error.message))
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Where are we going?' })).toBeVisible()
  await expect(page.getByText('Msheireb', { exact: true }).first()).toBeVisible()
  const actualQatarTime = await page.locator('.clock-block time').evaluate(clock => {
    const date = new Date((clock as HTMLTimeElement).dateTime)
    return { label: clock.textContent, formatted: new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Qatar', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    }).format(date) }
  })
  expect(actualQatarTime.label).toBe(actualQatarTime.formatted)
  await expect(page.locator('.stage [data-scene-ready=true] canvas')).toBeVisible()
  await page.screenshot({ path: info.outputPath('kiosk-landscape.png'), fullPage: true })
  const accessibility = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()
  expect(accessibility.violations.map(({ id, nodes }) => ({ id, targets: nodes.map(node => node.target) }))).toEqual([])
  expect(pageErrors).toEqual([])
})

test('train times handle absent feeds honestly and offline text opens fares', async ({ page }) => {
  await page.goto('/')
  const response = page.waitForResponse(resp => resp.url().includes('/api/departures?'))
  await page.getByRole('button', { name: /^Train times/ }).click()
  expect((await (await response).json()).status).toBe('unavailable')
  await expect(page.getByText('Departure information is unavailable.')).toBeVisible()
  await page.getByText('Published operating hours', { exact: true }).click()
  await expect(page.getByText('Saturday to Thursday')).toBeVisible()
  await page.getByRole('button', { name: 'Type a question' }).click()
  await page.getByRole('textbox', { name: 'Your question' }).fill('How much are fares?')
  await page.getByRole('button', { name: 'Send', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Tickets & fares' })).toBeVisible()
  await expect(page.getByText(/QAR\s*2$/)).toBeVisible()
  await page.getByRole('button', { name: 'End session' }).click()
  await expect(page.getByRole('heading', { name: 'Tickets & fares' })).toHaveCount(0)
})

test('microphone consent can be canceled and camera-free recovery works after offline reload', async ({ page, context }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Start voice' }).click()
  await expect(page.getByRole('dialog', { name: 'Use the microphone?' })).toBeVisible()
  await page.getByRole('button', { name: 'Cancel' }).click()
  await expect(page.getByRole('dialog')).toBeHidden()
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
    if (!navigator.serviceWorker.controller) {
      await new Promise<void>(resolve => navigator.serviceWorker.addEventListener('controllerchange', () => resolve(), { once: true }))
    }
  })
  await context.setOffline(true)
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Where are we going?' })).toBeVisible()
  await expect(page.locator('[data-scene-ready="true"] canvas')).toBeVisible()
  await page.getByRole('button', { name: /^Get assistance/ }).click()
  await expect(page.getByRole('heading', { name: 'Station staff' })).toBeVisible()
  await page.getByRole('button', { name: 'Privacy & camera' }).click()
  await expect(page.getByRole('button', { name: 'Enable camera' })).toBeVisible()
})

for (const viewport of [{ width: 390, height: 844 }, { width: 900, height: 1440 }, { width: 1024, height: 768 }]) {
  test(`touch layout and RTL at ${viewport.width}×${viewport.height}`, async ({ page }, info) => {
    await page.setViewportSize(viewport)
    await page.goto('/')
    await expect(page.locator('.stage [data-scene-ready=true] canvas')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Start voice' })).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width)
    if (viewport.width !== 1024) await page.screenshot({ path: info.outputPath(`kiosk-${viewport.width}.png`), fullPage: true })
    await page.getByLabel('Assistant language').selectOption('ar')
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
    await expect(page.getByRole('button', { name: 'ابدأ المحادثة الصوتية' })).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width)
  })
}

test('server rejects invalid passenger API inputs and serves safe headers', async ({ request }) => {
  const badStation = await request.get('/api/departures?stationId=unknown')
  expect(badStation.status()).toBe(400)
  const badWalk = await request.post('/api/walking', { data: { from: [0, 0], to: [51.5, 25.3] } })
  expect(badWalk.status()).toBe(400)
  const walk = await request.post('/api/walking', { data: { from: [51.5, 25.2], to: [51.5, 25.3] } })
  expect(await walk.json()).toEqual({ status: 'unavailable' })
  expect(walk.headers()['cache-control']).toBe('no-store')
  expect(walk.headers()['x-content-type-options']).toBe('nosniff')
  expect((await request.post('/api/walking', { headers: { 'Sec-Fetch-Site': 'cross-site' }, data: { from: [51.5, 25.2], to: [51.5, 25.3] } })).status()).toBe(403)
  expect((await request.get('/%2e%2e%2f.env')).status()).toBe(404)
  expect((await request.post('/api/departures')).status()).toBe(405)
})

test('an unconfigured operator workspace explains its dependency', async ({ page }) => {
  await page.goto('/operator')
  await expect(page.getByRole('heading', { name: 'MetroAI operations' })).toBeVisible()
  await expect(page.getByText(/operator services are unavailable/i)).toBeVisible()
})

test('touch inactivity warns passengers, allows extension and clears the session', async ({ page }) => {
  await page.clock.install()
  await page.goto('/')
  await page.getByRole('button', { name: /^Tickets & fares/ }).click()
  const warning = page.getByText('This session will end in 30 seconds.')
  await page.clock.fastForward(240_000)
  await expect(warning).toBeVisible()
  await page.getByRole('button', { name: 'Continue session' }).click()
  await expect(warning).toBeHidden()
  await page.clock.fastForward(30_000)
  await expect(page.getByRole('heading', { name: 'Tickets & fares' })).toBeVisible()
  await page.clock.fastForward(210_000)
  await expect(warning).toBeVisible()
  await page.clock.fastForward(30_000)
  await expect(page.getByRole('heading', { name: 'Tickets & fares' })).toHaveCount(0)
  await expect(page.locator('.assistant-status')).toContainText('Ready to help')
})
