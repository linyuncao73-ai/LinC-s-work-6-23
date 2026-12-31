import { describe, expect, it } from 'vitest';
import { takePeople } from '../src/core/roster';
import { applyFeedbackOps, candidatesOf, findTeamMismatches, parseReply, replyProblems } from '../src/services/feedbackParser';
import { INITIAL_DRIVER_REGISTRY, type RouteData } from '../src/types';

const reg = takePeople(['NB名单\t书签 12-31', 'NB 司机号\t姓名', '90002\tAlawi Main', '90002001\tAdam Test', '90002002\tBilal Test', '90002003\tKarim Other', '90017003\tJean Third', '90017005\tChelsea Fifth', '90003001\tCarla One', '90003002\tCarla Two Six', '90003003\tHugo Seven', '90001001\tKofi Two'].join('\n'), INITIAL_DRIVER_REGISTRY, []);
const row = (routeNum: string, driverId: string, driverGroup: string, orderVolume: number, nbRange: string, routeLocation: string): RouteData => ({ id: routeNum, routeNum, driverId, driverGroup, driverName: `${driverGroup} Team`, driver: '', orderVolume, routeLocation, nbRange, timeSlot: '', scanId: '' });
const board = [row('33018-2-1', '90002', 'Alawi', 143, '1-143', 'Orleans E'), row('33018-2-2', '90017', 'Parfait', 159, '144-302', 'Orleans M'), row('33019-3-3', '90004', 'Alain', 57, '1-57', 'Chelsea'), row('33020-2-1', '90003', 'Chris', 90, '1-90', 'Aylmer W'), row('33020-2-2', '90002', 'Alawi', 80, '91-170', 'Aylmer E'), row('33026-3-1', '90001', 'Kaneza', 60, '1-60', 'Orleans S')];
const read = (t: string) => parseReply(t, candidatesOf(board), reg);
const say = (t: string) => read(t).ops.map(o => `${o.routeNum.replace(/^330/, '')} ${o.segments.map(s => `${s.driverId}${s.volume ? `x${s.volume}` : ''}`).join('+')}`).join(' | ');
const why = (t: string) => read(t).skipped.map(s => s.why);
const BOTH = '18-2-1 90002001 | 20-2-2 90002002', ADAM2 = '18-2-1 90002001 | 20-2-2 90002001';

