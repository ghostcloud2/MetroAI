export type Network = 'metro' | 'tram'
export type LineId = 'red' | 'green' | 'gold' | 'orange' | 'pink' | 'turquoise' | 'purple'
export type ServiceStatus = 'open' | 'suspended' | 'planned'

export interface Station {
  id: string
  name: string
  nameAr: string
  network: Network
  status: ServiceStatus
  lines: readonly LineId[]
}

export interface ServicePattern {
  id: string
  stationIds: readonly string[]
  status: ServiceStatus
}

export interface TransitLine {
  id: LineId
  name: string
  color: string
  network: Network
  patterns: readonly ServicePattern[]
}

const redTrunk = [
  'lusail-qnb', 'qatar-university', 'legtaifiya', 'katara', 'al-qassar', 'decc',
  'west-bay-qatarenergy', 'corniche', 'al-bidda', 'msheireb', 'al-doha-al-jadeda',
  'umm-ghuwailina', 'al-matar-al-qadeem', 'oqba-ibn-nafie',
]

const orangeUnderground = [
  'legtaifiya-tram', 'marina-south', 'marina-central', 'yacht-club', 'marina-north', 'tarfat-south',
]

const tramNorth = [
  'fox-hills-south', 'downtown-lusail', 'al-khayl-street', 'fox-hills-north',
  'crescent-park-north', 'rawdat-lusail', 'erkiyah', 'lusail-stadium',
]

export const lines: readonly TransitLine[] = [
  {
    id: 'red', name: 'Red Line', color: '#f47581', network: 'metro',
    patterns: [
      { id: 'red-al-wakra', status: 'open', stationIds: [...redTrunk, 'free-zone', 'ras-bu-fontas', 'al-wakra'] },
      { id: 'red-airport', status: 'open', stationIds: [...redTrunk, 'hamad-international-airport-t1'] },
    ],
  },
  {
    id: 'green', name: 'Green Line', color: '#5bdfaa', network: 'metro',
    patterns: [
      {
        id: 'green-al-riffa', status: 'open', stationIds: [
          'al-riffa-mall-of-qatar', 'education-city', 'qatar-national-library', 'al-shaqab',
          'al-rayyan-al-qadeem', 'al-messila', 'hamad-hospital', 'the-white-palace',
          'al-bidda', 'msheireb',
        ],
      },
      { id: 'green-al-mansoura', status: 'open', stationIds: ['msheireb', 'al-mansoura'] },
    ],
  },
  {
    id: 'gold', name: 'Gold Line', color: '#facb71', network: 'metro',
    patterns: [{
      id: 'gold', status: 'open', stationIds: [
        'al-aziziyah', 'sport-city-qlm', 'al-waab-qlm', 'al-sudan', 'joaan', 'al-sadd',
        'bin-mahmoud', 'msheireb', 'souq-waqif', 'national-museum', 'ras-bu-abboud',
      ],
    }],
  },
  {
    id: 'orange', name: 'Orange Line', color: '#ffad6d', network: 'tram',
    patterns: [
      { id: 'orange-underground', status: 'open', stationIds: orangeUnderground },
      {
        id: 'orange-surface', status: 'suspended',
        stationIds: ['tarfat-south', 'al-wessil', 'naifa', ...tramNorth, 'al-yasmeen', 'naifa'],
      },
    ],
  },
  {
    id: 'pink', name: 'Pink Line', color: '#ff9ae0', network: 'tram',
    patterns: [{
      id: 'pink', status: 'suspended',
      stationIds: [...orangeUnderground, 'tarfat-north', 'wadi', 'seef-lusail-south', 'seef-lusail-north'],
    }],
  },
  {
    id: 'turquoise', name: 'Turquoise Line', color: '#64d6da', network: 'tram',
    patterns: [{
      id: 'turquoise', status: 'suspended', stationIds: ['lusail-qnb-tram', 'al-yasmeen', ...tramNorth],
    }],
  },
  { id: 'purple', name: 'Purple Line', color: '#bca0ff', network: 'tram', patterns: [] },
]

