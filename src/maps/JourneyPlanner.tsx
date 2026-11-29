import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowDownUp, ArrowRight, Footprints, MapPin, QrCode, Route, TrainFront } from 'lucide-react'
import QRCode from 'qrcode'
import { getLine, getStation, isRoutableStation, planAlternatives, planJourney } from '../transit'
import type { Journey } from '../transit'
import { StationPicker } from './StationPicker'
import { createHandoverUrl, handoverSite, readHandoverQuery, routingPreferences } from './handover'
import type { RoutingPreference } from './handover'
import { stationLocations } from './stationLocations'
import { fetchWalkingRoute, requestPassengerLocation } from './walking'
import type { WalkingRoute } from './walking'
import { getMapCopy, getStationLabel } from './copy'
import type { MapCopy } from './copy'
import './maps.css'

const StationMap = lazy(() => import('./StationMap').then((module) => ({ default: module.StationMap })))

interface JourneyPlannerProps {
  originId?: string
  destinationId?: string
  focusStationId?: string
  mobile?: boolean
  arabic?: boolean
}

const destinations = [
  { id: 'souq-waqif', name: 'Souq Waqif', nameAr: 'سوق واقف' },
  { id: 'katara', name: 'Katara Cultural Village', nameAr: 'الحي الثقافي كتارا' },
  { id: 'national-museum', name: 'National Museum of Qatar', nameAr: 'متحف قطر الوطني' },
  { id: 'hamad-international-airport-t1', name: 'Hamad International Airport', nameAr: 'مطار حمد الدولي' },
]

const arabicLines = {
  red: 'الخط الأحمر',
  green: 'الخط الأخضر',
  gold: 'الخط الذهبي',
  orange: 'الخط البرتقالي',
  pink: 'الخط الوردي',
  turquoise: 'الخط الفيروزي',
  purple: 'الخط البنفسجي',
}

function nameOf(id: string, arabic: boolean) {
  const station = getStation(id)
  return station ? getStationLabel(station, arabic) : id
}

function journeySummary(journey: Journey, copy: MapCopy) {
  const { stops, transfers } = journey
  return `${stops} ${stops === 1 ? copy.stop : copy.stops} · ${transfers ? `${transfers} ${transfers === 1 ? copy.transfer : copy.transfers}` : copy.direct}`
}

function JourneyDirections({ journey, arabic }: { journey: Journey; arabic: boolean }) {
  const copy = getMapCopy(arabic)
  return (
    <ol className="journey-directions">
      {journey.legs.map((leg, index) => (
        <li key={`${leg.fromId}-${index}`}>
          {leg.type === 'ride' ? (
            <>
              <TrainFront aria-hidden size={19} />
              <div>
                <strong>{arabic ? arabicLines[leg.lineId] : getLine(leg.lineId)?.name} <ArrowRight aria-label={copy.direction} size={14} /> {nameOf(leg.directionId, arabic)}</strong>
                <span>{nameOf(leg.fromId, arabic)} {copy.range} {nameOf(leg.toId, arabic)} · {leg.stationIds.length - 1} {leg.stationIds.length === 2 ? copy.stop : copy.stops}</span>
              </div>
            </>
          ) : (
            <>
              <ArrowDownUp aria-hidden size={19} />
              <div>
                <strong>{copy.transferTo} {arabic ? arabicLines[leg.toLineId] : getLine(leg.toLineId)?.name}</strong>
                <span>{leg.fromId === leg.toId ? nameOf(leg.fromId, arabic) : `${nameOf(leg.fromId, arabic)} ${copy.range} ${nameOf(leg.toId, arabic)}`}</span>
              </div>
            </>
          )}
        </li>
      ))}
    </ol>
  )
}

