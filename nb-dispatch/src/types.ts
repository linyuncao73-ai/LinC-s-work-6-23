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
  /** 书签从 NB 读到这段已经派给谁（NB 号）。'' = 还没派，'?' 开头 = 派了但认不出或只派了一部分，没有这一项 = 没读过 */
  nbAssigned?: string;
  /** 中介换人：这段在 NB 里已经派给他家的谁了，要从谁名下转给现在这个人。和 nbAssigned 一样才算数 */
  moveFrom?: string;
  /** 默认司机自己填的那个号，人还没定过。和 driverId 一样才算数；NB 里已经派了别人，就照 NB 的，不算派错 */
  guess?: string;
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
  /** 哪天上班。放假顺延时人会改成真正上班那天 */
  date: string;
  batchId: string;
  /** 改日期之前是哪天。没填批次号的表靠它认 */
  day?: string;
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
  '33015': 2,
  '33017': 2,
  '33018': 2,
  '33019': 2,
  '33020': 2,
  '33022': 4,
  '33024': 2,
  '33025': 2,
  '33026': 3,
  '33029': 3,
  '33030': 4,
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
  '33012-2-1': 'Stittsville',
  '33012-2-2': 'Kanata S',
  '33012-3-1': 'Stittsville',
  '33012-3-2': 'Blackstone',
  '33012-3-3': 'Kanata S',
  '33012-1': 'Stittsville',
  '33012-2': 'Blackstone',
  '33012-3': 'Kanata S',

  // 33014
  '33014': 'Barrhaven',
  '33014-3-1': 'Barrhaven E',
  '33014-3-2': 'Barrhaven M',
  '33014-3-3': 'Barrhaven W',
  '33014-4-1': 'Barrhaven E',
  '33014-4-2': 'Stonebridge',
  '33014-4-3': 'Barrhaven W',
  '33014-4-4': 'Barrhaven M',
  '33014-1': 'Barrhaven E',
  '33014-2': 'Stonebridge',
  '33014-3': 'Barrhaven W',
  '33014-4': 'Barrhaven M',
  '33014-5': 'Barrhaven M',

  // 33015
  '33015': 'Riverside South & Manotick',
  '33015-2-1': 'Old Barrhaven',
  '33015-2-2': 'Riverside South',
  '33015-3-1': 'Old Barrhaven',
  '33015-3-2': 'Riverside South',
  '33015-3-3': 'Hearts Desire',
  '33015-1': 'Old Barrhaven',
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
  '33020-2-1': 'Aylmer W',
  '33020-2-2': 'Aylmer E',
  '33020-1': 'Aylmer W',
  '33020-2': 'Aylmer E',

  // 33022
  '33022-1': 'Gatineau W',
  '33022-2': 'Gatineau SW',
  '33022-3': 'Gatineau M',
  '33022-4': 'Gatineau E',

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
  '33050-1': 'Brockville',
  '33050-2': 'Arnprior',
  '33050-3': 'Carleton Place',

  // 33055
  '33055-1': 'Renfrew',
  '33055-2': 'Perth',
  '33055-3': 'R-G',
  '33055-4': 'M-M-R-E',

  // 按邮编的新分区（2026-12-30）：平常那种分法名字照旧，这里是其余分法
  '33014-2-1': 'Barrhaven E', '33014-2-2': 'Barrhaven W',
  '33014-5-1': 'Barrhaven M', '33014-5-2': 'Barrhaven E', '33014-5-3': 'Barrhaven SW', '33014-5-4': 'Stonebridge', '33014-5-5': 'Barrhaven NW',
  '33017-4-1': 'Orleans W', '33017-4-2': 'Chapel Hill', '33017-4-3': 'Orleans N', '33017-4-4': 'Orleans M',
  '33018-3-1': 'Orleans E', '33018-3-2': 'Orleans M', '33018-3-3': 'Orleans E M',
  '33018-4-1': 'Orleans E S', '33018-4-2': 'Orleans E M', '33018-4-3': 'Orleans M', '33018-4-4': 'Orleans E N',
  '33018-5-1': 'Orleans E S', '33018-5-2': 'Orleans E M', '33018-5-3': 'Orleans E NE', '33018-5-4': 'Orleans M', '33018-5-5': 'Orleans E N',
  '33019-4-1': 'Hull', '33019-4-2': 'Plateau', '33019-4-3': 'Chelsea', '33019-4-4': 'Hull M',
  '33020-3-1': 'Aylmer W', '33020-3-2': 'Aylmer N', '33020-3-3': 'Aylmer E',
  '33020-4-1': 'Aylmer W', '33020-4-2': 'Aylmer S', '33020-4-3': 'Aylmer N', '33020-4-4': 'Aylmer E',
  '33022-2-1': 'Gatineau W', '33022-2-2': 'Gatineau E',
  '33022-3-1': 'Gatineau W', '33022-3-2': 'Gatineau M', '33022-3-3': 'Gatineau E',
  '33022-4-1': 'Gatineau W', '33022-4-2': 'Gatineau SW', '33022-4-3': 'Gatineau M', '33022-4-4': 'Gatineau E',
  '33022-5-1': 'Gatineau W', '33022-5-2': 'Gatineau SW', '33022-5-3': 'Gatineau M', '33022-5-4': 'Gatineau ME', '33022-5-5': 'Gatineau E',
  '33024-3-1': 'Alta Vista E', '33024-3-2': 'Alta Vista W', '33024-3-3': 'Gloucester',
  '33024-4-1': 'Alta Vista E', '33024-4-2': 'Alta Vista W', '33024-4-3': 'Gloucester S', '33024-4-4': 'Gloucester N',
  '33025-3-1': 'Vanier E', '33025-3-2': 'Rockcliffe', '33025-3-3': 'Vanier N',
  '33025-4-1': 'Vanier S', '33025-4-2': 'Vanier E', '33025-4-3': 'Vanier M', '33025-4-4': 'Rockcliffe',
  '33026-2-1': 'Glebe+CT', '33026-2-2': 'DT+Sandyhill',
  '33026-4-1': 'Sandyhill', '33026-4-2': 'DT+CT', '33026-4-3': 'Glebe+CT', '33026-4-4': 'Downtown M',
  '33029-2-1': 'Nepean N', '33029-2-2': 'Nepean S',
  '33029-4-1': 'Nepean N', '33029-4-2': 'Nepean E', '33029-4-3': 'Nepean M', '33029-4-4': 'Nepean S',
  '33030-2-1': 'Bayshore', '33030-2-2': 'Westboro',
  '33030-3-1': 'Bayshore', '33030-3-2': 'Britannia', '33030-3-3': 'Westboro',
  '33034-2-1': 'Hunt Club N', '33034-2-2': 'Findlay+Riverside S',
  '33034-4-1': 'Findlay', '33034-4-2': 'Hunt Club', '33034-4-3': 'Hunt Club M', '33034-4-4': 'Riverside South',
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
  '5750',  // Tyus
  '12412', // Grim — part-time
  '14214', // MO（NB 里显示的名字，原来写 Belkacemi） — part-time
];

