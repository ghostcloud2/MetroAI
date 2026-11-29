import { signInWithEmailAndPassword, signOut } from 'firebase/auth'
import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { isIdentifier } from './access'
import { watchIdentity, type StaffIdentity } from './auth'
import { firebaseConfigured, firebaseEmulated } from './firebase'
import { firebaseServices, type Device } from './firebaseServices'
import { OperatorServices } from './OperatorServices'
import {
  RevisionConflict,
  saveRecord,
  watchAnnouncements,
  watchStations,
  type AnnouncementRecord,
  type StationRecord,
} from './records'
import './operator.css'

function OperatorFrame({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="operator-shell">
      <header className="operator-header">
        <a href="/">MetroAI</a>
        <a href="/operator">Operator sign-in</a>
        <a href="/operator/kiosk">Enroll this kiosk</a>
      </header>
      <h1>{title}</h1>
      {firebaseEmulated && <p className="operator-demo">Local demo. Use emulator credentials only.</p>}
      {children}
    </main>
  )
}

function CredentialForm({ device }: { device: Device }) {
  const [working, setWorking] = useState(false)
  const [message, setMessage] = useState('')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const fields = new FormData(form)
    setWorking(true)
    setMessage('')
    try {
      await signInWithEmailAndPassword(firebaseServices(device).auth, String(fields.get('email')).trim(), String(fields.get('password')))
    } catch {
      setMessage('Sign-in failed. Check your credentials or contact your administrator.')
    } finally {
      form.reset()
      setWorking(false)
    }
  }

  return (
    <form className="operator-panel operator-credentials" onSubmit={submit}>
      <p>{device === 'operator'
        ? 'Sign in with your authorized MetroAI operator account.'
        : 'Use the account provisioned for this physical device. Enrollment persists in this browser profile.'}</p>
      <fieldset disabled={working}>
        <label>Email <input name="email" type="email" required autoComplete="username" maxLength={254} /></label>
        <label>Password <input name="password" type="password" required autoComplete="current-password" /></label>
        <button>{working ? 'Signing in…' : device === 'operator' ? 'Sign in' : 'Enroll kiosk'}</button>
      </fieldset>
      <p role="status">{message}</p>
    </form>
  )
}

function SignOut({ device }: { device: Device }) {
  const [failed, setFailed] = useState(false)
  return (
    <div>
      <button type="button" onClick={() => {
        setFailed(false)
        void signOut(firebaseServices(device).auth).catch(() => setFailed(true))
      }}>{device === 'kiosk' ? 'Remove this enrollment' : 'Sign out'}</button>
      {failed && <p role="alert">Sign-out failed. Try again.</p>}
    </div>
  )
}

interface EditorProps {
  tenantId: string
  uid: string
  onSaved: (message: string) => void
}

function useSave(onSaved: EditorProps['onSaved']) {
  const [working, setWorking] = useState(false)
  const [error, setError] = useState('')

  async function save(operation: () => Promise<void>, success: string) {
    setError('')
    setWorking(true)
    try {
      await operation()
      onSaved(success)
    } catch (failure) {
      setError(failure instanceof RevisionConflict
        ? failure.message
        : 'Could not save. Check your connection and permissions, then try again.')
    } finally {
      setWorking(false)
    }
  }

  return { save, working, error }
}

function StationEditor({ tenantId, uid, onSaved, station }: EditorProps & { station?: StationRecord }) {
  const { save, working, error } = useSave(onSaved)
  const [invalid, setInvalid] = useState('')

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    const id = station?.id ?? String(fields.get('stationId')).trim()
    const name = String(fields.get('name')).trim()
    if (!isIdentifier(id) || !name) {
      setInvalid('Enter a station name and a station ID using lowercase letters, digits and hyphens.')
      return
    }
    setInvalid('')
    void save(() => saveRecord(tenantId, 'stations', uid, {
      name,
      active: fields.has('active'),
    }, id, station?.revision), 'Station saved.')
  }

  return (
    <form className="operator-panel" onSubmit={submit}>
      <h3>{station ? 'Edit station' : 'Add station'}</h3>
      <fieldset disabled={working}>
        <label>Station ID <input name="stationId" defaultValue={station?.id} readOnly={Boolean(station)} maxLength={64} required /></label>
        <label>Display name <input name="name" defaultValue={station?.name} maxLength={120} required /></label>
        <label className="operator-checkbox"><input name="active" type="checkbox" defaultChecked={station?.active ?? true} /> Active for kiosks</label>
        <button>{working ? 'Saving…' : 'Save station'}</button>
      </fieldset>
      <p role="alert">{invalid || error}</p>
    </form>
  )
}

