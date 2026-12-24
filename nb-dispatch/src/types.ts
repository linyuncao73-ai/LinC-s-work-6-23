export interface RouteData {
  id: string;
  driver: string;
  driverId?: string;
  driverName?: string;
  driverGroup?: string;
  routeNum: string;
  routeLocation: string;
  timeSlot: string;
  orderVolume: number;
  scanId: string;
  isSplit?: boolean;
  parentId?: string;
  isHold?: boolean;
  isDriverOff?: boolean;
  capacityStatus?: 'ok' | 'warn' | 'split-recommended';
  capacityExcess?: number;
  /** 所在的区在 NB 里的真实号段，如 "1-116"。和算出来的不一样就说明还没核对或后来改过 */
  nbRange?: string;
}

export interface AgencyGroup {
  name: string;
  routes: RouteData[];
}

export const AGENCIES = ['Alain', 'Alawi', 'Kaneza', 'Parfait', 'Chris'];

// Drivers who left the company: purged from saved registries and hidden
// from the availability panel even if old browser data still contains them.
export const REMOVED_DRIVER_IDS = ['26133', '6087', '13951'];

// Drivers who left and have since come back. An old delete tombstone for them
// can still be sitting in a browser or in the shared roster row, which would
// hide them again the moment that data loads — so tombstones for these ids are
// dropped on load. Keep an id here until the stale tombstones are gone.
export const REVIVED_DRIVER_IDS = ['2218'];

export interface BatchInfo {
  date: string;
  batchId: string;
  totalVolume?: number;
}

export const SCAN_ID_MAP: Record<string, string> = {
  '33011': '8257', '33012': '8258', '33014': '8259', '33015': '8260', '33017': '8217', 
  '33018': '8218', '33019': '8219', '33020': '8220', '33022': '8222', '33024': '8224', 
  '33025': '8225', '33026': '8226', '33029': '8229', '33030': '8230', '33034': '8234',
  '33045': '8245', '33050': '8250', '33055': '8255',
};

export const DEFAULT_TIME_SLOTS: Record<string, string> = {
  '33011': '06:00 AM',
  '33012': '06:00 AM',
  '33014': '06:00 AM',
  '33015': '06:00 AM',
  '33017': '06:00 AM',
  '33018': '06:00 AM',
  '33019': '06:00 AM',
  '33020': '06:00 AM',
  '33022': '08:00 AM',
  '33024': '08:00 AM',
  '33025': '08:00 AM',
  '33026': '06:00 AM',
  '33029': '08:00 AM',
  '33030': '06:00 AM',
  '33034': '06:00 AM',
  '33045': '06:00 AM',
  '33050': '06:00 AM',
  '33055': '06:00 AM',
};

export const DEFAULT_SPLIT_COUNTS: Record<string, number> = {
  '33011': 2,
  '33012': 3,
  '33014': 3,
  '33015': 3,
  '33017': 2,
  '33018': 2,
  '33019': 2,
  '33020': 2,
  '33022': 4,
  '33024': 2,
  '33025': 2,
  '33026': 3,
  '33029': 3,
  '33030': 3,
  '33034': 3,
  '33045': 3,
  '33050': 3,
  '33055': 4,
};

