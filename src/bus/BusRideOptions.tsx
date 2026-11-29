import { useState } from 'react'
import { StationPicker } from '../maps/StationPicker'
import { findDirectBusRides } from './rides'
import './busRides.css'

const labels = {
  en: {
    title: 'Direct bus options between stations',
    destination: 'Bus destination station',
    context: 'Options follow the operator’s published stop order. Check the operator for departure times.',
    none: 'A direct bus ride in this direction could not be verified. Try a different station or consult the operator planner.',
    board: 'Board at',
    alight: 'Get off at',
    source: 'Operator route',
    stopId: 'Stop ID',
  },
  ar: {
    title: 'خيارات الحافلات المباشرة بين المحطات',
    destination: 'محطة وجهة الحافلة',
    context: 'تتبع الخيارات ترتيب المواقف المنشور لدى المشغّل. راجع المشغّل لمعرفة مواعيد المغادرة.',
    none: 'تعذر التحقق من وجود رحلة حافلة مباشرة في هذا الاتجاه. جرّب محطة أخرى أو راجع مخطط المشغّل.',
    board: 'الصعود من',
    alight: 'النزول عند',
    source: 'مسار المشغّل',
    stopId: 'رقم الموقف',
  },
}

export default function BusRideOptions({ stationId, arabic }: { stationId: string; arabic: boolean }) {
  const [target, setTarget] = useState('')
  const copy = labels[arabic ? 'ar' : 'en']
  const rides = target ? findDirectBusRides(stationId, target) : []
  const number = new Intl.NumberFormat(arabic ? 'ar-QA' : 'en-QA')

  return (
    <details className="bus-ride-options">
      <summary>{copy.title}</summary>
      <div className="bus-ride-content">
        <p className="content-muted">{copy.context}</p>
        <div className="journey-planner bus-ride-station">
          <StationPicker label={copy.destination} value={target} exclude={stationId} onSelect={setTarget} arabic={arabic} allowInactive />
        </div>
        {target && rides.length === 0 && <p role="status">{copy.none}</p>}
        {rides.length > 0 && (
          <ul className="bus-ride-list" aria-label={copy.title}>
            {rides.map(({ route, boarding, alighting, stops }) => (
              <li key={route.id}>
                <div className="bus-ride-heading">
                  <span className="bus-route-number" dir="ltr">{route.id}</span>
                  <strong dir="auto">{route.name}</strong>
                  <span className="bus-ride-count">{arabic ? `${number.format(stops)} موقف` : `${number.format(stops)} ${stops === 1 ? 'stop' : 'stops'}`}</span>
                </div>
                <dl>
                  <div><dt>{copy.board}</dt><dd><bdi>{boarding.stopName}</bdi> <small>{copy.stopId} <bdi>{boarding.stopId}</bdi></small></dd></div>
                  <div><dt>{copy.alight}</dt><dd><bdi>{alighting.stopName}</bdi> <small>{copy.stopId} <bdi>{alighting.stopId}</bdi></small></dd></div>
                </dl>
                <a className="source-link" href={route.sourceUrl} target="_blank" rel="noreferrer">{copy.source} <bdi>{route.id}</bdi></a>
              </li>
            ))}
          </ul>
        )}
      </div>
    </details>
  )
}
