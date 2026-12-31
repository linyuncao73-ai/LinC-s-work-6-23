import sops from '../data/sop.json';
import { lang, t } from '../i18n';

type Sop = { id: string; zh: string; en: string; date: string; /** 哪种语言有几页 */ files: { zh?: number; en?: number } };
export const SOPS = sops as Sop[];
export const sopFile = (id: string, l: string) => `sop/${id}-${l}.pdf`;

/** 使用 SOP 的 PDF。文件在 public/sop/，清单在 data/sop.json，都由 scripts/sop.py 写 */
export default function SopCard() {
  const order = lang === 'zh' ? (['zh', 'en'] as const) : (['en', 'zh'] as const);
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5">
      <h2 className="font-bold text-slate-900">{t('使用 SOP', 'SOP')}</h2>
      <ul className="mt-2 divide-y divide-slate-100">
        {SOPS.map(s => (
          <li key={s.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-2 text-sm text-slate-700">
            <span className="font-bold text-slate-900">{t(s.zh, s.en)}</span>
            <span className="text-slate-600">{t(`${s.date} 更新`, `Updated ${s.date}`)}</span>
            <span className="flex flex-wrap gap-2">{order.filter(l => s.files[l]).map((l, i) => (
              <a key={l} href={`${sopFile(s.id, l)}?v=${s.date}`} target="_blank" rel="noopener noreferrer" className={`rounded-lg px-4 py-2 text-sm font-bold ${i ? 'border border-teal-700 text-teal-800 hover:bg-teal-50' : 'bg-teal-700 text-white hover:bg-teal-800'}`}>
                {l === 'zh' ? t('中文 PDF', 'Chinese PDF') : t('英文 PDF', 'English PDF')}<span className="ml-2 font-normal">{t(`${s.files[l]} 页`, `${s.files[l]} pages`)}</span></a>))}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
