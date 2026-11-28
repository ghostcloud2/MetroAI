import { randomBytes } from 'node:crypto'
import process from 'node:process'
import { expect, test, type Page } from '@playwright/test'
import { deleteApp, initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { getFirestore } from 'firebase-admin/firestore'

async function signIn(page: Page, email: string, password: string, button: string) {
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(password)
  await page.getByRole('button', { name: button, exact: true }).click()
}

test('enrolls a kiosk, delivers notices and handles assistance and feedback', async ({ page, browser, baseURL }) => {
  if (process.env.FIREBASE_AUTH_EMULATOR_HOST !== '127.0.0.1:9099' ||
    process.env.FIRESTORE_EMULATOR_HOST !== '127.0.0.1:8089') {
    throw new Error('Run the test against the MetroAI loopback Auth and Firestore emulators.')
  }

  const tenantId = `tenant-${randomBytes(6).toString('hex')}`
  const adminEmail = `${tenantId}-admin@example.test`
  const kioskEmail = `${tenantId}-kiosk@example.test`
  const password = randomBytes(24).toString('base64url')
  const admin = initializeApp({ projectId: 'demo-metroai' }, tenantId)
  const auth = getAuth(admin)
  const db = getFirestore(admin)
  const tenant = db.collection('tenants').doc(tenantId)
  const kioskContext = await browser.newContext({ baseURL, reducedMotion: 'reduce' })
  const users: string[] = []

  try {
    const manager = await auth.createUser({ email: adminEmail, password })
    users.push(manager.uid)
    const device = await auth.createUser({ email: kioskEmail, password })
    users.push(device.uid)

    await Promise.all([
      auth.setCustomUserClaims(manager.uid, { tenantId, role: 'tenant-admin' }),
      auth.setCustomUserClaims(device.uid, { tenantId, role: 'kiosk', stationId: 'msheireb' }),
      tenant.collection('members').doc(manager.uid).set({ active: true, role: 'tenant-admin' }),
      tenant.collection('members').doc(device.uid).set({ active: true, role: 'kiosk', stationId: 'msheireb' }),
    ])

    await page.goto('/operator')
    await signIn(page, adminEmail, password, 'Sign in')
    await expect(page.getByRole('heading', { name: 'Station registry' })).toBeVisible()
    await page.getByLabel('Station ID').fill('msheireb')
    await page.getByLabel('Display name').fill('Msheireb')
    await page.getByRole('button', { name: 'Save station' }).click()
    await expect(page.getByText('Station saved.', { exact: true })).toBeVisible()

    const kiosk = await kioskContext.newPage()
    await kiosk.goto('/operator/kiosk')
    await signIn(kiosk, kioskEmail, password, 'Enroll kiosk')
    await expect(kiosk.getByText(/Enrolled for station/)).toContainText('msheireb')
    await kiosk.getByRole('link', { name: 'MetroAI', exact: true }).click()

    await page.getByLabel('Title').fill('South entrance')
    await page.getByLabel('Message').fill('Use the south entrance this afternoon.')
    await page.getByLabel('Audience').selectOption('msheireb')
    await page.getByLabel('Publication status').selectOption('published')
    await page.getByRole('button', { name: 'Save announcement' }).click()
    await expect(page.getByText('Announcement published.', { exact: true })).toBeVisible()
    await expect(kiosk.getByText('Use the south entrance this afternoon.')).toBeVisible()

    await page.getByRole('button', { name: 'Edit announcement South entrance' }).click()
    await page.getByLabel('Publication status').selectOption('draft')
    await page.getByRole('button', { name: 'Save announcement' }).click()
    await expect(page.getByText('Draft saved.', { exact: true })).toBeVisible()
    await expect(kiosk.getByText('Use the south entrance this afternoon.')).toHaveCount(0)

    await kiosk.getByRole('button', { name: /^Get assistance/ }).click()
    await kiosk.getByLabel('Type of assistance').selectOption('accessibility')
    await kiosk.getByRole('button', { name: 'Send request' }).click()
    await expect(kiosk.getByText('Request sent. Waiting for station staff to acknowledge it.')).toBeVisible()

    const queue = page.getByRole('region', { name: 'Station assistance' })
    await expect(queue.getByText('Accessibility assistance')).toBeVisible()
    await queue.getByRole('button', { name: 'Acknowledge' }).click()
    await expect(kiosk.getByText('Station staff acknowledged your request.')).toBeVisible()
    await queue.getByRole('button', { name: 'Resolve' }).click()
    await expect(kiosk.getByText('Station staff closed the request.')).toBeVisible()
    await expect(queue.getByText('No open requests.')).toBeVisible()

    await kiosk.getByRole('button', { name: 'Helpful', exact: true }).click()
    await expect(kiosk.getByText('Feedback recorded. Thank you.')).toBeVisible()
    await expect(page.getByText(/1 of 1 response rated Helpful across 1 kiosk/)).toBeVisible()
  } finally {
    await kioskContext.close()
    await Promise.all([db.recursiveDelete(tenant), ...users.map((uid) => auth.deleteUser(uid))])
    await deleteApp(admin)
  }
})
