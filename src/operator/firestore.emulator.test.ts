import { readFile } from 'node:fs/promises'
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing'
import firebase from 'firebase/compat/app'
import 'firebase/compat/firestore'
import 'firebase/compat/storage'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'

const { serverTimestamp } = firebase.firestore.FieldValue
const projectId = 'demo-metroai'
let environment: RulesTestEnvironment

beforeAll(async () => {
  environment = await initializeTestEnvironment({
    projectId,
    firestore: { rules: await readFile('firestore.rules', 'utf-8') },
    storage: { rules: await readFile('storage.rules', 'utf-8') },
  })
})

afterAll(async () => {
  await environment?.cleanup()
})

beforeEach(async () => {
  await environment.clearFirestore()
  await environment.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore()
    const batch = db.batch()
    batch.set(db.doc('tenants/doha/members/manager'), { role: 'tenant-admin', active: true })
    batch.set(db.doc('tenants/doha/members/staff'), { role: 'operator', active: true })
    batch.set(db.doc('tenants/doha/members/kiosk'), { role: 'kiosk', active: true, stationId: 'msheireb' })
    batch.set(db.doc('tenants/lusail/members/other-staff'), { role: 'operator', active: true })
    batch.set(db.doc('tenants/doha/stations/msheireb'), { name: 'Msheireb', active: true })
    await batch.commit()
  })
})

function operator(uid: string, role: 'operator' | 'tenant-admin' = 'operator', tenantId = 'doha') {
  return environment.authenticatedContext(uid, { tenantId, role }).firestore()
}

function kiosk(stationId = 'msheireb') {
  return environment.authenticatedContext('kiosk', { tenantId: 'doha', role: 'kiosk', stationId }).firestore()
}

const created = (uid: string) => ({
  createdAt: serverTimestamp(), updatedAt: serverTimestamp(), createdBy: uid, updatedBy: uid, revision: 1,
})

function publish(db: firebase.firestore.Firestore, id: string, stationId: string) {
  const notice = { title: 'Station notice', body: 'Use the south entrance.', stationId }
  const batch = db.batch()
  batch.set(db.doc(`tenants/doha/announcements/${id}`), { ...notice, ...created('staff'), status: 'published' })
  batch.set(db.doc(`tenants/doha/notices/${id}`), { ...notice, updatedAt: serverTimestamp() })
  return batch.commit()
}

describe('Firebase tenant boundaries', () => {
  it('denies unauthenticated, other tenant, elevated and unprovisioned access', async () => {
    for (const db of [
      environment.unauthenticatedContext().firestore(),
      operator('other-staff', 'operator', 'lusail'),
      operator('staff', 'tenant-admin'),
      operator('unknown'),
    ]) {
      await assertFails(db.doc('tenants/doha/stations/msheireb').get())
    }
    await assertSucceeds(operator('staff').doc('tenants/doha/members/staff').get())
    await assertFails(operator('staff').doc('tenants/doha/members/manager').get())
    await assertFails(operator('manager', 'tenant-admin').doc('tenants/doha/members/staff').update({ role: 'tenant-admin' }))
  })

  it('allows only tenant administrators to write station records with correct attribution and revision', async () => {
    const manager = operator('manager', 'tenant-admin')
    const data = { name: 'West Bay', active: true, ...created('manager') }
    const station = manager.doc('tenants/doha/stations/west-bay')
    await assertFails(operator('staff').doc('tenants/doha/stations/west-bay').set({ ...data, ...created('staff') }))
    await assertFails(station.set({ ...data, createdBy: 'staff' }))
    await assertFails(station.set({ ...data, unexpected: true }))
    await assertSucceeds(station.set(data))
    await assertFails(station.update({ active: false, updatedAt: serverTimestamp(), revision: 3 }))
    await assertSucceeds(station.update({ active: false, updatedAt: serverTimestamp(), revision: 2 }))
  })

  it('revokes permission as soon as the membership record is deactivated', async () => {
    const station = operator('staff').doc('tenants/doha/stations/msheireb')
    await assertSucceeds(station.get())
    await environment.withSecurityRulesDisabled(async (context) => {
      await context.firestore().doc('tenants/doha/members/staff').update({ active: false })
    })
    await assertFails(station.get())
  })

  it('requires a bounded tenant-scoped operator query', async () => {
    const stations = operator('staff').collection('tenants/doha/stations')
    await assertFails(stations.get())
    await assertSucceeds(stations.limit(100).get())
  })
})

