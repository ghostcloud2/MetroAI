import { lazy, Suspense, useEffect, useId, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { QrCode } from 'lucide-react';
import { KioskIcon } from '../kioskIcons';
import { kioskCopy } from '../kioskCopy';
import { getMapCopy, getStationLabel } from '../maps/copy';
import { handoverSite } from '../maps/handover';
import { getRailLineName } from '../maps/RailLegend';
import { StationPicker } from '../maps/StationPicker';
import type { TransitLine } from '../transit';
import { busHubs, busHubSource, busOperatorLinks, getBusConnections, type BusConnections, type NearbyBusStop } from './index';
import { createBusHandoverUrl } from './handover';
import BusRideOptions from './BusRideOptions';
import '../maps/maps.css';

const StationMap = lazy(async () => ({ default: (await import('../maps/StationMap')).StationMap }));

const copyByLanguage = {
  en: {
    current: 'Current station',
    useCurrent: 'Use current station',
    railLines: 'Rail lines',
    interchange: 'Rail interchange',
    publishedRail: 'Published service',
    suspended: 'Suspended',
    planned: 'Planned',
    publishedRoutes: 'Published bus routes',
    metrolink: 'Metrolink feeder',
    karwa: 'Karwa bus',
    boarding: 'Boarding stop',
    exit: 'Exit',
    effective: 'Effective',
    checked: 'Checked',
    routeSource: 'Published source',
    noRoutes: 'Published bus route details are unavailable for this station.',
    scheduleTitle: 'Bus schedules and arrivals are unavailable',
    scheduleDetails: 'Check Qatar Rail or Karwa for current times, routes and boarding details.',
    mappedStops: 'Nearby mapped bus stops',
    mappedDetails: 'Distances are approximate and measured in a straight line from the mapped station.',
    mappedBoarding: 'Confirm boarding and available routes with the operator.',
    mapSource: 'OpenStreetMap contributors',
    snapshot: 'Map snapshot',
    unnamed: 'Bus stop',
    platform: 'Bus platform',
    stationKind: 'Bus station',
    noStops: (radius: string) => `The map snapshot lists no bus stops within ${radius} of this station.`,
    openStop: 'Open mapped location',
    shareStop: 'Send to phone',
    sharedStop: 'Shared bus stop',
    qrAlt: 'QR code for this bus stop',
    qrLoading: 'Preparing bus stop code…',
    openHandover: 'Open shared bus stop',
    terminals: 'Bus terminals',
    directory: 'All published bus terminals',
    'rail-interchange': 'Rail interchange',
    'near-rail': 'Near the rail station',
    'area-terminal': 'Serves the surrounding area',
    showAll: 'Show all mapped stops',
    showFewer: 'Show nearest stops',
    showMap: 'Show bus stops on map',
    hideMap: 'Hide bus stops map',
    loadingMap: 'Loading bus stops map…',
    unavailable: 'Bus connection information is unavailable.',
  },
  ar: {
    current: 'المحطة الحالية',
    useCurrent: 'استخدم المحطة الحالية',
    railLines: 'خطوط السكك الحديدية',
    interchange: 'محطة تبديل',
    publishedRail: 'خدمة منشورة',
    suspended: 'معلّق',
    planned: 'قيد التخطيط',
    publishedRoutes: 'مسارات الحافلات المنشورة',
    metrolink: 'حافلة مترولينك المغذية',
    karwa: 'حافلة كروة',
    boarding: 'موقف الصعود',
    exit: 'المخرج',
    effective: 'ساري من',
    checked: 'تاريخ التحقق',
    routeSource: 'المصدر المنشور',
    noRoutes: 'تفاصيل مسارات الحافلات المنشورة غير متاحة لهذه المحطة.',
    scheduleTitle: 'جداول الحافلات ومواعيد الوصول غير متاحة',
    scheduleDetails: 'راجع سكك الحديد القطرية أو كروة للتحقق من المواعيد والمسارات ومواقف الصعود.',
    mappedStops: 'مواقف الحافلات القريبة على الخريطة',
    mappedDetails: 'المسافات تقريبية وهي مقاسة بخط مستقيم من موقع المحطة على الخريطة.',
    mappedBoarding: 'تحقق من مواقف الصعود والمسارات المتاحة لدى المشغّل.',
    mapSource: 'المساهمون في خرائط الشارع المفتوحة',
    snapshot: 'تاريخ بيانات الخريطة',
    unnamed: 'موقف حافلات',
    platform: 'منصة صعود الحافلات',
    stationKind: 'محطة حافلات',
    noStops: (radius: string) => `لا تظهر مواقف حافلات في بيانات الخريطة على مسافة ${radius} من هذه المحطة.`,
    openStop: 'افتح الموقع على الخريطة',
    shareStop: 'أرسل إلى الهاتف',
    sharedStop: 'موقف الحافلات المشارَك',
    qrAlt: 'رمز الاستجابة السريعة لموقف الحافلات',
    qrLoading: 'جارٍ إعداد رمز الموقف…',
    openHandover: 'افتح موقف الحافلات المشارَك',
    terminals: 'محطات الحافلات',
    directory: 'كل محطات الحافلات المنشورة',
    'rail-interchange': 'محطة تبديل مع القطار',
    'near-rail': 'بالقرب من محطة القطار',
    'area-terminal': 'تخدم المنطقة المحيطة',
    showAll: 'اعرض كل المواقف المرسومة',
    showFewer: 'اعرض المواقف الأقرب',
    showMap: 'اعرض مواقف الحافلات على الخريطة',
    hideMap: 'أخفِ خريطة المواقف',
    loadingMap: 'جارٍ تحميل خريطة المواقف…',
    unavailable: 'معلومات وصلات الحافلات غير متاحة.',
  },
};

type BusCopy = typeof copyByLanguage.en;
const initialStopCount = 6;

function lineStatusAtStation(line: TransitLine, stationId: string) {
  const patterns = line.patterns.filter((pattern) =>
    pattern.stationIds.includes(stationId) && !pattern.nonStoppingStationIds?.includes(stationId));
  if (patterns.some(({ status }) => status === 'open')) return 'publishedRail';
  if (patterns.some(({ status }) => status === 'suspended')) return 'suspended';
  return 'planned';
}

function stopMapUrl({ stop: { coordinates: [longitude, latitude] } }: NearbyBusStop) {
  const params = new URLSearchParams({ mlat: String(latitude), mlon: String(longitude) });
  return `https://www.openstreetmap.org/?${params}#map=19/${latitude}/${longitude}`;
}

function stopName({ stop }: NearbyBusStop, copy: BusCopy, arabic: boolean) {
  const fallback = stop.kind === 'station' ? copy.stationKind : stop.kind === 'platform' ? copy.platform : copy.unnamed;
  return (arabic ? stop.nameAr || stop.name : stop.name || stop.nameAr) || fallback;
}

function StopList({ connections, copy, arabic, shareStopId, shareLink, onShare }: {
  connections: BusConnections;
  copy: BusCopy;
  arabic: boolean;
  shareStopId?: string;
  shareLink: string | null;
  onShare: (stopId: string) => void;
}) {
  const [showAll, setShowAll] = useState(false);
  const metres = new Intl.NumberFormat(arabic ? 'ar-QA' : 'en-QA', {
    style: 'unit', unit: 'meter', unitDisplay: 'short', maximumFractionDigits: 0,
  });
  const date = new Intl.DateTimeFormat(arabic ? 'ar-QA' : 'en-QA', { dateStyle: 'medium', timeZone: 'UTC' });
  const { nearbyStops, mapping } = connections;
  const stops = showAll ? nearbyStops : nearbyStops.slice(0, initialStopCount);

  return (
    <>
      <p className="content-muted">{copy.mappedDetails} {copy.mappedBoarding}</p>
      {stops.length ? (
        <ul className="bus-stop-list">
          {stops.map((nearby) => {
            const { stop, distanceMeters } = nearby;
            const label = stopName(nearby, copy, arabic);
            const distance = metres.format(distanceMeters);
            return (
              <li key={stop.id}>
                <a href={stopMapUrl(nearby)} target="_blank" rel="noreferrer" aria-label={`${copy.openStop} · ${label} · ${distance}`}>
                  <KioskIcon name="pin" size={18} />
                  <bdi>{label}</bdi>
                  <span className="bus-distance">{distance}</span>
                  <KioskIcon name="arrow" size={15} />
                </a>
                <button type="button" className="bus-share-button" onClick={() => onShare(stop.id)}
                  aria-expanded={shareStopId === stop.id && !!shareLink}
                  aria-label={`${copy.shareStop} · ${label} · ${distance}`}>
                  <QrCode size={16} aria-hidden="true" />{copy.shareStop}
                </button>
                {shareStopId === stop.id && shareLink && <StopHandover key={shareLink} link={shareLink} label={label} copy={copy} />}
              </li>
            );
          })}
        </ul>
      ) : (
        <p>{copy.noStops(metres.format(mapping.maxDistanceMeters))}</p>
      )}
      {nearbyStops.length > initialStopCount && (
        <button type="button" className="quiet-button bus-stop-toggle" onClick={() => setShowAll((value) => !value)}>
          {showAll ? copy.showFewer : copy.showAll}
        </button>
      )}
      <p className="content-muted bus-attribution">
        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© {copy.mapSource}</a>
        {' · '}{copy.snapshot}{' '}
        <time dateTime={mapping.retrievedOn}>{date.format(new Date(mapping.retrievedOn))}</time>
      </p>
    </>
  );
}

function StopHandover({ link, label, copy }: { link: string; label: string; copy: BusCopy }) {
  const [code, setCode] = useState('');
  const [failed, setFailed] = useState(false);
  const shareLink = useRef<HTMLAnchorElement>(null);

  useEffect(() => {
    shareLink.current?.focus({ preventScroll: true });
    shareLink.current?.scrollIntoView({ block: 'nearest' });
    let disposed = false;
    void QRCode.toDataURL(link, { errorCorrectionLevel: 'M', margin: 2, width: 200 }).then((image) => {
      if (!disposed) setCode(image);
    }).catch(() => {
      if (!disposed) setFailed(true);
    });
    return () => { disposed = true; };
  }, [link]);

  return (
    <div className="bus-share-card">
      {code ? <img src={code} width="116" height="116" alt={copy.qrAlt} /> : !failed && <p role="status">{copy.qrLoading}</p>}
      <div>
        <strong><bdi>{label}</bdi></strong>
        <a ref={shareLink} className="source-link" href={link}>{copy.openHandover}</a>
      </div>
    </div>
  );
}

function PublishedRoutes({ connections, copy, arabic }: { connections: BusConnections; copy: BusCopy; arabic: boolean }) {
  const date = new Intl.DateTimeFormat(arabic ? 'ar-QA' : 'en-QA', { dateStyle: 'medium', timeZone: 'UTC' });
  if (!connections.verifiedRoutes.length) return <p>{copy.noRoutes}</p>;

  return (
    <ul className="bus-route-list">
      {connections.verifiedRoutes.map(({ id, kind, name, boarding, sourceUrl, verifiedDate, effectiveDate }) => {
        const stops = boarding?.filter(({ railStationId }) => railStationId === connections.station.id) ?? [];
        return (
          <li key={`${kind}-${id}`}>
            <div className="bus-route-heading">
              <span className="bus-route-number" dir="ltr">{id}</span>
              <div><small>{copy[kind]}</small><strong dir="auto">{name}</strong></div>
            </div>
            {stops.length > 0 && (
              <ul className="bus-boarding-list" aria-label={copy.boarding}>
                {stops.map(({ stopName, exit }) => (
                  <li key={`${stopName}-${exit ?? ''}`}>
                    <bdi>{stopName}</bdi>{exit && <small>{copy.exit} <bdi>{exit}</bdi></small>}
                  </li>
                ))}
              </ul>
            )}
            <div className="bus-route-source">
              <span>{copy[effectiveDate ? 'effective' : 'checked']}{' '}
                <time dateTime={effectiveDate ?? verifiedDate}>{date.format(new Date(effectiveDate ?? verifiedDate))}</time>
              </span>
              <a className="source-link" href={sourceUrl} target="_blank" rel="noreferrer">{copy.routeSource} <span className="sr-only">{id}</span></a>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export default function StationBusPanel({ currentStationId, stationId, onSelectStation, sharedStopId, arabic }: {
  currentStationId?: string;
  stationId: string;
  onSelectStation: (stationId: string) => void;
  sharedStopId?: string;
  arabic: boolean;
}) {
  const copy = copyByLanguage[arabic ? 'ar' : 'en'];
  const mapCopy = getMapCopy(arabic);
  const connections = useMemo(() => getBusConnections(stationId), [stationId]);
  const mapStationIds = useMemo(() => [stationId], [stationId]);
  const [showMap, setShowMap] = useState(!!sharedStopId);
  const [sharing, setSharing] = useState<{ stationId: string; stopId: string }>();
  const mapId = useId();

  if (!connections) return <p role="status">{copy.unavailable}</p>;

  const { station, railLines, interchanges, terminals, nearbyStops } = connections;
  const shared = nearbyStops.find(({ stop }) => stop.id === sharedStopId);
  const selectedShare = sharing?.stationId === stationId ? sharing : undefined;
  const link = selectedShare ? createBusHandoverUrl(selectedShare, handoverSite()) : null;
  const map = (
    <div key={mapId} id={mapId} className="bus-map journey-planner" hidden={!showMap}>
      {showMap && (
        <Suspense fallback={<p role="status">{copy.loadingMap}</p>}>
          <StationMap journey={null} walking={null} focusStationId={station.id} busStationIds={mapStationIds}
            initialBusStopId={sharedStopId} showBusStopsInitially arabic={arabic} onSelectStation={onSelectStation} />
        </Suspense>
      )}
    </div>
  );
  return (
    <div className="bus-panel">
      <div className="bus-overview">
        <div className="bus-station-heading">
          <span className="bus-station-icon"><KioskIcon name="bus" size={26} /></span>
          <div>
            <div className="bus-station-network">{station.network === 'metro' ? mapCopy.metro : mapCopy.lusailTram}</div>
            <h3>{getStationLabel(station, arabic)}</h3>
            {station.id === currentStationId && <small>{copy.current}</small>}
          </div>
        </div>
        <div className="journey-planner bus-picker">
          <StationPicker value={station.id} label={kioskCopy[arabic ? 'ar' : 'en'].busStation} onSelect={onSelectStation} arabic={arabic} allowInactive />
          {currentStationId && station.id !== currentStationId && (
            <button type="button" onClick={() => onSelectStation(currentStationId)}>
              {copy.useCurrent}
            </button>
          )}
        </div>
      </div>
      {shared && (
        <div className="bus-shared-stop">
          <KioskIcon name="pin" size={22} />
          <div><small>{copy.sharedStop}</small><strong><bdi>{stopName(shared, copy, arabic)}</bdi></strong></div>
          <a className="source-link" href={stopMapUrl(shared)} target="_blank" rel="noreferrer">{copy.openStop}</a>
        </div>
      )}
      {shared && map}
      <div className="bus-rail">
        <h4>{copy.railLines}</h4>
        <ul className="bus-line-list">
          {railLines.map((line) => {
            const status = lineStatusAtStation(line, station.id);
            return (
              <li key={line.id}>
                <span className="bus-line-swatch" style={{ backgroundColor: line.color }} aria-hidden="true" />
                <span>{getRailLineName(line, arabic)}</span>
                <small>{copy[status]}</small>
              </li>
            );
          })}
        </ul>
        {interchanges.length > 0 && (
          <div className="bus-interchanges">
            <strong>{copy.interchange}</strong>
            {interchanges.map((transfer) => (
              <button type="button" key={transfer.id} className="quiet-button" onClick={() => onSelectStation(transfer.id)}>
                <KioskIcon name="train" size={18} />{getStationLabel(transfer, arabic)}
                {transfer.status !== 'open' && <small>{copy[transfer.status]}</small>}
              </button>
            ))}
          </div>
        )}
      </div>
      {terminals.length > 0 && (
        <section className="information-card bus-data-card">
          <h4>{copy.terminals}</h4>
          <ul className="bus-terminal-list">
            {terminals.map((terminal) => (
              <li key={terminal.id}>
                <strong>{arabic ? terminal.nameAr : terminal.name}</strong>
                <span>{copy[terminal.relationship]}</span>
                {terminal.routes.length > 0 && (
                  <span><bdi>{terminal.routes.map(route => route.id).join(' · ')}</bdi></span>
                )}
              </li>
            ))}
          </ul>
          <a className="source-link" href={busHubSource.url} target="_blank" rel="noreferrer">{copy.routeSource}</a>
        </section>
      )}
      <div className="bus-data-grid">
        <section className="information-card bus-data-card">
          <h4>{copy.publishedRoutes}</h4>
          <PublishedRoutes connections={connections} copy={copy} arabic={arabic} />
        </section>
        <section className="information-card bus-data-card">
          <h4>{copy.mappedStops}</h4>
          <StopList key={station.id} connections={connections} copy={copy} arabic={arabic}
            shareStopId={selectedShare?.stopId} shareLink={link}
            onShare={(stopId) => setSharing(selectedShare?.stopId === stopId ? undefined : { stationId, stopId })} />
          <button type="button" className="quiet-button bus-map-toggle" onClick={() => setShowMap((value) => !value)}
            aria-expanded={showMap} aria-controls={mapId}>
            <KioskIcon name="pin" size={19} /> {showMap ? copy.hideMap : copy.showMap}
          </button>
        </section>
      </div>
      {!shared && map}
      <BusRideOptions key={station.id} stationId={station.id} arabic={arabic} />
      {connections.departuresStatus === 'unavailable' && (
        <div className="content-notice bus-service-notice">
          <KioskIcon name="alert" />
          <div>
            <strong>{copy.scheduleTitle}</strong>
            <p>{copy.scheduleDetails}</p>
            <div className="bus-operator-links">
              <a className="source-link" href={busOperatorLinks.metrolink.url} target="_blank" rel="noreferrer">{arabic ? 'مترولينك' : busOperatorLinks.metrolink.name}</a>
              <a className="source-link" href={busOperatorLinks.karwa.url} target="_blank" rel="noreferrer">{arabic ? 'حافلات كروة' : busOperatorLinks.karwa.name}</a>
            </div>
          </div>
        </div>
      )}
      <details className="hours bus-directory">
        <summary>{copy.directory}</summary>
        <ul className="bus-terminal-list">
          {busHubs.map((terminal) => (
            <li key={terminal.id}><strong>{arabic ? terminal.nameAr : terminal.name}</strong></li>
          ))}
        </ul>
        <a className="source-link" href={busHubSource.url} target="_blank" rel="noreferrer">{copy.routeSource}</a>
      </details>
    </div>
  );
}
