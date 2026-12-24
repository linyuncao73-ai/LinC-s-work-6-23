import { describe, expect, it } from 'vitest';
import { applyFeedbackOps, collectUnknownDrivers, parseReply, replyProblems, sameName, type CandidateRoute } from '../src/services/feedbackParser';
import { INITIAL_DRIVER_REGISTRY, type DriverRegistry, type RouteData } from '../src/types';

const row = (routeNum: string, driverId: string, driverGroup: string, orderVolume = 100): RouteData =>
  ({ id: routeNum, routeNum, driverId, driverGroup, driverName: driverGroup, driver: '', orderVolume, routeLocation: '', timeSlot: '', scanId: '' });
const board = [
  row('33014-3-1', '5528', 'Company', 116), row('33014-3-2', '6725', 'Company', 117), row('33014-3-3', '13952', 'Company', 116),
  row('33017-2-1', '90004', 'Alain'), row('33017-2-2', '90004', 'Alain'),
  row('33018-2-1', '90002', 'Alawi', 143), row('33018-2-2', '90017', 'Parfait', 159),
  row('33020-2-1', '90002', 'Alawi'), row('33020-2-2', '90003', 'Chris'),
];
const cand: CandidateRoute[] = board.map(r => ({ routeNum: r.routeNum, orderVolume: r.orderVolume, driverId: r.driverId!, driverGroup: r.driverGroup! }));
const reg: DriverRegistry = { ...INITIAL_DRIVER_REGISTRY, '90002001': { name: 'Adam Test', group: 'Alawi' }, '90017003': { name: 'Carl Test', group: 'Parfait', nbName: 'Carl Test' } };
const read = (t: string) => parseReply(t, cand);
const flat = (t: string) => read(t).ops.map(o => `${o.routeNum}: ${o.segments.map(s => `${s.driverId}${s.name ? ` ${s.name}` : ''}${s.volume ? ` x${s.volume}` : ''}`).join(' + ')}`);

describe('NB 回复：线、号、名字，几种写法', () => {
  it.each([
    '18-1 90002001 Adam',
    '18-1: 90002001 Adam',
    '18-1 Adam 90002001',
    '90002001 Adam 18-1',
    'Adam 90002001 - 18-1',
    '#33018-1NB 90002001 Adam',
    '33018 - 1 NB   Adam   90002001',
    '33018-2-1 90002001 Adam',
    '• 90002001 - Adam @ 06:00 AM (#33018-1NB) [Orleans E K4A] [1-143] [143]',
    '[10:33 p.m., 2026-12-23] Alawi: 18-1 Adam 90002001',
    '12/23/26, 10:33 PM - Alawi: 18-1 Adam 90002001',
    '18-1\nAdam 90002001',
    '18-1\n90002001 Adam\n\nthanks',
    'Adam 90002001\n18-1',
    'Route 18-1 driver Adam ID 90002001',
    '18-1 90002001 Adam\n18-1 90002001 Adam',
  ])('%s', text => { const r = read(text); expect(flat(text)).toEqual(['33018-2-1: 90002001 Adam']); expect(r.skipped).toEqual([]); });

  it('一次报几条线，一个人跑两条', () => {
    expect(flat('17-1 90004001 Eric\n17-2 90004002 Frank')).toEqual(['33017-2-1: 90004001 Eric', '33017-2-2: 90004002 Frank']);
    expect(flat('17-1, 17-2 90004001 Eric')).toEqual(['33017-2-1: 90004001 Eric', '33017-2-2: 90004001 Eric']);
    expect(flat('90004001 Eric\n17-1\n17-2')).toEqual(['33017-2-1: 90004001 Eric', '33017-2-2: 90004001 Eric']);
    expect(flat('17-1\n90004001 Eric\n17-2\n90004002 Frank')).toEqual(['33017-2-1: 90004001 Eric', '33017-2-2: 90004002 Frank']);
  });
  it('一段拆给几个人', () => {
    expect(flat('18-2 90017003 (1-80), 90017004 (81-159)')).toEqual(['33018-2-2: 90017003 x80 + 90017004 x79']);
    expect(flat('18-2 90017003 Carl 80 pkgs / 90017004 Gina 79 pkgs')).toEqual(['33018-2-2: 90017003 Carl x80 + 90017004 Gina x79']);
    expect(flat('18-2 90017003 #80\n18-2.1 90017004 #79')).toEqual(['33018-2-2: 90017003 x80 + 90017004 x79']);
    expect(flat('• 90002001 @ 06:00 AM (#33018-1NB) [Orleans E] [100]\n• 90002003 @ 06:00 AM (#33018-1NB) [Orleans E] [43]')).toEqual(['33018-2-1: 90002001 x100 + 90002003 x43']);
  });
  it('电话号码、日期、时间不会当成司机号或线', () => {
    expect(flat('18-1 90002001 Adam 613-555-0188')).toEqual(['33018-2-1: 90002001 Adam']);
    expect(flat('12/24/2026 6:00 AM 18-1 90002001 Adam')).toEqual(['33018-2-1: 90002001 Adam']);
  });
  it('个人司机的号也认', () => { expect(flat('14-2 90010 Belkacemi\n14-3 30880')).toEqual(['33014-3-2: 90010 Belkacemi', '33014-3-3: 30880']); });

  it('没用上的行都列出来，不悄悄丢掉', () => {
    const why = (t: string) => read(t).skipped.map(s => s.why);
    expect(why('18-1 Adam')).toEqual(['没报司机号']);
    expect(why('18-1\n20-1 90002001 Adam')).toEqual(['没报司机号']);
    expect(why('90002001 Adam')).toEqual(['没写是哪条线']);
    expect(why('19-1 90002001 Adam')).toEqual(['表里没有 19-1 这一段']);
    expect(why('my new driver is 90002')).toEqual(['没写是哪条线']);
    expect(why('ok thanks\nsee you tomorrow 5:30')).toEqual([]);
  });
  it('把我们自己的消息整条贴回来：TBD 的算没报，其余照读', () => {
    const r = read(`*ALAWI* | 12/24/2026 | THIRD202612231200

📍 *8218*
• 90002001 @ 06:00 AM (#33018-1NB) [Orleans E] [1-143] [143]

📍 *8220*
• TBD @ 06:00 AM (#33020-1NB) [Aylmer E] [1-100] [100]

*Sum:* 2 Routes / 243 items

Tomorrow's NB routes. Please send me the driver name and NB driver ID for each route, thanks`);
    expect(r.ops.map(o => o.routeNum)).toEqual(['33018-2-1']);
    expect(r.skipped.map(s => s.why)).toEqual(['没报司机号']);
  });
});

