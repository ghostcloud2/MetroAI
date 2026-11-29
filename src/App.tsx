import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { KioskIcon } from './kioskIcons';
import { kioskCopy, languages, type Language } from './kioskCopy';
import { Departures, Help, qatarTimeOptions, Tickets } from './PassengerPanels';
import { firebaseConfigured, getKioskIdToken } from './operator/firebase';
import { useEnrolledKiosk } from './operator/useEnrolledKiosk';
import { readHandoverQuery } from './maps/handover';
import { usePresence } from './spatial/usePresence';
import { getStation, searchStations } from './transit';
import { useVoice } from './voice/useVoice';
import { voiceStatusPath, type VoiceStatus } from './voice/protocol';
import type { AvatarState } from './spatial/SpatialScene';
import type { BusHandover } from './bus/handover';

const SpatialScene = lazy(async () => ({ default: (await import('./spatial/SpatialScene')).SpatialScene }));
const JourneyPlanner = lazy(async () => ({ default: (await import('./maps/JourneyPlanner')).JourneyPlanner }));
const KioskAnnouncements = lazy(() => import('./operator/KioskAnnouncements'));
const KioskServices = lazy(() => import('./operator/KioskServices'));
const StationBusPanel = lazy(() => import('./bus/StationBusPanel'));
const defaultStation = 'msheireb';
const configuredStation = getStation(import.meta.env.VITE_STATION_ID || defaultStation) ?? getStation(defaultStation)!;
const actions = ['journey', 'bus', 'times', 'tickets', 'help'] as const;
type Panel = (typeof actions)[number] | 'privacy';
const touchIdleMs = 4 * 60_000;
const touchWarningMs = 30_000;
const unavailableVoice: VoiceStatus = { provider: 'unavailable', microphone: false, text: false, spokenLanguages: [], outputLanguages: [] };

function Clock({ arabic, label }: { arabic: boolean; label: string }) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1_000);
    return () => window.clearInterval(timer);
  }, []);
  const localTime = new Intl.DateTimeFormat(arabic ? 'ar-QA' : 'en-GB', qatarTimeOptions).format(now);
  return <div className="clock-block"><time dateTime={now.toISOString()}>{localTime}</time><span>{label}</span></div>;
}

function localQuestion(query: string): (typeof actions)[number] | undefined {
  if (/\b(bus(?:es)?|metrolink|karwa|feeder)\b|حافل[ةات]|باص|مترولنك|مترو لينك|كروة/.test(query)) return 'bus';
  if (/\b(fares?|tickets?|travel card|goldclub|price)\b|تذكر|أسعار|سعر|بطاقة/.test(query)) return 'tickets';
  if (/\b(train times?|departures?|arriv(?:al|als|e|es)|operating hours?|next train)\b|مواعيد|مغادر|القطار القادم/.test(query)) return 'times';
  if (/\b(staff|assist(?:ance)?|accessib(?:le|ility)|lost item|lift|wheelchair|help)\b|مساعد|موظف|مصعد|مفقود/.test(query)) return 'help';
  if (/\b(journey|plan|route)\b|رحلة|مسار/.test(query)) return 'journey';
}

function namedStation(query: string, includeInactive = false) {
  if (!/[\p{L}\p{N}]/u.test(query)) return undefined;
  const matches = searchStations(query).filter((match) => includeInactive || match.status === 'open');
  return matches.length === 1 ? matches[0] : undefined;
}

function busStationFromQuestion(query: string) {
  const stationPart = /(?:\b(?:near|at|from|serve|serves)\s+|(?:^|\s)(?:في|من|عند|بالقرب من)\s+)(.+?)[?؟!.\s]*$/iu.exec(query)?.[1];
  if (!stationPart) return undefined;
  const cleaned = stationPart.replace(/^(?:the |محطة\s+)/iu, '').replace(/\s+station$/iu, '');
  return namedStation(cleaned, true)?.id;
}

function localJourney(query: string, stationId: string) {
  const between = /(?:\bfrom\s+|(?:^|\s)من\s+)(.+?)\s+(?:to|إلى|الى)\s+(.+)$/iu.exec(query);
  const direction = /^(?:how (?:do|can) i get to|where is|take me to|go to|directions to|route to|كيف أصل إلى|أين)\s+(.+)$/iu.exec(query);
  const origin = between ? namedStation(between[1])?.id : stationId;
  const destination = namedStation(between?.[2] ?? direction?.[1] ?? query)?.id;
  if (origin && destination && origin !== destination) return { origin, destination };
}

