import { useMemo, useState } from 'react';
import { boardDay, isDate, type BatchInfo, type DriverRegistry, type RouteData } from '../types';
import { buildLines, isChecked, nbDriver, segments } from '../core/nb';
import { asCorrection, groupMessages, REPLACES } from '../core/message';
import { t } from '../i18n';

interface Props { routes: RouteData[]; registry: DriverRegistry; batchInfo: BatchInfo; off: Set<string>; contacts: Record<string, string>; color: (team: string) => string; onBatch: (b: Partial<BatchInfo>) => void }
/** 每家上次复制走的内容，用来看出「发过之后又改了」。date 是表本来那天，发完再改日期也看得出要重发 */
type Sent = { date: string; text: Record<string, string> };
const readSent = (): Sent => { try { return JSON.parse(localStorage.getItem('nb_sent') || '') as Sent; } catch { return { date: '', text: {} }; } };

export default function MessagesView({ routes, registry, batchInfo, off, contacts, color, onBatch }: Props) {
  const [sent, setSent] = useState(readSent);
  const [flash, setFlash] = useState('');
  const list = useMemo(() => groupMessages(routes, registry, batchInfo), [routes, registry, batchInfo]);
  const lines = useMemo(() => buildLines(routes).filter(l => l.total > 0), [routes]);
  const segs = lines.flatMap(segments).filter(s => !s.hold);
  const guess = lines.filter(l => !isChecked(l)).map(l => l.base), names = (xs: string[]) => [...new Set(xs)].join(t('、', ', '));
  const day = boardDay(batchInfo);
  const warn = [
    !isDate(batchInfo.date) && t('「哪天的班」写得不对，要像 12/28/2026 这样。', 'The shift date is not right. Write it like 12/28/2026.'),
    guess.length && t(`${names(guess)} 的单数和号段还是估的，消息里先不带号段。在 NB 圈好区后，去「NB 排单」贴上号段表再发。`, `Volumes for ${names(guess)} are still estimates, so the message leaves out the ranges. Draw the zones in NB, paste the ranges on the NB page, then send.`),
    segs.some(s => !s.driverId) && t(`还没派人：${names(segs.filter(s => !s.driverId).map(s => s.zone))}。不会出现在任何消息里。`, `No driver yet: ${names(segs.filter(s => !s.driverId).map(s => s.zone))}. These are not in any message.`),
    segs.some(s => off.has(s.driverId)) && t(`派给了休息的人：${names(segs.filter(s => off.has(s.driverId)).map(s => `${s.zone} ${s.row.driverName}`))}。`, `Assigned to someone who is off: ${names(segs.filter(s => off.has(s.driverId)).map(s => `${s.zone} ${s.row.driverName}`))}.`),
    segs.some(s => s.driverId && !nbDriver(s.driverId, s.row.driverGroup, registry).id) && t(`没有 NB 号：${names(segs.filter(s => s.driverId && !nbDriver(s.driverId, s.row.driverGroup, registry).id).map(s => s.row.driverName ?? ''))}。消息里写成 TBD，去「司机」页填上。`, `No NB ID: ${names(segs.filter(s => s.driverId && !nbDriver(s.driverId, s.row.driverGroup, registry).id).map(s => s.row.driverName ?? ''))}. Shown as TBD. Add it on the Drivers page.`),
  ].filter(Boolean) as string[];

  const before = sent.date === day ? sent.text : {};
  const take = async (team: string, text: string) => {
    const out = before[team] && before[team] !== text ? asCorrection(text) : text;
    try { await navigator.clipboard.writeText(out); } catch { window.prompt(t('浏览器不让自动复制，按 Ctrl+C：', 'Press Ctrl+C to copy:'), out); }
    const next = { date: day, text: { ...before, [team]: text } };
    setSent(next); try { localStorage.setItem('nb_sent', JSON.stringify(next)); } catch { /* 只是少个提醒 */ }
    setFlash(team); setTimeout(() => setFlash(f => (f === team ? '' : f)), 2500);
  };
  const field = 'rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono text-sm focus:border-teal-600 focus:outline-none';

  return (
    <div className="space-y-5 pb-20">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3 rounded-2xl border border-slate-200 bg-white px-5 py-4 text-sm text-slate-700">
        <label className="flex items-center gap-2">{t('哪天的班', 'Shift date')}<input value={batchInfo.date} onChange={e => onBatch({ date: e.target.value.trim() })} className={`${field} w-32`} /></label>
        <label className="flex items-center gap-2">{t('批次号', 'Batch')}<input value={batchInfo.batchId} onChange={e => onBatch({ batchId: e.target.value.trim() })} className={`${field} w-56`} /></label>
        <span className="text-slate-600">{t('先核对日期和批次。放假顺延的，把日期改成真正上班那天。再一条条复制去群里发。', 'Check the date and batch first. If a holiday moved the shift, change the date to the day people really work. Then copy each message to its group.')}</span>
      </div>
      {warn.length > 0 && <div role="alert" className="space-y-1 rounded-2xl border border-amber-300 bg-amber-50 px-5 py-3 text-sm text-amber-900">{warn.map(w => <p key={w}>{w}</p>)}</div>}
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        {list.map(m => {
          const changed = !!before[m.team] && before[m.team] !== m.text, done = before[m.team] === m.text, link = m.team !== 'Company' && contacts[m.team];
          return (
            <section key={m.team} className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white">
              <div className={`flex flex-wrap items-center gap-2 px-5 py-3 ${color(m.team)}`}>
                <h3 className="font-black">{m.team === 'Company' ? t('个人司机（DISPATCH）', 'Own drivers (DISPATCH)') : m.team.toUpperCase()}</h3>
                <span className="text-xs font-bold opacity-80">{t(`${m.segments} 段 ${m.orders} 单`, `${m.segments} routes, ${m.orders} orders`)}{m.tbd ? t(`，${m.tbd} 段等报司机`, `, ${m.tbd} waiting for a driver`) : ''}</span>
                <span className="ml-auto flex gap-2">
                  {link && <button onClick={async () => { await take(m.team, m.text); window.open(link, '_blank', 'noopener'); }} className="rounded-lg bg-white px-3 py-1.5 text-xs font-bold text-emerald-800 ring-1 ring-emerald-700 hover:bg-emerald-50">{t('复制并打开群', 'Copy and open group')}</button>}
                  <button onClick={() => take(m.team, m.text)} className="rounded-lg bg-slate-900 px-4 py-1.5 text-xs font-bold text-white hover:bg-slate-700">{flash === m.team ? t('已复制 ✓', 'Copied ✓') : changed ? t('复制更正版', 'Copy corrected') : done ? t('再复制一次', 'Copy again') : t('复制', 'Copy')}</button>
                </span>
              </div>
              {changed && <p className="bg-red-50 px-5 py-2 text-xs font-bold text-red-800">{t('上次复制之后又改了，要重发。复制时会自动加上：', 'Changed since you last copied it. Send it again. This line is added for you: ')}{REPLACES}</p>}
              <pre className="flex-1 whitespace-pre-wrap px-5 py-4 font-sans text-[13px] leading-snug text-slate-800">{m.text}</pre>
            </section>
          );
        })}
        {!list.length && <p className="col-span-full rounded-2xl border border-dashed border-slate-300 bg-white py-20 text-center text-slate-600">{t('还没有派给任何人。', 'Nothing assigned yet.')}</p>}
      </div>
    </div>
  );
}
