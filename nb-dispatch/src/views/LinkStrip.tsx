import { useEffect, useState } from 'react';
import { BOOKMARK_VERSION, whichBookmark } from '../bookmarklet';
import { showNb, type LinkState } from '../link';
import { t } from '../i18n';

/** 要让人知道、多半要点一下的事。ask 的那种，书签面板上也会写 */
export interface Notice { id: string; ask?: boolean; text: string; acts: { label: string; go: () => void }[] }
interface Props { state: LinkState; /** 连着的书签是哪一版 */ version: string; /** 刚收到什么，或者 NB 开着别的批次 */ line: string; notices: Notice[]; /** NB 那边正在做什么 */ live: string; onInstall: () => void }

/** 每一页最上面一条：和 NB 连上没有、刚收到什么。连上以后什么都不用复制 */
export default function LinkStrip({ state, version, line, notices, live, onInstall }: Props) {
  // 点了「打开 NB」一分钟还没连上，多半是书签太旧
  const [opened, setOpened] = useState(0), [late, setLate] = useState(false), on = state === 'on' || state === 'other';
  useEffect(() => { if (!opened || on) { setLate(false); return; } const id = setTimeout(() => setLate(true), 60_000); return () => clearTimeout(id); }, [opened, on]);
  const open = () => { showNb(); setOpened(Date.now()); };
  // 没连上，刚自己贴了一张表：旧书签不会连，正好说一声；新书签没连上的，告诉他照旧贴也行
  const [pasted, setPasted] = useState('');
  useEffect(() => {
    const look = (e: ClipboardEvent) => { const v = (e.clipboardData?.getData('text') ?? '').match(/^NB\S+\t[^\t\r\n]*\t书签 (\S+)/)?.[1]; if (v) setPasted(v); };
    document.addEventListener('paste', look, true); return () => document.removeEventListener('paste', look, true);
  }, []);
  const used = state === 'on' ? version : pasted, kind = used ? whichBookmark(used) : null, old = state !== 'other' && !!kind?.old, behind = !on && !!kind?.behind, latest = !!kind && !kind.old && !kind.behind;
  const say = old ? t(`书签是旧的（${used}）。NB 12/29 改版了，旧书签圈不了区，会指错按钮。换上新的 ${BOOKMARK_VERSION}，再刷新 NB 页面。`, `Your bookmark is old (${used}). NB changed on 12/29, and the old one cannot draw zones and points at the wrong button. Get the new one (${BOOKMARK_VERSION}), then reload the NB page.`)
    : state === 'on' ? line || t('单量、号段、派单表自己来回，不用复制。', 'Volumes, ranges and the assign list go back and forth by themselves.')
    : state === 'other' ? t('网站开了两页，连着的是另一页。两页是同一张表，关掉这页也行。', 'This site is open twice and the other tab is the linked one. Both show the same board. You can close this one.')
      : state === 'lost' ? t('NB 刷新过或者关了。到 NB 再点一下书签，就接上了。', 'NB was reloaded or closed. Click the bookmark in NB again to link up.')
        : behind ? t(`刚贴的表是旧书签 ${pasted} 复制的，还能用。换上新书签，单量、号段自己过来，不用来回贴。`, `The table you pasted came from the older bookmark ${pasted}. It still works, but with the new one volumes and ranges come over by themselves.`)
        : latest ? t('没连上也能用，照旧复制、粘贴。想连上，在书签面板上点「连上排线网站」。', 'You can go on copying and pasting. To link up, press "Link the dispatch site" in the bookmark panel.')
        : opened ? t('NB 打开了。选好批次，点书签「NB 排线助手」，就连上了。', 'NB is open. Pick the batch and click the "NB helper" bookmark to link up.')
          : t('在 NB 选好批次，点书签「NB 排线助手」。单量、号段自己过来，不用复制。', 'Pick the batch in NB and click the "NB helper" bookmark. Volumes and ranges come over by themselves.');
  return (
    <section aria-label={t('和 NB 的连接', 'Link to NB')} className="mb-6 rounded-2xl border border-slate-200 bg-white text-sm">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3">
        {on ? <b className="text-teal-800">{t('✓ 连着 NB', '✓ Linked to NB')}</b> : state === 'lost' ? <b className="text-amber-900">{t('和 NB 断开了', 'Link to NB lost')}</b> : null}
        <p role="status" className={`min-w-0 flex-1 basis-64 ${old ? 'font-bold text-amber-900' : 'text-slate-700'}`}>{say}{state === 'on' && live && <span className="block font-bold text-slate-900">{t('NB：', 'NB: ')}{live}</span>}</p>
        {((late && !latest) || behind || old) && <button onClick={onInstall} className={old ? 'rounded-lg bg-amber-900 px-4 py-2 font-bold text-white hover:bg-amber-950' : 'font-bold text-teal-800 underline underline-offset-4'}>{behind || old ? t('换上新书签', 'Get the new bookmark') : t('还没连上？换上新书签', 'Still not linked? Get the new bookmark')}</button>}
        {state !== 'other' && <button onClick={open} className={`rounded-lg px-4 py-2 font-bold ${on || old ? 'border border-slate-300 text-slate-800 hover:bg-slate-50' : 'bg-teal-700 text-white hover:bg-teal-800'}`}>{on || state === 'lost' ? t('去 NB', 'Go to NB') : t('打开 NB', 'Open NB')}</button>}
      </div>
      {notices.map(n => (
        <div key={n.id} role={n.ask ? 'alert' : 'status'} className={`flex flex-wrap items-center gap-x-3 gap-y-2 border-t px-5 py-3 last:rounded-b-2xl ${n.ask ? 'border-amber-300 bg-amber-50 text-amber-950' : 'border-slate-200 text-slate-800'}`}>
          <p className={`min-w-0 flex-1 basis-64 ${n.ask ? 'font-bold' : ''}`}>{n.text}</p>
          {n.acts.map((a, i) => <button key={a.label} onClick={a.go} className={`rounded-lg px-4 py-2 font-bold ${n.ask && !i ? 'bg-amber-900 text-white hover:bg-amber-950' : 'border border-current hover:bg-white/60'}`}>{a.label}</button>)}
        </div>
      ))}
    </section>
  );
}