export function App() {
  const enrollment = useEnrolledKiosk();
  const station = (enrollment && getStation(enrollment.stationId)) || configuredStation;
  const [handover, setHandover] = useState(() => readHandoverQuery());
  const [busHandover, setBusHandover] = useState<BusHandover | null | undefined>(() =>
    !handover && new URLSearchParams(location.search).has('bus') ? undefined : null);
  const [language, setLanguage] = useState<Language>('en');
  const [panel, setPanel] = useState<Panel | null>(handover ? 'journey' : null);
  const [journeyCommand, setJourneyCommand] = useState<{ origin: string; destination: string; version: number }>();
  const [focusStationId, setFocusStationId] = useState<string>();
  const [busStationId, setBusStationId] = useState<string>();
  const companion = !!handover || busHandover !== null;
  const displayedStation = getStation(handover?.originId ?? (busHandover && (busStationId ?? busHandover.stationId)) ?? station.id) ?? station;
  const [consent, setConsent] = useState(false);
  const [voiceMode, setVoiceMode] = useState<'microphone' | 'text' | null>(null);
  const [voiceStatus, setVoiceStatus] = useState<VoiceStatus>();
  const [showText, setShowText] = useState(false);
  const [question, setQuestion] = useState('');
  const [localReply, setLocalReply] = useState('');
  const [welcome, setWelcome] = useState(false);
  const [pointing, setPointing] = useState(false);
  const [sessionWarning, setSessionWarning] = useState(false);
  const [openedPanel, setOpenedPanel] = useState(0);
  const panelHeading = useRef<HTMLHeadingElement>(null);
  const questionInput = useRef<HTMLInputElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const languageSelect = useRef<HTMLSelectElement>(null);
  const buttons = useRef<Partial<Record<Panel, HTMLButtonElement | null>>>({});
  const voiceRequest = useRef(0);
  const restartTouchTimer = useRef<() => void>(() => {});
  const beforeTouchWarning = useRef<HTMLElement | null>(null);

  const arabic = language === 'ar';
  const copy = kioskCopy[arabic ? 'ar' : 'en'];

  const openPanel = useCallback((next: Panel) => {
    setPanel(next);
    setOpenedPanel((value) => value + 1);
  }, []);

  const showBusConnections = useCallback((stationId?: string) => {
    setBusStationId(stationId && getStation(stationId) ? stationId : undefined);
    openPanel('bus');
  }, [openPanel]);

  const openVoicePanel = useCallback((next: Panel, stationId?: string) => {
    if (next === 'bus') showBusConnections(stationId);
    else openPanel(next);
  }, [openPanel, showBusConnections]);

  const startJourney = useCallback((origin: string, destination: string) => {
    setJourneyCommand((current) => ({ origin, destination, version: (current?.version ?? 0) + 1 }));
    setPointing(true);
    openPanel('journey');
  }, [openPanel]);

  const showStation = useCallback((stationId: string) => {
    setFocusStationId(stationId);
    setPointing(true);
    openPanel('journey');
  }, [openPanel]);

  const voice = useVoice({ getToken: getKioskIdToken, onMapStation: showStation, onJourney: startJourney, onPanel: openVoicePanel });
  const { stop: stopVoice } = voice;

  useEffect(() => {
    let disposed = false;
    let active: AbortController | undefined;
    async function checkVoice() {
      active?.abort();
      const controller = new AbortController();
      active = controller;
      const timer = window.setTimeout(() => controller.abort(), 4_000);
      let result = unavailableVoice;
      try {
        const response = await fetch(voiceStatusPath, { signal: controller.signal, cache: 'no-store' });
        if (response.ok) {
          const data = await response.json() as Partial<VoiceStatus>;
          if (data && (data.provider === 'local' || data.provider === 'gemini') &&
              typeof data.microphone === 'boolean' && typeof data.text === 'boolean' &&
              Array.isArray(data.spokenLanguages) && Array.isArray(data.outputLanguages)) {
            result = { provider: data.provider, microphone: data.microphone, text: data.text,
              spokenLanguages: data.spokenLanguages, outputLanguages: data.outputLanguages };
          }
        }
      } catch {
        // Passenger services remain available when the voice endpoint cannot be reached.
      } finally {
        window.clearTimeout(timer);
        if (!disposed && active === controller) setVoiceStatus(result);
      }
    }
    void checkVoice();
    window.addEventListener('online', checkVoice);
    return () => {
      disposed = true;
      active?.abort();
      window.removeEventListener('online', checkVoice);
    };
  }, []);

  useEffect(() => {
    if (busHandover !== undefined) return;
    let disposed = false;
    void import('./bus/handover').then(({ readBusHandoverQuery }) => {
      if (!disposed) setBusHandover(readBusHandoverQuery());
    }).catch(() => {
      if (!disposed) setBusHandover(null);
    });
    return () => { disposed = true; };
  }, [busHandover]);

  const endSession = useCallback(() => {
    voiceRequest.current += 1;
    stopVoice();
    setConsent(false);
    setVoiceMode(null);
    setShowText(false);
    setQuestion('');
    setLocalReply('');
    setLanguage('en');
    setPanel(null);
    setJourneyCommand(undefined);
    setFocusStationId(undefined);
    setBusStationId(undefined);
    setWelcome(false);
    setPointing(false);
    setSessionWarning(false);
    setHandover(null);
    setBusHandover(null);
    window.scrollTo(0, 0);
    const url = new URL(location.href);
    if (url.searchParams.has('journey') || url.searchParams.has('bus')) {
      url.searchParams.delete('journey');
      url.searchParams.delete('bus');
      history.replaceState(history.state, '', url);
    }
  }, [stopVoice]);

  const onArrival = useCallback(() => setWelcome(true), []);
  const presence = usePresence({ onArrival, onDeparture: endSession });

  useEffect(() => {
    document.documentElement.lang = arabic ? 'ar' : 'en';
    document.documentElement.dir = arabic ? 'rtl' : 'ltr';
  }, [arabic]);

  useEffect(() => {
    if (!welcome) return;
    const timer = window.setTimeout(() => setWelcome(false), 5_000);
    return () => window.clearTimeout(timer);
  }, [welcome]);

  useEffect(() => {
    if (!pointing) return;
    const timer = window.setTimeout(() => setPointing(false), 2_600);
    return () => window.clearTimeout(timer);
  }, [pointing, journeyCommand, focusStationId]);

  useEffect(() => {
    if (!openedPanel || !panel) return;
    panelHeading.current?.focus({ preventScroll: true });
    panelHeading.current?.scrollIntoView({ block: 'nearest' });
  }, [openedPanel, panel]);

  useEffect(() => {
    if (showText) questionInput.current?.focus();
  }, [showText]);

  useEffect(() => {
    const element = dialog.current;
    if (consent && !element?.open) element?.showModal();
    if (!consent && element?.open) element.close();
  }, [consent]);

  const microphoneActive = voiceMode === 'microphone' && voice.state !== 'idle' && voice.state !== 'unavailable';
  const sessionActive = !!panel || !!voiceMode || showText || companion || language !== 'en';
  const suspendTouchTimeout = companion || presence.present || microphoneActive ||
    voice.state === 'connecting' || voice.state === 'thinking' || voice.state === 'speaking' || consent;

  useEffect(() => {
    if (!sessionActive || suspendTouchTimeout) return;
    let warnTimer: number | undefined;
    let resetTimer: number | undefined;
    const schedule = () => {
      window.clearTimeout(warnTimer);
      window.clearTimeout(resetTimer);
      setSessionWarning(false);
      warnTimer = window.setTimeout(() => {
        beforeTouchWarning.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        setSessionWarning(true);
        resetTimer = window.setTimeout(endSession, touchWarningMs);
      }, touchIdleMs);
    };
    function onActivity(event: Event) {
      if (event.target instanceof Element && event.target.closest('.session-warning')) return;
      schedule();
    }
    restartTouchTimer.current = schedule;
    schedule();
    window.addEventListener('pointerdown', onActivity);
    window.addEventListener('keydown', onActivity);
    return () => {
      window.clearTimeout(warnTimer);
      window.clearTimeout(resetTimer);
      window.removeEventListener('pointerdown', onActivity);
      window.removeEventListener('keydown', onActivity);
      setSessionWarning(false);
    };
  }, [endSession, sessionActive, suspendTouchTimeout]);

  const avatarState: AvatarState = (
    voice.state === 'speaking' && voiceMode === 'microphone' ? 'speaking' :
      pointing ? 'pointing' :
        voice.state === 'thinking' || voice.state === 'connecting' ? 'thinking' :
          voice.state === 'listening' && voiceMode === 'microphone' ? 'listening' :
            welcome ? 'welcoming' : 'idle'
  );
  const status = voice.state === 'idle' ? (welcome ? copy.welcome : copy.ready) :
    voice.state === 'listening' && voiceMode === 'text' ? copy.textReady : copy[voice.state];
  const languageBlocked = voiceStatus?.provider === 'local' && voiceStatus.microphone &&
    language !== 'auto' && !voiceStatus.spokenLanguages.includes(language);
  const microphoneReady = !!voiceStatus?.microphone && !languageBlocked;
  const localVoice = voiceStatus?.provider === 'local' && microphoneReady;
  let captionNote: string | undefined;
  if (localVoice && !voiceStatus.outputLanguages.length) captionNote = copy.captionReplies;
  else if (localVoice && language !== 'auto' && !voiceStatus.outputLanguages.includes(language)) {
    captionNote = voiceStatus.outputLanguages.includes('en') ? copy.captionsOnly : copy.captionReplies;
  }
  const consentDetails = !voiceStatus ? copy.checkingVoice : languageBlocked ? copy.languageUnavailable :
    !microphoneReady ? copy.microphoneUnavailable : voiceStatus.provider === 'local' ? copy.consentLocal : copy.consentDetails;

  function selectLanguage(next: Language) {
    voiceRequest.current += 1;
    stopVoice();
    setVoiceMode(null);
    setLocalReply('');
    setQuestion('');
    setLanguage(next);
  }

  function toggleMicrophone() {
    if (microphoneActive) {
      voiceRequest.current += 1;
      stopVoice();
      setVoiceMode(null);
      return;
    }
    setConsent(true);
  }

  function allowMicrophone() {
    if (!microphoneReady) return;
    voiceRequest.current += 1;
    stopVoice();
    setConsent(false);
    setVoiceMode('microphone');
    setLocalReply('');
    void voice.start(language, true);
  }

  async function sendQuestion(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const query = question.trim();
    if (!query) return;
    setQuestion('');
    const lower = query.toLocaleLowerCase();
    const action = localQuestion(lower);
    if (action === 'bus') {
      showBusConnections(busStationFromQuestion(query));
      setLocalReply(copy.typedBus);
      return;
    }
    const journey = localJourney(query, station.id);
    if (journey) {
      startJourney(journey.origin, journey.destination);
      setLocalReply(copy.typedJourney);
      return;
    }
    if (action) {
      openPanel(action);
      const replies = { journey: copy.typedJourney, times: copy.typedTimes, tickets: copy.typedTickets, help: copy.typedHelp };
      setLocalReply(replies[action]);
      return;
    }
    setLocalReply('');
    if (!voiceStatus?.text) {
      setLocalReply(copy.typedFallback);
      return;
    }
    if (voice.sendText(query)) return;
    const request = ++voiceRequest.current;
    setVoiceMode('text');
    const started = await voice.start(language, false);
    if (voiceRequest.current !== request) return;
    if (!started || !voice.sendText(query)) setLocalReply(copy.typedFallback);
  }

  function closePanel() {
    setPanel(null);
    if (panel) buttons.current[panel]?.focus();
  }

  function selectService(action: (typeof actions)[number]) {
    if (panel === action) closePanel();
    else if (action === 'bus') showBusConnections();
    else openPanel(action);
  }

  function resetFromButton() {
    endSession();
    languageSelect.current?.focus();
  }

  const cameraStatus = { off: '', loading: copy.startingCamera, watching: copy.watchingCamera, present: copy.presentCamera, error: copy.cameraUnavailable }[presence.status];
  const caption = voice.captions;

  return (
    <main className="kiosk-shell" dir={arabic ? 'rtl' : 'ltr'}>
      <header className="kiosk-header">
        <div className="wordmark">
          <span className="brand-symbol"><KioskIcon name="train" size={27} /></span>
          <span><strong>Metro<span>AI</span></strong><small>Spatial Intelligence</small></span>
        </div>
        <div className="location">
          <KioskIcon name="pin" size={19} />
          <div><small>{handover ? copy.originStation : companion ? copy.busStation : copy.station}</small>
            <strong>{arabic ? displayedStation.nameAr : displayedStation.name}</strong>
          </div>
        </div>
        <div className="header-tools">
          <Clock arabic={arabic} label={copy.doha} />
          <label className="language-control">
            <KioskIcon name="globe" size={19} />
            <span className="sr-only">{copy.language}</span>
            <select ref={languageSelect} value={language} onChange={(event) => selectLanguage(event.target.value as Language)}>
              {languages.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
            </select>
            <KioskIcon name="chevron" size={14} />
          </label>
        </div>
      </header>

      {handover ? (
        <section className="passenger-panel mobile-companion">
          <h1>{copy.mobileTitle}</h1>
          <Suspense fallback={<p role="status">{arabic ? 'جارٍ التحميل…' : 'Loading journey…'}</p>}>
            <JourneyPlanner mobile arabic={arabic} />
          </Suspense>
          <button type="button" className="quiet-button" onClick={resetFromButton}>{copy.end}</button>
        </section>
      ) : busHandover !== null ? (
        <section className="passenger-panel mobile-companion">
          <h1>{copy.busMobileTitle}</h1>
          <Suspense fallback={<p role="status">{copy.loadingBus}</p>}>
            {busHandover ? (
              <StationBusPanel stationId={busStationId ?? busHandover.stationId} onSelectStation={setBusStationId}
                sharedStopId={displayedStation.id === busHandover.stationId ? busHandover.stopId : undefined} arabic={arabic} />
            ) : <p role="status">{copy.loadingBus}</p>}
          </Suspense>
          <button type="button" className="quiet-button" onClick={resetFromButton}>{copy.end}</button>
        </section>
      ) : (
        <>
          <section className="hero" aria-labelledby="kiosk-title">
            <div className="stage" aria-hidden="true">
              <div className="stage-horizon" />
              <Suspense fallback={null}>
                <SpatialScene state={avatarState} mouthLevel={voice.mouthLevel} passengerX={presence.passengerX} />
              </Suspense>
            </div>
            <div className="hero-content">
              <div className="assistant-status" role="status">
                <span className={`status-light ${voice.state === 'unavailable' ? 'status-off' : ''}`} />
                {status}
                {localVoice && <span className="voice-provider">{copy.localVoice}</span>}
              </div>
              <h1 id="kiosk-title">{copy.lead} <span>{copy.accent}</span></h1>
              <p className="hero-subtitle">{copy.subtitle}</p>
              <div className="hero-actions">
                <button type="button" className="voice-button" onClick={toggleMicrophone}>
                  <span><KioskIcon name={microphoneActive ? 'stop' : 'mic'} size={23} /></span>
                  {microphoneActive ? copy.stop : copy.mic}
                </button>
                <button type="button" className="text-button" aria-expanded={showText} aria-controls="passenger-text" onClick={() => setShowText((value) => !value)}>
                  <KioskIcon name="keyboard" size={21} />
                  {copy.type}
                </button>
              </div>
              {voice.error && <p className="voice-error" role="status">{voice.error}</p>}
              <form id="passenger-text" className="question-form" hidden={!showText} onSubmit={(event) => void sendQuestion(event)}>
                <label className="sr-only" htmlFor="kiosk-question">{copy.question}</label>
                <div className="question-field">
                  <input id="kiosk-question" ref={questionInput} type="text" value={question}
                    onChange={(event) => setQuestion(event.target.value)} maxLength={320} required
                    placeholder={copy.questionExample} autoComplete="off" />
                  <button type="submit" className="quiet-button">{copy.send}</button>
                </div>
                <small>{voiceStatus?.provider === 'gemini' ? copy.cloudQuestions : copy.localQuestions}</small>
              </form>
              {(caption.passenger || caption.assistant || localReply) && (
                <div className="caption-box" role="region" aria-label={copy.caption}>
                  {caption.passenger && <p><b>{copy.passenger}</b> {caption.passenger}</p>}
                  <div role="status">{(localReply || caption.assistant) && <><b>{copy.assistant}</b> {localReply || caption.assistant}</>}</div>
                </div>
              )}
            </div>
            <nav className="service-grid grid gap-3" aria-label={copy.services}>
              {actions.map((action) => (
                <button key={action} className={`service-card service-${action}`} type="button"
                  ref={(element) => { buttons.current[action] = element; }}
                  aria-expanded={panel === action} aria-controls="passenger-panel"
                  aria-labelledby={`service-${action}-title`} aria-describedby={`service-${action}-details`}
                  onClick={() => selectService(action)}>
                  <span className="service-icon"><KioskIcon name={action} /></span>
                  <span className="service-copy">
                    <strong id={`service-${action}-title`}>{copy[action]}</strong>
                    <small id={`service-${action}-details`}>{copy[`${action}Note`]}</small>
                  </span>
                  <span className="service-arrow"><KioskIcon name="arrow" size={19} /></span>
                </button>
              ))}
            </nav>
          </section>

          {firebaseConfigured && <Suspense fallback={null}><KioskAnnouncements /></Suspense>}

          <section id="passenger-panel" className="passenger-panel" hidden={!panel} aria-labelledby="panel-heading">
            {panel && (
              <>
                <div className="panel-heading">
                  <h2 id="panel-heading" tabIndex={-1} ref={panelHeading}>{copy[panel]}</h2>
                  <button className="icon-button" aria-label={copy.closePanel} type="button" onClick={closePanel}><KioskIcon name="close" /></button>
                </div>
                {panel === 'journey' && (
                  <Suspense fallback={<p role="status">{arabic ? 'جارٍ التحميل…' : 'Loading journey planner…'}</p>}>
                    <JourneyPlanner key={journeyCommand?.version ?? 0} originId={journeyCommand?.origin ?? station.id}
                      destinationId={journeyCommand?.destination} focusStationId={focusStationId} arabic={arabic} />
                  </Suspense>
                )}
                {panel === 'bus' && (
                  <Suspense fallback={<p role="status">{copy.loadingBus}</p>}>
                    <StationBusPanel currentStationId={station.id} stationId={busStationId ?? station.id}
                      onSelectStation={setBusStationId} arabic={arabic} />
                  </Suspense>
                )}
                {panel === 'times' && <Departures key={station.id} copy={copy} arabic={arabic} station={station} />}
                {panel === 'tickets' && <Tickets copy={copy} arabic={arabic} />}
                {panel === 'help' && (
                  <>
                    <Help copy={copy} />
                    {firebaseConfigured && (
                      <Suspense fallback={null}><KioskServices locale={arabic ? 'ar' : 'en'} /></Suspense>
                    )}
                  </>
                )}
                {panel === 'privacy' && (
                  <div className="privacy-panel">
                    <p>{copy.privacyCopy}</p>
                    <button type="button" className="quiet-button" onClick={() => presence.enabled ? presence.disable() : void presence.enable()}>
                      <KioskIcon name="camera" size={19} />{presence.enabled ? copy.disableCamera : copy.enableCamera}
                    </button>
                    {cameraStatus && <p role="status" className="content-muted">{cameraStatus}</p>}
                  </div>
                )}
              </>
            )}
          </section>
        </>
      )}

      <footer className="kiosk-footer">
        <p>{copy.prototype}</p>
        <div className="footer-tools">
          {presence.enabled && <span className="camera-badge" role="status"><span className="status-light" />{cameraStatus}</span>}
          {sessionActive && !companion && <button type="button" onClick={resetFromButton}>{copy.end}</button>}
          {!companion && (
            <button type="button" ref={(element) => { buttons.current.privacy = element; }}
              onClick={() => panel === 'privacy' ? closePanel() : openPanel('privacy')} aria-expanded={panel === 'privacy'} aria-controls="passenger-panel">
              <KioskIcon name="privacy" size={17} />{copy.privacy}
            </button>
          )}
          {!companion && <a href="/operator">{copy.operator}</a>}
        </div>
      </footer>

      {sessionWarning && (
        <div className="session-warning">
          <p role="status">{copy.sessionWarning}</p>
          <button type="button" className="quiet-button" onClick={() => {
            restartTouchTimer.current();
            const previous = beforeTouchWarning.current;
            if (previous?.isConnected && previous !== document.body) previous.focus({ preventScroll: true });
            else panelHeading.current?.focus({ preventScroll: true });
          }}>{copy.continueSession}</button>
        </div>
      )}

      <dialog ref={dialog} className="consent-dialog" aria-labelledby="consent-title" aria-describedby="consent-details" onCancel={() => setConsent(false)}>
        <form method="dialog">
          <span className="consent-symbol"><KioskIcon name="mic" /></span>
          <h2 id="consent-title">{copy.consentTitle}</h2>
          <p id="consent-details">{consentDetails}</p>
          {captionNote && <p className="consent-note">{captionNote}</p>}
          <div className="dialog-actions">
            <button type="button" className="quiet-button" autoFocus onClick={() => setConsent(false)}>{copy.cancel}</button>
            {voiceStatus && !microphoneReady ? (
              <button type="button" className="primary-action" onClick={() => {
                setConsent(false);
                setShowText(true);
                window.requestAnimationFrame(() => questionInput.current?.focus());
              }}>{copy.type}</button>
            ) : (
              <button type="button" className="primary-action" disabled={!microphoneReady} onClick={allowMicrophone}>{copy.consent}</button>
            )}
          </div>
        </form>
      </dialog>
    </main>
  );
}
