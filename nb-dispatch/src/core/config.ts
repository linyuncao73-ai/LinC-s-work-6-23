import zones from '../data/zones.json';
import lines from '../data/lines.json';
import type { LatLng, Ring } from './geo';

export interface TemplateSub { rings: Ring[]; start: LatLng; end: LatLng }
export const ROUTE_RINGS = zones.routes as unknown as Record<string, Ring[]>;
export const TEMPLATES = zones.templates as unknown as Record<string, TemplateSub[]>;
export const ROUTES = Object.keys(ROUTE_RINGS).sort();

/** 一条线拆成 k 人时在 NB 里的跑法。由 scripts/build-lines.py 生成 */
export interface LineInfo {
  /** 每个子区通常占整条线的比例 */
  share: number[];
  /** 从起点到终点，依次经过哪个子区（从 1 数） */
  order: number[];
  /** 均分和按比例切差不多，默认用均分（NB 里点一下就好） */
  even: boolean;
  start: LatLng; end: LatLng;
  /** 切完大约有多少件还在原来的分区里 */
  match: number;
}
export const LINES = lines as unknown as Record<string, LineInfo>;

export const ROUTE_NAMES: Record<string, string> = {
  '33011': 'Kanata North', '33012': 'Kanata South', '33014': 'Barrhaven', '33015': 'Riverside South / Manotick',
  '33017': 'Orleans West', '33018': 'Orleans East', '33019': 'Hull / Plateau', '33020': 'Aylmer', '33022': 'Gatineau',
  '33024': 'Gloucester', '33025': 'Vanier', '33026': 'Downtown', '33029': 'Nepean East', '33030': 'Nepean West',
  '33034': 'Hunt Club', '33045': 'Cornwall / Rockland', '33050': 'Brockville / Arnprior', '33055': 'Renfrew / Perth',
};
/** 远郊线，直线排序会穿田过河，用走路网的算法 */
export const FAR = ['33045', '33050', '33055'];
