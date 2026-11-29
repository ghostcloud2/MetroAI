export interface BusHub {
  id: string
  name: string
  nameAr: string
  railStationIds: readonly string[]
  relationship: 'rail-interchange' | 'near-rail' | 'area-terminal'
}

export const busHubSource = {
  title: 'Qatar Ministry of Transport bus stations',
  url: 'https://www.mot.gov.qa/en/land-transport/public-bus-infrastructure-program/bus-stations',
  verifiedDate: '2026-11-29',
} as const

export const busHubs: readonly BusHub[] = [
  { id: 'msheireb', name: 'Msheireb Bus Station', nameAr: 'محطة حافلات مشيرب',
    railStationIds: ['msheireb'], relationship: 'rail-interchange' },
  { id: 'lusail', name: 'Lusail Bus Station', nameAr: 'محطة حافلات لوسيل',
    railStationIds: ['lusail-qnb', 'lusail-qnb-tram'], relationship: 'rail-interchange' },
  { id: 'al-sudan', name: 'Al Sudan Bus Station', nameAr: 'محطة حافلات السودان',
    railStationIds: ['al-sudan'], relationship: 'near-rail' },
  { id: 'al-wakra', name: 'Al Wakra Bus Station', nameAr: 'محطة حافلات الوكرة',
    railStationIds: ['al-wakra'], relationship: 'area-terminal' },
  { id: 'education-city', name: 'Education City Bus Station', nameAr: 'محطة حافلات المدينة التعليمية',
    railStationIds: ['education-city'], relationship: 'area-terminal' },
  { id: 'west-bay-central', name: 'West Bay Central Bus Station', nameAr: 'محطة حافلات الخليج الغربي المركزية',
    railStationIds: ['decc', 'west-bay-qatarenergy'], relationship: 'area-terminal' },
  { id: 'al-gharrafa', name: 'Al Gharrafa Bus Station', nameAr: 'محطة حافلات الغرافة',
    railStationIds: [], relationship: 'area-terminal' },
  { id: 'industrial-area', name: 'Industrial Area Bus Station', nameAr: 'محطة حافلات المنطقة الصناعية',
    railStationIds: [], relationship: 'area-terminal' },
]