export const ZONE_NAMES: Record<string, string> = {
  // 33011
  '33011': 'Kanata North',
  '33011-2-1': 'Kanata N',
  '33011-2-2': 'Kanata M',
  '33011-1': 'Kanata N',
  '33011-2': 'Kanata M',
  '33011-3': 'Kanata S',
  '33011-4': 'Kanata M',

  // 33012
  '33012': 'Kanata South',
  '33012-3-1': 'Stittsville',
  '33012-3-2': 'Blackstone',
  '33012-3-3': 'Kanata S',
  '33012-1': 'Stittsville',
  '33012-2': 'Blackstone',
  '33012-3': 'Kanata S',

  // 33014
  '33014': 'Barrheaven',
  '33014-3-1': 'Barrheaven E',
  '33014-3-2': 'Barrheaven M',
  '33014-3-3': 'Barrheaven W',
  '33014-4-1': 'Barrheaven E',
  '33014-4-2': 'Stonebridge',
  '33014-4-3': 'Barrheaven W',
  '33014-4-4': 'Barrheaven M',
  '33014-1': 'Barrheaven E',
  '33014-2': 'Stonebridge',
  '33014-3': 'Barrheaven W',
  '33014-4': 'Barrheaven M',
  '33014-5': 'Barrheaven M',

  // 33015
  '33015': 'Riverside South & Manotick',
  '33015-2-1': 'Old Barrheaven',
  '33015-2-2': 'Riverside South',
  '33015-3-1': 'Old Barrheaven',
  '33015-3-2': 'Riverside South',
  '33015-3-3': 'Hearts Desire',
  '33015-1': 'Old Barrheaven',
  '33015-2': 'Riverside South',
  '33015-3': 'Hearts Desire',

  // 33017
  '33017': 'Orleans West',
  '33017-2-1': 'Orleans W',
  '33017-2-2': 'Orleans N',
  '33017-3-1': 'Orleans W',
  '33017-3-2': 'Chapel Hill',
  '33017-3-3': 'Orleans N',
  '33017-1': 'Orleans W',
  '33017-2': 'Chapel Hill',
  '33017-3': 'Orleans N',
  '33017-4': 'Orleans M',

  // 33018
  '33018': 'Orleans East',
  '33018-2-1': 'Orleans E',
  '33018-2-2': 'Orleans M',
  '33018-1': 'Orleans E',
  '33018-2': 'Orleans M',

  // 33019
  '33019': 'Hull & Plateau',
  '33019-2-1': 'Hull',
  '33019-2-2': 'Plateau',
  '33019-3-1': 'Hull',
  '33019-3-2': 'Plateau',
  '33019-3-3': 'Chelsea',
  '33019-1': 'Hull',
  '33019-2': 'Plateau',
  '33019-3': 'Chelsea',
  '33019-4': 'Aylmer W',

  // 33020
  '33020': 'Aylmer',
  '33020-2-1': 'Aylmer E',
  '33020-2-2': 'Aylmer W',
  '33020-1': 'Aylmer E',
  '33020-2': 'Aylmer W',

  // 33022
  '33022-1': 'Gatineau W',
  '33022-2': 'Gatineau E',
  '33022-3': 'Gatineau M',
  '33022-4': 'Angers',

  // 33024
  '33024': 'Gloucester',
  '33024-2-1': 'Gloucester',
  '33024-2-2': 'Alta Vista',
  '33024-1': 'Gloucester',
  '33024-2': 'Alta Vista',
  '33024-3': 'Alta Vista',

  // 33025
  '33025': 'Vanier',
  '33025-2-1': 'Vanier',
  '33025-2-2': 'Rockcliffe',
  '33025-1': 'Vanier',
  '33025-2': 'Rockcliffe',

  // 33026
  '33026-1': 'Sandyhill',
  '33026-2': 'DT+CT',
  '33026-3': 'Glebe+CT',

  // 33029
  '33029-1': 'Nepean E',
  '33029-2': 'Nepean M',
  '33029-3': 'Nepean N',

  // 33030
  '33030': '',
  '33030-4-1': 'Bayshore',
  '33030-4-2': 'Nepean W',
  '33030-4-3': 'Britannia',
  '33030-4-4': 'Westboro',
  '33030-1': 'Bayshore',
  '33030-2': 'Nepean W',
  '33030-3': 'Britannia',
  '33030-4': 'Westboro',

  // 33034
  '33034-1': 'Findlay',
  '33034-2': 'Hunt Club',
  '33034-3': 'Hunt Club M',

  // 33045
  '33045-1': 'Cornwall',
  '33045-2': 'V-L-C',
  '33045-3': 'Rockland',

  // 33050
  '33050-1': 'Brookville',
  '33050-2': 'Amprior',
  '33050-3': 'Calton Place',

  // 33055
  '33055-1': 'Renfrew',
  '33055-2': 'Perth',
  '33055-3': 'R-G',
  '33055-4': 'M-M-R-E',
};

/**
 * Order the availability panel is read in: the e-binder sheet, top to bottom.
 * This has to be an explicit list — driver ids are integer-like strings, so a
 * plain object always walks them in numeric order no matter how the roster is
 * written, which is why the panel used to come out sorted by driver id.
 * The two part-timers sit at the end. Anyone missing here lands after the list.
 */
