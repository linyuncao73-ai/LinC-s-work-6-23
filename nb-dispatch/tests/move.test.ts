import { describe, expect, it } from 'vitest';
import raw from '../helper/core.js?raw';

// 书签里跑的就是这份源码，这里直接拿来测
const C = new Function(`${raw}; return NBCore`)();
let made = 0;
/** 一个规划号：[线, 从, 到] 一段一段写。without 是已经送掉的号 */
const plan = (parts: [string, number, number][], without: number[] = []) => ({ planName: `RP${++made}`, customerOrders: parts.flatMap(([no, a, b]) => Array.from({ length: b - a + 1 }, (_, i) => a + i).filter(n => !without.includes(n)).map(n => ({ routeNumber: no, deliveryOrderSortNo: String(n), entrustedOrderNumber: `N${made}-${no}-${n}`, id: `${made}${no}${n}` })).reverse()) });
const who = (driverNum: number, ...p: ReturnType<typeof plan>[]) => ({ driverNum, name: `司机${driverNum}`, driverRoutePlans: p });
const choose = (list: any, id: string, text: string, more = {}) => C.chooseMove(list, id, { ...C.parseWant(text), ...more });
const tags = (r: any) => [r.ask, ...(r.opts || []).map((o: any) => `${o.no} ${o.nums.join(',')} ${o.n}`)];

describe('转几单：「哪几号」怎么写都认', () => {
  it('一段、几段、一单、写明哪条线、全部', () => {
    for (const x of ['30-50', ' 30 – 50 ', '30到50', '３０－５０', '30~50', '30 to 50', '#30-#50', '30号到50号', '30-50 单']) expect(C.parseWant(x), x).toEqual({ no: '', spans: [[30, 50]] });
    expect(C.parseWant('30-50，62、70到75')).toEqual({ no: '', spans: [[30, 50], [62, 62], [70, 75]] }); expect(C.parseWant('7')).toEqual({ no: '', spans: [[7, 7]] });
    for (const x of ['33017 30-50', '33017的30-50', '#33017：30-50', '33017-2NB 30-50']) expect(C.parseWant(x), x).toEqual({ no: '33017', spans: [[30, 50]] });
    expect(C.parseWant('')).toEqual({ no: '', spans: null }); expect(C.parseWant('33017')).toEqual({ no: '33017', spans: null }); expect(C.parseWant('全部')).toMatchObject({ no: '', all: true }); expect(C.parseWant('33017 整条')).toMatchObject({ no: '33017', all: true });
  });
  it('写错的不认，不硬猜', () => { for (const x of ['50-30', '0-5', 'abc', '30-', '30-50-60', '3.5', '30 50', '30-50 62']) expect(C.parseWant(x), x).toBeNull(); });
});

describe('转几单：一句话贴进来', () => {
  const read = (t: string) => { const m = C.parseMove(t); return m && [m.id, m.span, m.to]; };
  it('中文、英文、哪个号在前都认', () => {
    for (const t of ['90005 30-50 90003', '从 90005 转 30-50 给 90003', '30-50 from 90005 to 90003', 'give 90003 30-50 from 90005', '90005→90003 30-50', '90005,90003,30-50', 'please move 30-50 to 90003 from Someone (90005), thanks']) expect(read(t), t).toEqual(['90005', '30-50', '90003']);
    expect(read('33017 90005 30-50 90003')).toEqual(['90005', '33017 30-50', '90003']); expect(read('90004001 的 12到20 转给 90002010')).toEqual(['90004001', '12到20', '90002010']); expect(read('30880 5-9，12 90007')).toEqual(['30880', '5-9,12', '90007']);
  });
  it('缺一样也收，只有一样就当普通粘贴', () => {
    expect(read('90005 30-50')).toEqual(['90005', '30-50', '']); expect(read('move 30-50 to 90003')).toEqual(['', '30-50', '90003']); expect(read('90005 90003')).toEqual(['90005', '', '90003']);
    for (const t of ['90005', '30-50', '33017 30-50', '', 'hello', '613-555-0199', 'N26G0X0000001']) expect(read(t), t).toBeNull();
  });
  it('线号不当成司机号，号段里的数也不会', () => { expect(read('33014 90005 1-20 to 90021')).toEqual(['90005', '33014 1-20', '90021']); });
});

