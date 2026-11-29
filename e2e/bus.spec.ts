import { expect, test } from '@playwright/test'
import type { BusConnections } from '../src/bus'
import type { BusRide } from '../src/bus/rides'

test('shows sourced bus connections at the current interchange and at an airport station', async ({ page, request }) => {
  const stationResponse = await request.get('/api/bus-connections?stationId=msheireb')
  expect(stationResponse.ok()).toBe(true)
  expect(stationResponse.headers()['cache-control']).toBe('no-store')
  const connections = await stationResponse.json() as BusConnections
  expect(connections.station.id).toBe('msheireb')
  expect(connections.railLines.map(line => line.id).sort()).toEqual(['gold', 'green', 'red'])
  expect(connections.terminals).toContainEqual(expect.objectContaining({ id: 'msheireb', relationship: 'rail-interchange' }))
  expect(connections.verifiedRoutes.length).toBeGreaterThan(0)
  expect(connections.departuresStatus).toBe('unavailable')
  expect((await request.get('/api/bus-connections?stationId=unknown')).status()).toBe(400)

  await page.goto('/')
  await page.getByRole('button', { name: /^Bus connections/ }).click()
  const panel = page.getByRole('region', { name: 'Bus connections' })
  await expect(panel.getByRole('heading', { name: 'Msheireb' })).toBeVisible()
  await expect(panel.getByRole('heading', { name: 'Published bus routes' })).toBeVisible()
  await expect(panel.getByText('Msheireb Bus Station', { exact: true }).first()).toBeVisible()
  await expect(panel.getByText('Bus schedules and arrivals are unavailable', { exact: true })).toBeVisible()

  const picker = panel.getByRole('combobox', { name: 'Connection station' })
  await picker.fill('Hamad International Airport')
  await panel.getByRole('option', { name: /Hamad International Airport/ }).click()
  await expect(panel.getByRole('heading', { name: 'Hamad International Airport T1' })).toBeVisible()
  await expect(panel.getByRole('heading', { name: 'Nearby mapped bus stops' })).toBeVisible()
  await expect(panel.getByText(/straight line from the mapped station/)).toBeVisible()

  const response = await request.get('/api/bus-rides?from=hamad-international-airport-t1&to=oqba-ibn-nafie')
  expect(response.ok()).toBe(true)
  const { rides } = await response.json() as { rides: BusRide[] }
  expect(rides).toContainEqual(expect.objectContaining({
    route: expect.objectContaining({ id: '757' }),
    boarding: expect.objectContaining({ stopId: '49604' }),
    alighting: expect.objectContaining({ stopId: '48102' }),
    stops: 3,
  }))
  expect((await request.get('/api/bus-rides?from=msheireb&to=msheireb')).status()).toBe(400)

  await panel.getByText('Direct bus options between stations', { exact: true }).click()
  await panel.getByRole('combobox', { name: 'Bus destination station' }).fill('Oqba')
  await panel.getByRole('option', { name: /Oqba Ibn Nafie/ }).click()
  const options = panel.getByRole('list', { name: 'Direct bus options between stations' })
  await expect(options).toContainText('757')
  await expect(options).toContainText('Entrance 1 Oqba Bin Nafie Station')
})
