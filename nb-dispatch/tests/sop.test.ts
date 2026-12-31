import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { expect, it } from 'vitest';
import sops from '../src/data/sop.json';

const dir = new URL('../public/sop/', import.meta.url);
const listed = sops.flatMap(s => Object.keys(s.files).map(l => `${s.id}-${l}.pdf`));

it('清单上的 SOP 都有文件，文件也都在清单上', () => {
  expect(listed.length).toBeGreaterThan(0);
  expect(readdirSync(dir).sort()).toEqual([...listed].sort());
  for (const f of listed) expect(readFileSync(new URL(f, dir)).subarray(0, 5).toString()).toBe('%PDF-');
  for (const s of sops) { expect(s.zh && s.en).toBeTruthy(); expect(s.date).toMatch(/^\d{4}-\d\d-\d\d$/); expect(Object.values(s.files).every(n => n > 0)).toBe(true); }
});

// 网站是公开的。脚本放上去之前会删电话，这里再查一遍；没装 pdftotext 的机器查不了，跳过这一条
const has = (() => { try { execFileSync('pdftotext', ['-v'], { stdio: 'ignore' }); return true; } catch { return false; } })();
it.runIf(has)('PDF 里没有电话、邮箱，转发消息的同事只写缩写', () => {
  for (const f of listed) {
    const text = execFileSync('pdftotext', [new URL(f, dir).pathname, '-'], { stdio: ['ignore', 'pipe', 'ignore'] }).toString();
    expect(text.length, f).toBeGreaterThan(500);
    expect(text.match(/\d{3}[-. )]+\d{3}[-. ]\d{4}|[\w.+-]+@[\w-]+\.\w+/g), f).toBeNull();
    expect(text.match(/发给 (?!Lin)[A-Z][a-z]+，由|DISPATCH\) to (?!Lin)[A-Z][a-z]+/g), f).toBeNull();
  }
});