type StationName = [id: string, name: string, nameAr: string, aliases?: string[]]

const stationNames: StationName[] = [
  ['lusail-qnb', 'Lusail QNB', 'لوسيل QNB', ['lusail']],
  ['qatar-university', 'Qatar University', 'جامعة قطر'],
  ['legtaifiya', 'Legtaifiya', 'لقطيفية', ['legtafiya', 'leqtaifiya']],
  ['katara', 'Katara', 'كتارا', ['katara cultural village']],
  ['al-qassar', 'Al Qassar', 'القصار'],
  ['decc', 'DECC', 'مركز المعارض', ['doha exhibition and convention center', 'city center mall']],
  ['west-bay-qatarenergy', 'West Bay QatarEnergy', 'الخليج الغربي قطر للطاقة', ['west bay']],
  ['corniche', 'Corniche', 'الكورنيش'],
  ['al-bidda', 'Al Bidda', 'البدع'],
  ['msheireb', 'Msheireb', 'مشيرب', ['mushayrib', 'mshereib']],
  ['al-doha-al-jadeda', 'Al Doha Al Jadeda', 'الدوحة الجديدة', ['al doha al jadeeda']],
  ['umm-ghuwailina', 'Umm Ghuwailina', 'أم غويلينة', ['umm ghawalina']],
  ['al-matar-al-qadeem', 'Al Matar Al Qadeem', 'المطار القديم', ['old airport']],
  ['oqba-ibn-nafie', 'Oqba Ibn Nafie', 'عقبة بن نافع', ['uqba ibn nafi', 'okba ibn nafi']],
  ['free-zone', 'Free Zone', 'المنطقة الحرة'],
  ['ras-bu-fontas', 'Ras Bu Fontas', 'راس بوفنطاس'],
  ['al-wakra', 'Al Wakra', 'الوكرة', ['al wakrah']],
  ['hamad-international-airport-t1', 'Hamad International Airport T1', 'مطار حمد الدولي مبنى 1', ['airport', 'hia', 'hamad intl airport t1', 'hamad international airport terminal 1']],
  ['al-riffa-mall-of-qatar', 'Al Riffa Mall of Qatar', 'الرفاع قطر مول', ['al riffa', 'mall of qatar']],
  ['education-city', 'Education City', 'المدينة التعليمية'],
  ['qatar-national-library', 'Qatar National Library', 'مكتبة قطر الوطنية', ['qnl']],
  ['al-shaqab', 'Al Shaqab', 'الشقب'],
  ['al-rayyan-al-qadeem', 'Al Rayyan Al Qadeem', 'الريان القديم'],
  ['al-messila', 'Al Messila', 'المسيلة'],
  ['hamad-hospital', 'Hamad Hospital', 'مستشفى حمد'],
  ['the-white-palace', 'The White Palace', 'القصر الأبيض', ['white palace']],
  ['al-mansoura', 'Al Mansoura', 'المنصورة'],
  ['al-aziziyah', 'Al Aziziyah', 'العزيزية', ['villaggio mall']],
  ['sport-city-qlm', 'Sport City QLM', 'المدينة الرياضية QLM', ['sports city', 'khalifa international stadium']],
  ['al-waab-qlm', 'Al Waab QLM', 'الوعب QLM'],
  ['al-sudan', 'Al Sudan', 'السودان'],
  ['joaan', 'Joaan', 'جوعان'],
  ['al-sadd', 'Al Sadd', 'السد'],
  ['bin-mahmoud', 'Bin Mahmoud', 'بن محمود'],
  ['souq-waqif', 'Souq Waqif', 'سوق واقف'],
  ['national-museum', 'National Museum', 'المتحف الوطني', ['national museum of qatar']],
  ['ras-bu-abboud', 'Ras Bu Abboud', 'راس بو عبود', ['ras bu aboud']],
  ['legtaifiya-tram', 'Legtaifiya', 'لقطيفية', ['legtaifiya tram']],
  ['marina-south', 'Marina - South', 'المارينا - جنوب'],
  ['marina-central', 'Marina - Central', 'المارينا - سنترال'],
  ['yacht-club', 'Yacht Club', 'نادي اليخوت'],
  ['marina-north', 'Marina - North', 'المارينا - شمال'],
  ['tarfat-south', 'Tarfat - South', 'طرفة - جنوب', ['place vendome', 'place vendôme']],
  ['tarfat-north', 'Tarfat - North', 'طرفة - شمال'],
  ['wadi', 'Wadi', 'وادي'],
  ['seef-lusail-south', 'Seef Lusail - South', 'سيف لوسيل - جنوب'],
  ['seef-lusail-north', 'Seef Lusail - North', 'سيف لوسيل - شمال'],
  ['al-wessil', 'Al Wessil', 'الوسل'],
  ['naifa', 'Naifa', 'نيفا'],
  ['fox-hills-south', 'Fox Hills - South', 'جبل ثعيلب - جنوب'],
  ['downtown-lusail', 'Downtown Lusail', 'داون تاون لوسيل'],
  ['al-khayl-street', 'Al Khayl Street', 'شارع الخيل'],
  ['fox-hills-north', 'Fox Hills - North', 'جبل ثعيلب - شمال'],
  ['crescent-park-north', 'Crescent Park - North', 'الحديقة الهلالية - شمال', ['cresent park north']],
  ['rawdat-lusail', 'Rawdat Lusail', 'روضة لوسيل'],
  ['erkiyah', 'Erkiyah', 'أركية'],
  ['lusail-stadium', 'Lusail Stadium', 'استاد لوسيل'],
  ['al-yasmeen', 'Al Yasmeen', 'الياسمين'],
  ['lusail-qnb-tram', 'Lusail QNB', 'لوسيل QNB', ['lusail qnb tram']],
  ['al-saad-plaza', 'Al Sa’ad Plaza', 'ميدان السعد'],
  ['grand-masjed', 'Grand Masjed', 'المسجد الكبير'],
  ['lusail-boulevard', 'Lusail Boulevard', 'درب لوسيل'],
]

