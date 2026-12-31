import { describe, expect, it } from 'vitest';
import { chaseText, groupMessages, sameAsk } from '../src/core/message';
import { driverFields } from '../src/core/nb';
import { isNbPeople, nameRows, takePeople } from '../src/core/roster';
import { applyFeedbackOps, applyReply, candidatesOf, findTeamMismatches, parseReply, replyProblems, type CandidateRoute } from '../src/services/feedbackParser';
import { INITIAL_DRIVER_REGISTRY, rowsWithoutNames, type DriverRegistry, type RouteData } from '../src/types';
import raw from '../helper/core.js?raw';

const C = new Function(`${raw}; return NBCore`)();
const NB = [{ driverNum: 90002, name: '\u200bAlawi Main' }, { driverNum: '90002001', name: 'Adam Test' }, { driverNum: '90002002', name: 'Bilal  Test' }, { driverNum: '90002003', name: 'Bilal Other' }, { driverNum: '90017003', name: 'Adam Third' }, { driverNum: '90008', name: 'Benoit Full' }, { driverNum: '20061', name: 'Montreal Man' }, { driverNum: '', name: 'x' }, { driverNum: '90009', name: '' }];
const text = C.peopleText(C.peopleOf(NB), '12-30b');
const row = (routeNum: string, driverId: string, driverGroup: string, orderVolume = 100): RouteData => ({ id: routeNum, routeNum, driverId, driverGroup, driverName: `${driverGroup} Team`, driver: '', orderVolume, routeLocation: '', timeSlot: '', scanId: '' });

