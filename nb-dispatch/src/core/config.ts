import zones from '../data/zones.json';
import type { LatLng, Ring } from './geo';

export interface TemplateSub { rings: Ring[]; start: LatLng; end: LatLng }
export const ROUTE_RINGS = zones.routes as unknown as Record<string, Ring[]>;
export const TEMPLATES = zones.templates as unknown as Record<string, TemplateSub[]>;
export const ROUTES = Object.keys(ROUTE_RINGS).sort();

export type Team = 'Company' | 'Alain' | 'Alawi' | 'Kaneza' | 'Parfait' | 'Chris' | 'Ammar' | 'Unassigned';
export const DSPS: Team[] = ['Alain', 'Alawi', 'Kaneza', 'Parfait', 'Chris', 'Ammar'];
/** 每家 DSP 的包裹占比红线 */
export const DSP_LIMIT = 0.1;

export const DEFAULT_SPLITS: Record<string, number> = {
  '33011': 2, '33012': 3, '33014': 4, '33015': 3, '33017': 3, '33018': 2, '33019': 3, '33020': 2, '33022': 4,
  '33024': 2, '33025': 2, '33026': 3, '33029': 3, '33030': 4, '33034': 3, '33045': 3, '33050': 3, '33055': 4,
};

export const ROUTE_NAMES: Record<string, string> = {
  '33011': 'Kanata North', '33012': 'Kanata South', '33014': 'Barrhaven', '33015': 'Riverside South / Manotick',
  '33017': 'Orleans West', '33018': 'Orleans East', '33019': 'Hull / Plateau', '33020': 'Aylmer', '33022': 'Gatineau',
  '33024': 'Gloucester', '33025': 'Vanier', '33026': 'Downtown', '33029': 'Nepean East', '33030': 'Nepean West',
  '33034': 'Hunt Club', '33045': 'Cornwall / Rockland', '33050': 'Brockville / Arnprior', '33055': 'Renfrew / Perth',
};

const Z = (r: string, k: number, names: string[]) => names.map((n, i) => [`${r}-${k}-${i + 1}`, n] as const);
export const SUB_NAMES: Record<string, string> = Object.fromEntries([
  ...Z('33011', 2, ['Kanata N', 'Kanata M']),
  ...Z('33012', 3, ['Stittsville', 'Blackstone', 'Kanata S']),
  ...Z('33014', 3, ['Barrhaven E', 'Barrhaven M', 'Barrhaven W']),
  ...Z('33014', 4, ['Barrhaven E', 'Stonebridge', 'Barrhaven W', 'Barrhaven M']),
  ...Z('33015', 2, ['Old Barrhaven', 'Riverside South']),
  ...Z('33015', 3, ['Old Barrhaven', 'Riverside South', 'Hearts Desire']),
  ...Z('33017', 2, ['Orleans W', 'Orleans N']),
  ...Z('33017', 3, ['Orleans W', 'Chapel Hill', 'Orleans N']),
  ...Z('33018', 2, ['Orleans E', 'Orleans M']),
  ...Z('33019', 2, ['Hull', 'Plateau']),
  ...Z('33019', 3, ['Hull', 'Plateau', 'Chelsea']),
  ...Z('33020', 2, ['Aylmer E', 'Aylmer W']),
  ...Z('33022', 4, ['Gatineau W', 'Gatineau E', 'Gatineau M', 'Angers']),
  ...Z('33024', 2, ['Gloucester', 'Alta Vista']),
  ...Z('33025', 2, ['Vanier', 'Rockcliffe']),
  ...Z('33026', 3, ['Sandy Hill', 'DT + CT', 'Glebe + CT']),
  ...Z('33029', 3, ['Nepean E', 'Nepean M', 'Nepean N']),
  ...Z('33030', 4, ['Bayshore', 'Nepean W', 'Britannia', 'Westboro']),
  ...Z('33034', 3, ['Findlay', 'Hunt Club', 'Hunt Club M']),
  ...Z('33045', 3, ['Cornwall', 'V-L-C', 'Rockland']),
  ...Z('33050', 3, ['Brockville', 'Arnprior', 'Carleton Place']),
  ...Z('33055', 4, ['Renfrew', 'Perth', 'R-G', 'M-M-R-E']),
]);