function AnnouncementEditor({
  tenantId,
  uid,
  onSaved,
  announcement,
  stations,
}: EditorProps & { announcement?: AnnouncementRecord; stations: StationRecord[] }) {
  const { save, working, error } = useSave(onSaved)
  const [invalid, setInvalid] = useState('')

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    const title = String(fields.get('title')).trim()
    const body = String(fields.get('body')).trim()
    const stationId = String(fields.get('stationId')).trim()
    const status = fields.get('status') === 'published' ? 'published' : 'draft'
    if (!title || !body) {
      setInvalid('Enter a title and message.')
      return
    }
    setInvalid('')
    void save(() => saveRecord(tenantId, 'announcements', uid, {
      title, body, stationId, status,
    }, announcement?.id, announcement?.revision), status === 'published' ? 'Announcement published.' : 'Draft saved.')
  }

  const existingStation = announcement?.stationId && !stations.some((item) => item.id === announcement.stationId)
    ? announcement.stationId
    : undefined

  return (
    <form className="operator-panel" onSubmit={submit}>
      <h3>{announcement ? 'Edit announcement' : 'New announcement'}</h3>
      <fieldset disabled={working}>
        <label>Title <input name="title" defaultValue={announcement?.title} maxLength={120} required /></label>
        <label>Message <textarea name="body" defaultValue={announcement?.body} maxLength={1200} rows={4} required /></label>
        <label>
          Audience
          <select name="stationId" defaultValue={announcement?.stationId ?? ''}>
            <option value="">All enrolled kiosks in this organisation</option>
            {existingStation && <option value={existingStation}>{existingStation}</option>}
            {stations.map((station) => <option key={station.id} value={station.id}>{station.name}</option>)}
          </select>
        </label>
        <label>
          Publication status
          <select name="status" defaultValue={announcement?.status ?? 'draft'}>
            <option value="draft">Draft</option>
            <option value="published">Published</option>
          </select>
        </label>
        <button>{working ? 'Saving…' : 'Save announcement'}</button>
      </fieldset>
      <p role="alert">{invalid || error}</p>
    </form>
  )
}

type RecordResult<RecordType> =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; records: RecordType[] }

