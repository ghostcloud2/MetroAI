import type { Network } from './network'

export interface TransitSource {
  title: string
  url: string
  effectiveDate: string | null
  verifiedDate: string
  verificationNote?: string
}

const verifiedDate = '2026-11-28'

export const transitSources = {
  stations: {
    title: 'Qatar Rail station directory',
    url: 'https://metrotram.qa/',
    effectiveDate: null,
    verifiedDate: '2026-11-29',
  },
  metroMap: {
    title: 'Qatar Rail pocket map',
    url: 'https://www.qr.com.qa/media/CustomerDigitalLibrary/Pocket_Map_EN.pdf',
    effectiveDate: '2025-01',
    verifiedDate,
  },
  airport: {
    title: 'Qatar Rail airport timetable and interchanges',
    url: 'https://www.qr.com.qa/media/First_Last/Metro/Red_Line/Hamad%20International%20Airport%20Terminal%201.pdf',
    effectiveDate: null,
    verifiedDate,
  },
  alMansoura: {
    title: 'Qatar Rail Al Mansoura timetable and interchange',
    url: 'https://www.qr.com.qa/media/First_Last/Metro/Green_Line/Al%20Mansoura.pdf',
    effectiveDate: null,
    verifiedDate,
  },
  tramMap: {
    title: 'Ministry of Transport Lusail Tram line map',
    url: 'https://www.mot.gov.qa/sites/default/files/news/en/lusail%20tram%20lines.pdf',
    effectiveDate: '2024-05',
    verifiedDate: '2026-11-29',
  },
  tramOrangePinkCommissioning: {
    title: 'Ministry of Transport Orange and Pink Line expansion',
    url: 'https://www.mot.gov.qa/en/news/ministry-expands-lusail-tram-service-pink-orange-lines-operational',
    effectiveDate: '2024-04-08',
    verifiedDate: '2026-11-29',
  },
  tramCommissioning: {
    title: 'Ministry of Transport Turquoise Line inauguration',
    url: 'https://www.mot.gov.qa/en/news/minister-transport-inaugurates-turquoise-line-lusail-tram-network',
    effectiveDate: '2025-01-06',
    verifiedDate: '2026-11-29',
  },
  tramClosure: {
    title: 'Qatar Rail Lusail Tram service update',
    url: 'https://www.qr.com.qa/lusail-tram-service-update',
    effectiveDate: '2026-07-06',
    verifiedDate: '2026-11-29',
    verificationNote: 'Operator page timed out. Status cross-checked against the operator announcement and November reports.',
  },
  tramClosureReport: {
    title: 'Qatar News Agency report of the Qatar Rail tram service update',
    url: 'https://qna.org.qa/en/news/news-details?date=22%2F06%2F2026&id=qatar-rail-announces-temporary-suspension-of-lusail-tram-services-starting-june-26',
    effectiveDate: '2026-06-26',
    verifiedDate,
  },
  tramStatusCrossCheck: {
    title: 'Qatar Living cross-check of the continuing Lusail Tram partial suspension',
    url: 'https://www.qatarliving.com/en/article/lusail-tram-routes-fares-how-to-ride',
    effectiveDate: null,
    verifiedDate: '2026-11-29',
    verificationNote: 'The article checked operating sections on 22 November 2026.',
  },
  grandPrixService: {
    title: 'Qatar Rail Grand Prix service update via I Love Qatar',
    url: 'https://www.iloveqatar.net/news/general/doha-metro-lusail-tram-extend-service-hours-2026-f1-qatar-grand-prix',
    effectiveDate: '2026-11-27',
    verifiedDate,
  },
  grandPrixOperator: {
    title: 'Qatar Rail Grand Prix service announcement',
    url: 'https://x.com/metrotram_qa/status/2126209161038082167',
    effectiveDate: '2026-11-27',
    verifiedDate,
    verificationNote: 'Operator announcement embedded in the 27 November report. Direct retrieval was restricted.',
  },
  fares: {
    title: 'Qatar Rail Fares Policy',
    url: 'https://www.qr.com.qa/media/Qatar%20Rail%20Fares%20Policy%20-%20ENG%20-%2005-08-2024.pdf',
    effectiveDate: '2024-08-05',
    verifiedDate,
  },
  serviceHours: {
    title: 'Qatar News Agency report of Qatar Rail’s regular operating hours',
    url: 'https://qna.org.qa/en/news/news-details?date=31%2F12%2F2024&id=qatar-rail-announces-new-service-hours-for-doha-metro-and-lusail-tram-starting-january-2025',
    effectiveDate: '2025-01-01',
    verifiedDate,
  },
  accessibility: {
    title: 'Qatar Rail Customer Charter',
    url: 'https://www.qr.com.qa/media/Customer_Charter_English.pdf',
    effectiveDate: null,
    verifiedDate,
  },
  metrolink: {
    title: 'Ministry of Transport Metrolink feeder routes',
    url: 'https://www.mot.gov.qa/en/news/MOTIntroduces9NewmetrolinkFeederRoutesin2026',
    effectiveDate: '2026-11-15',
    verifiedDate,
  },
  metrolinkNovember29: {
    title: 'Qatar Rail announcement of three Metrolink feeder routes via I Love Qatar',
    url: 'https://www.iloveqatar.net/news/travel/new-metrolink-lusail-al-rayyan-qadeem-waab-aziziyah-stations-29-november-2026',
    effectiveDate: '2026-11-29',
    verifiedDate,
  },
  metroexpress: {
    title: 'Qatar Rail Metroexpress station information',
    url: 'https://www.qr.com.qa/media/QR_metroexpress_Station_Info.pdf',
    effectiveDate: null,
    verifiedDate,
  },
  operator: {
    title: 'Qatar Rail passenger information',
    url: 'https://www.qr.com.qa/',
    effectiveDate: null,
    verifiedDate,
  },
} as const satisfies Record<string, TransitSource>