/** 子线 → 默认司机，取自旧派单工具的 PLACEHOLDER_MAPPING（2026-09-16） */
const M = (r: string, k: number, ids: string[]) => ids.map((d, i) => [`${r}-${k}-${i + 1}`, d] as const);
export const DEFAULT_MAPPING: Record<string, string> = Object.fromEntries([
  ...M('33011', 2, ['19492', '4574']), ...M('33011', 3, ['19492', '4574', '13454']), ...M('33011', 4, ['19492', '4574', '13454', '15169']),
  ...M('33012', 3, ['3261', '6074', '13454']),
  ...M('33014', 3, ['5528', '6725', '13952']), ...M('33014', 4, ['5528', '6725', '13952', '27862']),
  ...M('33014', 5, ['12699', '5528', '13456', '6725', '13952']),
  ...M('33015', 2, ['12699', '13456']), ...M('33015', 3, ['12699', '13456', '18944']),
  ...M('33017', 2, ['12572', '19994']), ...M('33017', 3, ['12572', '19749', '19994']), ...M('33017', 4, ['12572', '3261', '19994', '19994']),
  ...M('33018', 2, ['15165', '29155']),
  ...M('33019', 2, ['5267', '18844']), ...M('33019', 3, ['5267', '18844', '15165']), ...M('33019', 4, ['5267', '18844', '15167', '30907']),
  ...M('33020', 2, ['15165', '30907']),
  ...M('33022', 4, ['20059', '4111', '7409', '12569']),
  ...M('33024', 2, ['2900', '2778']), ...M('33024', 3, ['2566', '2900', '2528']),
  ...M('33025', 2, ['2566', '29155']),
  ...M('33026', 3, ['2778', '18843', '16864']),
  ...M('33029', 3, ['18944', '19015', '19995']),
  ...M('33030', 3, ['6752', '5847', '2218']), ...M('33030', 4, ['6752', '5847', '2218', '27852']),
  ...M('33034', 3, ['3978', '4030', '13955']),
  ...M('33045', 3, ['4186', '2633', '3974']),
  ...M('33050', 3, ['19015', '30913', '15171']),
  ...M('33055', 4, ['20255', '15167', '18942', '18942']),
]);

export interface Driver { name: string; team: Team; cap?: number; nbId?: string }
const team = (t: Team, ids: string) => ids.split(' ').map(id => [id, { name: `${t} Team`, team: t }] as const);
export const DEFAULT_DRIVERS: Record<string, Driver> = {
  '19492': { name: 'Fath', team: 'Company', cap: 300 }, '4574': { name: 'Sijiang', team: 'Company', cap: 300 },
  '3261': { name: 'Sam', team: 'Company', cap: 280 }, '6074': { name: 'Yousouf', team: 'Company', cap: 300 },
  '13454': { name: 'Tajouri', team: 'Company', cap: 300 }, '5528': { name: 'Ben', team: 'Company', cap: 230 },
  '6725': { name: 'Nabil', team: 'Company', cap: 200 }, '13952': { name: 'Hamal', team: 'Company', cap: 300 },
  '12699': { name: 'Shebani', team: 'Company', cap: 250 }, '5267': { name: 'Julio', team: 'Company', cap: 200 },
  '18844': { name: 'Ismail', team: 'Company', cap: 250 }, '2566': { name: 'Chong', team: 'Company', cap: 300 },
  '18843': { name: 'Saiki', team: 'Company', cap: 300 }, '16864': { name: 'Pio', team: 'Company', cap: 200 },
  '6752': { name: 'Liban', team: 'Company', cap: 300 }, '5847': { name: 'Amin Abdi', team: 'Company', cap: 250 },
  '2218': { name: 'Abdikader', team: 'Company', cap: 300 }, '3978': { name: 'Saleh', team: 'Company', cap: 300 },
  '4030': { name: 'Hadi', team: 'Company', cap: 220 }, '13955': { name: 'Barkhad', team: 'Company', cap: 300 },
  '13456': { name: 'Ammar', team: 'Ammar', cap: 250 }, '12572': { name: 'Nada', team: 'Ammar', cap: 250 },
  ...Object.fromEntries([
    ...team('Alain', '18944 19015 18941 18942 19995 8230 19994 19016 19017 31703 19993 19997 18940 32108 18943 32097 32110 32111 32140'),
    ...team('Alawi', '15170 15171 15169 13800 15167 15172 15165 16169 15164 15168 15173 15174 15166'),
    ...team('Kaneza', '20059 4111 7409 12569 2900 2528 2778 4186 12589 2633 20061 19527 18926 3974 7411 18925 19524 19525 18922 19523 19526 20063 12243 3817 20060 31507 18923 18924'),
    ...team('Parfait', '5002471 27852 27881 29155 28704 29804 5002575'),
    ...team('Chris', '30907 20255 19749 19893 30913 23613 20135'),
  ]),
};

/** 偏远线押一天的门槛（含本数）。key 是默认拆分下的子线 */
export const HOLD_RULES = [
  { subs: ['33050-3-1'], label: 'Brockville', max: 120 },
  { subs: ['33050-3-3'], label: 'Carleton Place', max: 100 },
  { subs: ['33055-4-1'], label: 'Renfrew', max: 100 },
  { subs: ['33055-4-2'], label: 'Perth', max: 100 },
  { subs: ['33055-4-3', '33055-4-4'], label: '55-3 + 55-4', max: 150 },
];

/** 剪给中介少于这个数，中介一般不接 */
export const BROKER_MIN = 120;
