import { lines } from '../transit'
import type { LineId, Network, TransitLine } from '../transit'

const namesAr: Record<LineId, string> = {
  red: 'الخط الأحمر',
  green: 'الخط الأخضر',
  gold: 'الخط الذهبي',
  orange: 'الخط البرتقالي',
  pink: 'الخط الوردي',
  turquoise: 'الخط الفيروزي',
  purple: 'الخط البنفسجي',
}

export function getRailLineName(line: TransitLine, arabic: boolean) {
  return arabic ? namesAr[line.id] : line.name
}

const labels = {
  en: { title: 'Rail lines', metro: 'Doha Metro', tram: 'Lusail Tram', airport: 'Airport and Al Wakra branches', open: 'Published route', partial: 'Partial service', suspended: 'Suspended', planned: 'Planned', shared: 'Some lines share track.' },
  ar: { title: 'خطوط السكك الحديدية', metro: 'مترو الدوحة', tram: 'ترام لوسيل', airport: 'فرعا المطار والوكرة', open: 'مسار منشور', partial: 'خدمة جزئية', suspended: 'معلّق', planned: 'قيد التخطيط', shared: 'تستخدم بعض الخطوط المسار نفسه.' },
}

function lineStatus(line: TransitLine): 'open' | 'partial' | 'suspended' | 'planned' {
  const hasOpen = line.patterns.some((pattern) => pattern.status === 'open')
  const hasSuspended = line.patterns.some((pattern) => pattern.status === 'suspended')
  if (hasOpen) return hasSuspended ? 'partial' : 'open'
  return hasSuspended ? 'suspended' : 'planned'
}

export function RailLegend({ arabic, hidden, toggle }: {
  arabic: boolean
  hidden: ReadonlySet<LineId>
  toggle: (lineId: LineId) => void
}) {
  const copy = labels[arabic ? 'ar' : 'en']
  const networks: Network[] = ['metro', 'tram']

  return (
    <details className="station-map-legend" open>
      <summary>{copy.title}</summary>
      <div className="station-map-legend-networks">
        {networks.map((network) => (
          <div key={network}>
            <h3>{copy[network]}</h3>
            <ul>
              {lines.filter((line) => line.network === network).map((line) => {
                const status = lineStatus(line)
                return (
                  <li key={line.id}>
                    <button type="button" data-status={status} aria-pressed={!hidden.has(line.id)} onClick={() => toggle(line.id)}>
                      <span className="station-map-legend-swatch" style={{ color: line.color }} aria-hidden />
                      <span>{getRailLineName(line, arabic)}
                        {line.id === 'red' && <small>{copy.airport}</small>}
                      </span>
                      <small>{copy[status]}</small>
                    </button>
                  </li>
                )
              })}
            </ul>
          </div>
        ))}
      </div>
      <p>{copy.shared}</p>
    </details>
  )
}