function JourneyHandover({ link, copy }: { link: string; copy: MapCopy }) {
  const [code, setCode] = useState('')
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let cancelled = false
    void QRCode.toDataURL(link, { errorCorrectionLevel: 'M', margin: 2, width: 200 }).then((image) => {
      if (!cancelled) setCode(image)
    }).catch(() => {
      if (!cancelled) setFailed(true)
    })
    return () => { cancelled = true }
  }, [link])

  return (
    <details className="journey-handover">
      <summary><QrCode aria-hidden size={18} /> {copy.takeJourney}</summary>
      <div>
        {code ? <img src={code} width="124" height="124" alt={copy.qrAlt} /> : !failed && <span role="status">{copy.qrLoading}</span>}
        <p>{copy.qrScan} <a href={link}>{copy.qrOpen}</a>.</p>
      </div>
    </details>
  )
}

export function JourneyPlanner({ originId, destinationId, focusStationId, mobile, arabic = false }: JourneyPlannerProps) {
  const copy = getMapCopy(arabic)
  const initial = useMemo(() => readHandoverQuery(), [])
  const [from, setFrom] = useState(() => {
    if (initial && isRoutableStation(initial.originId)) return initial.originId
    return originId && isRoutableStation(originId) ? originId : ''
  })
  const [to, setTo] = useState(() => {
    if (initial && isRoutableStation(initial.destinationId)) return initial.destinationId
    return destinationId && isRoutableStation(destinationId) ? destinationId : ''
  })
  const [preference, setPreference] = useState<RoutingPreference>(initial?.preference ?? 'fewest-stops')
  const [alternative, setAlternative] = useState(initial?.alternative ?? -1)
  const [selectedStation, setSelectedStation] = useState('')
  const [walking, setWalking] = useState<WalkingRoute | null>(null)
  const [walkingStatus, setWalkingStatus] = useState('')
  const [walkingPending, setWalkingPending] = useState(false)
  const walkingController = useRef<AbortController | null>(null)
  const fromPoint = stationLocations[from]?.coordinates

  useEffect(() => {
    if (!destinationId) return
    if (originId && isRoutableStation(originId)) setFrom(originId)
    if (isRoutableStation(destinationId)) setTo(destinationId)
    setAlternative(-1)
  }, [originId, destinationId])

  useEffect(() => {
    if (focusStationId && getStation(focusStationId)) setSelectedStation(focusStationId)
  }, [focusStationId])

  useEffect(() => () => walkingController.current?.abort(), [])

  const planned = useMemo(() => from && to && from !== to ? planJourney(from, to, { preference }) : null, [from, to, preference])
  const alternatives = useMemo(() => planned && from && to ? planAlternatives(from, to, { preference }) : [], [from, to, preference, planned])
  const journey = alternatives[alternative] ?? planned
  const link = !mobile && journey ? createHandoverUrl({
    originId: from,
    destinationId: to,
    preference,
    alternative: alternatives[alternative] ? alternative : undefined,
  }, handoverSite()) : ''
  const mapStation = getStation(selectedStation)

  function clearWalking() {
    walkingController.current?.abort()
    walkingController.current = null
    setWalking(null)
    setWalkingPending(false)
    setWalkingStatus('')
  }

  useEffect(clearWalking, [from])

  function changeDestination(id: string) {
    setTo(id)
    setAlternative(-1)
  }

  async function getWalkingRoute() {
    if (!fromPoint || walkingPending) return
    clearWalking()
    const controller = new AbortController()
    walkingController.current = controller
    setWalkingPending(true)
    setWalkingStatus(copy.locating)
    try {
      const position = await requestPassengerLocation()
      if (controller.signal.aborted) return
      const result = await fetchWalkingRoute(position, fromPoint, controller.signal)
      if (controller.signal.aborted) return
      if (result.status === 'available') {
        setWalking(result.route)
        const minutes = Math.max(1, Math.round(result.route.durationSeconds / 60))
        setWalkingStatus(`${copy.walkEstimate} · ${minutes} ${copy.minutes} · ${(result.route.distanceMeters / 1000).toFixed(1)} ${copy.kilometers}`)
      } else {
        setWalkingStatus(copy.noWalk)
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        setWalkingStatus(!arabic && error instanceof Error && error.message.startsWith('Location')
          ? error.message
          : copy.noWalk)
      }
    } finally {
      if (!controller.signal.aborted) setWalkingPending(false)
    }
  }

  return (
    <section className="journey-planner" aria-label={mobile ? copy.mobile : copy.planner}>
      <div className="journey-inputs">
        <StationPicker label={copy.from} arabic={arabic} value={from} exclude={to} onSelect={(id) => {
          setFrom(id)
          setAlternative(-1)
        }} />
        <button className="journey-swap" type="button" disabled={!from || !to} onClick={() => {
          setFrom(to)
          setTo(from)
          setAlternative(-1)
        }} aria-label={copy.swap}><ArrowDownUp aria-hidden size={20} /></button>
        <StationPicker label={copy.to} arabic={arabic} value={to} exclude={from} onSelect={changeDestination} />
        <label className="journey-preference">
          {copy.preference}
          <select value={preference} onChange={(event) => {
            setPreference(event.currentTarget.value as RoutingPreference)
            setAlternative(-1)
          }}>
            {routingPreferences.map((option) => <option key={option} value={option}>{copy.preferences[option]}</option>)}
          </select>
        </label>
      </div>

      {initial && (!isRoutableStation(initial.originId) || !isRoutableStation(initial.destinationId)) &&
        <p className="journey-note" role="status">{copy.unavailableSaved}</p>}

      {!to && <div className="journey-destinations" aria-label={copy.popular}>
        {destinations.filter((destination) => destination.id !== from).map((destination) => (
          <button type="button" key={destination.id} onClick={() => changeDestination(destination.id)}>
            {arabic ? destination.nameAr : destination.name}
          </button>
        ))}
      </div>}

      <div className="journey-layout">
        <div className="journey-results">
          {journey ? (
            <>
              <div className="journey-heading" aria-live="polite">
                <Route aria-hidden size={23} />
                <div><strong>{nameOf(from, arabic)} {copy.range} {nameOf(to, arabic)}</strong><p>{journeySummary(journey, copy)}</p></div>
              </div>
              {alternatives.length > 0 && (
                <label className="journey-alternatives">{copy.chooseRoute}
                  <select value={alternative} onChange={(event) => setAlternative(Number(event.currentTarget.value))}>
                    <option value={-1}>{copy.preferred} · {planned && journeySummary(planned, copy)}</option>
                    {alternatives.map((route, index) => <option value={index} key={index}>{copy.option} {index + 2} · {journeySummary(route, copy)}</option>)}
                  </select>
                </label>
              )}
              <JourneyDirections journey={journey} arabic={arabic} />
              {preference === 'accessible' && journey.accessibility === 'unknown' &&
                <p className="journey-note">{copy.stepFree}</p>}
              {link && <JourneyHandover key={link} link={link} copy={copy} />}
            </>
          ) : (
            <p className="journey-note" role="status">
              {from && to && from !== to ? copy.noJourney : copy.chooseDestination}
            </p>
          )}

          {mobile && fromPoint && <div className="journey-walking">
            <button type="button" onClick={() => void getWalkingRoute()} disabled={walkingPending}>
              <Footprints aria-hidden size={18} /> {copy.walk} {nameOf(from, arabic)}
            </button>
            <p className="journey-note">{copy.locationConsent}</p>
            <p className="journey-note" role="status">{walkingStatus}</p>
          </div>}
        </div>

        <div className="journey-map-wrap">
          <Suspense fallback={<p role="status">{copy.loadingMap}</p>}>
            <StationMap
              arabic={arabic}
              journey={journey}
              walking={walking}
              focusStationId={focusStationId}
              busStationIds={selectedStation ? [selectedStation] : [from, to]}
              onSelectStation={setSelectedStation}
            />
          </Suspense>
          {mapStation && <div className="journey-map-selection" aria-live="polite">
            <MapPin aria-hidden size={18} />
            <div><strong>{nameOf(mapStation.id, arabic)}</strong><small>{mapStation.network === 'tram' ? copy.lusailTram : copy.metro}{mapStation.status === 'open' ? '' : ` · ${copy.serviceUnavailable}`}</small></div>
            {mapStation.status === 'open' && mapStation.id !== from && mapStation.id !== to &&
              <button type="button" onClick={() => changeDestination(mapStation.id)}>{copy.goHere}</button>}
          </div>}
        </div>
      </div>
    </section>
  )
}
