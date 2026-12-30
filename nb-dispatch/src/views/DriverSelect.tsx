import { DRIVER_PANEL_ORDER, NB_TEAMS, type DriverRegistry } from '../types';
import { driverKey, isTeamMain, looksNb, nbDriver } from '../core/nb';
import { t } from '../i18n';

const rank = (id: string) => { const i = DRIVER_PANEL_ORDER.indexOf(id); return i < 0 ? 999 : i; };
/** 这家中介已经知道 NB 号的司机 */
export const teamDrivers = (team: string, reg: DriverRegistry) => Object.keys(reg).filter(id => reg[id].group === team && looksNb(id) && !isTeamMain(id)).sort();
export const companyDrivers = (reg: DriverRegistry) => Object.keys(reg).filter(id => reg[id].group === 'Company').sort((a, b) => rank(a) - rank(b));

interface Props { value: string; group?: string; registry: DriverRegistry; off: Set<string>; label: string; /** 名册里没有的人，照 NB 里的名字显示 */ name?: string; /** 平常是谁跑，列在最前面 */ usual?: string; onPick: (id: string) => void; className?: string; /** 只列这家的子账号；空着就是还在他家主账号上 */ only?: boolean }

/** 选谁跑：中介、个人司机、这家中介报过号的司机。选了人，名字、组、NB 号一起换 */
export default function DriverSelect({ value, group = '', registry, off, label, onPick, className = '', name, usual = '', only }: Props) {
  const key = driverKey(value, registry), company = companyDrivers(registry), mine = NB_TEAMS[group] ? teamDrivers(group, registry) : [];
  const listed = !key || isTeamMain(key) || company.includes(key) || mine.includes(key);
  const pick = (v: string) => {
    if (v !== '__type') return onPick(v || (only ? NB_TEAMS[group] : ''));
    const typed = (window.prompt(t('输入 NB 司机号（900 开头的 5 位或 8 位）', 'Type the NB driver ID (5 or 8 digits, starts with 900)')) ?? '').replace(/\D/g, '');
    if (!typed) return;
    const id = driverKey(typed, registry);
    if (!registry[id] && !looksNb(id)) return window.alert(t(`${typed} 不像 NB 司机号，没有改`, `${typed} does not look like an NB driver ID. Nothing changed`));
    onPick(id);
  };
  return (
    <select value={only && isTeamMain(key) ? '' : key} aria-label={label} onChange={e => pick(e.target.value)}
      className={`max-w-[190px] bg-white border border-slate-200 rounded-lg px-2 py-1.5 text-xs font-bold text-slate-800 focus:border-teal-600 focus:outline-none ${className}`}>
      <option value="">{only ? t(`等 ${group} 报司机`, `Waiting for ${group}`) : t('未定', 'Not set')}</option>
      {!listed && <option value={key}>{registry[key]?.name ?? name ?? ''} {nbDriver(key, group, registry).id || key}</option>}
      {usual && <optgroup label={t('默认', 'Usual')}><option value={usual}>{isTeamMain(usual) ? registry[usual]?.name?.toUpperCase() ?? usual : `${registry[usual]?.name ?? ''} ${nbDriver(usual, 'Company', registry).id || t('没有 NB 号', 'no NB ID')}`}{off.has(usual) ? t('（休息）', ' (off)') : ''}</option></optgroup>}
      {!only && <optgroup label={t('中介', 'Broker teams')}>{Object.entries(NB_TEAMS).map(([team, id]) => <option key={id} value={id}>{team.toUpperCase()}</option>)}</optgroup>}
      {mine.length > 0 && <optgroup label={t(`${group} 的司机`, `${group} drivers`)}>{mine.map(id => <option key={id} value={id}>{registry[id].name} {id}</option>)}</optgroup>}
      {!only && <optgroup label={t('个人司机', 'Own drivers')}>{company.map(id => (
        <option key={id} value={id}>{registry[id].name} {nbDriver(id, 'Company', registry).id || t('没有 NB 号', 'no NB ID')}{off.has(id) ? t('（休息）', ' (off)') : ''}</option>
      ))}</optgroup>}
      <option value="__type">{t('手填 NB 号…', 'Type an NB ID…')}</option>
    </select>
  );
}