export const DRIVER_PANEL_ORDER: string[] = [
  '19492', // Fath
  '4574',  // Sijiang
  '3261',  // Sam
  '6074',  // Yousouf
  '13454', // Tajouri
  '5528',  // Ben
  '6725',  // Nabil
  '13952', // Hamal
  '12699', // Shebani
  '13456', // Ammar
  '12572', // Nada
  '5267',  // Julio
  '18844', // Ismail
  '2566',  // Chong
  '18843', // Saiki
  '16864', // Pio
  '6752',  // Liban
  '5847',  // Amin Abdi
  '2218',  // Abdikader
  '3978',  // Saleh
  '4030',  // Hadi
  '13955', // Barkhad
  '12412', // Grim — part-time
  '14214', // MO — part-time
];

export interface DriverRegistryEntry {
  name: string;
  group: string;
  maxCapacity?: number;
  /** NB 后台里的司机号，和 UniUni 不同时才填 */
  nbId?: string;
  /** Set when the entry was changed in the Drivers screen — UI edits then win over code defaults. */
  edited?: boolean;
  /** Provisional driver from broker feedback / manual splits — pending approval into the roster. */
  temp?: boolean;
}

export interface DriverRegistry {
  [id: string]: DriverRegistryEntry;
}

/** Splits a registry into approved roster entries and provisional (temp) ones. */
export function partitionRegistry(registry: DriverRegistry): { permanent: DriverRegistry; temp: DriverRegistry } {
  const permanent: DriverRegistry = {};
  const temp: DriverRegistry = {};
  for (const [id, d] of Object.entries(registry)) {
    if (d.temp) temp[id] = d; else permanent[id] = d;
  }
  return { permanent, temp };
}

export const ALLOWED_TIME_SLOTS = ['06:00 AM', '07:00 AM', '08:00 AM'];

// Cutting fewer parcels than this to a broker is usually refused —
// the split modal warns (but doesn't block) below this number.
export const BROKER_MIN_CUT = 120;

export const DRIVER_MAX_CAPACITIES: Record<string, number> = {
  '19492': 300,
  '4574':  300,
  '3261':  280,
  '13454': 300,
  '5528':  230,
  '6725':  150,
  '12699': 250,
  '12572': 250,
  '13456': 250,
  '6074':  300,
  '5267':  200,
  '18844': 250,
  '2566':  300,
  '18843': 300,
  '16864': 200,
  '6752':  300,
  '5847':  250,
  '2218':  300,
  '3978':  300,
  '4030':  220,
};

