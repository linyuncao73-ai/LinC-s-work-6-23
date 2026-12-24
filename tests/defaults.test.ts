import { describe, expect, it } from 'vitest';
import { INITIAL_DRIVER_REGISTRY, PLACEHOLDER_MAPPING } from '../types';

describe('默认司机', () => {
  it('14 线原来 Nabil 的那段，分几段都给 Alain', () => {
    for (const k of ['33014-3-2', '33014-4-2', '33014-5-4']) expect(INITIAL_DRIVER_REGISTRY[PLACEHOLDER_MAPPING[k]].group).toBe('Alain');
    expect(Object.values(PLACEHOLDER_MAPPING)).not.toContain('6725');
  });
  it('14 线用的号没有同时当别条线的默认', () => {
    const id = PLACEHOLDER_MAPPING['33014-3-2'];
    expect(Object.entries(PLACEHOLDER_MAPPING).filter(([k, v]) => v === id && !k.startsWith('33014'))).toEqual([]);
  });
  it('Nabil 还在名册里，可以手动选', () => { expect(INITIAL_DRIVER_REGISTRY['6725'].name).toBe('Nabil'); });
});