describe('notice publication', () => {
  it('publishes and withdraws an exact projection atomically', async () => {
    const staff = operator('staff')
    const announcement = staff.doc('tenants/doha/announcements/targeted')
    const notice = staff.doc('tenants/doha/notices/targeted')

    await assertFails(announcement.set({
      title: 'Notice', body: 'Entrance closed', stationId: 'msheireb', status: 'published', ...created('staff'),
    }))
    await assertFails(notice.set({ title: 'Notice', body: 'Changed', stationId: '', updatedAt: serverTimestamp() }))
    await assertSucceeds(publish(staff, 'targeted', 'msheireb'))

    const kioskNotice = kiosk().doc('tenants/doha/notices/targeted')
    const snapshot = await assertSucceeds(kioskNotice.get())
    expect(Object.keys(snapshot.data() ?? {}).sort()).toEqual(['body', 'stationId', 'title', 'updatedAt'])

    const draft = { status: 'draft', revision: 2, updatedAt: serverTimestamp(), updatedBy: 'staff' }
    await assertFails(announcement.update(draft))
    const batch = staff.batch()
    batch.update(announcement, draft)
    batch.delete(notice)
    await assertSucceeds(batch.commit())
    await assertFails(kioskNotice.get())
  })

  it('only serves network-wide and assigned-station notices to a correctly bound active kiosk', async () => {
    const staff = operator('staff')
    await publish(staff, 'targeted', 'msheireb')
    await publish(staff, 'network', '')
    await publish(staff, 'other', 'west-bay')
    const db = kiosk()
    await assertFails(db.doc('tenants/doha/announcements/targeted').get())
    await assertFails(db.doc('tenants/doha/notices/other').get())
    await assertFails(kiosk('west-bay').doc('tenants/doha/notices/network').get())
    await assertFails(db.collection('tenants/doha/notices').limit(25).get())

    const list = db.collection('tenants/doha/notices')
      .where('stationId', 'in', ['', 'msheireb']).orderBy('updatedAt', 'desc').limit(25)
    const result = await assertSucceeds(list.get())
    expect(result.docs.map((record) => record.id).sort()).toEqual(['network', 'targeted'])

    await environment.withSecurityRulesDisabled(async (context) => {
      await context.firestore().doc('tenants/doha/stations/msheireb').update({ active: false })
    })
    await assertFails(list.get())
  })
})

describe('storage defaults', () => {
  it('rejects upload and download for anonymous and privileged client roles', async () => {
    const bucket = `gs://${projectId}.appspot.com`
    await environment.withSecurityRulesDisabled(async (context) => {
      await context.storage(bucket).ref('tenants/doha/private.txt').putString('fixture')
    })
    for (const context of [
      environment.unauthenticatedContext(),
      environment.authenticatedContext('manager', { tenantId: 'doha', role: 'tenant-admin' }),
    ]) {
      const storage = context.storage(bucket)
      await assertFails(storage.ref('tenants/doha/private.txt').getMetadata())
      await assertFails(Promise.resolve(storage.ref('tenants/doha/new.txt').putString('blocked')))
    }
  })
})

describe('enrolled kiosk passenger services', () => {
  const firstId = 'a0000000-0000-0000-0000-000000000000'
  const secondId = 'b0000000-0000-0000-0000-000000000000'

  it('limits requests to the assigned kiosk and enforces staff-only status progression', async () => {
    const path = 'tenants/doha/assistance/kiosk'
    const device = kiosk()
    const request = {
      requestId: firstId,
      stationId: 'msheireb',
      category: 'accessibility',
      status: 'requested',
      requestedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }
    const record = device.doc(path)
    const staff = operator('staff').doc(path)
    const transition = { updatedBy: 'staff', updatedAt: serverTimestamp() }

    await assertFails(environment.unauthenticatedContext().firestore().doc(path).set(request))
    await assertFails(staff.set(request))
    await assertFails(device.doc('tenants/doha/assistance/another-kiosk').set(request))
    await assertFails(record.set({ ...request, stationId: 'west-bay' }))
    await assertFails(record.set({ ...request, passengerName: 'Forbidden field' }))
    await assertSucceeds(record.set(request))
    await assertFails(record.set({ ...request, requestId: secondId }))
    await assertFails(record.update({ ...transition, status: 'acknowledged' }))
    await assertFails(operator('other-staff', 'operator', 'lusail').doc(path).get())
    await assertFails(staff.update({ ...transition, status: 'resolved' }))
    await assertFails(staff.update({ ...transition, category: 'general', status: 'acknowledged' }))
    await assertSucceeds(staff.update({ ...transition, status: 'acknowledged' }))
    await assertSucceeds(staff.update({ ...transition, status: 'resolved' }))
    await assertFails(record.set({ ...request, requestId: secondId }))

    await environment.withSecurityRulesDisabled(async (context) => {
      await context.firestore().doc(path).update({ requestedAt: firebase.firestore.Timestamp.fromMillis(1) })
    })
    await assertFails(record.set(request))
    await assertSucceeds(record.set({ ...request, requestId: secondId }))
    const open = operator('staff').collection('tenants/doha/assistance')
      .where('status', 'in', ['requested', 'acknowledged']).orderBy('requestedAt').limit(100)
    expect((await assertSucceeds(open.get())).size).toBe(1)
  })

  it('requires one bounded counter increment and an active station for feedback', async () => {
    const path = 'tenants/doha/feedback/kiosk'
    const record = kiosk().doc(path)
    const rating = { submissionId: firstId, stationId: 'msheireb', total: 1, helpful: 1, updatedAt: serverTimestamp() }

    await assertFails(record.set({ ...rating, total: 2 }))
    await assertFails(operator('staff').doc(path).set(rating))
    await assertFails(kiosk('west-bay').doc(path).set(rating))
    await assertSucceeds(record.set(rating))
    await assertFails(record.set({ ...rating, total: 2, helpful: 2, submissionId: secondId }))

    await environment.withSecurityRulesDisabled(async (context) => {
      await context.firestore().doc(path).update({ updatedAt: firebase.firestore.Timestamp.fromMillis(1) })
    })
    await assertFails(record.set({ ...rating, total: 2, helpful: 2 }))
    await assertFails(record.set({ ...rating, total: 2, helpful: 0, submissionId: secondId }))
    await assertSucceeds(record.set({ ...rating, total: 2, helpful: 1, submissionId: secondId }))
    expect((await assertSucceeds(operator('staff').doc(path).get())).data()?.total).toBe(2)
    await assertFails(operator('other-staff', 'operator', 'lusail').doc(path).get())

    await environment.withSecurityRulesDisabled(async (context) => {
      await context.firestore().doc('tenants/doha/stations/msheireb').update({ active: false })
    })
    await assertFails(record.get())
  })
})
