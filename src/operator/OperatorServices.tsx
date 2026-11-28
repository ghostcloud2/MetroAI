import { useEffect, useState } from 'react'
import {
  progressAssistance,
  watchAssistanceQueue,
  watchFeedback,
  type AssistanceItem,
  type FeedbackSummary,
} from './passengerServices'
import type { StationRecord } from './records'

const labels = {
  general: 'General assistance',
  accessibility: 'Accessibility assistance',
  language: 'Language assistance',
}

type Result<T> = T | null | undefined

export function OperatorServices({
  tenantId,
  uid,
  stations,
}: {
  tenantId: string
  uid: string
  stations: StationRecord[]
}) {
  const [queue, setQueue] = useState<Result<AssistanceItem[]>>()
  const [feedback, setFeedback] = useState<Result<FeedbackSummary>>()
  const [working, setWorking] = useState<string>()
  const [message, setMessage] = useState('')
  useEffect(() => {
    const unwatchQueue = watchAssistanceQueue(tenantId, setQueue)
    const unwatchFeedback = watchFeedback(tenantId, setFeedback)
    return () => {
      unwatchQueue()
      unwatchFeedback()
    }
  }, [tenantId])

  async function advance(item: AssistanceItem) {
    setWorking(item.requestId)
    setMessage('')
    try {
      await progressAssistance(tenantId, uid, item)
      setMessage(item.status === 'requested' ? 'Request acknowledged.' : 'Request resolved.')
    } catch {
      setMessage('Could not update this request. Check the current queue before trying again.')
    } finally {
      setWorking(undefined)
    }
  }

  return (
    <div className="operator-grid">
      <section aria-labelledby="operator-assistance">
        <h2 id="operator-assistance">Station assistance</h2>
        <p role="status">{message}</p>
        {queue === undefined && <p role="status">Loading assistance requests…</p>}
        {queue === null && <p role="alert">Assistance requests are unavailable.</p>}
        {queue?.length === 0 && <p>No open requests.</p>}
        {queue && queue.length > 0 && (
          <ul className="operator-list">
            {queue.map((item) => (
              <li key={item.requestId}>
                <span>
                  {labels[item.category]}
                  <small>{stations.find((station) => station.id === item.stationId)?.name ?? item.stationId}</small>
                  <small>Kiosk {item.kioskId}</small>
                  <small>{item.status === 'requested' ? 'Waiting for acknowledgement' : 'Acknowledged'}</small>
                </span>
                <button type="button" disabled={Boolean(working)} onClick={() => void advance(item)}>
                  {item.status === 'requested' ? 'Acknowledge' : 'Resolve'}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section aria-labelledby="operator-feedback">
        <h2 id="operator-feedback">Passenger feedback</h2>
        {feedback === undefined && <p role="status">Loading feedback…</p>}
        {feedback === null && <p role="alert">Feedback is unavailable.</p>}
        {feedback?.total === 0 && <p>No ratings received.</p>}
        {feedback && feedback.total > 0 && (
          <p>{feedback.helpful} of {feedback.total} {feedback.total === 1 ? 'response' : 'responses'} rated Helpful across {feedback.kiosks} {feedback.kiosks === 1 ? 'kiosk' : 'kiosks'}.
            The dashboard includes up to 100 kiosks with the most recent activity.</p>
        )}
      </section>
    </div>
  )
}
