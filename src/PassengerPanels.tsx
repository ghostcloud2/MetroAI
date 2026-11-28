import { useEffect, useState } from 'react';
import { KioskIcon } from './kioskIcons';
import type { KioskCopy } from './kioskCopy';
import { getDepartures, type DepartureBoard } from './operations';
import { fareGuidance, getServiceNotices, operatingHours, type Station } from './transit';

export const qatarTimeOptions = { timeZone: 'Asia/Qatar', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' } as const;

export function Departures({ copy, arabic, station }: { copy: KioskCopy; arabic: boolean; station: Station }) {
  const [board, setBoard] = useState<DepartureBoard | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    let refreshing = false;
    async function refresh() {
      if (refreshing) return;
      refreshing = true;
      try {
        const next = await getDepartures(station.id, controller.signal);
        if (!controller.signal.aborted) setBoard(next);
      } catch {
        if (!controller.signal.aborted) setBoard(null);
      } finally {
        refreshing = false;
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void refresh();
    const interval = window.setInterval(() => void refresh(), 30_000);
    return () => {
      controller.abort();
      window.clearInterval(interval);
    };
  }, [station.id]);

  const formatter = new Intl.DateTimeFormat(arabic ? 'ar-QA' : 'en-GB', qatarTimeOptions);
  const hours = operatingHours[station.network];
  const serviceNotices = getServiceNotices(new Date(), station.network);

  return (
    <>
      {serviceNotices.length > 0 && (
        <section className="service-notices" aria-label={copy.publishedNotices}>
          {serviceNotices.map(({ id, title, description, source }) => (
            <div className="content-notice" key={id}>
              <KioskIcon name="alert" />
              <div><small>{copy.publishedNotices}</small><strong>{title}</strong><p>{description}</p>
                <a className="source-link" href={source.url} target="_blank" rel="noreferrer">{copy.source}</a>
              </div>
            </div>
          ))}
        </section>
      )}
      {board?.alerts && board.alerts.length > 0 && (
        <section className="service-notices" aria-label={copy.feedAlerts}>
          {board.alerts.map(({ id, title, description }) => (
            <div className="content-notice" key={id}>
              <KioskIcon name="alert" />
              <div><small>{copy.feedAlerts}</small><strong>{title}</strong>{description && <p>{description}</p>}</div>
            </div>
          ))}
        </section>
      )}
      {loading ? <p role="status">{copy.departuresLoading}</p> : (
        !board || board.status === 'unavailable' ? (
          <div className="content-notice" role="status">
            <KioskIcon name="alert" />
            <div><strong>{copy.noDepartures}</strong><p>{copy.noDeparturesDetails}</p></div>
          </div>
        ) : (
          <>
            {board.items.length === 0 ? <p role="status">{copy.emptyDepartures}</p> : (
              <ul className="departure-list">
                {board.items.map((item) => (
                  <li key={item.id}>
                    <div><strong>{item.destination}</strong>{item.platform && <small>{copy.platform} {item.platform}</small>}</div>
                    <div>
                      <time dateTime={item.departureTime}>{formatter.format(new Date(item.departureTime))}</time>
                      <small>{copy[item.status]}</small>
                    </div>
                  </li>
                ))}
              </ul>
            )}
            {board.updatedAt && <p className="content-muted">{copy.updated} <time dateTime={board.updatedAt}>{formatter.format(new Date(board.updatedAt))}</time></p>}
            {board.source && <p className="content-muted">{board.source}</p>}
          </>
        )
      )}
      <details className="hours">
        <summary>{arabic ? 'ساعات التشغيل المنشورة' : 'Published operating hours'}</summary>
        <dl className="facts">
          <div><dt>{arabic ? 'السبت إلى الخميس' : 'Saturday to Thursday'}</dt><dd dir="ltr">{hours.saturdayToThursday.opens}–{hours.saturdayToThursday.closes}</dd></div>
          <div><dt>{arabic ? 'الجمعة' : 'Friday'}</dt><dd dir="ltr">{hours.friday.opens}–{hours.friday.closes}</dd></div>
        </dl>
        <p className="content-muted">{arabic ? copy.hoursNotice : operatingHours.notice}</p>
        <a className="source-link" href={operatingHours.source.url} target="_blank" rel="noreferrer">{copy.source}</a>
      </details>
    </>
  );
}

export function Tickets({ copy, arabic }: { copy: KioskCopy; arabic: boolean }) {
  const format = new Intl.NumberFormat(arabic ? 'ar-QA' : 'en-QA', {
    style: 'currency',
    currency: fareGuidance.currency,
    currencyDisplay: 'code',
    maximumFractionDigits: 0,
  });
  return (
    <>
      <div className="panel-columns">
        <div className="information-card">
          <h3>{copy.standard}</h3>
          <dl className="facts">
            <div><dt>{copy.single}</dt><dd>{format.format(fareGuidance.standard.single)}</dd></div>
            <div><dt>{copy.day}</dt><dd>{format.format(fareGuidance.standard.day)}</dd></div>
            <div><dt>{copy.weekly}</dt><dd>{format.format(fareGuidance.standard.weekly)}</dd></div>
            <div><dt>{copy.card}</dt><dd>{format.format(fareGuidance.standard.card)}</dd></div>
          </dl>
        </div>
        <div className="information-card">
          <h3>{copy.gold}</h3>
          <dl className="facts">
            <div><dt>{copy.single}</dt><dd>{format.format(fareGuidance.gold.single)}</dd></div>
            <div><dt>{copy.day}</dt><dd>{format.format(fareGuidance.gold.day)}</dd></div>
            <div><dt>{copy.card}</dt><dd>{format.format(fareGuidance.gold.card)}</dd></div>
          </dl>
        </div>
      </div>
      <p className="content-muted">{copy.fareDetails}</p>
      <a className="source-link" href={fareGuidance.source.url} target="_blank" rel="noreferrer">{copy.source}</a>
    </>
  );
}

export function Help({ copy }: { copy: KioskCopy }) {
  return (
    <div className="panel-columns">
      <div className="information-card"><h3>{copy.staff}</h3><p>{copy.staffCopy}</p></div>
      <div className="information-card"><h3>{copy.accessibility}</h3><p>{copy.accessibilityCopy}</p></div>
      <div className="information-card"><h3>{copy.lostItems}</h3><p>{copy.lostItemsCopy}</p></div>
    </div>
  );
}