export interface DriverRegistryEntry {
  name: string;
  group: string;
  maxCapacity?: number;
  /** NB 后台里的司机号。代码里已经对好的（NB_IDS）不用填，填了的优先 */
  nbId?: string;
  /** NB 后台里登记的全名，用来核对中介报的名字。只从粘贴的总表来，不写进代码 */
  nbName?: string;
  /** Set when the entry was changed in the Drivers screen — UI edits then win over code defaults. */
  edited?: boolean;
  /** Provisional driver from broker feedback / manual splits — pending approval into the roster. */
  temp?: boolean;
}

export interface DriverRegistry {
  [id: string]: DriverRegistryEntry;
}

/** 飞单（位置不对、测试单，排线时先摘出来的）都派给谁：Lin。书签从 src/data/defaults.json 读，那里跟着改 */
export const STRAY_TO = '90005';

/** 中介在 NB 里的主号，名下司机是主号后面加三位。还不知道哪个司机时先记主号，消息里写 TBD */
export const NB_TEAMS: Record<string, string> = { Kaneza: '90001', Alawi: '90002', Chris: '90003', Alain: '90004', Parfait: '90017' };

/** UniUni 司机号 → NB 司机号，按「YOW NB 司机号总表」（2026-12-30）对的，名册里手填的优先 */
export const NB_IDS: Record<string, string> = {
  '6752': '90007', '5528': '90008', '14214': '90010', '2566': '90011', '19492': '90012', '13955': '90015', '12699': '90016',
  '18843': '90018', '5267': '90019', '13952': '90020', '3978': '90021', '5847': '90022', '18844': '90023', '12412': '90024',
  '4030': '90025', '3261': '90026', '13454': '90027', '5750': '90028', '2218': '30880',
  '13456': '90006', '12572': '90009', '32108': '90004006',
};

