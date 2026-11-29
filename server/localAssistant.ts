import { getBusConnections } from '../src/bus/index';
import {
  fareGuidance, getLine, getServiceNotices, getStation, operatingHours, planJourney,
  stations, stationSearchNames, type Station,
} from '../src/transit/index';
import { unavailableBoard, type DepartureBoard } from '../src/operations';
import type { VoiceServerMessage } from '../src/voice/protocol';

export type LocalLanguage = 'ar' | 'en';
type Action = Extract<VoiceServerMessage, { type: 'panel' | 'station' | 'journey' }>;

export type LocalAnswer = { text: string; action?: Action };

export type LocalAssistantOptions = {
  stationId?: string;
  getDepartures?: (stationId: string, signal?: AbortSignal) => Promise<DepartureBoard>;
};

function words(value: string): string {
  return value.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/[أإآ]/gu, 'ا').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

const byName = new Map<string, Station[]>();
for (const station of stations) {
  for (const name of new Set(stationSearchNames(station).map(words))) {
    const matches = byName.get(name) ?? [];
    matches.push(station);
    byName.set(name, matches);
  }
}

function findStations(query: string) {
  // Pad both ends so an alias such as "airport" only matches whole words.
  const padded = ` ${query} `;
  const matches = [...byName].flatMap(([name, choices]) => {
    const index = padded.indexOf(` ${name} `);
    if (index < 0) return [];
    const metro = choices.find(choice => choice.network === 'metro');
    const tram = choices.find(choice => choice.network === 'tram');
    const qualifier = padded.slice(index + name.length + 1);
    const station = metro && tram
      ? /^ (?:metro|مترو)(?= |$)/u.test(qualifier) ? metro : /^ (?:tram|ترام)(?= |$)/u.test(qualifier) ? tram : undefined
      : choices[0];
    return [{ index, end: index + name.length, station, name }];
  }).sort((left, right) => left.index - right.index || right.end - left.end);
  return matches.filter((match, index) => !matches.slice(0, index).some(other => other.end > match.index));
}

const numberFormat = {
  en: new Intl.NumberFormat('en'),
  ar: new Intl.NumberFormat('ar-QA'),
};

const arabicLine = {
  red: 'الأحمر', green: 'الأخضر', gold: 'الذهبي', orange: 'البرتقالي',
  pink: 'الوردي', turquoise: 'الفيروزي', purple: 'البنفسجي',
} as const;

const busQuestion = /\b(?:bus(?:es)?|metro ?link|karwa|feeder)\b|حافل|باص|كروة|كروه|مترو ?لينك/u;
const busRoutePattern = /(?:^| )(m *[0-9٠-٩]{1,4}|(?:route|bus|خط|رقم) +[a-z]? *[0-9٠-٩]{1,4})(?= |$)/u;

function busRouteReference(value: string): string {
  return value.toLowerCase().replace(/[٠-٩]/gu, digit => String(digit.charCodeAt(0) - 0x660)).replace(/[^a-z0-9]/gu, '');
}

