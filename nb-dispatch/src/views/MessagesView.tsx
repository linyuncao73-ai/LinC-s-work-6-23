import { useMemo, useState } from 'react';
import { boardDay, isDate, type BatchInfo, type DriverRegistry, type RouteData } from '../types';
import { buildLines, isChecked, nbDriver, NB_TEAMS, rangeText, segments } from '../core/nb';
import { asCorrection, chaseText, groupMessages, REPLACES, sameAsk } from '../core/message';
import { assignState } from '../core/nbTable';
import type { Ask } from '../link';
import DriverSelect, { teamDrivers } from './DriverSelect';
import { t } from '../i18n';

interface Props { routes: RouteData[]; registry: DriverRegistry; batchInfo: BatchInfo; off: Set<string>; contacts: Record<string, string>; color: (team: string) => string; onBatch: (b: Partial<BatchInfo>) => void;
  onAssign: (rowId: string, driverId: string) => void; onReply: () => void; /** 去 NB 勾好这一段。没连着就没有 */ onNb?: (a: Ask) => void }
/** 每家上次复制走的内容，用来看出「发过之后又改了」。date 是表本来那天，发完再改日期也看得出要重发 */
type Sent = { date: string; text: Record<string, string> };
const readSent = (): Sent => { try { return JSON.parse(localStorage.getItem('nb_sent') || '') as Sent; } catch { return { date: '', text: {} }; } };