function buildInitialRegistry(): DriverRegistry {
  const base: DriverRegistry = {
    // Company / Individual — kept in the same order as the e-binder sheet,
    // because the availability panel is read down this list.
    '19492': { name: 'Fath', group: 'Company' },
    '4574': { name: 'Sijiang', group: 'Company' },
    '3261': { name: 'Sam', group: 'Company' },
    '6074': { name: 'Yousouf', group: 'Company' },
    '13454': { name: 'Tajouri', group: 'Company' },
    '5528': { name: 'Ben', group: 'Company' },
    '6725': { name: 'Nabil', group: 'Company' },
    '13952': { name: 'Hamal', group: 'Company' },
    '12699': { name: 'Shebani', group: 'Company' },
    '13456': { name: 'Ammar', group: 'Company' },
    '12572': { name: 'Nada', group: 'Company' },
    '5267': { name: 'Julio', group: 'Company' },
    '18844': { name: 'Ismail', group: 'Company' },
    '2566': { name: 'Chong', group: 'Company' },
    '18843': { name: 'Saiki', group: 'Company' },
    '16864': { name: 'Pio', group: 'Company' },
    '6752': { name: 'Liban', group: 'Company' },
    '5847': { name: 'Amin Abdi', group: 'Company' },
    '2218': { name: 'Abdikader', group: 'Company' },
    '3978': { name: 'Saleh', group: 'Company' },
    '4030': { name: 'Hadi', group: 'Company' },
    '13955': { name: 'Barkhad', group: 'Company' },
  // Alain
  '18944': { name: 'Alain Team', group: 'Alain' },
  '19015': { name: 'Alain Team', group: 'Alain' },
  '18941': { name: 'Alain Team', group: 'Alain' },
  '18942': { name: 'Alain Team', group: 'Alain' },
  '19995': { name: 'Alain Team', group: 'Alain' },
  '8230': { name: 'Alain Team', group: 'Alain' },
  '19994': { name: 'Alain Team', group: 'Alain' },
  '19016': { name: 'Alain Team', group: 'Alain' },
  '19017': { name: 'Alain Team', group: 'Alain' },
  '31703': { name: 'Alain Team', group: 'Alain' },
  '19993': { name: 'Alain Team', group: 'Alain' },
  '19997': { name: 'Alain Team', group: 'Alain' },
  '18940': { name: 'Alain Team', group: 'Alain' },
  '32108': { name: 'Alain Team', group: 'Alain' },
  '18943': { name: 'Alain Team', group: 'Alain' },
  // Alawi
  '15170': { name: 'Alawi Team', group: 'Alawi' },
  '15171': { name: 'Alawi Team', group: 'Alawi' },
  '15169': { name: 'Alawi Team', group: 'Alawi' },
  '13800': { name: 'Alawi Team', group: 'Alawi' },
  '15167': { name: 'Alawi Team', group: 'Alawi' },
  '15172': { name: 'Alawi Team', group: 'Alawi' },
  '15165': { name: 'Alawi Team', group: 'Alawi' },
  '16169': { name: 'Alawi Team', group: 'Alawi' },
  '15164': { name: 'Alawi Team', group: 'Alawi' },
  '15168': { name: 'Alawi Team', group: 'Alawi' },
  '15173': { name: 'Alawi Team', group: 'Alawi' },
  '15174': { name: 'Alawi Team', group: 'Alawi' },
  '15166': { name: 'Alawi Team', group: 'Alawi' },
  // Kaneza
  '20059': { name: 'Kaneza Team', group: 'Kaneza' },
  '4111': { name: 'Kaneza Team', group: 'Kaneza' },
  '7409': { name: 'Kaneza Team', group: 'Kaneza' },
  '12569': { name: 'Kaneza Team', group: 'Kaneza' },
  '2900': { name: 'Kaneza Team', group: 'Kaneza' },
  '2528': { name: 'Kaneza Team', group: 'Kaneza' },
  '2778': { name: 'Kaneza Team', group: 'Kaneza' },
  '4186': { name: 'Kaneza Team', group: 'Kaneza' },
  '12589': { name: 'Kaneza Team', group: 'Kaneza' },
  '2633': { name: 'Kaneza Team', group: 'Kaneza' },
  '20061': { name: 'Kaneza Team', group: 'Kaneza' },
  '19527': { name: 'Kaneza Team', group: 'Kaneza' },
  '18926': { name: 'Kaneza Team', group: 'Kaneza' },
  '3974': { name: 'Kaneza Team', group: 'Kaneza' },
  '7411': { name: 'Kaneza Team', group: 'Kaneza' },
  '18925': { name: 'Kaneza Team', group: 'Kaneza' },
  '19524': { name: 'Kaneza Team', group: 'Kaneza' },
  '19525': { name: 'Kaneza Team', group: 'Kaneza' },
  '18922': { name: 'Kaneza Team', group: 'Kaneza' },
  '19523': { name: 'Kaneza Team', group: 'Kaneza' },
  '19526': { name: 'Kaneza Team', group: 'Kaneza' },
  '20063': { name: 'Kaneza Team', group: 'Kaneza' },
  '12243': { name: 'Kaneza Team', group: 'Kaneza' },
  '3817': { name: 'Kaneza Team', group: 'Kaneza' },
  '20060': { name: 'Kaneza Team', group: 'Kaneza' },
  // Parfait
  '5002471': { name: 'Parfait Team', group: 'Parfait' },
  '27852': { name: 'Parfait Team', group: 'Parfait' },
  '27881': { name: 'Parfait Team', group: 'Parfait' },
  '29155': { name: 'Parfait Team', group: 'Parfait' },
  '28704': { name: 'Parfait Team', group: 'Parfait' },
  '5002460': { name: 'Parfait Team', group: 'Parfait' },
  '29804': { name: 'Parfait Team', group: 'Parfait' },
  // Chris
  '30907': { name: 'Chris Team', group: 'Chris' },
  '20255': { name: 'Chris Team', group: 'Chris' },
  '19749': { name: 'Chris Team', group: 'Chris' },
  '19893': { name: 'Chris Team', group: 'Chris' },
  '30913': { name: 'Chris Team', group: 'Chris' },
  '23613': { name: 'Chris Team', group: 'Chris' },
  };
  for (const [id, cap] of Object.entries(DRIVER_MAX_CAPACITIES)) {
    if (base[id]) base[id] = { ...base[id], maxCapacity: cap };
  }
  return base;
}