function busAnswer(query: string, station: Station, railOrigin: Station, language: LocalLanguage, route?: string, alternatives: Station[] = []): LocalAnswer {
  const ar = language === 'ar';
  const name = (place: Station) => ar ? place.nameAr : place.name;
  const connections = getBusConnections(station.id);
  const routes = connections?.verifiedRoutes ?? [];
  const routeKind = /\bmetro ?link\b|مترو ?لينك/u.test(query) ? 'metrolink' : /\bkarwa\b|كروة|كروه/u.test(query) ? 'karwa' : undefined;
  const publishedRoutes = routes.filter(item => (!route || busRouteReference(item.id) === route)
    && (!routeKind || item.kind === routeKind));
  const join = ar ? '، ' : ', ';
  const ids = publishedRoutes.slice(0, 6).map(item => item.id).join(join);
  const type = routeKind === 'metrolink' ? 'Metrolink' : routeKind === 'karwa' ? 'Karwa bus' : 'bus';
  const nearbyStops = connections?.nearbyStops ?? [];
  const nearbyName = nearbyStops.find(({ stop }) => stop.name || (ar && stop.nameAr))?.stop;
  const railLegRequested = railOrigin.id !== station.id
    && /\b(?:by metro|by tram|by train|metro then|tram then|train then|transfer|connect from|and bus)\b|بالقطار|بالمترو|بالترام|انتقل/u.test(query);
  const railJourney = railLegRequested && planJourney(railOrigin.id, station.id);
  const rail = railJourney ? (ar
    ? `يمكن الوصول بالسكك الحديدية من ${name(railOrigin)} إلى ${name(station)} عبر ${numberFormat.ar.format(railJourney.stops)} محطات. `
    : `The rail leg from ${name(railOrigin)} to ${name(station)} is ${railJourney.stops} stops. `) : '';
  const service = ids
    ? ar ? `المسارات المنشورة عند ${name(station)} تشمل ${ids}.`
      : `Published ${type} connections at ${name(station)} include ${ids}.`
    : ar ? `لا تتوفر هنا معلومات مؤكدة عن ${route ? `المسار ${route.toUpperCase()} عند` : 'مسارات الحافلات عند'} ${name(station)}.`
      : `I don't have a verified ${route ? `${route.toUpperCase()} connection` : `${type} route connection`} at ${name(station)}.`;
  const boarding = route && publishedRoutes[0]?.boarding?.find(stop => stop.railStationId === station.id);
  const boardingText = boarding
    ? ar ? ` مكان الصعود المنشور: ${boarding.exit ?? boarding.stopName}.` : ` Published boarding location: ${boarding.exit ?? boarding.stopName}.`
    : '';
  const otherConnections = alternatives.filter(candidate => candidate.id !== station.id).slice(0, 3).map(name).join(join);
  const additional = otherConnections
    ? ar ? ` توجد أيضاً وصلة منشورة عند ${otherConnections}.` : ` Also published at ${otherConnections}.`
    : '';
  const interchange = connections?.terminals.find(terminal => terminal.relationship === 'rail-interchange');
  const terminalText = interchange && !route && !ids
    ? ar ? ` تدرج وزارة المواصلات ${interchange.nameAr} كنقطة تبديل بين السكك الحديدية والحافلات.`
      : ` The Ministry of Transport lists ${interchange.name} as a rail and bus interchange.`
    : '';
  const mapped = nearbyStops.length && !ids ? (ar
    ? ` تعرض خريطة الشارع المفتوحة ${nearbyName ? `موقف ${nearbyName.nameAr || nearbyName.name}` : 'مواقف حافلات'} بالقرب من المحطة. الخريطة لا تؤكد المسارات أو الخدمة.`
    : ` OpenStreetMap shows ${nearbyName?.name ?? 'bus stop locations'} nearby. Mapped locations do not confirm bus service.`) : '';
  const departures = ar ? ' مواعيد مغادرة الحافلات غير متاحة هنا.' : ' Bus departure times are unavailable here.';
  return {
    action: { type: 'panel', panel: 'bus', stationId: station.id },
    text: rail + service + boardingText + additional + terminalText + mapped + departures,
  };
}

function qatarTime(isoTime: string, language: LocalLanguage) {
  return new Intl.DateTimeFormat(language === 'ar' ? 'ar-QA' : 'en-GB', {
    timeZone: 'Asia/Qatar', hour: 'numeric', minute: '2-digit',
  }).format(new Date(isoTime));
}

