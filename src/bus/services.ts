export interface BusBoarding {
  railStationId: string
  stopId: string
  stopName: string
  sourceUrl: string
  /** One-based order in the operator's published direction-0 stop list. */
  stopOrder?: number
  exit?: string
}

export interface BusService {
  id: string
  kind: 'metrolink' | 'karwa'
  name: string
  railStationIds: readonly string[]
  hubIds: readonly string[]
  sourceUrl: string
  verifiedDate: string
  effectiveDate?: string
  boarding: readonly BusBoarding[]
}

type BoardingRow = [railStationId: string, stopId: string, stopName: string, stopOrder?: number, exit?: string]
type RouteRow = [id: string, name: string, hubIds: string[], boarding: BoardingRow[], effectiveDate?: string]

export const busServiceSource = {
  title: 'Mowasalat public Karwa route directory',
  url: 'https://www.mowasalat.com/mowasalat/public-transportation/routes/',
  verifiedDate: '2026-11-29',
} as const

// Published route IDs, rail boarding stops and terminal associations reviewed on 29 November 2026.
const routes: readonly RouteRow[] = [
  ["757", "Hamad International Airport-Mansoura", [], [
    ["hamad-international-airport-t1", "49604", "Hamad International Airport", 1],
    ["oqba-ibn-nafie", "48102", "Entrance 1 Oqba Bin Nafie Station", 4],
  ]],
  ["E801", "Lusail Bus Station-Al Ruwais Port", ["lusail"], [
    ["lusail-qnb", "70000", "Lusail Bus Station", 1],
  ]],
  ["L501", "Al Gharafa Bus Station-Al Aziziyah Metro Station", ["al-gharrafa", "education-city"], [
    ["education-city", "51656", "Education City Metro Station", 13],
    ["al-aziziyah", "55502", "Al Aziziyah Metro Station Parking", 31],
    ["education-city", "52606", "Education City Ent 3/Ent 2", 50],
    ["qatar-national-library", "52604", "National Library Metro Station", 52],
  ]],
  ["L502", "Al Gharafa Bus Station-Katara Metro Station", ["al-gharrafa"], [
    ["katara", "66110", "Katara Metro Station", 20],
  ]],
  ["L505", "Al Gharafa Bus Station-West Bay Bus Station", ["al-gharrafa", "west-bay-central"], [
    ["west-bay-qatarenergy", "60101", "West Bay Qatar Energy SH1", 14],
    ["decc", "63501", "Ent 3 DECC Metro Station", 18],
    ["west-bay-qatarenergy", "63502", "West Bay Qatar Energy Station", 26],
  ]],
  ["L506", "Industrial Area Bus Station-Al Sudan Bus Station", ["al-sudan", "industrial-area"], [
    ["al-sudan", "55664", "Ent 1 Al Sudan Metro Station", 34],
    ["al-sudan", "55000", "Al Sudan Bus Station", 35],
  ]],
  ["L507", "Industrial Area Bus Station-Al Waab Metro Station", ["industrial-area"], [
    ["al-waab-qlm", "55102", "Al Waab Metra Station Ent 2", 27],
  ]],
  ["L508", "Industrial Area Bus Station-Al Rayyan Al Jadeed", ["education-city", "industrial-area"], []],
  ["L509", "Industrial Area Bus Station-New Industrial Area", ["industrial-area"], []],
  ["L510", "Industrial Area Bus Station-Barwa City", ["industrial-area"], []],
  ["L511", "Industrial Area Bus Station-Street 590 Industrial Area", ["industrial-area"], []],
  ["L512", "Industrial Area Bus Station-Abu Nakhla", ["industrial-area"], []],
  ["L513", "Industrial Area Bus Station-Industrial Area Street 1", ["industrial-area"], []],
  ["L514", "Industrial Area Bus Station-New Industrial Area Street 12", ["industrial-area"], []],
  ["L515", "Lusail Bus Station-Umm Ebairiya", ["lusail"], [
    ["lusail-qnb", "70000", "Lusail Bus Station", 1],
  ]],
  ["L516", "Lusail Bus Station-Rawdat Al Hamama", ["lusail"], [
    ["lusail-qnb", "70000", "Lusail Bus Station", 1],
  ]],
  ["L517", "Lusail Bus Station-Doha Festival City", ["lusail"], [
    ["lusail-qnb", "70000", "Lusail Bus Station", 1],
  ]],
  ["L519", "West Bay Bus Station-Leabaib", ["west-bay-central"], [
    ["west-bay-qatarenergy", "63502", "West Bay Qatar Energy Station", 7],
    ["west-bay-qatarenergy", "60101", "West Bay Qatar Energy SH1", 48],
    ["decc", "63501", "Ent 3 DECC Metro Station", 52],
  ]],
  ["L523", "Al Sudan Bus Station-Al Mearad", ["al-sudan"], [
    ["al-sudan", "55000", "Al Sudan Bus Station", 1],
    ["al-aziziyah", "55521", "Al Aziziyah Metro Station Ent 2", 11],
    ["al-aziziyah", "55501", "Al Aziziyah Metro Station Ent 2", 86],
  ]],
  ["L524", "Al Sudan Bus Station-Barwa Al Baraha Labor Camp", ["al-sudan", "industrial-area"], [
    ["al-sudan", "55000", "Al Sudan Bus Station", 1],
    ["al-waab-qlm", "54100", "Al Waab Metro Station SH1", 3],
    ["sport-city-qlm", "54616", "Sports City Metro Station Ent 2", 5],
    ["sport-city-qlm", "55626", "Ent 1 Sports City Metro Station Al Waab St", 71],
  ]],
  ["L526", "Al Shaqab Metro Station-Al Aziziyah Metro Station", [], [
    ["sport-city-qlm", "55626", "Ent 1 Sports City Metro Station Al Waab St", 1],
    ["sport-city-qlm", "55668", "Ent 5 Sports City Metro Station", 2],
    ["al-shaqab", "52611", "Ent 2 Al Shaqab Metro Station", 42],
    ["al-shaqab", "52610", "Ent 1 Al Shaqab Metro Station 52610", 43],
    ["al-aziziyah", "55501", "Al Aziziyah Metro Station Ent 2", 74],
  ]],
  ["L528", "Al Shaqab Metro Station-Umm Salal Muhammed", ["al-gharrafa"], [
    ["al-shaqab", "52501", "Al Shaqab Metro Station", 1],
    ["al-shaqab", "52611", "Ent 2 Al Shaqab Metro Station", 73],
  ]],
  ["L531", "Education City Bus Station-Lusail North Residential", ["education-city"], [
    ["education-city", "52606", "Education City Ent 3/Ent 2", 4],
    ["qatar-national-library", "52604", "National Library Metro Station", 6],
    ["lusail-qnb", "69661", "Lusail Metro Station Shelter 1", 22],
    ["education-city", "51656", "Education City Metro Station", 51],
  ]],
  ["L532", "Workers Health Center-National Museum Metro Station", [], [
    ["national-museum", "27505", "National Museum Metro Station Entrance 2 Ras Bu Abboud Road", 27],
    ["national-museum", "17501", "Qatar National Museum Metro Station", 28],
    ["al-doha-al-jadeda", "15102", "Ent 3 Al Doha Al Jadeeda Station", 32],
  ]],
  ["L533", "Hamad International Airport-Al Thumama", [], [
    ["hamad-international-airport-t1", "49604", "Hamad International Airport", 1],
    ["oqba-ibn-nafie", "48102", "Entrance 1 Oqba Bin Nafie Station", 4],
    ["oqba-ibn-nafie", "45503", "Oqba Ibn Nafie Station Station Ent 2", 40],
    ["free-zone", "49500", "Ent 1 Free Zone Metro Station", 44],
  ]],
  ["L538", "West Bay Bus Station-Musheireb Bus Metro Station", ["west-bay-central"], [
    ["national-museum", "18101", "National Musuem Metro Station Entrance 3 Ras Abu Abboud Street", 10],
    ["al-doha-al-jadeda", "15102", "Ent 3 Al Doha Al Jadeeda Station", 13],
    ["msheireb", "4101", "Ent 1. Msheireb Bus & Metro Station 4101", 19],
    ["national-museum", "27505", "National Museum Metro Station Entrance 2 Ras Bu Abboud Road", 26],
    ["decc", "63501", "Ent 3 DECC Metro Station", 36],
  ]],
  ["L542", "Al Wakra Bus Station-Al Wakra South", ["al-wakra"], [
    ["al-wakra", "49000", "Al Wakra Bus Station", 1],
  ]],
  ["L544", "Education City Station-Rawdat Egdaim", [], [
    ["education-city", "51501", "Education City Station", 1],
  ]],
  ["M101", "Msheireb Metro Station Sh 2-Msheireb Metro Station Sh 2", [], [
    ["msheireb", "4501", "Ent 1B Msheireb Metro Station", 1],
  ]],
  ["M102", "Msheireb Metro Station Sh 2-Al Salata Al Jadeeda", [], [
    ["msheireb", "14604", "Ent 2. Msheireb Metro Station", 1],
  ]],
  ["M103", "Msheireb Bus Station-Al Maamoura", ["msheireb"], [
    ["msheireb", "4000", "Msheireb Bus Station Next to Ent 1 of Msheireb Metro Station", 1, "Exit 1"],
    ["al-sudan", "55506", "Al Sudan Metro Station", 14],
  ], "2026-10-25"],
  ["M105", "DECC Station-West Bay", [], [
    ["decc", "61615", "Ent 1 & 2 DECC Metro Station 61615", 1],
  ]],
  ["M106", "West Bay Metro Station-Onaiza", [], [
    ["west-bay-qatarenergy", "63502", "West Bay Qatar Energy Station", 1],
  ]],
  ["M107", "West Bay Metro Station-Al Sanaa Street", [], [
    ["west-bay-qatarenergy", "63502", "West Bay Qatar Energy Station", 1],
  ]],
  ["M108", "Al Bidda Metro Station-Musheireb", [], [
    ["al-bidda", "13505", "Al Bidda Metro Station Entrance 1 Al Rayyan Road", 1],
    ["msheireb", "13102", "Msheireb Station", 5],
  ]],
  ["M109", "Legtaifiya Metro Station-Pearl Qatar", [], [
    ["legtaifiya", "66131", "Legtaifiya Metro Station Ent 1", 1],
  ]],
  ["M110", "Legtaifiya Metro Station-Pearl Qatar", [], [
    ["legtaifiya", "66131", "Legtaifiya Metro Station Ent 1", 1],
  ]],
  ["M111", "Mshiereb Metro Station SH2-Rawdat Al Khail", [], [
    ["msheireb", "4501", "Ent 1B Msheireb Metro Station", 1],
  ]],
  ["M112", "Al Doha Al Jadeda Station-Al Mansoura", [], [
    ["al-doha-al-jadeda", "15102", "Ent 3 Al Doha Al Jadeeda Station", 1],
  ]],
  ["M113", "Al Doha Al Jadeeda Station-Umm Ghuwailina", [], [
    ["al-doha-al-jadeda", "26603", "Al Doha Al Jadeda Metro Station Entrance 1 Airport Street", 1],
  ]],
  ["M114", "Al Doha Al Jadeeda-Umm Ghuwailina", [], [
    ["al-doha-al-jadeda", "27506", "Entrance 2 Doha Jadeed Metro Station", 1],
    ["national-museum", "27505", "National Museum Metro Station Entrance 2 Ras Bu Abboud Road", 9],
  ]],
  ["M115", "Al Doha Al Jadeeda Station-Mansoura", [], [
    ["al-doha-al-jadeda", "26603", "Al Doha Al Jadeda Metro Station Entrance 1 Airport Street", 1],
    ["al-mansoura", "25604", "Exit 2 Al Mansoura Metro Station", 6, "Exit 2"],
  ]],
  ["M116", "Umm Ghuwailina Station-CRing - Umm Ghuwailina", [], [
    ["umm-ghuwailina", "27500", "Umm Ghuwailina Station", 1],
  ]],
  ["M117", "Umm Ghuwailina Station-Mansoura", [], [
    ["umm-ghuwailina", "26505", "Umm Ghuwailina Station", 1],
  ]],
  ["M118", "Umm Ghuwailina Station-Al Hilal", [], [
    ["umm-ghuwailina", "26505", "Umm Ghuwailina Station", 1],
  ]],
  ["M119", "Al Qassar SH 1-Duhail", [], [
    ["al-qassar", "61619", "Al Qassar SH 1", 1],
  ], "2026-10-25"],
  ["M120", "Al Matar Al Qadeem Station-Al Hilal", [], [
    ["al-matar-al-qadeem", "42502", "Ent 3 Al Matar Al Qadeem Station", 1],
  ]],
  ["M121", "Al Matar Al Qadeem Station-D Ring Road", [], [
    ["al-matar-al-qadeem", "45501", "Ent 2 Al Matar Al Qadeem Stn Service Rd", 1],
  ]],
  ["M122", "Al Matar Al Qadeem Station-Airport Health Center", [], [
    ["al-matar-al-qadeem", "45501", "Ent 2 Al Matar Al Qadeem Stn Service Rd", 1],
  ]],
  ["M123", "Oqba Ibn Nafie Station-Al Mansoura", [], [
    ["oqba-ibn-nafie", "45503", "Oqba Ibn Nafie Station Station Ent 2", 1],
  ]],
  ["M124", "Oqba Ibn Nafie Station-Old Airport", [], [
    ["oqba-ibn-nafie", "45503", "Oqba Ibn Nafie Station Station Ent 2", 1],
  ]],
  ["M125", "Oqba Ibn Nafie Station-Al Thumama", [], [
    ["oqba-ibn-nafie", "48500", "Ent 1 Oqba Ibn Nafie Metro Station", 1],
    ["oqba-ibn-nafie", "45503", "Oqba Ibn Nafie Station Station Ent 2", 5],
  ]],
  ["M126", "Ras Bu Fontas Station-Barwa Village", [], [
    ["ras-bu-fontas", "91501", "Ras Bu Fontas Station", 1],
  ]],
  ["M127", "Al Wakra Bus Station-Al Wakra Museum", ["al-wakra"], [
    ["al-wakra", "49000", "Al Wakra Bus Station", 1],
  ]],
  ["M128", "Al Wakra Bus Station-Al Wakra Sports Club", ["al-wakra"], [
    ["al-wakra", "49000", "Al Wakra Bus Station", 1],
  ]],
  ["M129", "Ras Bu Fontas Station-Barwa Madinat", [], [
    ["ras-bu-fontas", "91501", "Ras Bu Fontas Station", 1],
  ]],
  ["M130", "Al Wakra Bus Station-Lulu Hypermarket Al Meshaf", ["al-wakra"], [
    ["al-wakra", "49000", "Al Wakra Bus Station", 1],
  ]],
  ["M131", "Al Wakra Bus Station-Lulu Hypermarket Al Meshaf", ["al-wakra"], [
    ["al-wakra", "49000", "Al Wakra Bus Station", 1],
  ]],
  ["M132", "Al Wakra Bus Station-Al Janoub Station", ["al-wakra"], [
    ["al-wakra", "49000", "Al Wakra Bus Station", 1],
  ]],
  ["M133", "Al Wakra Bus Station-Al Wakra Hospital", ["al-wakra"], [
    ["al-wakra", "49000", "Al Wakra Bus Station", 1],
  ]],
  ["M134", "Al Wakra Bus Station-Al Wakra Hospital", ["al-wakra"], [
    ["al-wakra", "49000", "Al Wakra Bus Station", 1],
  ]],
  ["M135", "Al Wakra Bus Station-Circular", ["al-wakra"], [
    ["al-wakra", "49000", "Al Wakra Bus Station", 1],
  ]],
  ["M136", "Lusail Bus Station-Gharrafat Al Rayyan", ["lusail"], [
    ["lusail-qnb", "70000", "Lusail Bus Station", 1, "Exit 2"],
  ], "2026-11-29"],
  ["M138", "Msheireb Station-Souq Waqif", [], [
    ["msheireb", "4500", "Msheireb Station", 1],
    ["souq-waqif", "6601", "Souq Waqif SH3", 6],
    ["souq-waqif", "7602", "Souq Waqif Ent 4", 11],
  ]],
  ["M139", "Umm Ghuwailina Station-Al Hilal", [], [
    ["umm-ghuwailina", "42501", "Umm Ghuwailina Station", 1],
  ]],
  ["M140", "Free Zone Metro Station-Barwa City Messaimeer", [], [
    ["free-zone", "50500", "Ent 2 Free Zone Metro Station", 1],
  ]],
  ["M141", "Free Zone Metro Station-Mesaimeer Bus Depot", [], [
    ["free-zone", "50500", "Ent 2 Free Zone Metro Station", 1],
  ]],
  ["M142", "Free Zone Metro Station-Circular", [], [
    ["free-zone", "50500", "Ent 2 Free Zone Metro Station", 1],
  ], "2025-06-01"],
  ["M143", "Corniche Station-Wadi Al Sael", [], [
    ["corniche", "12500", "Corniche Station Ent 3", 1],
  ]],
  ["M144", "Corniche Metro Station-Madinat Khalifa", [], [
    ["corniche", "12500", "Corniche Station Ent 3", 1],
  ]],
  ["M145", "Lusail Station-Doha Festival City", ["lusail"], [
    ["lusail-qnb", "70000", "Lusail Bus Station", 1],
  ]],
  ["M146", "Lusail Station-AL Kheessa", ["lusail"], [
    ["lusail-qnb", "70000", "Lusail Bus Station", 1],
  ]],
  ["M147", "Qatar University Station-Lusail", [], [
    ["qatar-university", "68600", "Qatar University Station Ent 2", 1],
  ]],
  ["M148", "Qatar University Metro Station-Duhail", [], [
    ["qatar-university", "68607", "Qatar University Station", 1],
  ]],
  ["M149", "Qatar University Metro Station-Immigration", [], [
    ["qatar-university", "68600", "Qatar University Station Ent 2", 1],
  ]],
  ["M150", "Ras Bu Fontas Station-Circular", [], [
    ["ras-bu-fontas", "91501", "Ras Bu Fontas Station", 1],
  ]],
  ["M152", "Legtaifiya Metro Station-Pearl Qatar", [], [
    ["legtaifiya", "66131", "Legtaifiya Metro Station Ent 1", 1],
    ["legtaifiya", "66135", "Legtaifiya", 3],
  ]],
  ["M153", "Legtaifiya Metro Station-Viva Bhariya", [], [
    ["legtaifiya", "66131", "Legtaifiya Metro Station Ent 1", 1],
  ]],
  ["M154", "Lusail Metro Station Shelter 1-Crescent Park North 1", [], [
    ["lusail-qnb", "69661", "Lusail Metro Station Shelter 1", 1],
    ["lusail-stadium", "69701", "Lusail Stadium Down", 2],
    ["downtown-lusail", "69667", "Downtown Lusail 2", 3],
    ["seef-lusail-north", "69673", "Seef Lusail North Tram Station", 4],
    ["al-yasmeen", "69702", "Al Yasmeen", 5],
    ["al-khayl-street", "69663", "Al Khayl 1", 7],
    ["fox-hills-north", "69664", "Fox Hills North 1", 8],
    ["crescent-park-north", "69665", "Crescent Park North 1", 9],
    ["rawdat-lusail", "69700", "Rawdat Car Parking 1", 10],
    ["erkiyah", "69704", "Erkiyah", 11],
    ["al-khayl-street", "69666", "Al Khayl 2", 13],
    ["lusail-stadium", "69705", "L:usail Stadium Up", 14],
  ]],
  ["M201", "Al Rayyan Al Qadeem Sh2-Al Waab Metro Station", [], [
    ["al-rayyan-al-qadeem", "52650", "Al Rayyan Al Qadeem Sh 2", 1, "Exit 2"],
    ["al-waab-qlm", "54100", "Al Waab Metro Station SH1", 11, "Exit 1"],
  ], "2026-11-29"],
  ["M202", "Education City Metro Station-Al Gharafa", [], [
    ["education-city", "51656", "Education City Metro Station", 1],
  ]],
  ["M203", "Education City Station-Al Gharafa", [], [
    ["education-city", "51656", "Education City Metro Station", 1],
  ]],
  ["M205", "Al Shaqab Metro Station-AL Gharrafa", [], [
    ["al-shaqab", "52501", "Al Shaqab Metro Station", 1],
    ["al-shaqab", "52610", "Ent 1 Al Shaqab Metro Station 52610", 23],
  ]],
  ["M206", "Al Rayyan Al Qadeem Station-Al Rayyan Al Qadeem Station", [], [
    ["al-rayyan-al-qadeem", "52103", "AL Rayyan Al Qadeem Station", 1],
    ["al-shaqab", "52611", "Ent 2 Al Shaqab Metro Station", 2],
  ]],
  ["M207", "Al Messila Station-Lulu Al Messila", [], [
    ["al-messila", "36500", "Al Messila Station", 1],
  ]],
  ["M208", "Al Messila Station-Madinat Khalfa South", [], [
    ["al-messila", "38101", "Al Messila Station SH2", 1],
  ]],
  ["M209", "Al Messila Metro Station-Fereej Bin Omran", [], [
    ["al-messila", "38101", "Al Messila Station SH2", 1],
  ]],
  ["M210", "Hamad Hospital Station-Al Sadd Metro Station", [], [
    ["hamad-hospital", "38500", "Hamad Hospital Station", 1],
    ["al-sadd", "38607", "Al Sadd Station", 12],
    ["hamad-hospital", "38609", "Hamad Hospital Station Entrance 2", 25],
  ]],
  ["M212", "Al Riffa Mall of Qatar Metro-Al Riffa Mall of Qatar Metro", [], [
    ["al-riffa-mall-of-qatar", "51601", "Al Riffa Mall of Qatar Metro Station", 1],
  ]],
  ["M301", "Joaan Metro Station-Al Mirqab Al Jadeed", [], [
    ["joaan", "39610", "Joaan Metro Station Entrance 2 Al Sadd Street", 1],
  ]],
  ["M302", "Al Sadd Metro Station-Bin Mahmoud Metro Station", [], [
    ["al-sadd", "23502", "Al Sadd Metro Station Entrance 2 C Ring Road", 1],
    ["bin-mahmoud", "23501", "Ent 1 Bin Mahmoud Metro Station 23501", 9],
  ]],
  ["M303", "Bin Mahmoud Metro Station SH2-Rawdat Al Khail", [], [
    ["bin-mahmoud", "23101", "Entrance 2 Bin Mahmoud Metro Station", 1],
  ]],
  ["M304", "Ent 5 Sport City Metro Station-Ent 5 Sport City Metro Station", [], [
    ["sport-city-qlm", "55668", "Ent 5 Sports City Metro Station", 1],
    ["sport-city-qlm", "55626", "Ent 1 Sports City Metro Station Al Waab St", 30],
  ]],
  ["M305", "Al Waab Metro Station SH1-Industrial Area", [], [
    ["al-waab-qlm", "54100", "Al Waab Metro Station SH1", 1],
  ]],
  ["M306", "Al Sudan Station-Al Sadd Sports Club", [], [
    ["al-sudan", "55506", "Al Sudan Metro Station", 1],
  ]],
  ["M307", "Al Sudan Metro Station-Ent 5 Sport City Metro Station", [], [
    ["al-sudan", "55506", "Al Sudan Metro Station", 1],
    ["sport-city-qlm", "55626", "Ent 1 Sports City Metro Station Al Waab St", 13],
    ["sport-city-qlm", "55668", "Ent 5 Sports City Metro Station", 14],
  ], "2026-05-10"],
  ["M308", "Ent 5 Sport City Metro Station-Al Sudan Metro Station", [], [
    ["sport-city-qlm", "55668", "Ent 5 Sports City Metro Station", 1],
    ["al-sudan", "55506", "Al Sudan Metro Station", 14],
  ], "2026-05-10"],
  ["M309", "Education City Bus Station-Al Aziziyah Metro Station", ["education-city"], [
    ["al-aziziyah", "54615", "Ent 1 Al Aziziyah Metro Station", 25, "Exit 1"],
  ], "2026-11-29"],
  ["M310", "Sports City Metro Station-Bu Hamour", [], [
    ["sport-city-qlm", "55626", "Ent 1 Sports City Metro Station Al Waab St", 1],
  ]],
  ["M311", "Sports City Metro Sation-Muraikh", [], [
    ["sport-city-qlm", "54122", "Sports City Metro Staton SH 3", 1],
  ]],
  ["M312", "Al Aziziyah Station-Al Murrah", [], [
    ["al-aziziyah", "55501", "Al Aziziyah Metro Station Ent 2", 1],
  ]],
  ["M313", "Al Aziziyah Station-Muaither", [], [
    ["al-aziziyah", "55501", "Al Aziziyah Metro Station Ent 2", 1],
  ]],
  ["M314", "Joaan Station-Al Mirqab Al Jadeed", [], [
    ["joaan", "39610", "Joaan Metro Station Entrance 2 Al Sadd Street", 1],
  ]],
  ["M315", "Qatar National Museum Station-Al Mirqab Al Salata", [], [
    ["national-museum", "17501", "Qatar National Museum Metro Station", 1],
    ["souq-waqif", "7602", "Souq Waqif Ent 4", 13],
  ]],
  ["M316", "Ras Bu Abboud Metro Station-Hamad International Airport", [], [
    ["ras-bu-abboud", "48101", "Ras Bu Abboud Station", 1],
  ]],
  ["M317", "Sports City Metro Station-Abu Sidra Mall", [], [
    ["sport-city-qlm", "55626", "Ent 1 Sports City Metro Station Al Waab St", 1],
    ["al-aziziyah", "55501", "Al Aziziyah Metro Station Ent 2", 33],
  ]],
  ["M318", "Al Sudan Metro Station-Doha Mall", [], [
    ["al-sudan", "55506", "Al Sudan Metro Station", 1],
  ]],
  ["R701", "Industrial Area Bus Station-Al Khor", ["al-gharrafa", "industrial-area"], [
    ["al-shaqab", "52611", "Ent 2 Al Shaqab Metro Station", 24],
    ["al-shaqab", "52610", "Ent 1 Al Shaqab Metro Station 52610"],
  ]],
  ["R702", "Lusail Bus Station-Al Meera Thakira", ["lusail"], [
    ["lusail-qnb", "70000", "Lusail Bus Station", 1],
  ]],
  ["R704", "Al Gharafa Bus Station-Al Ruwais", ["al-gharrafa"], []],
  ["R705", "Al Khor-Al Shamal", [], []],
  ["R706", "Lusail Metro Station-Sumaysimah", ["lusail"], [
    ["lusail-qnb", "70000", "Lusail Bus Station", 1],
  ]],
  ["R707", "Industrial Area Bus Station-Dukhan", ["industrial-area"], []],
  ["R708", "Education City Bus Station-Dukhan", ["education-city"], [
    ["al-riffa-mall-of-qatar", "51601", "Al Riffa Mall of Qatar Metro Station", 2],
  ]],
  ["R709", "Education City Bus Station-Dukhan", ["education-city"], [
    ["al-riffa-mall-of-qatar", "51601", "Al Riffa Mall of Qatar Metro Station", 3],
  ]],
  ["R710", "Industrial Area Bus Station-Abu Samra", ["industrial-area"], [
    ["sport-city-qlm", "54616", "Sports City Metro Station Ent 2", 20],
    ["al-aziziyah", "54615", "Ent 1 Al Aziziyah Metro Station", 22],
    ["al-aziziyah", "55501", "Al Aziziyah Metro Station Ent 2"],
    ["sport-city-qlm", "55626", "Ent 1 Sports City Metro Station Al Waab St"],
    ["sport-city-qlm", "55668", "Ent 5 Sports City Metro Station"],
  ]],
  ["R711", "Sports City Metro Station-Retaj Salwa Resorts and Spa", [], [
    ["sport-city-qlm", "54616", "Sports City Metro Station Ent 2", 1],
    ["al-aziziyah", "54615", "Ent 1 Al Aziziyah Metro Station", 3],
    ["al-aziziyah", "55502", "Al Aziziyah Metro Station Parking", 18],
    ["sport-city-qlm", "54122", "Sports City Metro Staton SH 3", 19],
  ]],
  ["R720", "Lusail Bus Station-Aquatic Research Center", ["lusail"], [
    ["lusail-qnb", "70000", "Lusail Bus Station", 1],
  ]],
  ["R722", "Lusail Bus Station-Al Thakira", ["lusail"], [
    ["lusail-qnb", "70000", "Lusail Bus Station", 1],
  ]],
  ["R727", "Industrial Area Bus Station-Dukhan", ["industrial-area"], []],
  ["T601", "Industrial Area Bus Station-Mushereib Bus Station", ["industrial-area"], [
    ["msheireb", "4101", "Ent 1. Msheireb Bus & Metro Station 4101", 27],
  ]],
  ["T602", "Industrial Area Bus Station-Mushereib Bus Station", ["industrial-area", "msheireb"], [
    ["msheireb", "4000", "Msheireb Bus Station Next to Ent 1 of Msheireb Metro Station", 30],
  ]],
  ["T604", "Industrial Area Bus Station-Mushereib Bus Station", ["industrial-area", "msheireb"], [
    ["msheireb", "4000", "Msheireb Bus Station Next to Ent 1 of Msheireb Metro Station", 26],
  ]],
  ["T605", "Musherieb Bus Station-Umm Salal", ["msheireb"], [
    ["msheireb", "4000", "Msheireb Bus Station Next to Ent 1 of Msheireb Metro Station", 1],
    ["msheireb", "3601", "Ent 4 Msheireb Metro Station 3601", 2],
    ["al-bidda", "12601", "Al Bidda Metro Station Entrance 2 Al Rayyan Road", 3],
    ["al-bidda", "13505", "Al Bidda Metro Station Entrance 1 Al Rayyan Road", 53],
  ]],
  ["T606", "Al Gharafa Bus Station-Msheireb Bus Station", ["al-gharrafa", "msheireb"], [
    ["msheireb", "4500", "Msheireb Station", 20],
    ["msheireb", "4000", "Msheireb Bus Station Next to Ent 1 of Msheireb Metro Station", 24],
  ]],
  ["T607", "Al Gharafa Bus Station-AlMatar AlQadeem Metro Station", ["al-gharrafa"], [
    ["al-sadd", "38602", "Al Sadd Metro Station Entrance 1 C-Ring Road", 20],
    ["al-matar-al-qadeem", "45512", "Ent 2 Al Matar Al Qadeem Stn Main St", 30],
    ["al-sadd", "23502", "Al Sadd Metro Station Entrance 2 C Ring Road", 41],
  ]],
  ["T608", "Al Gharafa Bus Station-West Bay Bus Station", ["al-gharrafa", "west-bay-central"], [
    ["decc", "63501", "Ent 3 DECC Metro Station", 29],
  ]],
  ["T609", "Al Gharafa Bus Station-Oqba Bin Nafie Metro Station", ["al-gharrafa"], [
    ["al-sudan", "55664", "Ent 1 Al Sudan Metro Station", 18],
    ["oqba-ibn-nafie", "45503", "Oqba Ibn Nafie Station Station Ent 2", 30],
    ["al-sudan", "54613", "Al Sudan Metro Station Ent 2", 39],
  ]],
  ["T610", "Industrial Area Bus Station-West Bay Bus Station", ["industrial-area", "west-bay-central"], [
    ["al-sudan", "55664", "Ent 1 Al Sudan Metro Station", 21],
    ["decc", "63501", "Ent 3 DECC Metro Station", 32],
    ["corniche", "12500", "Corniche Station Ent 3", 41],
    ["al-sudan", "54613", "Al Sudan Metro Station Ent 2", 47],
  ]],
  ["T611", "Industrial Area Bus Station-Birkat Al Awamer", ["industrial-area"], []],
  ["T612", "Industrial Area Bus Station-Hamad International Airport", ["industrial-area"], [
    ["free-zone", "50500", "Ent 2 Free Zone Metro Station", 25],
    ["hamad-international-airport-t1", "49604", "Hamad International Airport", 26],
    ["free-zone", "49500", "Ent 1 Free Zone Metro Station"],
  ]],
  ["T613", "Hamad International Airport-Amwaj Mesaieed", [], [
    ["hamad-international-airport-t1", "49604", "Hamad International Airport", 1],
    ["al-wakra", "91600", "Al Wakra Station", 2],
    ["al-wakra", "49601", "Ent 1 Al Wakra Metro Station 49601"],
  ]],
  ["T615", "Al Wakra Bus Station-Birkat Al Awamer", ["al-wakra"], [
    ["al-wakra", "49000", "Al Wakra Bus Station", 1],
    ["al-wakra", "49601", "Ent 1 Al Wakra Metro Station 49601", 70],
  ]],
  ["T616", "Education City Bus Station-Place Vendome Mall", ["education-city"], [
    ["al-shaqab", "52611", "Ent 2 Al Shaqab Metro Station", 8],
    ["al-shaqab", "52610", "Ent 1 Al Shaqab Metro Station 52610", 38],
  ]],
  ["T650", "Al Wakra Bus Station-Hamad Port", ["al-wakra"], [
    ["al-wakra", "49000", "Al Wakra Bus Station", 1],
  ]],
  ["T651", "Al Wakra Bus Station-Naval Base", ["al-wakra"], [
    ["al-wakra", "49000", "Al Wakra Bus Station", 1],
  ]],
]