describe('中介怎么回都读得出来', () => {
  it.each([
    '18-1 Adam, 20-2 Bilal', 'Adam 18-1, Bilal 20-2', '18-1 90002001 Adam / 20-2 90002002 Bilal', '18-1 是 Adam，20-2 是 Bilal', '18-1 -> Adam, 20-2 -> Bilal', "18-1 c'est Adam\n20-2 Bilal merci", 'ok 18-1 Adam is confirmed, 20-2 Bilal confirmed',
    'Orleans E : Adam\nAylmer E : Bilal', 'Orleans East Adam, Aylmer East Bilal', 'Orleans E 90002001 Adam\nAylmer E 90002002 Bilal', 'Orleans E\nAdam\nAylmer E\nBilal', '1-143 Adam\n91-170 Bilal', '1-143 90002001\n91-170 90002002',
    '• TBD @ 06:00 AM (#33018-1NB) [Orleans E] [1-143] [143] Adam 90002001\n• TBD @ 06:00 AM (#33020-2NB) [Aylmer E] [91-170] Bilal',
  ])('两条线两个人：%s', t => { expect(say(t)).toBe(BOTH); expect(why(t)).toEqual([]); });
  it.each(['Adam 90002001 both routes', '90002001 Adam for both', 'Adam for both', '两条都是 Adam', 'both 18-1 and 20-2 Adam', '18-1 & 20-2: Adam', 'Orleans E, Aylmer E Adam', '1-143 and 91-170 both Adam'])('两条都是他：%s', t => { expect(say(t)).toBe(ADAM2); });
  it.each([['18-1 Adam 80, Karim 63', '18-2-1 90002001x80+90002003x63'], ['18-1 Adam 1-80 Karim 81-143', '18-2-1 90002001x80+90002003x63'], ['18-1 Adam (80) and Karim (63)', '18-2-1 90002001x80+90002003x63'], ['18-1: Adam 80 pkgs / Karim 63 pkgs', '18-2-1 90002001x80+90002003x63']])('一段拆给两个人，只写名字：%s', (t, r) => { expect(say(t)).toBe(r); expect(read(t).ops.flatMap(o => replyProblems(o, board, reg, true))).toEqual([]); });
  it.each([['90003001', '20-2-1 90003001'], ['Hugo', '20-2-1 90003003'], ['Carla 90003001 thanks', '20-2-1 90003001'], ['[10:33 p.m., 2026-12-23] Chris: Carla 90003001\n[10:35 p.m., 2026-12-23] Kaneza: 90001001 Kofi', '20-2-1 90003001 | 26-3-1 90001001']])('他家只有一段，不写线也行：%s', (t, r) => { expect(say(t)).toBe(r); expect(read(t).ops[0].how).toBe('没写线号，Chris 家只有这一段'); });
  it('号打错的：多打空格的接上，位数不对的照名字找，要人对一下', () => {
    expect(say('18-1 90002 001 Adam')).toBe('18-2-1 90002001'); expect(say('18-1 90002-001')).toBe('18-2-1 90002001'); expect(say('18-1 90002 143')).toBe('18-2-1 90002');
    const r = read('18-1 9000201 Adam'); expect(say('18-1 9000201 Adam')).toBe('18-2-1 90002001'); expect(replyProblems(r.ops[0], board, reg, true)).toEqual(['9000201 位数不对，NB 号是 5 位或 8 位。照名字找到的是下面这个人，对一下']);
    expect(why('18-1 9000201')).toEqual(['9000201 位数不对，NB 号是 5 位或 8 位']);
  });
  it('没写线、他家又不止一段：不猜，列出来让人点', () => {
    const r = read('Adam 90002001\nBilal'); expect(r.ops).toEqual([]); expect(r.skipped).toEqual([['Adam 90002001', '90002001', 'Adam', false], ['Bilal', '90002002', 'Bilal', true]].map(([line, id, name, found]) => ({ line, why: '没写是哪条线', who: { id, name, ...(found ? { found: true } : {}) }, pick: [{ routeNum: '33018-2-1', idx: 0 }, { routeNum: '33020-2-2', idx: 0 }] })));
    const half = applyFeedbackOps(board, read('18-1 Adam').ops, reg).routes; expect(parseReply('Bilal', candidatesOf(half), reg).skipped[0].pick).toEqual([{ routeNum: '33020-2-2', idx: 0 }]);
  });
  it('拆给两个人，有一个名字分不清：整行都问，不会只记前面那个', () => { expect(read('20-1 Carla Two 40, Carla 50').ops).toEqual([]); expect(why('20-1 Carla Two 40, Carla 50')).toEqual(['没报号，叫这个名字的有 2 个：Carla One 90003001、Carla Two Six 90003002。问清楚是哪个']); });
  it('说没人跑的写明白', () => { for (const t of ["We can't take 20-2 tomorrow", 'no driver for 20-2', '20-2 没人跑']) { expect(read(t).ops).toEqual([]); expect(why(t)).toEqual(['像是说这一段没人跑。问清楚，要不要给别家']); } });
  it('地名是人名、地名写到别家线上：不会悄悄读错', () => {
    expect(say('18-2 Chelsea')).toBe('18-2-2 90017005'); expect(say('Chelsea 90017005')).toBe('18-2-2 90017005');
    const r = read('Aylmer W 90002001 Adam'); expect(say('Aylmer W 90002001 Adam')).toBe('20-2-1 90002001'); expect(findTeamMismatches(r.ops, board, reg)).toHaveLength(1);
  });
  it.each(['Thanks Hugo!', 'Hugo?', 'Hugo will call you', 'All good Adam', 'I will send Adam', 'ok Hugo', 'Adam has 2 kids both at home', 'see you at 5:30', 'Orleans E is done', '18-1 not Adam, Karim', '18-1 Adam or Karim', '18-1 Adam (was Karim)', 'switch 18-1 Adam with 20-2 Bilal', 'Adam is not coming, Karim takes 18-1', '90002 both'])('闲聊和说不清的不当成派工：%s', t => { expect(read(t).ops).toEqual([]); });
});