function OperatorWorkspace({ tenantId, uid, manageStations }: { tenantId: string; uid: string; manageStations: boolean }) {
  const [stationData, setStations] = useState<RecordResult<StationRecord>>({ status: 'loading' })
  const [announcementData, setAnnouncements] = useState<RecordResult<AnnouncementRecord>>({ status: 'loading' })
  const [station, selectStation] = useState<StationRecord>()
  const [announcement, selectAnnouncement] = useState<AnnouncementRecord>()
  const [message, setMessage] = useState('')
  const [stationEditorRevision, resetStationEditor] = useState(0)
  const [announcementEditorRevision, resetAnnouncementEditor] = useState(0)

  useEffect(() => {
    const stopStations = watchStations(tenantId, (records) => setStations({ status: 'ready', records }), () => setStations({ status: 'error' }))
    const stopAnnouncements = watchAnnouncements(tenantId, (records) => setAnnouncements({ status: 'ready', records }), () => setAnnouncements({ status: 'error' }))
    return () => {
      stopStations()
      stopAnnouncements()
    }
  }, [tenantId])

  const stations = stationData.status === 'ready' ? stationData.records : []
  const announcements = announcementData.status === 'ready' ? announcementData.records : []

  function chooseStation(value?: StationRecord) {
    selectStation(value)
    resetStationEditor((revision) => revision + 1)
  }

  function chooseAnnouncement(value?: AnnouncementRecord) {
    selectAnnouncement(value)
    resetAnnouncementEditor((revision) => revision + 1)
  }

  return (
    <>
      <p>Organisation <strong>{tenantId}</strong></p>
      <p role="status">{message}</p>
      <div className="operator-grid">
        <section aria-labelledby="stations-heading">
          <div className="operator-section-header">
            <h2 id="stations-heading">Station registry</h2>
            {manageStations && <button type="button" onClick={() => chooseStation()}>Add station</button>}
          </div>
          {stationData.status === 'error' && <p role="alert">Station records are unavailable.</p>}
          {stationData.status === 'loading' && <p role="status">Loading station records…</p>}
          {stationData.status === 'ready' && stations.length === 0 && <p>No stations registered.</p>}
          {stations.length > 0 && <ul className="operator-list">
            {stations.map((item) => (
              <li key={item.id}>
                <span>{item.name} <small>{item.active ? 'Active' : 'Inactive'}</small></span>
                {manageStations && <button type="button" onClick={() => chooseStation(item)} aria-label={`Edit station ${item.name}`}>Edit</button>}
              </li>
            ))}
          </ul>}
          {manageStations && <StationEditor key={stationEditorRevision} tenantId={tenantId} uid={uid} station={station}
            onSaved={(success) => { setMessage(success); chooseStation() }} />}
        </section>
        <section aria-labelledby="announcements-heading">
          <div className="operator-section-header">
            <h2 id="announcements-heading">Announcements</h2>
            <button type="button" onClick={() => chooseAnnouncement()}>New announcement</button>
          </div>
          {announcementData.status === 'error' && <p role="alert">Announcement records are unavailable.</p>}
          {announcementData.status === 'loading' && <p role="status">Loading announcements…</p>}
          {announcementData.status === 'ready' && announcements.length === 0 && <p>No announcements saved.</p>}
          {announcements.length > 0 && <ul className="operator-list">
            {announcements.map((item) => (
              <li key={item.id}>
                <span>{item.title} <small>{item.status === 'published' ? 'Published' : 'Draft'}</small></span>
                <button type="button" onClick={() => chooseAnnouncement(item)} aria-label={`Edit announcement ${item.title}`}>Edit</button>
              </li>
            ))}
          </ul>}
          <AnnouncementEditor key={announcementEditorRevision} tenantId={tenantId} uid={uid} announcement={announcement}
            stations={stations} onSaved={(success) => { setMessage(success); chooseAnnouncement() }} />
        </section>
      </div>
      <OperatorServices tenantId={tenantId} uid={uid} stations={stations} />
    </>
  )
}

export default function OperatorApp() {
  const device = /^\/operator\/kiosk\/?$/u.test(window.location.pathname) ? 'kiosk' : 'operator'
  const title = device === 'kiosk' ? 'Kiosk enrollment' : 'MetroAI operations'
  const [identity, setIdentity] = useState<StaffIdentity>()
  useEffect(() => {
    if (!firebaseConfigured) return
    try {
      return watchIdentity(device, setIdentity)
    } catch {
      setIdentity({ state: 'error' })
    }
  }, [device])

  if (!firebaseConfigured) {
    return <OperatorFrame title={title}><p>Operator services are unavailable in this installation.</p></OperatorFrame>
  }

  return (
    <OperatorFrame title={title}>
      {(!identity || identity.state === 'checking') && <p role="status">Checking access…</p>}
      {identity?.state === 'out' && <CredentialForm device={device} />}
      {identity?.state === 'denied' && <><p role="alert">This account has no active assignment for this page.</p><SignOut device={device} /></>}
      {identity?.state === 'error' && <><p role="alert">Unable to verify your assignment. Check your connection and reload.</p><SignOut device={device} /></>}
      {identity?.state === 'active' && (
        <>
          {identity.access.role === 'kiosk' ? (
            <p>Enrolled for station <strong>{identity.access.stationId}</strong> in organisation <strong>{identity.access.tenantId}</strong>.</p>
          ) : (
            <OperatorWorkspace key={`${identity.access.tenantId}/${identity.user.uid}`} tenantId={identity.access.tenantId}
              uid={identity.user.uid} manageStations={identity.access.role === 'tenant-admin'} />
          )}
          <SignOut device={device} />
        </>
      )}
    </OperatorFrame>
  )
}