describe('要先问清楚的', () => {
  const problems = (t: string) => read(t).ops.flatMap(o => replyProblems(o, board, reg)).join('|');
  it('没问题的不拦', () => {
    expect(problems('18-1 90002001 Adam')).toBe('');
    expect(problems('18-1 90002007 Bilal')).toBe(''); // 名册里没有，但号段是这家的
    expect(problems('18-2 90017003 (1-80), 90017004 (81-159)')).toBe('');
  });
  it.each([
    ['18-2 90002001 Adam', /90002001 是 Alawi 的司机，这段是分给 Parfait 的/],
    ['14-1 90002001 Adam', /这段是分给 Company 的/],
    ['18-1 90002', /Alawi 的主号/],
    ['18-1 90002001 Carl', /名册里是 Adam Test，回复写的是 Carl/],
    ['15165 18-1', /UniUni 的号/],
    ['77777 18-1', /不像 NB 司机号/],
    ['18-1 90002001 Adam\n18-1 90002002 Hugo', /报了 2 个人/],
  ])('%s', (text, why) => { expect(problems(text)).toMatch(why); });
  it('名字拼写差一点不算错', () => {
    expect(sameName('Adriam Smitson', 'Adrian Smithson')).toBe(true); expect(sameName('Helene', 'Hélène Exemple')).toBe(true);
    expect(sameName('Steve', 'Peter Exemple')).toBe(false); expect(sameName('', 'Steve')).toBe(true);
  });
});

describe('套用到表上', () => {
  it('新司机按号的前五位归队，用回复里的名字', () => {
    const { ops } = read('18-1 90002007 Bilal\n18-2 90017003 Carl');
    expect(collectUnknownDrivers(ops, board, reg)).toEqual([{ id: '90002007', group: 'Alawi', name: 'Bilal' }]);
    const out = applyFeedbackOps(board, ops, reg).routes;
    expect(out.find(r => r.routeNum === '33018-2-1')).toMatchObject({ driverId: '90002007', driverName: 'Bilal', driverGroup: 'Alawi', orderVolume: 143 });
    expect(out.find(r => r.routeNum === '33018-2-2')).toMatchObject({ driverId: '90017003', driverName: 'Carl Test', driverGroup: 'Parfait', orderVolume: 159 });
  });
  it('报个人司机的 NB 号，换成名册里的那个人', () => {
    const out = applyFeedbackOps(board, read('14-2 90010').ops, reg).routes;
    expect(out.find(r => r.routeNum === '33014-3-2')).toMatchObject({ driverId: '14214', driverName: 'Belkacemi', driverGroup: 'Company' });
  });
});
