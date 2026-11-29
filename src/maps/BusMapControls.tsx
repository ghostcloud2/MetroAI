import { getNearbyBusStops } from '../bus'
import { getStation } from '../transit'
import { getStationLabel } from './copy'

export type MapBusStop = ReturnType<typeof getNearbyBusStops>[number] & { stationId: string }

export const busMarkerColors = {
  night: { fill: '#57d5ee', selected: '#e2faff', border: '#0d364b', center: '#17435a' },
  day: { fill: '#16748b', selected: '#e1fbff', border: '#14384a', center: '#e6faff' },
}

const labels = {
  en: {
    show: 'Show nearby bus stops',
    hide: 'Hide nearby bus stops',
    none: 'No mapped bus stops around these rail stations.',
    choose: 'Show a bus stop on the map',
    placeholder: 'Choose a mapped stop',
    mapped: 'Mapped stop',
    unnamed: 'Unnamed bus stop',
    unverified: 'Service unverified',
    notice: 'OpenStreetMap locations only. Confirm routes and departures with the bus operator.',
    distance: 'Straight-line distance from',
    meters: 'm',
    source: 'View stop on OpenStreetMap',
  },
  ar: {
    show: 'اعرض مواقف الحافلات القريبة',
    hide: 'أخفِ مواقف الحافلات القريبة',
    none: 'لا توجد مواقف حافلات مدرجة قرب محطات السكك الحديدية هذه.',
    choose: 'اعرض موقف حافلات على الخريطة',
    placeholder: 'اختر موقفًا مدرجًا',
    mapped: 'موقف مدرج على الخريطة',
    unnamed: 'موقف حافلات بلا اسم',
    unverified: 'الخدمة غير مؤكدة',
    notice: 'هذه المواقع من خريطة الشارع المفتوحة. تحقّق من المسارات والمغادرات لدى مشغّل الحافلات.',
    distance: 'المسافة بخط مستقيم من',
    meters: 'م',
    source: 'اعرض الموقف في خريطة الشارع المفتوحة',
  },
}

export function mapBusStops(stationIds: readonly string[], includeStopId?: string): MapBusStop[] {
  const nearby = new Map<string, MapBusStop>()
  for (const stationId of new Set(stationIds)) {
    const matches = getNearbyBusStops(stationId)
    const candidates = matches.slice(0, 8)
    const extra = includeStopId && matches.slice(8).find((entry) => entry.stop.id === includeStopId)
    if (extra) candidates.push(extra)
    for (const entry of candidates) {
      const previous = nearby.get(entry.stop.id)
      if (previous && previous.distanceMeters <= entry.distanceMeters) continue
      nearby.set(entry.stop.id, { ...entry, stationId })
    }
  }
  return [...nearby.values()]
}

function stopName(stop: MapBusStop['stop'], arabic: boolean) {
  const copy = labels[arabic ? 'ar' : 'en']
  return (arabic ? stop.nameAr || stop.name : stop.name || stop.nameAr) || copy.unnamed
}

function sourceUrl(stop: MapBusStop['stop']) {
  const source = stop.sourceIds.find((id) => /^(node|way|relation)\/\d+$/.test(id))
  return source ? `https://www.openstreetmap.org/${source}` : 'https://www.openstreetmap.org/copyright'
}

export function BusMapControls({ arabic, expanded, nearby, selected, onToggle, onSelect }: {
  arabic: boolean
  expanded: boolean
  nearby: readonly MapBusStop[]
  selected?: MapBusStop
  onToggle: () => void
  onSelect: (id: string) => void
}) {
  const copy = labels[arabic ? 'ar' : 'en']
  const station = selected && getStation(selected.stationId)
  const format = new Intl.NumberFormat(arabic ? 'ar-QA' : 'en-QA')
  const groups = new Map<string, MapBusStop[]>()
  for (const stop of nearby) {
    const existing = groups.get(stop.stationId)
    if (existing) existing.push(stop)
    else groups.set(stop.stationId, [stop])
  }

  return (
    <section className="station-map-buses">
      <button type="button" aria-expanded={expanded} onClick={onToggle}>
        <span className="station-map-bus-key" aria-hidden />{expanded ? copy.hide : copy.show}
      </button>
      {expanded && (
        <>
          <p>{copy.notice}</p>
          {nearby.length ? (
            <label className="station-map-bus-picker">
              {copy.choose}
              <select value={selected?.stop.id ?? ''} onChange={(event) => onSelect(event.currentTarget.value)}>
                <option value="">{copy.placeholder}</option>
                {[...groups].map(([stationId, entries]) => {
                  const railStation = getStation(stationId)
                  return (
                    <optgroup key={stationId} label={railStation ? getStationLabel(railStation, arabic) : stationId}>
                      {entries.map((entry) => (
                        <option key={entry.stop.id} value={entry.stop.id}>
                          {stopName(entry.stop, arabic)} · {format.format(entry.distanceMeters)} {copy.meters}
                        </option>
                      ))}
                    </optgroup>
                  )
                })}
              </select>
            </label>
          ) : <p role="status">{copy.none}</p>}
          {selected && (
            <div className="station-map-bus-details" aria-live="polite">
              <strong dir="auto">{stopName(selected.stop, arabic)}</strong>
              <span>{copy.mapped} · {copy.unverified}</span>
              {station && <span>{copy.distance} {getStationLabel(station, arabic)} · {format.format(selected.distanceMeters)} {copy.meters}</span>}
              <a href={sourceUrl(selected.stop)} target="_blank" rel="noreferrer">{copy.source}</a>
            </div>
          )}
        </>
      )}
    </section>
  )
}