function operatorRouteUrl(id: string, direction: 0 | 1 = 0): string {
  const query = new URLSearchParams({
    displayRouteCode: id,
    resultType: '111111',
    direction: String(direction),
    lang: 'en',
    version: 'WEB',
    region: '105',
  })
  return `https://mobile.mowasalat.com/api/v2.0/route/info?${query}`
}

export const busServices: readonly BusService[] = routes.map(([id, name, hubIds, boardings, effectiveDate]) => ({
  id,
  kind: id.startsWith('M') ? 'metrolink' : 'karwa',
  name,
  hubIds,
  railStationIds: [...new Set(boardings.map(([railStationId]) => railStationId))],
  boarding: boardings.map(([railStationId, stopId, stopName, stopOrder, exit]) => ({
    railStationId, stopId, stopName,
    sourceUrl: operatorRouteUrl(id, stopOrder === undefined ? 1 : 0),
    ...(stopOrder === undefined ? {} : { stopOrder }),
    ...(exit ? { exit } : {}),
  })),
  sourceUrl: operatorRouteUrl(id),
  verifiedDate: busServiceSource.verifiedDate,
  ...(effectiveDate ? { effectiveDate } : {}),
}))

export function getBusServicesForStation(stationId: string): BusService[] {
  return busServices.filter(service => service.railStationIds.includes(stationId))
}

export function getBusServicesForHub(hubId: string): BusService[] {
  return busServices.filter(service => service.hubIds.includes(hubId))
}