export const INITIAL_DRIVER_REGISTRY: DriverRegistry = buildInitialRegistry();

export const PLACEHOLDER_MAPPING: Record<string, string> = {
  // 33011 placeholders
  '33011-2-1': '19492',
  '33011-2-2': '4574',
  '33011-3-1': '19492', 
  '33011-3-2': '4574', 
  '33011-3-3': '13454',
  '33011-4-1': '19492', 
  '33011-4-2': '4574', 
  '33011-4-3': '13454', 
  '33011-4-4': '15169',
  
  // 33012 placeholders
  '33012-3-1': '3261',
  '33012-3-2': '6074',
  '33012-3-3': '13454',

  // 33014 placeholders
  '33014-3-1': '5528',
  '33014-3-2': '6725',
  '33014-3-3': '13952',
  '33014-4-1': '5528',
  '33014-4-2': '6725',
  '33014-4-3': '13952',
  '33014-4-4': '27862',
  '33014-5-1': '12699', '33014-5-2': '5528', '33014-5-3': '13456', '33014-5-4': '6725', '33014-5-5': '13952',
  
  // 33015 placeholders
  '33015-2-1': '12699',
  '33015-2-2': '13456',
  '33015-3-1': '12699',
  '33015-3-2': '13456',
  '33015-3-3': '18944',

  // 33017 placeholders
  '33017-2-1': '12572',
  '33017-2-2': '19994',
  '33017-3-1': '12572',
  '33017-3-2': '19749',
  '33017-3-3': '19994',
  '33017-4-1': '12572', 
  '33017-4-2': '3261', 
  '33017-4-3': '19994',
  '33017-4-4': '19994',
  
  // 33018 placeholders
  '33018-2-1': '15165',
  '33018-2-2': '29155',

  // 33019 placeholders
  '33019-2-1': '5267',
  '33019-2-2': '18844',
  '33019-3-1': '5267',
  '33019-3-2': '18844',
  '33019-3-3': '15165',
  '33019-4-1': '5267', 
  '33019-4-2': '18844', 
  '33019-4-3': '15167', 
  '33019-4-4': '30907',
  
  // 33020 placeholders
  '33020-2-1': '15165',
  '33020-2-2': '30907',

  // 33022 placeholders
  '33022-4-1': '20059', '33022-4-2': '4111', '33022-4-3': '7409', '33022-4-4': '12569',
  
  // 33024 placeholders
  '33024-2-1': '2900',
  '33024-2-2': '2778',

  // 33025 placeholders
  '33025-2-1': '2566',
  '33025-2-2': '29155',

  // Other placeholders
  '33024-3-1': '2566', '33024-3-2': '2900', '33024-3-3': '2528',
  '33026-3-1': '2778', '33026-3-2': '18843', '33026-3-3': '16864',
  '33029-3-1': '18944', '33029-3-2': '19015', '33029-3-3': '19995',
  '33030-3-1': '6752', '33030-3-2': '5847', '33030-3-3': '2218',
  '33030-4-1': '6752', '33030-4-2': '5847', '33030-4-3': '2218', '33030-4-4': '27852',
  '33034-3-1': '3978', '33034-3-2': '4030', '33034-3-3': '13955',
  '33045-3-1': '4186', '33045-3-2': '2633', '33045-3-3': '3974',
  '33050-3-1': '19015', '33050-3-2': '30913', '33050-3-3': '15171',
  '33055-4-1': '20255', '33055-4-2': '15167', '33055-4-3': '18942', '33055-4-4': '18942',
};

