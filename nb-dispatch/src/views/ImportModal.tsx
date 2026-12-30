import { useMemo, useRef, useState } from 'react';
import { ROUTES, ROUTE_NAMES } from '../core/config';
import { defaultK, parseLineTotals, type Totals } from '../core/nb';
import { isNbBoard, isNbTable, isNbTotals } from '../core/nbTable';
import { otherBookmark } from '../bookmarklet';
import { findBatch } from '../types';
import { t } from '../i18n';
import OldBookmark from './OldBookmark';

export interface Prefill { /** 书签复制的原文，批次号从这里认 */ text?: string; totals: Record<string, number>; exact?: Record<string, number[]>; notes?: string[] }
interface Props {
  prefill: Prefill | null;
  error: string;
  /** 现在该排哪天的班 */
  shift: string;
  /**
   * 正在用的表，没有就是 null。贴的是同一批，就只更新单数。
   * day 是它本来哪天的，date 是顺延后哪天上班；zones 是每条线现在分几段，更新时照用，不然段数变了司机会被冲掉
   */
  board: { day: string; date: string; zones: Record<string, number> } | null;
  onClose: () => void;
  /** 粘的是旧系统的表（带子区号段）→ 走原来的导入 */
  onImportUni: (text: string) => void;
  onCreate: (totals: Totals, exact: Record<string, number[]>, sourceText: string) => void;
  /** 粘的是书签的号段表 */
  onTable: (text: string) => void;
  onFile: (file: File) => Promise<Prefill | null>;
}
const UNI = /\d+-\d+\(\s*33\d{3}-\d/;

export default function ImportModal({ prefill, error, shift, board, onClose, onImportUni, onCreate, onTable, onFile }: Props) {
  const [text, setText] = useState(prefill?.text ?? '');
  const [totals, setTotals] = useState<Record<string, number>>(prefill?.totals ?? {});
  const [ks, setKs] = useState<Record<string, number>>({});
  const [exact, setExact] = useState(prefill?.exact ?? {});
  const [notes, setNotes] = useState(prefill?.notes ?? []);
  const [busy, setBusy] = useState(false);
  const [fileError, setFileError] = useState('');
  const file = useRef<HTMLInputElement>(null);

  const isUni = UNI.test(text), isBoard = isNbBoard(text), both = isNbTotals(text) && isNbTable(text), isRanges = isBoard || (isNbTable(text) && !both), plain = !isUni && !isRanges, batch = findBatch(text);
  const same = board && (!batch || batch.date === board.day) ? board : null, updating = !!same, date = same?.date ?? shift;
  const read = useMemo(() => (plain ? parseLineTotals(text) : {}), [text, plain]);
  const onText = (v: string) => {
    setText(v); setExact({}); setNotes([]);
    if (!UNI.test(v) && (!isNbTable(v) || isNbTotals(v)) && !isNbBoard(v)) { const r = parseLineTotals(v); if (Object.keys(r).length) setTotals(r); }
  };
  const pickFile = async (f?: File) => {
    if (!f) return;
    setBusy(true); setFileError('');
    try {
      const p = await onFile(f);
      if (p) { setText(''); setTotals(p.totals); setExact(p.exact ?? {}); setNotes(p.notes ?? []); }
    } catch (e: any) { setFileError(e.message || t('这个文件读不了', 'Could not read this file')); }
    setBusy(false);
  };
  const kOf = (r: string) => ks[r] ?? same?.zones[r] ?? defaultK(r);
  const sum = ROUTES.reduce((s, r) => s + (totals[r] || 0), 0);
  const count = ROUTES.filter(r => totals[r] > 0).length;
  const go = () => {
    if (isUni) return onImportUni(text);
    if (isRanges) { onTable(text); return; }
    onCreate(Object.fromEntries(ROUTES.filter(r => totals[r] > 0).map(r => [r, { total: totals[r], k: kOf(r) }])), exact, text);
  };
  const note = 'rounded-2xl border px-4 py-3 text-sm font-bold';

  return (
    <div className="fixed inset-0 z-[1100] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" onClick={onClose}></div>
      <div role="dialog" aria-label={t('粘贴单量', 'Paste volumes')} className="relative flex max-h-[92vh] w-full max-w-4xl flex-col rounded-3xl border border-slate-100 bg-white shadow-2xl">
        <div className="flex-shrink-0 border-b border-slate-100 p-6">
          <h3 className="text-xl font-black text-slate-800">{updating ? t(`更新 ${date} 的单量`, `Update volumes for ${date}`) : t(`${date} 的单量`, `Volumes for ${date}`)}</h3>
          <p className="mt-1 text-sm text-slate-600">{t('连着 NB 的时候不用贴，单量自己过来。连不上，就在 NB「路径规划」点书签「NB 排线助手」→「复制单量」，粘到下面。已经在 NB 派完的，点「读派单结果」→「复制派单结果」，也粘到这里。没有书签就照着 NB 在格子里打数。', 'When this site is linked to NB the volumes come over by themselves. Not linked? In NB 「路径规划」 click the "NB helper" bookmark → "Copy volumes", then paste below. If drivers are already assigned in NB, use "Read assignments" → "Copy assignments" and paste that here. Without the bookmark, type the numbers from NB into the boxes.')}{updating && t('司机不会动，只换单数。', ' Drivers stay as they are. Only the numbers change.')}</p>
        </div>
        <div className="flex-1 space-y-4 overflow-y-auto p-6">
          <textarea
            value={text} onChange={e => onText(e.target.value)} autoFocus aria-label={t('粘贴单量', 'Paste volumes')}
            placeholder={'33014  349\n33017  268\n33018  302\n…'}
            className="h-24 w-full resize-y rounded-2xl border-2 border-slate-200 px-4 py-3 font-mono text-xs focus:border-teal-600 focus:outline-none"
          />
          {isBoard ? <p className={`${note} border-teal-200 bg-teal-50 text-teal-900`}>{t('这是 NB 的派单结果。点「照 NB 填」，谁跑哪段、单数、号段都换成 NB 里真实的。', 'These are the real assignments from NB. Press "Fill in from NB" to copy every driver, count and range.')}</p>
            : isRanges ? <p className={`${note} border-teal-200 bg-teal-50 text-teal-900`}>{t('这是号段表，里面有每个区的真实单数。点「用号段表」，号段一次填好。', 'This is the ranges table with the real numbers for each zone. Press "Use the ranges" to fill them all in.')}</p>
            : isUni ? <p className={`${note} border-teal-200 bg-teal-50 text-teal-900`}>{t('这是旧系统的表，直接用里面每个区的单数。', 'This is a table from the old system. The numbers for each zone are used as they are.')}</p>
            : text.trim() && !Object.keys(read).length ? <p className={`${note} border-amber-200 bg-amber-50 text-amber-900`}>{t('没认出线号（33014 这种）。重新复制，或者直接在下面打数。', 'No route numbers (like 33014) found. Copy again, or type the numbers below.')}</p> : null}
          {otherBookmark(text) && <OldBookmark className={note} />}
          {batch && !same && batch.date !== shift && <p role="alert" className={`${note} border-red-200 bg-red-50 text-red-800`}>{t(`批次 ${batch.batchId} 是 ${batch.date} 的班，现在该排的是 ${shift}。回 NB 看看批次选对了没有。`, `Batch ${batch.batchId} is for ${batch.date}, but the shift to plan is ${shift}. Check that NB is on the right batch.`)}</p>}
          {(error || fileError) && <p role="alert" className="text-sm font-bold text-red-700">{error || fileError}</p>}
          {notes.map(n => <p key={n} className="text-sm text-slate-700">{n}</p>)}
          {plain && (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {ROUTES.map(r => {
                const n = totals[r] || 0, k = kOf(r);
                return (
                  <div key={r} className={`flex items-center gap-2 rounded-xl border px-3 py-2 ${n ? 'border-teal-300 bg-teal-50/50' : 'border-slate-200'}`}>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-black leading-tight text-slate-800">{r}</p>
                      <p className="truncate text-xs text-slate-600">{ROUTE_NAMES[r]}</p>
                    </div>
                    <input
                      inputMode="numeric" value={totals[r] || ''} placeholder="0" aria-label={t(`${r} 单数`, `Orders on ${r}`)}
                      onChange={e => { const v = parseInt(e.target.value.replace(/\D/g, '')) || 0; setTotals(p => ({ ...p, [r]: v })); }}
                      className="w-14 rounded-lg border border-slate-200 bg-white px-2 py-1 text-right font-black text-slate-900 focus:border-teal-600 focus:outline-none"
                    />
                    <select value={k} aria-label={t(`${r} 分几段`, `Zones for ${r}`)} onChange={e => setKs(p => ({ ...p, [r]: +e.target.value }))} className="rounded-lg border border-slate-200 bg-white px-1 py-1 text-xs font-bold">
                      {[1, 2, 3, 4, 5, 6].map(x => <option key={x} value={x}>{t(`分 ${x} 段`, x === 1 ? '1 zone' : `${x} zones`)}</option>)}
                    </select>
                  </div>
                );
              })}
            </div>
          )}
        </div>
        <div className="flex flex-shrink-0 flex-wrap items-center gap-3 rounded-b-3xl bg-slate-50 p-5">
          {plain && <span className="text-sm text-slate-700">{t(`${count} 条线，共 `, `${count} lines, `)}<b className="text-slate-900">{sum}</b>{t(' 单', ' orders')}</span>}
          <input ref={file} type="file" className="hidden" accept=".xlsx,.xls,.csv" onChange={e => { pickFile(e.target.files?.[0]); e.target.value = ''; }} />
          <button onClick={() => file.current?.click()} disabled={busy} className="text-sm font-bold text-slate-600 underline underline-offset-4 hover:text-slate-900">{busy ? t('读取中…', 'Reading…') : t('用 Excel 或 CSV', 'Use Excel or CSV')}</button>
          <div className="ml-auto flex gap-2">
            <button onClick={onClose} className="rounded-2xl px-5 py-3 text-sm font-bold text-slate-600 hover:text-slate-900">{t('取消', 'Cancel')}</button>
            <button onClick={go} disabled={plain && !sum} className="rounded-2xl bg-teal-700 px-6 py-3 text-sm font-black text-white hover:bg-teal-800 disabled:opacity-40">{isBoard ? t('照 NB 填', 'Fill in from NB') : isRanges ? t('用号段表', 'Use the ranges') : updating ? t('更新单量', 'Update volumes') : t('生成排线', 'Create the board')}</button>
          </div>
        </div>
      </div>
    </div>
  );
}