const plannedStationLines: Record<string, readonly LineId[]> = {
  'al-saad-plaza': ['pink'],
  'grand-masjed': ['turquoise', 'purple'],
  'lusail-boulevard': ['purple'],
}

export const stations: readonly Station[] = stationNames.map(([id, name, nameAr]) => {
  const servedLines = lines.filter(line => line.patterns.some(pattern => pattern.stationIds.includes(id)))
  const open = servedLines.some(line => line.patterns.some(pattern =>
    pattern.status === 'open' && pattern.stationIds.includes(id)))
  return {
    id,
    name,
    nameAr,
    network: servedLines[0]?.network ?? 'tram',
    status: open ? 'open' : servedLines.length ? 'suspended' : 'planned',
    lines: [...servedLines.map(line => line.id), ...(plannedStationLines[id] ?? [])],
  }
})

const stationIndex = new Map(stations.map(station => [station.id, station]))
const lineIndex = new Map(lines.map(line => [line.id, line]))
const aliases = new Map(stationNames.map(([id, , , names]) => [id, names ?? []]))

export function getStation(id: string): Station | undefined {
  return stationIndex.get(id)
}

export function getLine(id: LineId): TransitLine | undefined {
  return lineIndex.get(id)
}

function normalizeSearch(text: string): string {
  return text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
}

export function searchStations(query: string): Station[] {
  const normalized = normalizeSearch(query)
  if (!normalized) return [...stations]

  return stations.flatMap((station) => {
    const names = [station.name, station.nameAr, station.id, ...(aliases.get(station.id) ?? [])]
      .map(normalizeSearch)
    if (names.includes(normalized)) return [{ station, rank: 0 }]
    if (names.some(name => name.startsWith(normalized))) return [{ station, rank: 1 }]
    if (names.some(name => name.includes(normalized))) return [{ station, rank: 2 }]
    return []
  }).sort((left, right) => left.rank - right.rank).map(result => result.station)
}
