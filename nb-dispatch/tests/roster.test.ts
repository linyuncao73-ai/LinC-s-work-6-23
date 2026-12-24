import { describe, expect, it } from 'vitest';
import { parseNbRoster } from '../src/core/roster';
import { nbDriver } from '../src/core/nb';
import { INITIAL_DRIVER_REGISTRY as reg } from '../src/types';

const sheet = ['NB 司机号\t姓名\t归属\t类型\tUni 号\t备注',
  '90008\tTest ben full\t公司\t公司司机\t5528\t', '90099\tNew Person\t公司\t公司司机\t7777\t', '90002\tTest quebec inc\tAlawi\tDSP 主账号\t\t', '90002001\tTest Adam\tAlawi\tDSP 司机\t\t',
  '90017003\tTest Carl\tParfait\tDSP 司机\t\t', '90005\tTest Boss\t站点\t站长\t\t', '30880\tTest Abdi\t公司\t公司司机\t2218\t不是 90 开头'].join('\n');

describe('粘贴 NB 司机号总表', () => {
  it('个人司机记下全名，短名不变；中介司机按号加进来；主号和站长不加', () => {
    const got = parseNbRoster(sheet, reg)!;
    expect(got).toMatchObject({ matched: 3, added: 2, skipped: ['90005 Test Boss'] });
    expect(got.registry['5528']).toMatchObject({ name: 'Ben', nbName: 'Test ben full', group: 'Company', maxCapacity: 230 });
    expect(got.registry['7777']).toMatchObject({ name: 'New', group: 'Company', nbId: '90099' });
    expect(got.registry['90002001']).toMatchObject({ name: 'Test Adam', group: 'Alawi' });
    expect(got.registry['90002']).toEqual(reg['90002']);
    expect(nbDriver('7777', 'Company', got.registry).id).toBe('90099'); expect(nbDriver('2218', 'Company', got.registry).id).toBe('30880');
  });
  it('再贴一次不会变多；列换了次序也认；不是总表就不收', () => {
    const once = parseNbRoster(sheet, reg)!; expect(parseNbRoster(sheet, once.registry)!).toMatchObject({ matched: 3, added: 0 });
    expect(parseNbRoster('姓名\tUni 号\tNB 司机号\t归属\nTest H\t\t90002001\tAlawi', reg)!.added).toBe(1);
    expect(parseNbRoster('33014\t349', reg)).toBeNull();
  });
});
