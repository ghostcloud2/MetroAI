import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  where,
  type FirestoreDataConverter,
  type Timestamp,
} from 'firebase/firestore'
import { firebaseServices } from './firebaseServices'

export interface StationInput {
  name: string
  active: boolean
}

export interface AnnouncementInput {
  title: string
  body: string
  status: 'draft' | 'published'
  stationId: string
}

interface RevisionFields {
  revision: number
  createdAt: Timestamp
  updatedAt: Timestamp
  createdBy: string
  updatedBy: string
}

export type StationRecord = StationInput & RevisionFields & { id: string }
export type AnnouncementRecord = AnnouncementInput & RevisionFields & { id: string }

type CollectionName = 'stations' | 'announcements'
type Editable = StationInput | AnnouncementInput

// Collection shape and tenant access are enforced by Firestore Security Rules.
function converter<T extends RevisionFields>(): FirestoreDataConverter<T> {
  return {
    fromFirestore: (snapshot, options) => snapshot.data(options) as T,
    toFirestore: (record) => record,
  }
}

function watchRecords<T extends RevisionFields>(
  tenantId: string,
  name: CollectionName,
  update: (records: Array<T & { id: string }>) => void,
  fail: () => void,
) {
  const { db } = firebaseServices('operator')
  const records = collection(db, 'tenants', tenantId, name).withConverter(converter<T>())
  return onSnapshot(query(records, orderBy('updatedAt', 'desc'), limit(100)), (snapshot) => {
    update(snapshot.docs.map((record) => ({ ...record.data(), id: record.id })))
  }, fail)
}

export function watchStations(tenantId: string, update: (stations: StationRecord[]) => void, fail: () => void) {
  return watchRecords<StationInput & RevisionFields>(tenantId, 'stations', update, fail)
}

export function watchAnnouncements(
  tenantId: string,
  update: (announcements: AnnouncementRecord[]) => void,
  fail: () => void,
) {
  return watchRecords<AnnouncementInput & RevisionFields>(tenantId, 'announcements', update, fail)
}

export interface PublishedNotice {
  id: string
  title: string
  body: string
}

export function watchPublishedNotices(
  tenantId: string,
  stationId: string,
  update: (notices: PublishedNotice[]) => void,
  fail: () => void,
) {
  const { db } = firebaseServices('kiosk')
  const records = collection(db, 'tenants', tenantId, 'notices')
  const published = query(records, where('stationId', 'in', ['', stationId]), orderBy('updatedAt', 'desc'), limit(25))

  return onSnapshot(published, { includeMetadataChanges: true }, (snapshot) => {
    // Avoid presenting stale cached notices when the network or permission state changes.
    if (snapshot.metadata.fromCache) {
      update([])
      return
    }
    update(snapshot.docs.map((record) => {
      const { title, body } = record.data() as Omit<PublishedNotice, 'id'>
      return { id: record.id, title, body }
    }))
  }, fail)
}

export class RevisionConflict extends Error {}

export async function saveRecord(
  tenantId: string,
  name: CollectionName,
  uid: string,
  fields: Editable,
  id?: string,
  expectedRevision?: number,
) {
  const { db } = firebaseServices('operator')
  const records = collection(db, 'tenants', tenantId, name)
  const record = id ? doc(records, id) : doc(records)

  await runTransaction(db, async (transaction) => {
    const previous = await transaction.get(record)
    const observedRevision = previous.data()?.revision
    if (observedRevision !== expectedRevision || (previous.exists() && expectedRevision === undefined)) {
      throw new RevisionConflict('This record changed while it was open. Select it again to reload.')
    }

    const audit = {
      updatedAt: serverTimestamp(),
      updatedBy: uid,
      revision: (expectedRevision ?? 0) + 1,
    }

    if (previous.exists()) {
      transaction.update(record, { ...fields, ...audit })
    } else {
      transaction.set(record, { ...fields, ...audit, createdAt: serverTimestamp(), createdBy: uid })
    }

    if ('status' in fields) {
      const notice = doc(db, 'tenants', tenantId, 'notices', record.id)
      if (fields.status === 'published') {
        const { title, body, stationId } = fields
        transaction.set(notice, { title, body, stationId, updatedAt: serverTimestamp() })
      } else if (previous.data()?.status === 'published') {
        transaction.delete(notice)
      }
    }
  })
}