/** Splits a registry into approved roster entries and provisional (temp) ones. */
export function partitionRegistry(registry: DriverRegistry): { permanent: DriverRegistry; temp: DriverRegistry } {
  const permanent: DriverRegistry = {};
  const temp: DriverRegistry = {};
  for (const [id, d] of Object.entries(registry)) {
    if (d.temp) temp[id] = d; else permanent[id] = d;
  }
  return { permanent, temp };
}

/** 没有口令时传上云的名册：中介司机的真名换成「Alawi Team」，NB 全名去掉。云端没加密就谁都能读 */
export const withoutNames = (registry: DriverRegistry): DriverRegistry => Object.fromEntries(Object.entries(registry).map(([id, { nbName: _, ...d }]) =>
  [id, AGENCIES.includes(d.group) && NB_TEAMS[d.group] !== id ? { ...d, name: `${d.group} Team` } : d]));
/** 表里中介子账号的真名也一样，不带口令就不上云 */
export const rowsWithoutNames = (routes: RouteData[]): RouteData[] => routes.map(r => (NB_TEAMS[r.driverGroup ?? ''] && r.driverId !== NB_TEAMS[r.driverGroup!] ? { ...r, driverName: `${r.driverGroup} Team`, driver: `${r.driverGroup} Team` } : r));
/** 云端来的名册盖到本机的上面：本机知道真名的，不被「Alawi Team」冲掉 */
export const keepNames = (incoming: DriverRegistry, local: DriverRegistry): DriverRegistry => Object.fromEntries(Object.entries(incoming).map(([id, d]) => {
  const mine = local[id];
  return [id, mine ? { ...d, name: / Team$/.test(d.name) ? mine.name : d.name, ...(d.nbName ?? mine.nbName ? { nbName: d.nbName ?? mine.nbName } : {}) } : d];
}));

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
    '5750': { name: 'Tyus', group: 'Company' },
    '12412': { name: 'Grim', group: 'Company' },
    '14214': { name: 'MO', group: 'Company' },
    // 中介主号
    ...Object.fromEntries(Object.entries(NB_TEAMS).map(([group, id]) => [id, { name: group, group }])),
  // 下面是中介司机的 UniUni 号。NB 里用不到，留着是为了认出中介报错了号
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

/**
 * 「线-分几段」→ 从 1 区起每段默认给谁。个人司机写 UniUni 号，中介写名字，'' = 每次现定。
 * 当天谁请假、怎么换，Lin 说了算，这里只是起点。
 * 照 Lin 2026-12-30 发的老默认表。三处不一样：Nabil 不排，14 线他那段给 Alain；17-2 表上是 Yousouf，他还没有 NB 号、派不了，先给 Alain，
 * 有号了就换回 '6074'；12-2 表上是 Wesam，名册里已经离职，空着。20 线按地方给：西边（1 区）Chris，东边（2 区）Alawi。
 */
