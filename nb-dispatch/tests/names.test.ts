import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { parseLineTotals } from '../src/core/nb';
import { parseNbBoard, parseNbTable } from '../src/core/nbTable';
import { readNow } from '../src/core/nbLink';

const C = new Function(`${readFileSync(new URL('../helper/core.js', import.meta.url), 'utf8')}; return NBCore;`)();

describe('NB 2026-12-30 改的线名：33014 → YOW-OTT-014', () => {
  it('书签两种都认，别的城市、批次头不认', () => {
    expect(['33014', 'YOW-OTT-014', ' YOW-OTT-014 447 / 447 / 0', '33014 349 / 349 / 0', 'YOW-019', 'YOW-GAT-022 1 / 1 / 0'].map(C.lineNo)).toEqual(['33014', '33014', '33014', '33014', '33019', '33022']);
    expect(['YOWSBT20261229001', 'YUL-MTL-014', '55001', '', null, undefined, '未分组'].map(C.lineNo)).toEqual(['', '', '', '', '', '', '']);
  });
  it('「司机」面板的单也认', () => {
    const list = [{ driverNum: 90008, driverRoutePlans: [{ customerOrders: [1, 2].map(n => ({ routeNumber: 'YOW-OTT-014', deliveryOrderSortNo: n })) }] }];
    expect(C.tallyDrivers(list)).toEqual([{ no: '33014', id: '90008', n: 2 }]);
  });
  it('网站：手抄的单量、旧书签复制的表都认', () => {
    expect(parseLineTotals('YOW-OTT-014  447\nYOW-OTT-017  268')).toEqual({ 33014: 447, 33017: 268 });
    expect(parseNbTable('NB号段\tTHIRD202612291200\n线\t区\t号段\t单量\t已派司机\t邮编\nYOW-OTT-014\t33014-1NB\t1-149\t149\t\tK2J')!.lines[0].base).toBe('33014');
    expect(parseNbBoard('NB派线\tTHIRD202612291200\n线\t号段\t单量\t司机号\t名字\nYOW-OTT-014\t1-149\t149\t90008\tBen')).toBeTruthy();
    expect(readNow('THIRD202612291200', 'NB单量\nYOW-OTT-014\t447')!.totals).toEqual({ 33014: 447 });
  });
});