export default function MessagesView({ routes, registry, batchInfo, off, contacts, color, onBatch, onAssign, onReply, onNb }: Props) {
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
    const out = before[team] && !sameAsk(before[team], text) ? asCorrection(text) : text;
    try { await navigator.clipboard.writeText(out); } catch { window.prompt(t('浏览器不让自动复制，按 Ctrl+C：', 'Press Ctrl+C to copy:'), out); }
    const next = { date: day, text: { ...before, [team]: text } };
    setSent(next); try { localStorage.setItem('nb_sent', JSON.stringify(next)); } catch { /* 只是少个提醒 */ }
    setFlash(team); setTimeout(() => setFlash(f => (f === team ? '' : f)), 2500);
  };
  const copy = async (text: string, key: string) => {
    try { await navigator.clipboard.writeText(text); } catch { window.prompt(t('浏览器不让自动复制，按 Ctrl+C：', 'Press Ctrl+C to copy:'), text); }
    setFlash(key); setTimeout(() => setFlash(f => (f === key ? '' : f)), 2500);
  };
  /** 一家中介：主账号是哪个、每一段谁跑、在 NB 里到哪了。从发消息到转单都看这里 */
  const rowsOf = (team: string) => lines.flatMap(l => segments(l).filter(s => !s.hold && s.row.driverGroup === team).map(s => {
      const nb = nbDriver(s.driverId, team, registry), state = assignState(s.row, registry), sub = !!nb.id && !nb.team;
      return { s, team, base: l.base, sure: isChecked(l), sub, state, move: sub && state === 'parked' };
    }));
  /** 全部等着转单的，不管哪一家：一段一段接着转，不用每段回来点 */
  const moving = Object.keys(NB_TEAMS).flatMap(rowsOf).filter(x => x.move);
  const crewBox = (team: string, asked: boolean) => {
    const rows = rowsOf(team), left = rows.filter(x => !x.sub), moves = rows.filter(x => x.move), known = teamDrivers(team, registry).length, main = NB_TEAMS[team], small = 'rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-800 hover:bg-slate-50';
    return (
      <div className="space-y-3 border-b border-slate-200 px-5 py-4 text-sm text-slate-800">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <span>{t('主账号', 'Main ID')} <button onClick={() => copy(main, `${team} id`)} title={t('点一下复制', 'Click to copy')} className="rounded border border-slate-300 px-2 py-0.5 font-mono font-bold hover:bg-slate-50">{flash === `${team} id` ? t('已复制 ✓', 'Copied ✓') : main}</button></span>
          <span>{left.length ? t(`报了 ${rows.length - left.length} / ${rows.length} 段`, `${rows.length - left.length} of ${rows.length} have a driver`) : t('✓ 司机都报齐了', '✓ All drivers are in')}{moves.length > 0 && <b className="text-amber-900">{t(`，${moves.length} 段要在 NB 转单`, `, ${moves.length} to transfer in NB`)}</b>}</span>
          <span className="ml-auto flex gap-2">
            {asked && left.length > 0 && <button onClick={() => copy(chaseText(team, batchInfo.date, left.map(x => ({ zone: x.s.zone, range: x.sure ? rangeText(x.s) : '', n: x.s.count }))), `${team} chase`)} className={small}>{flash === `${team} chase` ? t('已复制 ✓', 'Copied ✓') : t('复制催单', 'Copy reminder')}</button>}
            {left.length > 0 && <button onClick={onReply} className={small}>{t('贴回复', 'Paste the reply')}</button>}
          </span>
        </div>
        <ul className="divide-y divide-slate-100">
          {rows.map(x => (
            <li key={x.s.row.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-1.5">
              <b className="w-24">{x.s.zone}</b><span className="w-28 text-slate-600">{x.sure ? `${rangeText(x.s)}${t('，', ', ')}` : ''}{t(`${x.s.count} 单`, `${x.s.count}`)}</span>
              <DriverSelect only value={x.s.driverId} group={team} name={x.s.row.driverName} registry={registry} off={off} label={t(`${x.s.zone} 的子账号`, `${x.s.zone} driver`)} onPick={id => onAssign(x.s.row.id, id)} className={x.sub ? '' : 'border-amber-400 bg-amber-50'} />
              <span className="text-xs text-slate-600">{x.move ? (x.s.row.moveFrom === x.s.row.nbAssigned ? t(`NB 里还是 ${x.s.row.nbAssigned}`, `still ${x.s.row.nbAssigned} in NB`) : '') : x.state === 'parked' ? t('在主账号上', 'on the main ID') : x.state === 'ok' ? <b className="text-teal-800">{t('✓ NB 里派好了', '✓ done in NB')}</b> : x.state === 'wrong' ? <b className="text-red-800">{t(`NB 里是 ${x.s.row.nbAssigned}`, `NB has ${x.s.row.nbAssigned}`)}</b> : ''}</span>
              {x.move && (onNb ? <button onClick={() => onNb({ act: 'tick', no: x.base, from: x.s.start, to: x.s.end })} className="rounded-lg border border-teal-700 px-3 py-1 text-xs font-bold text-teal-800 hover:bg-teal-50">{t('去 NB 转单', 'Transfer in NB')}</button> : <span className="text-xs font-bold text-amber-900">{t('要在 NB 转单', 'transfer in NB')}</span>)}
            </li>
          ))}
        </ul>
        {!known && left.length > 0 && <p className="text-xs text-slate-600">{t(`还没有 ${team} 的子账号名单。NB 开着、点一下新书签，名单自己过来。`, `No ${team} driver list yet. Open NB and click the new bookmark. The list comes over by itself.`)}</p>}
      </div>
    );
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
      {moving.length > 1 && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl border border-teal-300 bg-teal-50 px-5 py-4 text-sm text-slate-800">
          <span><b>{t(`${moving.length} 段要转给子账号`, `${moving.length} ranges to transfer to sub-accounts`)}</b>{t('：', ': ')}{moving.map(x => `${x.s.zone} → ${x.s.row.driverName || x.s.driverId}`).join(t('，', ', '))}</span>
          {onNb && <button onClick={() => { const x = moving[0]; onNb({ act: 'tick', no: x.base, from: x.s.start, to: x.s.end, run: true }); }} className="ml-auto rounded-lg bg-teal-700 px-4 py-2 text-sm font-bold text-white hover:bg-teal-800">{t('去 NB 一段一段转', 'Transfer them one by one in NB')}</button>}
          <span className="w-full text-xs text-slate-600">{onNb ? t('书签勾好一段，你在 NB 点「转单」，看清名字，点两次「确定」。转好了它自己勾下一段。', 'The bookmark ticks one range. You press 「转单」 in NB, check the name and press 「确定」 twice. Then it ticks the next one by itself.') : t('NB 没连上。打开 NB，点书签；连不上就在「2 NB 排单」点「复制派单表」，贴进书签。', 'NB is not linked. Open NB and click the bookmark. If it will not link, press "Copy assign list" on "2 NB steps" and paste it into the bookmark.')}</span>
        </div>
      )}
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        {list.map(m => {
          const old = before[m.team], done = !!old && sameAsk(old, m.text), changed = !!old && !done, link = m.team !== 'Company' && contacts[m.team];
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
              {m.team !== 'Company' && crewBox(m.team, !!old)}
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
