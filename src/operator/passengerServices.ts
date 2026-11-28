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
  type Timestamp,
} from 'firebase/firestore'
import type { KioskAccess } from './access'
import { firebaseServices } from './firebaseServices'

export const assistanceCategories = ['general', 'accessibility', 'language'] as const
export type AssistanceCategory = (typeof assistanceCategories)[number]
export type AssistanceStatus = 'requested' | 'acknowledged' | 'resolved'

interface Assistance {
  requestId: string
  stationId: string
  category: AssistanceCategory
  status: AssistanceStatus
  requestedAt: Timestamp
}

export type AssistanceItem = Assistance & { kioskId: string }

interface Feedback {
  submissionId: string
  helpful: number
  total: number
}

export class RequestInProgress extends Error {}

export async function requestAssistance(
  access: KioskAccess,
  uid: string,
  requestId: string,
  category: AssistanceCategory,
) {
  const { db } = firebaseServices('kiosk')
  const record = doc(db, 'tenants', access.tenantId, 'assistance', uid)
  await runTransaction(db, async (transaction) => {
    const current = (await transaction.get(record)).data() as Assistance | undefined
    if (current?.requestId === requestId) return
    if (current && current.status !== 'resolved') throw new RequestInProgress()

    transaction.set(record, {
      requestId,
      stationId: access.stationId,
      category,
      status: 'requested',
      requestedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  })
}

export function watchAssistanceStatus(
  tenantId: string,
  uid: string,
  requestId: string,
  update: (status?: AssistanceStatus) => void,
) {
  const { db } = firebaseServices('kiosk')
  return onSnapshot(doc(db, 'tenants', tenantId, 'assistance', uid), { includeMetadataChanges: true }, (snapshot) => {
    const record = snapshot.data() as Assistance | undefined
    update(!snapshot.metadata.fromCache && record?.requestId === requestId ? record.status : undefined)
  }, () => update())
}

export async function submitFeedback(
  access: KioskAccess,
  uid: string,
  submissionId: string,
  helpful: boolean,
) {
  const { db } = firebaseServices('kiosk')
  const record = doc(db, 'tenants', access.tenantId, 'feedback', uid)
  await runTransaction(db, async (transaction) => {
    const current = (await transaction.get(record)).data() as Feedback | undefined
    if (current?.submissionId === submissionId) return
    transaction.set(record, {
      submissionId,
      stationId: access.stationId,
      helpful: (current?.helpful ?? 0) + Number(helpful),
      total: (current?.total ?? 0) + 1,
      updatedAt: serverTimestamp(),
    })
  })
}

export function watchAssistanceQueue(tenantId: string, update: (items: AssistanceItem[] | null) => void) {
  const { db } = firebaseServices('operator')
  const records = collection(db, 'tenants', tenantId, 'assistance')
  const open = query(records, where('status', 'in', ['requested', 'acknowledged']), orderBy('requestedAt'), limit(100))
  return onSnapshot(open, { includeMetadataChanges: true }, (snapshot) => {
    update(snapshot.metadata.fromCache ? null : snapshot.docs.map((record) => ({
      ...record.data() as Assistance,
      kioskId: record.id,
    })))
  }, () => update(null))
}

export async function progressAssistance(tenantId: string, uid: string, item: AssistanceItem) {
  const { db } = firebaseServices('operator')
  const record = doc(db, 'tenants', tenantId, 'assistance', item.kioskId)
  await runTransaction(db, async (transaction) => {
    const current = (await transaction.get(record)).data() as Assistance | undefined
    if (current?.requestId !== item.requestId || current.status !== item.status || item.status === 'resolved') {
      throw new Error('This request has already changed')
    }
    transaction.update(record, {
      status: item.status === 'requested' ? 'acknowledged' : 'resolved',
      updatedAt: serverTimestamp(),
      updatedBy: uid,
    })
  })
}

export interface FeedbackSummary {
  kiosks: number
  total: number
  helpful: number
}

export function watchFeedback(tenantId: string, update: (result: FeedbackSummary | null) => void) {
  const { db } = firebaseServices('operator')
  const records = collection(db, 'tenants', tenantId, 'feedback')
  return onSnapshot(query(records, orderBy('updatedAt', 'desc'), limit(100)), { includeMetadataChanges: true }, (snapshot) => {
    if (snapshot.metadata.fromCache) {
      update(null)
      return
    }
    const result = snapshot.docs.reduce((summary, record) => {
      const { total, helpful } = record.data() as Feedback
      return { kiosks: summary.kiosks + 1, total: summary.total + total, helpful: summary.helpful + helpful }
    }, { kiosks: 0, total: 0, helpful: 0 })
    update(result)
  }, () => update(null))
}