export function createLocalAssistant(options: LocalAssistantOptions = {}) {
  const kiosk = getStation(options.stationId ?? 'msheireb') ?? getStation('msheireb')!;
  let previousJourney: { origin: Station; destination: Station } | undefined;
  let previousBusStation: Station | undefined;

  async function answer(rawQuery: string, language: LocalLanguage, signal?: AbortSignal): Promise<LocalAnswer> {
    const query = words(rawQuery);
    const ar = language === 'ar';
    const name = (station: Station) => ar ? station.nameAr : station.name;
    const number = (value: number) => numberFormat[language].format(value);
    const mentions = findStations(query);
    const first = mentions[0]?.station;
    const second = mentions[1]?.station;
    const beforeFirst = query.slice(0, mentions[0]?.index ?? 0).trimEnd();
    const beforeSecond = query.slice(0, mentions[1]?.index ?? 0).trimEnd();
    const toFirst = first && second && (/(?:^| )(?:to(?: the)?|الى)$/u.test(beforeFirst)
      || /(?:^| )(?:from(?: the)?|من)$/u.test(beforeSecond));
    const routeMention = query.match(busRoutePattern)?.[1];
    if (busQuestion.test(query) || routeMention?.startsWith('m')) {
      if (mentions.some(mention => !mention.station)) {
        return { text: ar ? 'هل تقصد محطة المترو أم محطة الترام؟' : 'Do you mean the Metro station or the Tram station?' };
      }
      const route = routeMention ? busRouteReference(routeMention.replace(/^(?:route|bus|خط|رقم) +/u, '')) : undefined;
      const matches = !first && route
        ? stations.filter(station => getBusConnections(station.id)?.verifiedRoutes.some(item => busRouteReference(item.id) === route))
        : [];
      const explicitCurrentStation = /\b(?:here|this station)\b|هنا|هذه المحطة/u.test(query);
      const station = (toFirst ? first : second ?? first)
        ?? matches.find(candidate => candidate.id === kiosk.id) ?? matches[0]
        ?? (explicitCurrentStation ? kiosk : previousBusStation ?? kiosk);
      previousBusStation = station;
      return busAnswer(query, station, toFirst ? second : second && first ? first : kiosk, language, route, matches);
    }

    if (/\b(?:fare|fares|tickets?|cost|price|travel card)\b/u.test(query)
      || /تذكر|سعر|اسعار|تكلف|بطاق/u.test(query)) {
      const gold = /\bgold\b|ذهبي/u.test(query);
      const { single, day, card } = gold ? fareGuidance.gold : fareGuidance.standard;
      return {
        action: { type: 'panel', panel: 'tickets' },
        text: ar
          ? `سعر الرحلة ${gold ? 'الذهبية' : 'العادية'} ${number(single)} ريال قطري. التذكرة اليومية ${number(day)} ريالات، والبطاقة القابلة لإعادة الشحن ${number(card)} ريالات قبل إضافة الرصيد.`
          : `A ${gold ? 'Gold' : 'standard'} trip costs ${single} Qatar riyals. A day pass costs ${day} riyals. A reusable card costs ${card} riyals before travel credit.`,
      };
    }

    if (/\b(?:hours|opening|closing|open today|close today|ramadan|holiday)\b/u.test(query)
      || /ساعات العمل|مواعيد العمل|متى يفتح|متى يغلق|رمضان|العطلات/u.test(query)) {
      const network = /\btram\b|ترام/u.test(query) ? 'tram' : first?.network ?? kiosk.network;
      const hours = operatingHours[network];
      const notice = getServiceNotices(new Date(), network).find(item => item.id.includes('hours'));
      return {
        action: { type: 'panel', panel: 'times' },
        text: ar
          ? `المواعيد المعتادة من السبت إلى الخميس ${hours.saturdayToThursday.opens} حتى ${hours.saturdayToThursday.closes} من صباح اليوم التالي. يوم الجمعة يفتح في ${hours.friday.opens}. تحقق من الإعلانات للتغييرات.`
          : `Regular hours are ${hours.saturdayToThursday.opens} to ${hours.saturdayToThursday.closes} the following morning Saturday to Thursday, and ${hours.friday.opens} to ${hours.friday.closes} on Friday. ${notice?.description ?? 'Check service notices for changes.'}`,
      };
    }

    if (/\b(?:next train|first train|last train|departures?|arrivals?|train times|platform)\b/u.test(query)
      || /القطار القادم|وصول|مغادر|مواعيد القطار|الرصيف|اول قطار|اخر قطار/u.test(query)) {
      const station = first ?? kiosk;
      if (/\b(?:first|last) train\b|اول قطار|اخر قطار/u.test(query)) {
        return {
          action: { type: 'panel', panel: 'times' },
          text: ar ? 'يرجى مراجعة الجدول الرسمي للقطار الأول والأخير في هذه المحطة. قد تختلف المواعيد في العطلات والمناسبات.'
            : 'Check the Qatar Rail station timetable for first and last trains. Times may change during holidays and special events.',
        };
      }
      const board = await (options.getDepartures?.(station.id, signal) ?? unavailableBoard(station.id));
      if (board.status !== 'unavailable' && board.items.length) {
        const next = board.items[0];
        const time = qatarTime(next.departureTime, language);
        const status = { live: ['live', 'مباشر'], scheduled: ['scheduled', 'مجدول'], estimated: ['estimated', 'تقديري'] }[next.status][Number(ar)];
        return {
          action: { type: 'panel', panel: 'times' },
          text: ar ? `أقرب مغادرة من ${name(station)} نحو ${next.destination} في ${time}. الموعد ${status}.`
            : `The next listed train from ${name(station)} towards ${next.destination} is at ${time}. This time is ${status}.`,
        };
      }
      return {
        action: { type: 'panel', panel: 'times' },
        text: ar ? 'مواعيد المغادرة المباشرة غير متاحة هنا. يرجى مراجعة شاشة المحطة أو موظفيها.'
          : 'Live departures are unavailable here. Please check the station screens or ask station staff.',
      };
    }

    if (/\b(?:staff|assist(?:ance)?|lost|lift|elevator|wheelchair|accessibility)\b/u.test(query)
      || (query === 'help' && !first)
      || /مساعد|موظف|مفقود|مصعد|كرسي متحرك/u.test(query)) {
      return {
        action: { type: 'panel', panel: 'help' },
        text: ar ? 'يرجى طلب المساعدة من موظفي المحطة. يمكنهم مساعدتك في الوصول أو استفسارات المفقودات.'
          : 'Station staff can help with accessibility, lost items and other requests. Please speak to a member of staff at the station.',
      };
    }

    if (/\b(?:where am i|which station am i|which station is this|current station)\b/u.test(query) || /اين انا|المحطة الحالية/u.test(query)) {
      return { text: ar ? `أنت في محطة ${name(kiosk)}.` : `You are at ${name(kiosk)} station.` };
    }
    if (mentions.some(mention => !mention.station)) {
      return { text: ar ? 'هل تقصد محطة المترو أم محطة الترام؟' : 'Do you mean the Metro station or the Tram station?' };
    }
    if (first && /\b(?:show|where is|locate|map)\b|اعرض|اين تقع|الخريطة/u.test(query)) {
      return {
        action: { type: 'station', stationId: first.id },
        text: first.status === 'open'
          ? ar ? `أعرض ${name(first)} على الخريطة.` : `Showing ${name(first)} on the map.`
          : ar ? `أعرض ${name(first)}. لا تتوفر خدمة ركاب في هذه المحطة حالياً.`
            : `Showing ${name(first)}. Passenger service is unavailable at this station.`,
      };
    }

    const preference = /\bfewer transfers\b|\bfewest transfers\b|تبديلات اقل/u.test(query) ? 'fewest-transfers' : undefined;
    const destination = (toFirst ? first : second ?? first) ?? (preference ? previousJourney?.destination : undefined);
    if (destination) {
      const origin = toFirst ? second : second && first ? first : (!first && previousJourney?.origin) || kiosk;
      if (origin.id === destination.id) return { text: ar ? `أنت بالفعل في محطة ${name(origin)}.` : `You are already at ${name(origin)}.` };
      const journey = planJourney(origin.id, destination.id, { preference });
      if (!journey) {
        return { text: ar ? `لا توجد رحلة متاحة حالياً إلى ${name(destination)}.` : `There is no active rail route to ${name(destination)}.` };
      }
      previousJourney = { origin, destination };
      const ride = journey.legs.find(leg => leg.type === 'ride');
      const direction = ride && getStation(ride.directionId);
      const take = ride && direction
        ? ar ? ` ابدأ بالخط ${arabicLine[ride.lineId]} باتجاه ${name(direction)}.`
          : ` Start on the ${getLine(ride.lineId)?.name} towards ${name(direction)}.`
        : '';
      return {
        action: { type: 'journey', originId: origin.id, destinationId: destination.id },
        text: ar
          ? `من ${name(origin)} إلى ${name(destination)}: ${number(journey.stops)} محطات، والتبديلات ${number(journey.transfers)}.${take}`
          : `From ${name(origin)} to ${name(destination)}, there are ${journey.stops} stops and ${journey.transfers} transfers.${take}`,
      };
    }

    return { text: ar
      ? 'يمكنني مساعدتك في تخطيط رحلة أو معرفة مواصلات الحافلات والتذاكر ومواعيد القطارات. قل اسم المحطة أو استخدم مخطط الرحلات.'
      : 'I can help with rail journeys, bus connections, tickets and train information. Say the name of a station, or use the journey planner.',
    };
  }

  return { answer };
}