export const fareGuidance = {
  currency: 'QAR',
  standard: { single: 2, day: 6, weekly: 40, card: 10 },
  gold: { single: 10, day: 30, card: 100 },
  source: transitSources.fares,
} as const

export const operatingHours = {
  status: 'scheduled',
  timeZone: 'Asia/Qatar',
  metro: {
    saturdayToThursday: { opens: '05:00', closes: '01:00' },
    friday: { opens: '09:00', closes: '01:00' },
  },
  tram: {
    saturdayToThursday: { opens: '05:00', closes: '01:30' },
    friday: { opens: '14:00', closes: '01:30' },
  },
  source: transitSources.serviceHours,
  notice: 'Regular network hours. Closing times are the following morning. Check Qatar Rail for station timetables and changes during holidays, Ramadan or special events.',
} as const

export interface ServiceNotice {
  id: string
  title: string
  description: string
  source: TransitSource
  networks: readonly Network[]
  effectiveFrom: string
  effectiveUntil?: string
}

const serviceNotices: readonly ServiceNotice[] = [
  {
    id: 'grand-prix-hours-2026',
    title: 'Qatar Grand Prix service hours',
    description: 'Doha Metro and Lusail Tram run until 02:30 after Friday and Saturday service and until 03:00 after Sunday service, Qatar time.',
    source: transitSources.grandPrixService,
    networks: ['metro', 'tram'],
    effectiveFrom: '2026-11-27T00:00:00+03:00',
    effectiveUntil: '2026-11-30T03:00:00+03:00',
  },
  {
    id: 'lusail-tram-at-grade-suspension',
    title: 'Lusail Tram partial suspension',
    description: 'Tram service runs between Legtaifiya and Tarfat South. Service on surface sections remains suspended in the latest published update. Check Qatar Rail for current status and feeder options.',
    source: transitSources.tramClosure,
    networks: ['tram'],
    effectiveFrom: '2026-07-06T00:00:00+03:00',
  },
]

export function getServiceNotices(at: Date, network?: Network): ServiceNotice[] {
  const time = at.getTime()
  return serviceNotices.filter(notice =>
    (!network || notice.networks.includes(network)) &&
    time >= Date.parse(notice.effectiveFrom) &&
    (!notice.effectiveUntil || time < Date.parse(notice.effectiveUntil)))
}

export type DepartureStatus = 'live' | 'scheduled' | 'estimated'

export interface Departure {
  time: string
  tripId: string
  destination: string
  status: DepartureStatus
  platform?: string
}

export type DepartureBoard = {
  stationId: string
  sourceUrl: string
} & (
  | { status: DepartureStatus; departures: readonly Departure[]; updatedAt: string }
  | { status: 'unavailable'; departures: readonly []; reason: string }
)

export interface DepartureProvider {
  getDepartures(stationId: string, signal?: AbortSignal): Promise<DepartureBoard>
}

export function unavailableDepartures(stationId: string): Extract<DepartureBoard, { status: 'unavailable' }> {
  return {
    status: 'unavailable',
    stationId,
    departures: [],
    sourceUrl: transitSources.operator.url,
    reason: 'Live departures are unavailable. Check Qatar Rail or the station screens for train times.',
  }
}

export const unavailableDepartureProvider: DepartureProvider = {
  async getDepartures(stationId) {
    return unavailableDepartures(stationId)
  },
}