describe('转几单：挑哪几单', () => {
  it('一个规划号里都有，就是它。别的城市的单不算', () => {
    const r = choose([who(90005, plan([['33017', 1, 116], ['55001', 30, 50]]))], '90005', '30-50');
    expect(r.hit).toMatchObject({ no: '33017', lo: 1, hi: 116, n: 116, nums: ['30-50'] }); expect(r.hit.want).toHaveLength(21); expect(r.hit.all).toHaveLength(137); expect(r.miss).toEqual([]);
    expect(choose([who(90005, plan([['33017', 1, 116]]))], '90005', '30-50，62').hit.nums).toEqual(['30-50', '62']);
  });
  it('有几单已经不在他名下：剩下的照给，少的列出来', () => {
    const r = choose([who(90005, plan([['33017', 1, 116]], [31, 32, 40]))], '90005', '30-50'); expect(r.hit.nums).toEqual(['30', '33-39', '41-50']); expect(r.miss).toEqual([31, 32, 40]);
  });
  it('名下没单、没有这几号：说清楚他有什么', () => {
    const list = [who(90005, plan([['33017', 1, 40]])), who(90006, plan([['55001', 1, 9]]))];
    expect(choose(list, '90003', '30-50')).toMatchObject({ ask: 'none', parts: [] }); expect(choose(list, '90006', '1-5').ask).toBe('none');
    expect(choose(list, '90005', '60-70')).toMatchObject({ ask: 'miss', parts: [{ no: '33017', lo: 1, hi: 40 }] }); expect(choose(list, '90005', '33014 1-5')).toMatchObject({ ask: 'miss', parts: [{ no: '33017' }] });
  });
  it('中介的单可能在大号上，也可能已经转给他家的人：没找到时说在谁那里', () => {
    const list = [who(90002, plan([['33018', 144, 302]])), who(90002001, plan([['33018', 1, 143]])), who(90003, plan([['33018', 303, 320]]))];
    expect(choose(list, '90002', '30-50')).toMatchObject({ ask: 'count' }); expect(choose(list, '90002', '33018 1-200')).toMatchObject({ hit: { nums: ['144-200'] } });
    expect(choose([list[1], list[2]], '90002', '30-50')).toMatchObject({ ask: 'none', kin: ['90002001'] }); expect(choose(list, '90002001', '150-160')).toMatchObject({ ask: 'miss', kin: ['90002'] }); expect(choose(list, '90003', '33014 1-5')).toMatchObject({ ask: 'miss', kin: [] }); expect(choose(list, '90002', '30-50').kin).toEqual(['90002001']);
  });
  it('几条线都有：让人点。写明了线就不用问；点了哪个就是哪个', () => {
    const list = [who(90005, plan([['33017', 1, 80]]), plan([['33014', 1, 45]]))], r = choose(list, '90005', '30-50');
    expect(tags(r)).toEqual(['lines', '33014 30-45 16', '33017 30-50 21']); expect(choose(list, '90005', '33017 30-50').hit.no).toBe('33017');
    const got = C.chooseMove(list, '90005', r.opts[0]); expect(got.hit.no).toBe('33014'); expect(got.miss).toEqual([46, 47, 48, 49, 50]);
  });
  it('分在两个规划号里：一段一段来，另一段的号不算缺', () => {
    const list = [who(90005, plan([['33017', 1, 40]]), plan([['33017', 41, 80]], [45]))], r = choose(list, '90005', '30-50'); expect(tags(r)).toEqual(['split', '33017 30-40 11', '33017 41-44,46-50 9']);
    const [a, b] = r.opts.map((o: any) => C.chooseMove(list, '90005', o)); expect([a.hit.nums, b.hit.nums]).toEqual([['30-40'], ['41-44', '46-50']]); expect([a.miss, b.miss]).toEqual([[45], [45]]);
  });
  it('没写哪几号：列出他名下每一段，整段转走也从这里点；写「全部」只有一段就直接来', () => {
    const list = [who(90005, plan([['33017', 1, 70]]), plan([['33014', 5, 9]])), who(90021, plan([['33034', 87, 160]]))];
    expect(tags(choose(list, '90005', ''))).toEqual(['whole', '33014 5-9 5', '33017 1-70 70']); expect(tags(choose(list, '90005', '33017'))).toEqual(['whole', '33017 1-70 70']); expect(tags(choose(list, '90005', '全部'))).toEqual(['all', '33014 5-9 5', '33017 1-70 70']);
    const r = choose(list, '90021', '全部'); expect(r.hit.want).toHaveLength(74); expect(r.miss).toEqual([]); expect(C.chooseMove(list, '90005', choose(list, '90005', '').opts[1]).hit.want).toHaveLength(70);
  });
  it('没有号的单，整段转时也带上', () => { const p = plan([['33017', 1, 3]]); (p.customerOrders[0] as any).deliveryOrderSortNo = null; expect(choose([who(90005, p)], '90005', '全部').hit.want).toHaveLength(3); });
  it('一个号上有两单，不知道是哪单就不勾', () => {
    const list = [who(90005, plan([['33017', 1, 40], ['33017', 8, 9]]))]; expect(choose(list, '90005', '5-10')).toMatchObject({ ask: 'dup', nums: ['8-9'] }); expect(choose(list, '90005', '20-30').hit.want).toHaveLength(11); expect(choose(list, '90005', '全部').hit.want).toHaveLength(42);
  });
});

