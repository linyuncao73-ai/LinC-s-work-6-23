import { useMemo, useRef, useState } from 'react';
import { ROUTES, ROUTE_NAMES } from '../core/config';
import { defaultK, parseLineTotals, type Totals } from '../core/nb';

export interface Prefill { totals: Record<string, number>; exact?: Record<string, number[]>; notes?: string[] }
interface Props {
  prefill: Prefill | null;
  error: string;
  onClose: () => void;
  /** 粘的是旧系统的表（带子区号段）→ 走原来的导入 */
  onImportUni: (text: string) => void;
  onCreate: (totals: Totals, exact: Record<string, number[]>, sourceText: string) => void;
  onFile: (file: File) => Promise<Prefill | null>;
}
const UNI = /\d+-\d+\(\s*33\d{3}-\d/;

export default function ImportModal({ prefill, error, onClose, onImportUni, onCreate, onFile }: Props) {
  const [text, setText] = useState('');
  const [totals, setTotals] = useState<Record<string, number>>(prefill?.totals ?? {});
  const [ks, setKs] = useState<Record<string, number>>({});
  const [exact, setExact] = useState(prefill?.exact ?? {});
  const [notes, setNotes] = useState(prefill?.notes ?? []);
  const [busy, setBusy] = useState(false);
  const [fileError, setFileError] = useState('');
  const file = useRef<HTMLInputElement>(null);

  const isUni = UNI.test(text);
  const read = useMemo(() => (isUni ? {} : parseLineTotals(text)), [text, isUni]);
  const onText = (v: string) => {
    setText(v); setExact({}); setNotes([]);
    if (!UNI.test(v)) { const r = parseLineTotals(v); if (Object.keys(r).length) setTotals(r); }
  };
  const pickFile = async (f?: File) => {
    if (!f) return;
    setBusy(true); setFileError('');
    try {
      const p = await onFile(f);
      if (p) { setText(''); setTotals(p.totals); setExact(p.exact ?? {}); setNotes(p.notes ?? []); }
    } catch (e: any) { setFileError(e.message || '这个文件读不了'); }
    setBusy(false);
  };
  const kOf = (r: string) => ks[r] ?? defaultK(r);
  const sum = ROUTES.reduce((s, r) => s + (totals[r] || 0), 0);
  const count = ROUTES.filter(r => totals[r] > 0).length;
  const create = () => onCreate(Object.fromEntries(ROUTES.filter(r => totals[r] > 0).map(r => [r, { total: totals[r], k: kOf(r) }])), exact, text);

  return (
    <div className="fixed inset-0 z-[1100] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" onClick={onClose}></div>
      <div role="dialog" aria-label="导入今天的单量" className="bg-white rounded-[32px] shadow-2xl border border-slate-100 w-full max-w-4xl relative flex flex-col max-h-[92vh]">
        <div className="p-6 border-b border-slate-100 flex-shrink-0">
          <h3 className="text-xl font-black text-slate-800">导入今天的单量</h3>
          <p className="text-slate-500 text-xs mt-1">在 NB 或旧系统的网页上框选表格，Ctrl+C，粘到下面。认错的数直接在格子里改。</p>
        </div>
        <div className="p-6 flex-1 overflow-y-auto space-y-4">
          <textarea
            value={text} onChange={e => onText(e.target.value)} autoFocus aria-label="粘贴表格"
            placeholder={'整张表粘进来就行。也可以一行一条线自己打：\n33011  92\n33012  115\n…'}
            className="w-full h-28 px-4 py-3 border-2 border-slate-200 rounded-2xl text-xs font-mono focus:border-teal-600 focus:outline-none resize-y"
          />
          {isUni ? (
            <p className="text-sm font-bold text-teal-800 bg-teal-50 border border-teal-200 rounded-2xl px-4 py-3">这是旧系统的表，每个子区的单数都在里面，直接用真实单数排，不用填下面的格子。</p>
          ) : text.trim() && !Object.keys(read).length ? (
            <p className="text-sm font-bold text-amber-800 bg-amber-50 border border-amber-200 rounded-2xl px-4 py-3">没认出线号（33011 这种）。换个范围再复制一次，或者直接在下面填数。</p>
          ) : null}
          {(error || fileError) && <p role="alert" className="text-sm font-bold text-red-700">{error || fileError}</p>}
          {notes.map(n => <p key={n} className="text-xs text-slate-600">{n}</p>)}
          {!isUni && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {ROUTES.map(r => {
                const n = totals[r] || 0, k = kOf(r);
                return (
                  <div key={r} className={`flex items-center gap-2 rounded-xl border px-3 py-2 ${n ? 'border-teal-300 bg-teal-50/50' : 'border-slate-200'}`}>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-black text-slate-800 leading-tight">{r}</p>
                      <p className="text-[11px] text-slate-500 truncate">{ROUTE_NAMES[r]}</p>
                    </div>
                    <input
                      inputMode="numeric" value={totals[r] || ''} placeholder="0" aria-label={`${r} 单数`}
                      onChange={e => { const v = parseInt(e.target.value.replace(/\D/g, '')) || 0; setTotals(p => ({ ...p, [r]: v })); }}
                      className="w-14 text-right font-black text-slate-900 bg-white border border-slate-200 rounded-lg px-2 py-1 focus:border-teal-600 focus:outline-none"
                    />
                    <span className="text-[11px] text-slate-500">单</span>
                    <select value={k} aria-label={`${r} 几个人送`} onChange={e => setKs(p => ({ ...p, [r]: +e.target.value }))} className="text-xs font-bold bg-white border border-slate-200 rounded-lg px-1 py-1">
                      {[1, 2, 3, 4, 5, 6].map(x => <option key={x} value={x}>{x} 人</option>)}
                    </select>
                  </div>
                );
              })}
            </div>
          )}
        </div>
        <div className="p-5 bg-slate-50 rounded-b-[32px] flex flex-wrap items-center gap-3 flex-shrink-0">
          <input ref={file} type="file" className="hidden" accept=".xlsx,.xls,.csv" onChange={e => { pickFile(e.target.files?.[0]); e.target.value = ''; }} />
          <button onClick={() => file.current?.click()} disabled={busy} className="px-4 py-3 rounded-2xl text-xs font-black border border-slate-300 text-slate-700 hover:bg-white">
            <i className="fa-solid fa-file-excel mr-1"></i>{busy ? '读取中…' : '用 Excel / CSV'}
          </button>
          {!isUni && <span className="text-sm text-slate-600">{count} 条线，共 <b className="text-slate-900">{sum}</b> 单</span>}
          <div className="ml-auto flex gap-2">
            <button onClick={onClose} className="px-5 py-3 rounded-2xl text-xs font-black text-slate-500 hover:text-slate-800">取消</button>
            <button
              onClick={() => (isUni ? onImportUni(text) : create())} disabled={!isUni && !sum}
              className="px-6 py-3 rounded-2xl bg-teal-700 text-white font-black text-sm hover:bg-teal-800 disabled:opacity-40"
            >生成排线</button>
          </div>
        </div>
      </div>
    </div>
  );
}
