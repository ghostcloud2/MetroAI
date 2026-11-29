import { useEffect, useState } from 'react'
import { watchIdentity, type StaffIdentity } from './auth'
import { firebaseConfigured } from './firebase'
import { watchPublishedNotices, type PublishedNotice } from './records'
import './operator.css'

function NoticeFeed({ tenantId, stationId }: { tenantId: string; stationId: string }) {
  const [notices, setNotices] = useState<PublishedNotice[]>([])
  useEffect(() => watchPublishedNotices(tenantId, stationId, setNotices, () => setNotices([])), [tenantId, stationId])

  if (notices.length === 0) return null

  return (
    <section className="kiosk-announcements" aria-labelledby="kiosk-announcements-heading">
      <h2 id="kiosk-announcements-heading">Station announcements</h2>
      <ul>
        {notices.map(({ id, title, body }) => (
          <li key={id}><strong>{title}</strong><p>{body}</p></li>
        ))}
      </ul>
    </section>
  )
}

export default function KioskAnnouncements() {
  const [identity, setIdentity] = useState<StaffIdentity>()
  useEffect(() => {
    if (!firebaseConfigured) return
    try {
      return watchIdentity('kiosk', setIdentity)
    } catch {
      setIdentity({ state: 'error' })
    }
  }, [])

  if (identity?.state !== 'active' || identity.access.role !== 'kiosk') return null

  const { tenantId, stationId } = identity.access
  return <NoticeFeed key={`${identity.user.uid}/${tenantId}/${stationId}`} tenantId={tenantId} stationId={stationId} />
}