describe('子账号名单从 NB 来', () => {
  const reg = takePeople(text, INITIAL_DRIVER_REGISTRY, []);
  it('只带渥太华的号，别的城市的不带', () => { expect(text.split('\n')).toEqual(['NB名单\t书签 12-30b', 'NB 司机号\t姓名', '90002\tAlawi Main', '90002001\tAdam Test', '90002002\tBilal Test', '90002003\tBilal Other', '90008\tBenoit Full', '90017003\tAdam Third']); expect(isNbPeople(text)).toBe(true); });
  it('子账号记到它主账号那家；主账号的名字不动；个人司机只补 NB 全名', () => {
    expect(reg['90002001']).toMatchObject({ name: 'Adam Test', group: 'Alawi', nbName: 'Adam Test' }); expect(reg['90017003'].group).toBe('Parfait'); expect(reg['90002']).toEqual(INITIAL_DRIVER_REGISTRY['90002']);
    expect(reg['5528']).toEqual({ ...INITIAL_DRIVER_REGISTRY['5528'], nbName: 'Benoit Full' }); expect(Object.keys(reg).length).toBe(Object.keys(INITIAL_DRIVER_REGISTRY).length + 4);
  });
  it('再来一遍一样的，还是原来那一份；人删掉的不加回来；还没转正的转正', () => {
    expect(takePeople(text, reg, [])).toBe(reg); expect(takePeople(text, INITIAL_DRIVER_REGISTRY, ['90002001'])['90002001']).toBeUndefined();
    expect(takePeople(text, { ...INITIAL_DRIVER_REGISTRY, '90002001': { name: 'Alawi Team', group: 'Alawi', temp: true } }, [])['90002001']).toMatchObject({ name: 'Adam Test', temp: undefined });
  });
  it('表上写着「Alawi Team」的换成真名；不带口令上云时真名去掉', () => {
    const rows = [row('33018-2-1', '90002001', 'Alawi'), row('33018-2-2', '90002', 'Alawi')], named = nameRows(rows, reg); expect(named.map(r => r.driverName)).toEqual(['Adam Test', 'Alawi Team']); expect(nameRows(named, reg)).toBe(named);
    expect(JSON.stringify(rowsWithoutNames([...named, { ...row('33014-3-1', '5528', 'Company'), driverName: 'Ben' }]))).not.toContain('Adam'); expect(rowsWithoutNames([{ ...row('33014-3-1', '5528', 'Company'), driverName: 'Ben' }])[0].driverName).toBe('Ben');
  });

  const board = [row('33018-2-1', '90002', 'Alawi', 143), row('33018-2-2', '90017', 'Parfait', 159), row('33020-2-1', '90002', 'Alawi'), row('33014-3-1', '5528', 'Company')];
  const cand: CandidateRoute[] = board.map(r => ({ routeNum: r.routeNum, orderVolume: r.orderVolume, driverId: r.driverId!, driverGroup: r.driverGroup! })), read = (t: string, c = cand) => parseReply(t, c, reg);
  it.each(['18-1 Adam', '18-1: Adam Test', 'Adam 18-1', '18-1\nAdam', '#33018-1NB - Adam', '[10:33 p.m., 2026-12-23] Alawi: 18-1 Adam', 'Route 18-1 driver ADAM', '18-1 Adam thanks'])('只回了名字：%s', t => {
    const r = read(t); expect(r.skipped).toEqual([]); expect(r.ops).toHaveLength(1); expect(r.ops[0].routeNum).toBe('33018-2-1'); expect(r.ops[0].segments).toMatchObject([{ driverId: '90002001', found: true, volume: null }]);
  });
  it('同一个名字，哪家的线就找哪家的人；一人两条、一行一条都行', () => {
    expect(read('18-2 Adam').ops[0].segments[0].driverId).toBe('90017003'); expect(read('18-1, 20-1 Adam').ops.map(o => o.segments[0].driverId)).toEqual(['90002001', '90002001']);
    expect(read('18-1 Adam\n20-1 90002003 Bilal').ops.map(o => [o.segments[0].driverId, !!o.segments[0].found])).toEqual([['90002001', true], ['90002003', false]]);
  });
  it('分不清就不猜，写明白差在哪', () => {
    const why = (t: string) => { const r = read(t); expect(r.ops).toEqual([]); return r.skipped.map(s => s.why); };
    expect(why('18-1 Bilal')).toEqual(['没报号，叫这个名字的有 2 个：Bilal Test 90002002、Bilal Other 90002003。问清楚是哪个']); expect(why('18-1 Adamo')).toEqual(['没报号，名字最像的是 Adam Test 90002001。问清楚']);
    expect(why('18-1 Zed')).toEqual(['没报号，Alawi 的名单里也没有这个名字']); expect(why('18-1 TBD')).toEqual(['没报司机号']); expect(why('18-1')).toEqual(['没报司机号']); expect(why('14-1 Adam')).toEqual(['没报司机号']); expect(why('18-1 Adam Bilal')).toEqual([expect.stringContaining('名字最像的是')]);
    expect(why('ok thanks\nsee you tomorrow')).toEqual([]);
  });
  it('公司的线剪了一截给中介：在那家里找', () => { expect(read('14-1.1 Adam', [{ ...cand[3], teams: ['Company', 'Parfait'] }]).ops[0].segments[0]).toMatchObject({ driverId: '90017003', partIdx: 1 }); });
  it('填到表上就是那个子账号', () => { expect(applyFeedbackOps(board, read('18-1 Adam').ops, reg).routes.find(r => r.routeNum === '33018-2-1')).toMatchObject({ driverId: '90002001', driverName: 'Adam Test', driverGroup: 'Alawi', orderVolume: 143 }); });

  it('他报了司机，不用再发给他；单数变了、换了线才重发', () => {
    const info = { date: '12/24/2026', batchId: 'THIRD202612231200' }, msg = (rs: RouteData[], team = 'Alawi') => groupMessages(rs, reg as DriverRegistry, info).find(m => m.team === team)!.text, set = (id: string, n?: number) => board.map(r => (r.id === '33018-2-1' ? { ...r, ...driverFields(id, reg), ...(n ? { orderVolume: n } : {}) } : r)), was = msg(board);
    const some = msg(set('90002001')); expect(some).not.toBe(was); expect(sameAsk(was, some)).toBe(true); expect(sameAsk(some, msg(set('90002002')))).toBe(true); expect(sameAsk(was, msg(set('90002', 120)))).toBe(false); expect(sameAsk(was, msg(set('90017')))).toBe(false);
    expect(sameAsk('*DISPATCH* | 1\n• 90008 - Ben (#33014-1NB)', '*DISPATCH* | 1\n• 90020 - Hamal (#33014-1NB)')).toBe(false);
  });
  it('催单只写还没报的', () => { expect(chaseText('Alawi', '12/24/2026', [{ zone: '33018-1NB', range: '1-143', n: 143 }, { zone: '33020-1NB', range: '', n: 100 }])).toBe('*ALAWI* | 12/24/2026\n\nStill waiting for a driver on:\n• #33018-1NB [1-143] [143]\n• #33020-1NB [100]\n\nPlease send me the driver name and NB driver ID for each route, thanks'); });
});