describe('转几单：司机说的可能是他自己的第几单', () => {
  const first = who(90026, plan([['33014', 1, 116]]));
  it('他那段从 117 起，说 30-50：换算成 146-166 让人点', () => {
    const list = [first, who(90020, plan([['33014', 117, 233]]))], r = choose(list, '90020', '30-50'); expect(tags(r)).toEqual(['count', '33014 146-166 21']); expect(C.chooseMove(list, '90020', r.opts[0]).hit.nums).toEqual(['146-166']);
    expect(choose(list, '90020', '130-150').hit.nums).toEqual(['130-150']); expect(choose(list, '90020', '100-130').ask).not.toBe('count'); // 100-130 换算过去超出他那段
  });
  it('整条线的号也沾得上时，两种都列', () => { const list = [who(90026, plan([['33014', 1, 40]])), who(90020, plan([['33014', 41, 160]]))]; expect(tags(choose(list, '90020', '30-50'))).toEqual(['count', '33014 70-90 21', '33014 41-50 10']); });
  it('他那段从哪开始说不准，就不换算：前面几单可能是送掉了', () => {
    expect(choose([who(90026, plan([['33014', 1, 116]])), who(90020, plan([['33014', 117, 233]], [117, 118, 119]))], '90020', '30-50').ask).toBe('miss');
    expect(choose([who(90005, plan([['33014', 1, 5]])), who(90020, plan([['33014', 1, 80]], [1, 2, 3, 4, 5]))], '90020', '3-20').hit.nums).toEqual(['6-20']); // 前一号在飞单里，不作数
  });
});

describe('转完看结果', () => {
  it('都到了才算；有一单找不到就不说；没勾的也过去了数得出来', () => {
    const p = plan([['33017', 1, 10]]), ids = p.customerOrders.map(o => o.entrustedOrderNumber), at = (a: string[], b: string[]) => [who(90005, { ...p, customerOrders: p.customerOrders.filter(o => a.includes(o.entrustedOrderNumber)) }), who(90003, { ...p, customerOrders: p.customerOrders.filter(o => b.includes(o.entrustedOrderNumber)) })];
    expect(C.holders(at(ids, []), ids.slice(0, 3))).toEqual(['90005']); expect(C.holders(at(ids.slice(3), ids.slice(0, 3)), ids.slice(0, 3))).toEqual(['90003']); expect(C.holders(at(ids.slice(2), ids.slice(0, 2)), ids.slice(0, 3)).sort()).toEqual(['90003', '90005']); expect(C.holders(at(ids.slice(4), []), ids.slice(0, 5))).toEqual([]);
    expect(C.under(at([], ids), '90003', ids.slice(3))).toBe(7); expect(C.under(at(ids, []), '90003', ids)).toBe(0);
  });
});