export function getMechanismForDate(dateStr: string): 1 | 2 {
  let d: Date;
  if (!dateStr) {
    d = new Date();
  } else {
    const normalized = dateStr.replace(/[-.]/g, '/');
    d = new Date(normalized);
    if (isNaN(d.getTime())) {
      d = new Date();
    }
  }

  const day = d.getDay();
  const diffToMonday = day === 0 ? -6 : 1 - day;
  const mondayDate = new Date(d);
  mondayDate.setDate(d.getDate() + diffToMonday);
  mondayDate.setHours(0, 0, 0, 0);

  const baseMonday = new Date(2026, 4, 18); // May is index 4
  
  const msDiff = mondayDate.getTime() - baseMonday.getTime();
  const daysDiff = Math.round(msDiff / (1000 * 60 * 60 * 24));
  const weeksDiff = Math.round(daysDiff / 7);

  const absWeeks = Math.abs(weeksDiff);
  
  return (absWeeks % 2 === 0) ? 2 : 1;
}

export function getDefaultTimeSlot(baseRoute: string, dateStr: string): string {
  return DEFAULT_TIME_SLOTS[baseRoute] || '08:00 AM';
}

function getOttawaDateString(offsetDays: number): string {
  const d = new Date(Date.now() + offsetDays * 86400000);
  try {
    const formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/Toronto',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    });
    const parts = formatter.formatToParts(d);
    const month = parts.find(p => p.type === 'month')?.value || '';
    const day = parts.find(p => p.type === 'day')?.value || '';
    const year = parts.find(p => p.type === 'year')?.value || '';
    return `${month}/${day}/${year}`;
  } catch (e) {
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    const year = d.getFullYear();
    return `${month}/${day}/${year}`;
  }
}

export function getOttawaTodayDateString(): string {
  return getOttawaDateString(0);
}

export function getOttawaTomorrowDateString(): string {
  return getOttawaDateString(1);
}

// E-Binder types and helpers

export interface EbinderDriverRow {
  driverId: string;
  driverName: string;
  maxCapacity: number | null;
  /** One-time leave written as text on the sheet, e.g. "7-10" */
  offDates: string[];
  /** Fixed weekly days off (red cells), JS getDay convention: 0=Sunday … 6=Saturday */
  fixedOffWeekdays?: number[];
}

/** MM/DD/YYYY → JS weekday (0=Sunday … 6=Saturday), or null if unparseable */
export function weekdayOfBatchDate(batchDate: string): number | null {
  const parts = String(batchDate).split('/').map(Number);
  if (parts.length !== 3 || parts.some(isNaN)) return null;
  const d = new Date(parts[2], parts[0] - 1, parts[1]);
  return isNaN(d.getTime()) ? null : d.getDay();
}

export interface EbinderData {
  weekDates: string[];
  drivers: EbinderDriverRow[];
  parsedAt: number;
}

/**
 * Extracts month/day from the many date formats seen in e-binder cells:
 * "7-5", "7.5", "07-05", "0705", "0705 off", "7.5 off", "6.23 off", "休 7.5"
 */
export function normalizeEbinderDate(s: string): { m: number; d: number } | null {
  const digits = String(s).match(/\d+/g);
  if (!digits || digits.length === 0) return null;
  if (digits.length >= 2) {
    const m = parseInt(digits[0]);
    const d = parseInt(digits[1]);
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) return { m, d };
    return null;
  }
  // Single number: 4-digit MMDD like "0705", or 3-digit MDD like "705"
  const one = digits[0];
  if (one.length === 4) {
    const m = parseInt(one.slice(0, 2));
    const d = parseInt(one.slice(2));
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) return { m, d };
  }
  if (one.length === 3) {
    const m = parseInt(one.slice(0, 1));
    const d = parseInt(one.slice(1));
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) return { m, d };
  }
  return null;
}

export function ebinderDateMatchesBatchDate(ebDate: string, batchDate: string): boolean {
  const norm = normalizeEbinderDate(ebDate);
  if (!norm) return false;
  const bParts = batchDate.split('/');
  return norm.m === parseInt(bParts[0]) && norm.d === parseInt(bParts[1]);
}

export function getOffDriverIds(ebinder: EbinderData, batchDate: string): Set<string> {
  const offSet = new Set<string>();
  const weekday = weekdayOfBatchDate(batchDate);
  for (const d of ebinder.drivers) {
    const oneTimeOff = d.offDates.some(od => ebinderDateMatchesBatchDate(od, batchDate));
    const fixedOff = weekday !== null && (d.fixedOffWeekdays || []).includes(weekday);
    if (oneTimeOff || fixedOff) offSet.add(d.driverId);
  }
  return offSet;
}