export const DEFAULT_DRIVERS: Record<string, string[]> = {
  '33011-2': ['19492', '3261'],
  '33011-3': ['19492', '3261', ''],
  '33011-4': ['19492', '3261', '', 'Alawi'],
  '33012-3': ['4574', '', '13454'],
  '33014-3': ['5528', 'Alain', '13952'],
  '33014-4': ['5528', 'Alain', '13952', ''],
  '33014-5': ['12699', '5528', '13456', 'Alain', '13952'],
  '33015-2': ['12699', '13456'],
  '33015-3': ['12699', '13456', 'Alain'],
  '33017-2': ['12572', 'Alain'],
  '33017-3': ['12572', 'Alain', 'Alain'],
  '33018-2': ['Alawi', 'Parfait'],
  '33019-2': ['5267', '18844'],
  '33019-3': ['5267', '18844', 'Alawi'],
  '33019-4': ['5267', '18844', 'Alawi', 'Chris'],
  '33020-2': ['Chris', 'Alawi'],
  '33022-4': ['Kaneza', 'Kaneza', 'Kaneza', 'Kaneza'],
  '33024-2': ['Kaneza', 'Kaneza'],
  '33024-3': ['Kaneza', 'Kaneza', 'Kaneza'],
  '33025-2': ['2566', 'Parfait'],
  '33026-3': ['Kaneza', '18843', '12412'],
  '33029-3': ['Alain', 'Alain', 'Alain'],
  '33030-3': ['6752', '5847', '2218'],
  '33030-4': ['6752', '5847', 'Alain', '2218'],
  '33034-3': ['3978', '4030', '13955'],
  '33045-3': ['Kaneza', 'Kaneza', 'Kaneza'],
  '33050-3': ['Alain', 'Chris', 'Alawi'],
  '33055-4': ['Chris', 'Alawi', 'Alain', 'Alain'],
};

/** "33014-3-1" → 默认司机的名册号；中介就是主号 */
export const PLACEHOLDER_MAPPING: Record<string, string> = Object.fromEntries(
  Object.entries(DEFAULT_DRIVERS).flatMap(([line, who]) => who.map((w, i) => [`${line}-${i + 1}`, NB_TEAMS[w] ?? w]).filter(([, id]) => id)),
);

export function getDefaultTimeSlot(baseRoute: string, dateStr: string): string {
  return DEFAULT_TIME_SLOTS[baseRoute] || '08:00 AM';
}

/** 渥太华现在几点、几号 */
function ottawaNow(now: Date): { y: number; m: number; d: number; hour: number } {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Toronto', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' }).formatToParts(now);
  const v = (type: string) => Number(parts.find(p => p.type === type)?.value);
  return { y: v('year'), m: v('month'), d: v('day'), hour: v('hour') };
}
const mdy = (y: number, m: number, d: number) => {
  const x = new Date(Date.UTC(y, m - 1, d));
  return `${String(x.getUTCMonth() + 1).padStart(2, '0')}/${String(x.getUTCDate()).padStart(2, '0')}/${x.getUTCFullYear()}`;
};

/** 早上 6 点司机取货，6 点前还在排的就是当天的班 */
const NEW_DAY_HOUR = 6;
/** 现在正在排哪天的班：晚上排明天的；过了半夜还没排完，排的是当天早上的 */
export function getDispatchDateString(now: Date = new Date()): string {
  const { y, m, d, hour } = ottawaNow(now);
  return mdy(y, m, hour < NEW_DAY_HOUR ? d : d + 1);
}

/** NB 批次号里写的是前一天：THIRD202612231200 是 12/24 的班 */
export function findBatch(text: string): { batchId: string; date: string } | null {
  const m = text.match(/\b(?:FIRST|SECOND|THIRD|FOURTH|FIFTH)(20\d\d)(\d\d)(\d\d)\d{4}\b/) ?? text.match(/\bYOWSBT(20\d\d)(\d\d)(\d\d)\d{3}\b/);
  return m ? { batchId: m[0], date: mdy(+m[1], +m[2], +m[3] + 1) } : null;
}

/** 这张表本来是哪天的：看批次号，不看人改过的日期。认是不是同一张表都用它 */
export const boardDay = (b: BatchInfo): string => findBatch(b.batchId)?.date ?? b.day ?? b.date;
const sortable = (d: string) => (isDate(d) ? d.replace(/(..)\/(..)\/(....)/, '$3$1$2') : '');
/** 群消息里的日期写法：12/28/2026 */
export const isDate = (d: string): boolean => /^(0[1-9]|1[0-2])\/(0[1-9]|[12]\d|3[01])\/20\d\d$/.test(d);
/** 排 day 的班时，这张表还算不算数。顺延过的，从原来那天到上班那天都算 */
export function boardCovers(b: BatchInfo, day: string): boolean {
  const from = boardDay(b);
  return day === from || (sortable(day) > sortable(from) && sortable(day) <= sortable(b.date));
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