describe('换人：只说「谁换成谁」', () => {
  const reg = takePeople(text, INITIAL_DRIVER_REGISTRY, []), put = (r: RouteData, driverId: string, nbAssigned?: string): RouteData => ({ ...r, driverId, ...driverFields(driverId, reg), nbAssigned });
  // 18-1 Adam（NB 里也是他），18-2 Parfait 的 Adam，20-1 还在大号上，20-2 Bilal Test，14-1 公司的
  const board = [put(row('33018-2-1', '', 'Alawi', 143), '90002001', '90002001'), put(row('33018-2-2', '', 'Parfait', 159), '90017003', '90017'), put(row('33020-2-1', '', 'Alawi'), '90002', '90002'), put(row('33020-2-2', '', 'Alawi'), '90002002', ''), row('33014-3-1', '5528', 'Company')];
  const read = (t: string, b = board) => parseReply(t, candidatesOf(b), reg), said = (t: string, b = board) => { const r = read(t, b); return [...r.ops.map(o => `${o.routeNum} ${o.segments.map(s => s.driverId)}${o.ask ? ' ?' : ''}`), ...r.skipped.map(s => s.why)]; };

  it.each(['90002001 -> 90002003', '90002001 to 90002003', 'change 90002001 to 90002003', 'Please replace 90002001 with 90002003 Bilal', '90002003 instead of 90002001', '90002003 will replace 90002001', '90002001 replaced by 90002003', '90002001 换成 90002003', '把 90002001 换成 90002003', '90002003 替 90002001',
    '18-1 90002001 -> 90002003', '18-1: change 90002001 to 90002003', '[9:33 p.m., 2026-12-23] Alawi: 90002001 → 90002003 tomorrow', 'Hi, can you swap 90002001 for 90002003 please'])('自己找到他跑的那一段：%s', t => { expect(said(t)).toEqual(['33018-2-1 90002003']); });
  it('只写名字也行。同名的看是哪一家的、表上谁在跑', () => {
    const one = board.filter(r => r.routeNum !== '33018-2-2'); for (const t of ['Bilal Test -> Adam', 'change Bilal to Adam', 'Adam will replace Bilal', 'Adam instead of Bilal on 20-2', '20-2 Bilal to Adam', 'Bilal 换成 Adam']) expect(said(t, one)).toEqual(['33020-2-2 90002001']);
    expect(said('Adam -> 90002003')).toEqual(['叫 Adam 的有 2 个：90002001、90017003。问清楚是哪个']); expect(said('18-1 Adam -> 90002003')).toEqual(['叫 Adam 的有 2 个：90002001、90017003。问清楚是哪个']);
    expect(said('Adam -> Bilal', one)[0]).toMatch(/叫这个名字的有 2 个：Bilal Test 90002002、Bilal Other 90002003/); expect(said('Adam -> Zed', one)[0]).toMatch(/名单里也没有这个名字/);
  });
  it('从大号换成子账号；他跑两段又没说哪段，列出来等人勾', () => {
    expect(said('90002 -> 90002003')).toEqual(['33020-2-1 90002003']); const two = [...board.slice(0, 2), put(board[2], '90002001', '90002'), ...board.slice(3)];
    expect(said('90002001 -> 90002003', two)).toEqual(['33018-2-1 90002003 ?', '33020-2-1 90002003 ?']); expect(replyProblems(read('90002001 -> 90002003', two).ops[0], two, reg)).toEqual(['90002001 现在跑 33018-1、33020-1，没说换哪一段。问清楚，要换的再勾']);
    expect(said('20-1 90002001 -> 90002003', two)).toEqual(['33020-2-1 90002003']);
  });
  it('来不了、没说换谁、表上没这个人：不丢掉，写明白', () => {
    const one = board.filter(r => r.routeNum !== '33018-2-2'); for (const t of ["Adam can't come tomorrow", 'Adam is sick', 'Adam 来不了', 'swap Adam and someone', "18-1 Adam can’t make it"]) expect(said(t, one)).toEqual(['Adam 跑 33018-1，像是要换人，没说清换成谁。问清楚']);
    expect(said('90002009 -> 90002003')).toEqual(['表上没有派给 90002009 的线。问清楚是哪条']); expect(said('ok sorry for the change\nsee you tomorrow')).toEqual([]); expect(said('Gina to Bilal')).toEqual([]);
  });
  it('不是换人的照旧：拆开送、报号、线在箭头后面', () => {
    expect(said('18-1 90002001 (1-80) to 90002003 (81-143)')).toEqual(['33018-2-1 90002001,90002003']); expect(said('18-1 -> 90002003 Bilal')).toEqual(['33018-2-1 90002003']); expect(said('90002003 Bilal -> 18-1')).toEqual(['33018-2-1 90002003']);
    expect(said('20-1 90002001 -> Adam')).toEqual(['33020-2-1 90002001']); expect(said('20-1 Adam -> 90002001')).toEqual(['33020-2-1 90002001']); expect(said('change 18-1 to 90002003')).toEqual(['33018-2-1 90002003']); expect(said('20-1 90002001\n90002001 -> 90002003')).toEqual(['33020-2-1 90002001', '33018-2-1 90002003']);
  });
  it('NB 里要做什么：转单、直接派、已经是他。换人的从原来那个人名下转', () => {
    const go = (t: string) => applyReply(board, read(t).ops, reg).touched.map(x => [x.todo, x.row.moveFrom ?? x.row.nbAssigned]);
    expect(go('90002001 -> 90002003')).toEqual([['move', '90002001']]); expect(go('20-1 90002001')).toEqual([['move', '90002']]); expect(go('20-2 90002003')).toEqual([['give', '']]); expect(go('18-1 90002001')).toEqual([['done', '90002001']]);
  });
  it('名单刚从 NB 读来的，上面没有的号要问；没连着就不拦', () => { const op = read('18-1 90002009').ops[0]; expect(replyProblems(op, board, reg, true)).toEqual(['NB 的名单里没有 90002009，多半打错了']); expect(replyProblems(op, board, reg)).toEqual([]); expect(replyProblems(read('18-1 90002003').ops[0], board, reg, true)).toEqual([]); });
  it('几家的回复一起贴：各看各的，报到别家线上的还是拦', () => {
    const bad = (t: string) => { const { ops } = read(t); return findTeamMismatches(ops, board, reg).map(m => ops[m.opIndex].routeNum); };
    expect(bad('18-1 90002003\n20-1 90002001\n18-2 90017003')).toEqual([]); expect(bad('18-1 90002003\n18-2 90002001')).toEqual(['33018-2-2']);
  });
});
