
import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import ImportModal, { type Prefill } from './views/ImportModal';
import NbView from './views/NbView';
import MessagesView from './views/MessagesView';
import SopCard from './views/SopCard';
import InstallCard, { DaySteps, NightSteps, TrialCard, wantsTrial } from './views/InstallCard';
import BookmarkCheck, { gotBookmark, hasBookmark } from './views/BookmarkCheck';
import LinkStrip, { type Notice } from './views/LinkStrip';
import DriverSelect, { companyDrivers, teamDrivers } from './views/DriverSelect';
import { askLang, keepZh, lang, setLang, t } from './i18n';
import { baseOf, buildFromTotals, buildLines, defaultK, driverFields, isChecked, isConfirmed, isExtra, isTeamMain, learnShares, looksNb, nbDriver, nextCut, NB_IDS, NB_TEAMS, parseLineTotals, parseRouteNum, rangeLabel, rangeMap, refreshTotals, segments, teamOfNbId, tidyRows, totalsOnly, usualOf, zonesOf, type Totals } from './core/nb';
import { applyNbBoard, applyNbGiven, applyNbTable, asNbTable, assignList, assignState, boardDiffs, doneOnly, isNbBoard, isNbGiven, isNbTable, isNbTotals, markMove, parseNbBoard, parseNbTable, planDiffs, sayTable, takePlan, type NbBoard, type PlanAsk, type TableSay } from './core/nbTable';
import { arrived, linkStep, liveSay, readNow, sameBatch, seenAfter, type Live, type NbNow, type Seen } from './core/nbLink';
import { NB_URL, showNb, useNbLink, useSameBoard, type Ask, type Card, type Reply } from './link';
import { isNbPeople, nameRows, parseNbRoster, takePeople } from './core/roster';
import { parseExcelFile } from './services/excelParser';
import { RouteData, AGENCIES, REMOVED_DRIVER_IDS, REVIVED_DRIVER_IDS, BatchInfo, INITIAL_DRIVER_REGISTRY, DriverRegistry, partitionRegistry, keepNames, PLACEHOLDER_MAPPING, ZONE_NAMES, SCAN_ID_MAP, ALLOWED_TIME_SLOTS, getDefaultTimeSlot, getDispatchDateString, findBatch, boardDay, boardCovers, EbinderData, DRIVER_MAX_CAPACITIES, BROKER_MIN_CUT, getOffDriverIds } from './types';
import { getStoredApiKey, setStoredApiKey } from './services/apiKey';
import { saveSnapshot, loadSnapshot, fetchCloudUpdatedAt, saveRoster, loadRoster, savePending, loadPending, saveArchive, listArchives, loadArchive, ArchiveEntry, getTeamPasscode, setTeamPasscode, DispatchSnapshot } from './services/cloudSync';
import { applyReply, candidatesOf, collectUnknownDrivers, findTeamMismatches, parseReply, replyProblems, type FeedbackOp, type SkippedLine } from './services/feedbackParser';
import { getHoldSuggestions } from './services/holdSuggestions';

/** 页面上一段的叫法和 NB 一致：33014-3-1 → 33014-1NB，剪出去的写成 33014-1NB ✂1 */
const zoneName = (routeNum: string) => { const p = parseRouteNum(routeNum); return p?.zone === 0 ? `${p.base} ${t('飞单', 'stray')}${p.cut ? ` ${p.cut + 1}` : ''}` : p ? `${p.base}-${p.zone}NB${p.cut ? ` ✂${p.cut}` : ''}` : routeNum; };

const ApiKeyModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const [value, setValue] = useState(getStoredApiKey());
  const [passcode, setPasscode] = useState(getTeamPasscode());
  const save = () => {
    setStoredApiKey(value);
    setTeamPasscode(passcode);
    onClose();
  };
  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[1100] flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-white rounded-3xl p-8 max-w-md w-full shadow-2xl" onClick={e => e.stopPropagation()}>
        <div className="flex items-center gap-3 mb-4">
          <div className="w-10 h-10 bg-slate-100 rounded-xl flex items-center justify-center text-slate-600"><i className="fa-solid fa-gear"></i></div>
          <h3 className="text-lg font-black text-slate-900">{t('设置', 'Settings')}</h3>
        </div>
        <label htmlFor="nb-passcode" className="block text-sm font-bold text-slate-800 mb-1">{t('团队口令', 'Team passcode')}</label>
        <p className="text-xs text-slate-600 mb-3 leading-relaxed">
          {t('存到云端的排线用它加密，填了同一个口令的电脑才读得到。口令问 Lin。留空就是不加密，知道网址的人都能读。', 'Locks what you save to the cloud. Only computers with the same passcode can read it. Ask Lin for it. Left empty, anyone with the site address can read it.')}
        </p>
        <input
          id="nb-passcode"
          type="password"
          value={passcode}
          onChange={e => setPasscode(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') save(); }}
          className="w-full px-4 py-3 border-2 border-slate-200 rounded-xl text-sm font-mono focus:border-teal-600 focus:outline-none mb-5"
          autoFocus
        />
        <label htmlFor="nb-key" className="block text-sm font-bold text-slate-800 mb-1">{t('Gemini key（只有「用截图」要）', 'Gemini key (only for screenshots)')}</label>
        <p className="text-xs text-slate-600 mb-3 leading-relaxed">
          {t('平时不用填。只存在这台电脑，不会上传。', 'Normally leave it empty. Kept on this computer only.')} <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer" className="text-blue-700 underline">aistudio.google.com/apikey</a>
        </p>
        <input
          id="nb-key"
          type="password"
          value={value}
          onChange={e => setValue(e.target.value)}
          className="w-full px-4 py-3 border-2 border-slate-200 rounded-xl text-sm font-mono focus:border-teal-600 focus:outline-none mb-4"
        />
        <div className="flex gap-3">
          <button onClick={onClose} className="flex-1 py-3 rounded-xl text-xs font-black bg-slate-100 text-slate-500 hover:bg-slate-200 transition-all">{t('取消', 'Cancel')}</button>
          <button onClick={save} className="flex-1 py-3 rounded-xl text-xs font-black bg-teal-700 text-white hover:bg-teal-800 transition-all">{t('保存', 'Save')}</button>
        </div>
      </div>
    </div>
  );
};

/**
 * Custom sort function for route numbers like 33011-1, 33011-1.1, 33011-4-1
 */
const compareRouteNums = (a: string, b: string) => {
  // 飞单的区号是 0，排在这条线最后
  const parts = (s: string) => s.split(/[-.]/).map((n, i) => (i === 2 && n === '0' ? 99 : parseFloat(n) || 0)), pa = parts(a), pb = parts(b);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const va = pa[i] || 0;
    const vb = pb[i] || 0;
    if (va !== vb) return va - vb;
  }
  return 0;
};

// Broker team → WhatsApp group invite link, baked in so every machine gets
// the buttons without manual setup. UI/cloud edits override these; empty
// saved values fall back to the defaults.
const DEFAULT_TEAM_CONTACTS: Record<string, string> = {
  Chris: 'https://chat.whatsapp.com/D6dTisW7Y9u9uEqWb7icT8?s=cl&p=i&ilr=4',
  Kaneza: 'https://chat.whatsapp.com/DAlSnTKZxV6GLu9xCAVdla?s=cl&p=i&ilr=4',
  Alawi: 'https://chat.whatsapp.com/IcVd9F525552sweiMSHUSH?s=cl&p=i&ilr=4',
  Parfait: 'https://chat.whatsapp.com/IxDlMJQwU9GKzluNRRppNi?s=cl&p=i&ilr=4',
  Alain: 'https://chat.whatsapp.com/D3petkiPjMf4Hpar4JmF29',
};

const withDefaultContacts = (saved?: Record<string, string> | null): Record<string, string> => {
  const out = { ...DEFAULT_TEAM_CONTACTS };
  for (const [k, v] of Object.entries(saved || {})) {
    if (v && v.trim()) out[k] = v;
  }
  return out;
};

const getAgencyColor = (group: string) => {
  switch (group) {
    case 'Kaneza': return 'bg-rose-100 text-rose-900 border-rose-200';
    case 'Alain': return 'bg-blue-600 text-white border-blue-700';
    case 'Parfait': return 'bg-purple-100 text-purple-900 border-purple-200';
    case 'Alawi': return 'bg-fuchsia-100 text-fuchsia-900 border-fuchsia-200';
    case 'Chris': return 'bg-emerald-100 text-emerald-900 border-emerald-200';
    case 'Company': return 'bg-slate-200 text-slate-900 border-slate-300 shadow-sm';
    default: return 'bg-gray-200 text-gray-800 border-gray-300';
  }
};

const SplitModal: React.FC<{
  route: RouteData;
  teamDrivers: { id: string; name: string }[];
  driverCap?: number;
  onClose: () => void;
  onConfirm: (firstVolume: number, secondDriverId: string | null) => void;
}> = ({ route, teamDrivers, driverCap, onClose, onConfirm }) => {
  const isCapacitySplit = route.capacityStatus === 'split-recommended' && (route.capacityExcess ?? 0) > 0;
  // Broker routes split within the same team: one step, pick the driver ID directly.
  const isBrokerRoute = AGENCIES.includes(route.driverGroup || '');
  const smartDefault = Math.min(
    route.orderVolume - 1,
    Math.max(1, isCapacitySplit
      ? route.orderVolume - (route.capacityExcess ?? 0)
      : Math.floor(route.orderVolume / 2)
    )
  );
  const [splitVal, setSplitVal] = useState<number>(smartDefault);
  const [step, setStep] = useState<'volume' | 'broker'>('volume');
  const [manualId, setManualId] = useState('');

  // 实时数量提醒（不阻塞确认）：剪给中介低于 120 件中介多半不接；
  // 司机部分超过他的上限也标红。
  const part2Vol = route.orderVolume - splitVal;
  const brokerTooSmall = !isBrokerRoute && part2Vol > 0 && part2Vol < BROKER_MIN_CUT;
  const overCap = driverCap != null && splitVal > driverCap;

  return (
    <div className="fixed inset-0 z-[1100] flex items-center justify-center p-6">
      <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" onClick={onClose}></div>
      <div className="bg-white rounded-[32px] shadow-2xl border border-slate-100 w-full max-w-md relative overflow-hidden">
        <div className="p-8 border-b border-slate-50">
          <h3 className="text-xl font-black text-slate-800">{t('剪单', 'Split')} {zoneName(route.routeNum)}</h3>
          <p className="text-slate-600 text-xs font-bold mt-1">{step === 'volume' ? t('第 1 步：留多少', 'Step 1: how many to keep') : t('第 2 步：剪给谁', 'Step 2: who takes the rest')}</p>
        </div>

        {step === 'volume' ? (
          <>
            <div className="p-8 space-y-6">
              {isCapacitySplit && (
                <div className="bg-orange-50 border border-orange-100 rounded-2xl px-5 py-4">
                  <p className="text-xs text-orange-800">{t(`超过司机上限 ${route.capacityExcess} 单。已按上限填好，多的剪出去。`, `${route.capacityExcess} orders over the driver's limit. Filled in for you: the driver keeps the limit, the rest is cut.`)}</p>
                </div>
              )}
              <div className="bg-slate-50 p-6 rounded-2xl flex justify-between items-center">
                <div>
                  <p className="text-[10px] font-black text-slate-400 uppercase">{t('一共', 'Total')}</p>
                  <p className="text-2xl font-black text-slate-800">{route.orderVolume}</p>
                </div>
                <div className="w-12 h-12 bg-white rounded-xl flex items-center justify-center text-slate-300">
                  <i className="fa-solid fa-scissors"></i>
                </div>
              </div>
              <div className="space-y-2">
                <label className="text-[10px] font-black text-slate-400 uppercase ml-1">{t('这个司机留多少单', 'Orders this driver keeps')}</label>
                <input
                  type="number"
                  value={splitVal}
                  max={route.orderVolume - 1}
                  min={1}
                  onChange={(e) => setSplitVal(Math.min(route.orderVolume - 1, Math.max(1, parseInt(e.target.value) || 0)))}
                  className="w-full bg-slate-50 border-2 border-slate-100 focus:border-orange-500 focus:outline-none rounded-2xl px-6 py-4 text-xl font-black text-orange-600 transition-all"
                />
              </div>
              <div className="grid grid-cols-2 gap-3 text-center">
                <div className={`p-3 rounded-xl ${overCap ? 'bg-red-50 border-2 border-red-300' : 'bg-blue-50'}`}>
                  <p className={`text-[9px] font-black uppercase ${overCap ? 'text-red-400' : 'text-blue-400'}`}>{t('留下', 'Keeps')}</p>
                  <p className={`text-xl font-black ${overCap ? 'text-red-600' : 'text-blue-700'}`}>{splitVal}</p>
                </div>
                <div className={`p-3 rounded-xl ${brokerTooSmall ? 'bg-red-50 border-2 border-red-300' : 'bg-orange-50'}`}>
                  <p className={`text-[9px] font-black uppercase ${brokerTooSmall ? 'text-red-400' : 'text-orange-400'}`}>{t('剪出去', 'Cut')}</p>
                  <p className={`text-xl font-black ${brokerTooSmall ? 'text-red-600' : 'text-orange-700'}`}>{part2Vol}</p>
                </div>
              </div>
              {overCap && (
                <p className="text-xs font-bold text-red-600 -mt-3">
                  <i className="fa-solid fa-triangle-exclamation mr-1"></i>
                  {t(`超过${route.driverName ? ` ${route.driverName} 的` : '司机'}上限 ${driverCap} 单`, `Over the limit of ${driverCap}${route.driverName ? ` for ${route.driverName}` : ''}`)}
                </p>
              )}
              {brokerTooSmall && (
                <p className="text-xs font-bold text-red-600 -mt-3">
                  <i className="fa-solid fa-triangle-exclamation mr-1"></i>
                  {t(`给中介少于 ${BROKER_MIN_CUT} 单，中介可能不接`, `Fewer than ${BROKER_MIN_CUT} orders. The broker may refuse`)}
                </p>
              )}
              {isBrokerRoute && (
                <div className="space-y-2">
                  <p className="text-[10px] font-black text-slate-400 uppercase">{t(`剪给 ${route.driverGroup} 的谁，点一下就好`, `Pick the ${route.driverGroup} driver for the cut`)}</p>
                  <div className="grid grid-cols-3 gap-2 max-h-40 overflow-y-auto">
                    {teamDrivers.filter(d => d.id !== route.driverId).map(d => (
                      <button
                        key={d.id}
                        onClick={() => onConfirm(splitVal, d.id)}
                        className="py-2 px-2 rounded-xl text-xs font-bold border border-slate-200 text-slate-700 hover:border-orange-400 hover:bg-orange-50 transition-all"
                      >
                        {d.name}<span className="block font-mono text-[11px] text-slate-500">{d.id}</span>
                      </button>
                    ))}
                  </div>
                  <div className="flex gap-2">
                    <input
                      value={manualId}
                      onChange={e => setManualId(e.target.value.replace(/\D/g, ''))}
                      onKeyDown={e => { if (e.key === 'Enter' && manualId) onConfirm(splitVal, manualId); }}
                      placeholder={t('或手填 NB 司机号', 'or type an NB driver ID')}
                      className="flex-1 px-4 py-2.5 border-2 border-slate-100 rounded-xl text-xs font-mono focus:border-teal-600 focus:outline-none"
                    />
                    <button
                      onClick={() => onConfirm(splitVal, manualId)}
                      disabled={!manualId}
                      className="px-5 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-black hover:bg-slate-800 transition-all disabled:opacity-30"
                    >
                      OK
                    </button>
                  </div>
                </div>
              )}
            </div>
            <div className="p-8 bg-slate-50 grid grid-cols-2 gap-4">
              <button onClick={onClose} className="px-6 py-4 rounded-2xl font-black text-xs text-slate-400 hover:text-slate-600 transition-all">{t('取消', 'Cancel')}</button>
              {isBrokerRoute ? (
                <button onClick={() => onConfirm(splitVal, null)} className="px-6 py-4 rounded-2xl font-black text-xs border border-slate-200 text-slate-500 hover:bg-slate-100 transition-all">
                  {t('先剪开，人等中介报', 'Split now, driver later')}
                </button>
              ) : (
                <button onClick={() => setStep('broker')} className="px-6 py-4 rounded-2xl bg-slate-900 text-white font-black text-xs hover:bg-slate-800 transition-all shadow-lg shadow-slate-200">
                  {t('下一步：剪给谁', 'Next: who takes it')}
                </button>
              )}
            </div>
          </>
        ) : (
          <>
            <div className="p-8 space-y-4">
              <div className={`rounded-2xl px-5 py-3 flex justify-between text-sm border ${brokerTooSmall || overCap ? 'bg-red-50 border-red-200' : 'bg-orange-50 border-orange-100'}`}>
                <span className={`font-black ${overCap ? 'text-red-600' : 'text-blue-700'}`}>{t('留下', 'Keeps')} {splitVal}</span>
                <span className={`font-black ${brokerTooSmall ? 'text-red-600' : 'text-orange-700'}`}>{t('剪出去', 'Cut')} {part2Vol}</span>
              </div>
              {brokerTooSmall && (
                <p className="text-xs font-bold text-red-600">
                  <i className="fa-solid fa-triangle-exclamation mr-1"></i>
                  {t(`给中介少于 ${BROKER_MIN_CUT} 单，中介可能不接。可以回上一步改`, `Fewer than ${BROKER_MIN_CUT} orders. The broker may refuse. Go back to change it`)}
                </p>
              )}
              <p className="text-[10px] font-black text-slate-400 uppercase">{t('剪给哪家', 'Which broker')}</p>
              <div className="grid grid-cols-3 gap-3">
                {AGENCIES.map(agency => (
                  <button
                    key={agency}
                    onClick={() => onConfirm(splitVal, NB_TEAMS[agency])}
                    className={`py-3 px-2 rounded-2xl text-xs font-black border transition-all hover:shadow-md ${getAgencyColor(agency)}`}
                  >
                    {agency}
                  </button>
                ))}
                <button
                  onClick={() => onConfirm(splitVal, null)}
                  className="py-3 px-2 rounded-2xl text-xs font-black border border-slate-200 text-slate-500 hover:bg-slate-50 transition-all"
                >
                  {t('还没定', 'Not sure yet')}
                </button>
              </div>
            </div>
            <div className="p-8 bg-slate-50">
              <button onClick={() => setStep('volume')} className="w-full py-3 rounded-2xl font-black text-xs text-slate-600 hover:text-slate-800 transition-all">
                {t('← 上一步', '← Back')}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

const ReassignModal: React.FC<{
  route: RouteData;
  registry: DriverRegistry;
  availableDrivers: string[];
  onClose: () => void;
  onReassign: (driverId: string) => void;
}> = ({ route, registry, availableDrivers, onClose, onReassign }) => (
  <div className="fixed inset-0 z-[1100] flex items-center justify-center p-6">
    <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" onClick={onClose}></div>
    <div role="dialog" aria-label={t('换人', 'Reassign')} className="bg-white rounded-3xl shadow-2xl border border-slate-100 w-full max-w-sm relative overflow-hidden">
      <div className="p-6 border-b border-slate-100">
        <h3 className="text-lg font-black text-slate-800">{t('换人', 'Reassign')} {zoneName(route.routeNum)}</h3>
        <p className="text-slate-600 text-xs font-bold mt-1">{t(`${route.driverName} 休息，${route.orderVolume} 单给谁`, `${route.driverName} is off. Who takes the ${route.orderVolume} orders?`)}</p>
      </div>
      <div className="p-6 space-y-4">
        <div>
          <p className="text-xs font-bold text-slate-600 mb-2">{t('中介', 'Broker teams')}</p>
          <div className="flex flex-wrap gap-2">
            {AGENCIES.map(agency => (
              <button key={agency} onClick={() => onReassign(NB_TEAMS[agency])} className={`px-3 py-1.5 rounded-xl text-xs font-black border transition-all hover:shadow-sm ${getAgencyColor(agency)}`}>{agency}</button>
            ))}
          </div>
        </div>
        <div>
          <p className="text-xs font-bold text-slate-600 mb-2">{t('没休息的个人司机', 'Own drivers who are working')}</p>
          <div className="space-y-1 max-h-52 overflow-y-auto">
            {availableDrivers.length === 0 && <p className="text-xs text-slate-600 px-2">{t('没有了', 'Nobody left')}</p>}
            {availableDrivers.map(id => (
              <button key={id} onClick={() => onReassign(id)} className="w-full text-left px-3 py-2 rounded-xl text-xs font-bold hover:bg-slate-50 flex justify-between items-center transition-all">
                <span className="text-slate-800">{registry[id].name}</span>
                <span className="font-mono text-slate-600">{nbDriver(id, 'Company', registry).id || t('没有 NB 号', 'no NB ID')}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
      <div className="p-5 bg-slate-50">
        <button onClick={onClose} className="w-full py-2 rounded-2xl font-black text-xs text-slate-600 hover:text-slate-800 transition-all">{t('取消', 'Cancel')}</button>
      </div>
    </div>
  </div>
);

const BatchSplitModal: React.FC<{
  overRoutes: RouteData[];
  onClose: () => void;
  onConfirm: (picks: Record<string, string | null>) => void;
}> = ({ overRoutes, onClose, onConfirm }) => {
  const [picks, setPicks] = useState<Record<string, string | null>>({});
  return (
    <div className="fixed inset-0 z-[1100] flex items-center justify-center p-6">
      <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" onClick={onClose}></div>
      <div className="bg-white rounded-[32px] shadow-2xl border border-slate-100 w-full max-w-xl relative flex flex-col max-h-[85vh]">
        <div className="p-7 border-b border-slate-50 flex-shrink-0">
          <h3 className="text-xl font-black text-slate-800">{t(`${overRoutes.length} 段超过司机上限`, `${overRoutes.length} routes over the driver's limit`)}</h3>
          <p className="text-slate-600 text-xs font-bold mt-1">{t('多出来的单剪给哪家', 'Pick a broker for the extra orders')}</p>
        </div>
        <div className="overflow-y-auto flex-1 p-6 space-y-4">
          {overRoutes.map(route => {
            const driverKeeps = route.orderVolume - (route.capacityExcess ?? 0);
            const brokerTakes = route.capacityExcess ?? 0;
            const picked = picks[route.id] ?? null;
            return (
              <div key={route.id} className="bg-slate-50 rounded-2xl p-5">
                <div className="flex items-center justify-between mb-3">
                  <div>
                    <p className="font-black text-slate-800">{zoneName(route.routeNum)}</p>
                    <p className="text-xs text-slate-600 mt-0.5">
                      {route.driverName} <span className="text-blue-700 font-bold">{t(`留 ${driverKeeps}`, `keeps ${driverKeeps}`)}</span>{t('，', ', ')}<span className="text-orange-700 font-bold">{t(`剪出 ${brokerTakes}`, `cut ${brokerTakes}`)}</span>
                    </p>
                  </div>
                  {picked && (
                    <span className="text-[10px] font-black text-emerald-700 bg-emerald-50 px-2 py-1 rounded-lg border border-emerald-200">✓</span>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  {AGENCIES.map(agency => {
                    const agId = NB_TEAMS[agency];
                    const isSelected = picked === agId;
                    return (
                      <button
                        key={agency}
                        onClick={() => setPicks(p => ({ ...p, [route.id]: agId }))}
                        className={`px-3 py-1.5 rounded-xl text-xs font-black border transition-all ${isSelected ? 'ring-2 ring-orange-400 ' + getAgencyColor(agency) : getAgencyColor(agency) + ' opacity-70 hover:opacity-100'}`}
                      >
                        {agency}
                      </button>
                    );
                  })}
                  <button
                    onClick={() => setPicks(p => { const n = { ...p }; delete n[route.id]; return n; })}
                    className="px-3 py-1.5 rounded-xl text-xs font-black border border-slate-200 text-slate-400 hover:bg-slate-100 transition-all"
                  >
                    {t('先不剪', 'Leave it')}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
        <div className="p-6 bg-slate-50 flex-shrink-0 grid grid-cols-2 gap-4">
          <button onClick={onClose} className="py-4 rounded-2xl font-black text-xs text-slate-400 hover:text-slate-600 transition-all">{t('取消', 'Cancel')}</button>
          <button onClick={() => onConfirm(picks)} disabled={!Object.keys(picks).length} className="py-4 rounded-2xl bg-slate-900 text-white font-black text-xs hover:bg-slate-800 transition-all shadow-lg shadow-slate-200 disabled:opacity-40">
            {t(`剪 ${Object.keys(picks).length} 段`, `Split ${Object.keys(picks).length}`)}
          </button>
        </div>
      </div>
    </div>
  );
};

const AvailabilityPanel: React.FC<{
  offDriverIds: Set<string>;
  registry: DriverRegistry;
  batchDate: string;
  onManualToggle: (driverId: string, setOff: boolean) => void;
  onClose: () => void;
}> = ({ offDriverIds, registry, batchDate, onManualToggle, onClose }) => {
  // 没有 NB 号的在 NB 里派不了，不算「能上」，单独写一行
  const removed = new Set(REMOVED_DRIVER_IDS), all = companyDrivers(registry).filter(id => !removed.has(id)), hasNb = (id: string) => !!nbDriver(id, 'Company', registry).id, ids = all.filter(hasNb), noNb = all.filter(id => !hasNb(id));
  const offCount = ids.filter(id => offDriverIds.has(id)).length;
  return (
    <div className="bg-white rounded-3xl shadow-sm border border-slate-100 p-6 mb-6">
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 mb-4">
        <h3 className="font-black text-slate-800">{t(`${batchDate} 谁休息`, `Who is off on ${batchDate}`)}</h3>
        <p className="text-xs text-slate-600">{t('点名字就是休息，再点一次取消。他的线会变红，点「换人」改派。', 'Click a name to mark them off, click again to undo. Their routes turn red. Press "Reassign" there.')}</p>
        <span className={`text-xs font-black px-3 py-1 rounded-lg ${offCount > 0 ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'}`}>{t(`${offCount} 人休息，${ids.length - offCount} 人能上`, `${offCount} off, ${ids.length - offCount} working`)}</span>
        <button onClick={onClose} aria-label={t('收起', 'Hide')} className="ml-auto text-slate-500 hover:text-slate-800 p-1"><i className="fa-solid fa-xmark"></i></button>
      </div>
      <div className="flex flex-wrap gap-2">
        {ids.map(id => {
          const isOff = offDriverIds.has(id), cap = registry[id].maxCapacity ?? DRIVER_MAX_CAPACITIES[id], nb = nbDriver(id, 'Company', registry).id;
          return (
            <button key={id} onClick={() => onManualToggle(id, !isOff)} aria-pressed={isOff}
              className={`px-3 py-1.5 rounded-xl border text-left transition-all ${isOff ? 'bg-amber-50 border-amber-300' : 'bg-emerald-50 border-emerald-200 hover:border-emerald-500'}`}>
              <span className={`block text-xs font-black ${isOff ? 'text-amber-800 line-through' : 'text-emerald-900'}`}>{registry[id].name}</span>
              <span className={`block text-[11px] ${isOff ? 'text-amber-800' : 'text-emerald-800'}`}>{isOff ? t('休息', 'off') : `${nb}${cap ? t(`，最多 ${cap}`, `, max ${cap}`) : ''}`}</span>
            </button>
          );
        })}
      </div>
      {noNb.length > 0 && <p className="mt-3 text-xs text-slate-600">{t(`没有 NB 号，在 NB 里派不了：${noNb.map(id => registry[id].name).join('、')}。要用就问 Lin 要号，填在「名册」里。`, `No NB ID, so they cannot be assigned in NB: ${noNb.map(id => registry[id].name).join(', ')}. To use one, ask Lin for the ID and enter it under "Roster".`)}</p>}
    </div>
  );
};

const HistoryModal: React.FC<{
  onClose: () => void;
  onRestore: (entry: ArchiveEntry) => void;
}> = ({ onClose, onRestore }) => {
  const [entries, setEntries] = useState<ArchiveEntry[] | null>(null);
  useEffect(() => {
    listArchives().then(setEntries).catch(() => setEntries([]));
  }, []);
  const fmtTime = (iso: string) => {
    try {
      return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(iso));
    } catch { return ''; }
  };
  return (
    <div className="fixed inset-0 z-[1100] flex items-center justify-center p-6">
      <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" onClick={onClose}></div>
      <div className="bg-white rounded-[32px] shadow-2xl border border-slate-100 w-full max-w-md relative flex flex-col max-h-[80vh]">
        <div className="p-7 border-b border-slate-50 flex-shrink-0">
          <h3 className="text-xl font-black text-slate-800">{t('以前的排线', 'Past days')}</h3>
          <p className="text-slate-600 text-xs font-bold mt-1">{t('每次存到云端，都会按日期留一份', 'Each time you save to the cloud, a copy is kept for that day')}</p>
        </div>
        <div className="flex-1 overflow-y-auto p-5 space-y-2">
          {entries === null && <p className="text-xs text-slate-400 text-center py-8"><i className="fa-solid fa-spinner animate-spin mr-2"></i>{t('加载中…', 'Loading…')}</p>}
          {entries !== null && entries.length === 0 && <p className="text-xs text-slate-400 text-center py-8">{t('还没有。存一次云端就有当天的。', 'Nothing yet. Save to the cloud once to create one.')}</p>}
          {entries?.map(entry => (
            <button
              key={entry.id}
              onClick={() => onRestore(entry)}
              className="w-full flex justify-between items-center px-5 py-3.5 rounded-2xl border border-slate-100 hover:border-orange-300 hover:bg-orange-50/40 transition-all text-left"
            >
              <span className="font-black text-slate-800 text-sm">{entry.dateLabel}</span>
              <span className="text-xs text-slate-600">{t('存于', 'saved')} {fmtTime(entry.updatedAt)}</span>
            </button>
          ))}
        </div>
        <div className="p-5 bg-slate-50 flex-shrink-0">
          <button onClick={onClose} className="w-full py-3 rounded-2xl font-black text-xs text-slate-600 hover:text-slate-800 transition-all">{t('关闭', 'Close')}</button>
        </div>
      </div>
    </div>
  );
};

const FeedbackModal: React.FC<{
  routes: RouteData[];
  registry: DriverRegistry;
  onClose: () => void;
  /** go：填好表，接着去 NB 转单 */
  onApply: (ops: FeedbackOp[], addUnknownDrivers: boolean, go?: boolean) => void;
  /** 已经复制好的回复，打开就读 */
  first: string;
  /** 和 NB 连着：名单是新的，也能直接去转单 */
  linked: boolean;
  canGo: boolean;
}> = ({ routes, registry, onClose, onApply, first, linked, canGo }) => {
  const [text, setText] = useState(first);
  const [phase, setPhase] = useState<'input' | 'parsing' | 'preview'>('input');
  const [ops, setOps] = useState<FeedbackOp[]>([]);
  const [skipped, setSkipped] = useState<SkippedLine[]>([]);
  const [checked, setChecked] = useState<Record<number, boolean>>({});
  const [addUnknown, setAddUnknown] = useState(true);
  const [error, setError] = useState('');

  const problems = useMemo(() => ops.map(op => replyProblems(op, routes, registry, linked)), [ops, routes, registry, linked]);
  // 中介只改自己的线。落到别人线上的，多半是子线号打错了
  const mismatches = useMemo(() => findTeamMismatches(ops, routes, registry), [ops, routes, registry]);
  const unknownDrivers = useMemo(() => collectUnknownDrivers(ops.filter((_, i) => checked[i]), routes, registry), [ops, checked, routes, registry]);

  /** 用了这几条，每一段在 NB 里要做什么 */
  const todo = useMemo(() => new Map(ops.flatMap(op => applyReply(routes, [op], registry).touched.map(x => [x.row.routeNum, x] as const))), [ops, routes, registry]);

  const parse = async (text: string) => {
    setPhase('parsing');
    setError('');
    try {
      const candidates = candidatesOf(routes);
      // 规则读：马上出结果，不联网。一条都没读出来、又填过 key 时才用 AI
      const read = parseReply(text, candidates, registry);
      let found = read.ops;
      if (!found.length && getStoredApiKey()) found = await (await import('./services/feedbackAi')).parseBrokerFeedback(text, candidates);
      if (!found.length && !read.skipped.some(x => x.pick)) {
        setError([t('没读出「哪条线派给谁」。要有线号（写地名、号段也行）和司机的号或名字，例如 18-1 90002001 Adam。', 'Could not find any route with a driver. It needs a route (a place or a range also works) and a driver ID or name, e.g. 18-1 90002001 Adam.'), ...read.skipped.map(x => `${x.line}: ${x.why}`)].join('\n'));
        setPhase('input');
        return;
      }
      const bad = new Set(findTeamMismatches(found, routes, registry).map(m => m.opIndex));
      setOps(found);
      setSkipped(read.skipped);
      // 有疑问的默认不勾，问清楚了再勾
      setChecked(Object.fromEntries(found.map((op, i) => [i, !bad.has(i) && !replyProblems(op, routes, registry, linked).length])));
      setPhase('preview');
    } catch (err: any) {
      setError(err.message || t('没读出来，再试一次', 'Could not read it. Try again'));
      setPhase('input');
    }
  };
  useEffect(() => { if (first.trim()) void parse(first); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const change = (i: number, op: FeedbackOp) => { setOps(prev => prev.map((o, idx) => (idx === i ? op : o))); setChecked(prev => ({ ...prev, [i]: true })); };
  /** 他报了人、没写线：人点一下是哪一段 */
  const give = (x: SkippedLine, at: { routeNum: string; idx: number }) => {
    const op: FeedbackOp = { routeNum: at.routeNum, segments: [{ driverId: x.who!.id, volume: null, partIdx: at.idx, ...(x.who!.name ? { name: x.who!.name } : {}), ...(x.who!.found ? { found: true } : {}) }], how: t('他没写线号，你点的这一段', 'No route number in the reply. You picked this one') };
    setChecked(prev => ({ ...prev, [ops.length]: !replyProblems(op, routes, registry, linked).length })); setOps(prev => [...prev, op]); setSkipped(prev => prev.filter(y => y !== x));
  };
  const free = (at: { routeNum: string; idx: number }) => !ops.some(o => o.routeNum === at.routeNum && o.segments.some(s => s.partIdx === at.idx));
  const picked = ops.filter((_, i) => checked[i]), selectedCount = picked.length, moveCount = applyReply(routes, picked, registry).touched.filter(x => x.todo === 'move').length;

  return (
    <div className="fixed inset-0 z-[1100] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" onClick={onClose}></div>
      <div role="dialog" aria-label={t('中介回复', 'Broker reply')} className="bg-white rounded-3xl shadow-2xl border border-slate-100 w-full max-w-2xl relative flex flex-col max-h-[90vh]">
        <div className="p-6 border-b border-slate-100 flex-shrink-0">
          <h3 className="text-xl font-black text-slate-800">{t('粘贴中介回复', 'Paste a broker reply')}</h3>
          <p className="text-slate-600 text-sm mt-1">
            {phase === 'preview' ? t('红字的先问清楚再勾。勾好了点下面的绿按钮。', 'Ask about anything in red before ticking it. Then press the green button.') : t('把 WhatsApp 里的回复按 Ctrl + V 粘进来，粘上就读。几家一起粘也行。', 'Press Ctrl + V to paste the WhatsApp replies. They are read right away. Several brokers at once is fine.')}
          </p>
        </div>

        {phase !== 'preview' ? (
          <>
            <div className="p-6 flex-1 overflow-y-auto">
              <textarea
                value={text}
                onChange={e => setText(e.target.value)}
                onPaste={e => { const v = e.clipboardData.getData('text'); if (text.trim() || !v.trim()) return; e.preventDefault(); setText(v); void parse(v); }}
                aria-label={t('中介回复', 'Broker reply')}
                placeholder={'18-1  90002001  Adam\n20-1  Bilal\nOrleans E  Adam\n18-2  90017003 (1-80), 90017004 (81-159)\nAdam -> Bilal'}
                className="w-full h-56 px-4 py-3 border-2 border-slate-200 rounded-2xl text-sm font-mono focus:border-teal-600 focus:outline-none resize-none"
                autoFocus
              />
              {error && <p role="alert" className="text-sm text-red-700 font-bold mt-3 whitespace-pre-line">{error}</p>}
              {phase === 'parsing' && <p className="text-sm text-blue-700 font-bold mt-3"><i className="fa-solid fa-spinner animate-spin mr-1"></i>{t('正在读…', 'Reading…')}</p>}
            </div>
            <div className="p-5 bg-slate-50 rounded-b-3xl grid grid-cols-2 gap-4 flex-shrink-0">
              <button onClick={onClose} className="px-6 py-3 rounded-2xl font-black text-sm text-slate-600 hover:text-slate-800">{t('取消', 'Cancel')}</button>
              <button onClick={() => parse(text)} disabled={!text.trim() || phase === 'parsing'} className="px-6 py-3 rounded-2xl bg-slate-900 text-white font-black text-sm hover:bg-slate-800 disabled:opacity-40">{t('读一下', 'Read it')}</button>
            </div>
          </>
        ) : (
          <>
            <div className="flex-1 overflow-y-auto p-6 space-y-3">
              {skipped.length > 0 && (
                <div className="rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                  <b>{t('这几行没用上，看一眼：', 'These lines were not used. Check them:')}</b>
                  {skipped.map((x, i) => (
                    <div key={i} className="mt-1"><span className="font-mono">{x.line}</span> <b>{x.why}</b>
                      {x.pick?.some(free) && <span className="flex items-center gap-2 flex-wrap mt-1 mb-2">{t('问清楚了，点他跑的那一段：', 'Once you know, press the route:')}{x.pick.filter(free).map(at => { const num = at.routeNum + (at.idx ? `.${at.idx}` : ''); return <button key={num} type="button" onClick={() => give(x, at)} className="px-3 py-1 rounded-lg bg-white border border-amber-400 text-xs font-bold text-amber-900 hover:bg-amber-100">{zoneName(num)} {routes.find(r => r.routeNum === num)?.routeLocation}</button>; })}</span>}
                    </div>
                  ))}
                </div>
              )}
              {ops.map((op, i) => {
                const route = routes.find(x => x.routeNum === op.routeNum);
                const parts = routes.filter(x => x.routeNum.startsWith(`${op.routeNum}.`) && /^\d+$/.test(x.routeNum.slice(op.routeNum.length + 1)));
                const total = (route?.orderVolume || 0) + parts.reduce((n, x) => n + (Number(x.orderVolume) || 0), 0);
                const given = op.segments.reduce((n, x) => n + (x.volume ?? 0), 0);
                const offCount = op.segments.some(x => x.partIdx === 0) && !op.segments.some(x => x.volume === null) && given !== total;
                const wrong = mismatches.find(m => m.opIndex === i), ask = wrong ? [] : problems[i];
                const several = op.segments.length > 1 && op.segments.every(x => x.volume === null);
                return (
                  <label key={i} className={`flex items-start gap-3 p-4 rounded-2xl border cursor-pointer ${wrong || ask.length ? 'border-red-300 bg-red-50/60' : checked[i] ? 'border-emerald-300 bg-emerald-50/40' : 'border-slate-200 opacity-60'}`}>
                    <input type="checkbox" checked={!!checked[i]} onChange={() => setChecked(prev => ({ ...prev, [i]: !prev[i] }))} className="mt-1 h-4 w-4" />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-baseline gap-3 flex-wrap">
                        <span className="font-black text-slate-900">{zoneName(op.routeNum)}</span>
                        <span className="text-xs text-slate-600">{[route?.routeLocation, t(`${total} 单`, `${total} orders`)].filter(Boolean).join(t('，', ', '))}</span>
                        {offCount && <span className="text-xs font-bold text-amber-900 bg-amber-100 px-2 py-0.5 rounded">{t(`报的加起来 ${given} 单，这段是 ${total}，差的自动补`, `Reply adds up to ${given}, route has ${total}. The rest is filled in`)}</span>}
                      </div>
                      {wrong && (
                        <div className="mt-2 text-sm text-red-800">
                          <p className="font-bold">{t(`这条线现在是 ${wrong.currentTeam === 'Company' ? registry[wrong.currentDriverId]?.name ?? wrong.currentDriverId : wrong.currentTeam} 的，不是这家中介的。多半是线号打错了。`, `This route belongs to ${wrong.currentTeam === 'Company' ? registry[wrong.currentDriverId]?.name ?? wrong.currentDriverId : wrong.currentTeam}, not this broker. The route number is probably a typo.`)}</p>
                          {wrong.suggestRouteNum && (
                            <button type="button" onClick={e => { e.preventDefault(); change(i, { ...op, routeNum: wrong.suggestRouteNum! }); }} className="mt-2 px-3 py-1.5 rounded-lg bg-red-700 text-white text-xs font-bold hover:bg-red-800">
                              {t(`改成 ${zoneName(wrong.suggestRouteNum)}（这片区里他家只有这一段）`, `Use ${zoneName(wrong.suggestRouteNum)} (their only route in this area)`)}
                            </button>
                          )}
                        </div>
                      )}
                      {op.how && <p className="mt-1 text-xs font-bold text-amber-900">{op.how}</p>}
                      {ask.map(x => <p key={x} className="mt-2 text-sm font-bold text-red-800">{x}</p>)}
                      {ask.length > 0 && several && (
                        <button type="button" onClick={e => { e.preventDefault(); const last = op.segments[op.segments.length - 1]; change(i, { ...op, segments: [{ ...last, partIdx: 0 }] }); }} className="mt-2 px-3 py-1.5 rounded-lg bg-red-700 text-white text-xs font-bold hover:bg-red-800">
                          {t(`是换人，用最后一个 ${op.segments[op.segments.length - 1].driverId}`, `It is a change. Use the last one, ${op.segments[op.segments.length - 1].driverId}`)}
                        </button>
                      )}
                      <div className="space-y-1.5 mt-2">
                        {op.segments.map((seg, si) => {
                          const target = seg.partIdx === 0 ? route : parts.find(x => x.routeNum === `${op.routeNum}.${seg.partIdx}`);
                          const next = driverFields(seg.driverId, registry), known = registry[next.driverId!], was = target?.driverId && target.driverId !== next.driverId ? `${nbDriver(target.driverId, target.driverGroup, registry).id} ${target.driverName ?? ''}`.trim() : '';
                          const does = todo.get(seg.partIdx ? `${op.routeNum}.${seg.partIdx}` : op.routeNum);
                          return (
                            <div key={si} className="flex items-center gap-2 flex-wrap bg-white border border-slate-200 rounded-xl px-3 py-2 text-sm">
                              {was && <span className="text-slate-500"><s>{was}</s> →</span>}
                              <span className="font-black font-mono text-slate-900">{nbDriver(next.driverId!, next.driverGroup, registry).id || seg.driverId}</span>
                              <span className="font-bold text-slate-700">{known?.name ?? seg.name ?? ''}</span>
                              {seg.found && <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-900">{t(`回复只写了「${seg.name}」，照名字找到的`, `Reply only said "${seg.name}". Found by name`)}</span>}
                              <span className={`px-2 py-0.5 rounded-full text-[11px] font-black border ${known ? getAgencyColor(known.group) : 'bg-amber-100 text-amber-900 border-amber-300'}`}>{known ? known.group : t('新司机', 'new driver')}</span>
                              <span className="text-xs font-bold text-slate-600 ml-auto">{seg.volume !== null ? t(`${seg.volume} 单`, `${seg.volume} orders`) : op.segments.length > 1 ? t('剩下的', 'the rest') : t('整段', 'whole route')}</span>
                              {!wrong && does?.todo && <span className={`w-full text-xs ${does.todo === 'move' ? 'font-bold text-amber-900' : 'text-slate-600'}`}>{does.todo === 'move' ? t(`NB 里在 ${does.row.nbAssigned} 名下，要转单`, `Under ${does.row.nbAssigned} in NB. Needs a transfer`) : does.todo === 'give' ? t('NB 里还没派，直接派给他，不用转单', 'Not assigned in NB yet. Assign directly, no transfer') : t('NB 里已经是他了', 'Already theirs in NB')}</span>}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </label>
                );
              })}
            </div>
            <div className="p-5 bg-slate-50 rounded-b-3xl flex-shrink-0 space-y-3">
              {unknownDrivers.length > 0 && (
                <label className="flex items-start gap-3 px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 cursor-pointer text-sm text-amber-900">
                  <input type="checkbox" checked={addUnknown} onChange={() => setAddUnknown(v => !v)} className="mt-1" />
                  <span><b>{t(`${unknownDrivers.length} 个新司机号，记进名册：`, `${unknownDrivers.length} new driver IDs, add to the roster: `)}</b>{unknownDrivers.map(u => `${u.id} ${u.name}`).join(t('、', ', '))}{t('。派单时看 NB 里的名字对不对。', '. Check the name in NB when you assign.')}</span>
                </label>
              )}
              <div className="grid grid-cols-2 gap-4">
                <button onClick={() => setPhase('input')} className="px-6 py-3 rounded-2xl font-black text-sm text-slate-600 hover:text-slate-800">{t('← 改文字', '← Edit the text')}</button>
                <button onClick={() => onApply(picked, addUnknown, canGo && moveCount > 0)} disabled={selectedCount === 0} className="px-6 py-3 rounded-2xl bg-emerald-700 text-white font-black text-sm hover:bg-emerald-800 disabled:opacity-40">
                  {canGo && moveCount > 0 ? t(`用这 ${selectedCount} 条，去 NB 转 ${moveCount} 段`, `Use these ${selectedCount}, transfer ${moveCount} in NB`) : t(`用这 ${selectedCount} 条`, `Use these ${selectedCount}`)}
                </button>
              </div>
              {canGo && moveCount > 0 && <p className="text-right text-xs text-slate-600"><button onClick={() => onApply(picked, addUnknown)} className="font-bold underline hover:text-slate-900">{t('先填到表上，晚点再转', 'Fill the board only, transfer later')}</button></p>}
              {!canGo && moveCount > 0 && <p className="text-right text-xs text-slate-600">{t(`有 ${moveCount} 段要转单。NB 没连上：打开 NB，点书签，再到「3 发群」点「去 NB 转单」。`, `${moveCount} to transfer. NB is not linked: open NB, click the bookmark, then press "Transfer in NB" on "3 Messages".`)}</p>}
            </div>
          </>
        )}
      </div>
    </div>
  );
};

const DriversView: React.FC<{
  registry: DriverRegistry;
  dirty: boolean;
  onUpsert: (id: string, entry: DriverRegistry[string]) => void;
  onDelete: (id: string) => void;
  onPush: () => void;
  onImport: (text: string) => string;
  onApproveTemp: (id: string) => void;
  onApproveAllTemp: () => void;
  onDeleteTemp: (id: string) => void;
  teamContacts: Record<string, string>;
  onSetContact: (team: string, link: string) => void;
}> = ({ registry, dirty, onUpsert, onDelete, onPush, onImport, onApproveTemp, onApproveAllTemp, onDeleteTemp, teamContacts, onSetContact }) => {
  const [search, setSearch] = useState('');
  const [showUni, setShowUni] = useState(false);
  const [imported, setImported] = useState('');
  const [newId, setNewId] = useState('');
  const [newName, setNewName] = useState('');
  const [newGroup, setNewGroup] = useState('Company');
  const [newMax, setNewMax] = useState('');
  const [approveId, setApproveId] = useState('');
  const [approveMsg, setApproveMsg] = useState('');
  const groupsOrder = ['Company', ...AGENCIES];

  /** 中介司机的 UniUni 号，NB 里用不到，平时不显示 */
  const isOldBrokerId = (id: string) => AGENCIES.includes(registry[id].group) && !looksNb(id);
  const oldCount = Object.keys(registry).filter(id => !registry[id].temp && isOldBrokerId(id)).length;

  const tempRows = useMemo(
    () => Object.entries(registry).filter(([, d]) => d.temp).sort((a, b) => a[0].localeCompare(b[0], undefined, { numeric: true })),
    [registry]
  );

  const approveByInput = () => {
    const id = approveId.replace(/\D/g, '');
    if (!id) return;
    if (registry[id]?.temp) {
      onApproveTemp(id);
      setApproveMsg(t(`✓ ${id} 已转正，记得点「上传名册」`, `✓ ${id} approved. Remember to upload the roster`));
      setApproveId('');
    } else if (registry[id]) {
      setApproveMsg(t(`${id} 已经是正式司机`, `${id} is already on the roster`));
    } else {
      setApproveMsg(t(`临时名单里没有 ${id}`, `${id} is not on the temporary list`));
    }
  };

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return Object.entries(registry)
      .filter(([, d]) => !d.temp)
      .filter(([id]) => showUni || !isOldBrokerId(id))
      .filter(([id, d]) => !q || id.includes(q) || (d.nbId || NB_IDS[id] || '').includes(q) || `${d.name} ${d.nbName ?? ''} ${d.group}`.toLowerCase().includes(q))
      .sort((a, b) => {
        const ga = groupsOrder.indexOf(a[1].group);
        const gb = groupsOrder.indexOf(b[1].group);
        if (ga !== gb) return (ga === -1 ? 99 : ga) - (gb === -1 ? 99 : gb);
        return a[0].localeCompare(b[0], undefined, { numeric: true });
      });
  }, [registry, search, showUni]);

  const addDriver = () => {
    const id = newId.replace(/\D/g, '');
    if (!id || !newName.trim()) return;
    if (registry[id] && !window.confirm(t(`${id} 已经是 ${registry[id].name}，要改成 ${newName.trim()} 吗？`, `${id} is already ${registry[id].name}. Change it to ${newName.trim()}?`))) return;
    onUpsert(id, { ...registry[id], name: newName.trim(), group: newGroup, maxCapacity: newMax ? parseInt(newMax) : registry[id]?.maxCapacity, temp: undefined });
    setNewId(''); setNewName(''); setNewMax('');
  };

  return (
    <div className="bg-white rounded-3xl shadow-xl border border-slate-100 overflow-hidden">
      <div className="bg-slate-50 border-b border-slate-100 px-8 py-4 flex flex-wrap justify-between items-center gap-4">
        <div>
          <h3 className="text-lg font-black text-slate-800">{t('司机名册', 'Driver roster')}</h3>
          <p className="text-slate-600 text-xs font-bold">
            {t('改完点「上传名册」，别的电脑打开网页就是新的', 'Press "Upload roster" after changes. Other computers get it when they open the site')}
            {dirty && <span className="text-red-700 ml-2">{t('有改动还没上传', 'You have changes that are not uploaded')}</span>}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder={t('搜号码或名字', 'Search ID or name')} aria-label={t('搜号码或名字', 'Search ID or name')}
            className="px-4 py-2 border-2 border-slate-100 rounded-xl text-xs focus:border-teal-600 focus:outline-none w-48"
          />
          <button
            onClick={onPush}
            className={`relative px-6 py-2.5 rounded-xl text-xs font-black transition-all flex items-center gap-2 shadow-lg ${dirty ? 'bg-red-500 text-white hover:bg-red-600 shadow-red-100 animate-pulse' : 'bg-blue-600 text-white hover:bg-blue-700 shadow-blue-100'}`}
            title={t('要密码', 'Needs the password')}
          >
            <i className="fa-solid fa-lock text-[10px]"></i> {t('上传名册', 'Upload roster')}
          </button>
        </div>
      </div>
      <div className="px-8 py-4 border-b border-slate-100 bg-teal-50/50">
        <label htmlFor="nb-roster" className="block text-sm font-bold text-slate-900">{t('没连着 NB 时：粘贴「YOW NB 司机号总表」', 'Not linked to NB: paste the "YOW NB 司机号总表" sheet')}</label>
        <p className="text-xs text-slate-600 mt-0.5">{t('连着 NB 时，司机名单和中介的子账号自己从 NB 读过来，不用贴。没连着就在总表里全选（Ctrl + A）、复制，点下面的框，Ctrl + V。名字只存在这台电脑，点「上传名册」才给同事。', 'When NB is linked, the driver list comes from NB by itself. If not, select all in the sheet (Ctrl + A), copy, click the box below, Ctrl + V. Names stay on this computer until you press "Upload roster".')}</p>
        <input id="nb-roster" value="" onChange={() => { /* 只收粘贴 */ }} onPaste={e => { e.preventDefault(); setImported(onImport(e.clipboardData.getData('text'))); }}
          placeholder={t('点这里，Ctrl + V', 'Click here, Ctrl + V')} className="mt-2 w-full max-w-md px-4 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:border-teal-600 focus:outline-none" />
        {imported && <p role="status" className="mt-2 text-sm font-bold text-teal-900">{imported}</p>}
      </div>
      {tempRows.length > 0 && (
        <div className="px-8 py-5 bg-orange-50 border-b-2 border-orange-200">
          <div className="flex flex-wrap justify-between items-center gap-3 mb-3">
            <h4 className="font-black text-orange-800 text-sm">
              <i className="fa-solid fa-hourglass-half mr-2"></i>{t(`中介新报的司机，${tempRows.length} 个`, `${tempRows.length} new drivers from brokers`)}
            </h4>
            <button
              onClick={onApproveAllTemp}
              className="px-4 py-2 rounded-xl bg-orange-500 text-white text-xs font-black hover:bg-orange-600 transition-all"
            >
              {t('全部转正', 'Approve all')}
            </button>
          </div>
          <div className="flex flex-wrap gap-2 mb-3">
            {tempRows.map(([id, d]) => (
              <span key={id} className="inline-flex items-center gap-2 bg-white border border-orange-200 rounded-xl px-3 py-1.5">
                <span className="font-mono text-xs font-bold text-slate-700">{id}</span>
                {!/ Team$/.test(d.name) && <span className="text-xs text-slate-700">{d.name}</span>}
                <span className={`text-[9px] font-black px-1.5 py-0.5 rounded border ${getAgencyColor(d.group)}`}>{d.group}</span>
                <button onClick={() => onApproveTemp(id)} className="text-emerald-600 hover:text-emerald-800 text-xs font-black">{t('转正', 'Approve')}</button>
                <button onClick={() => { if (window.confirm(t(`删除 ${id}？`, `Delete ${id}?`))) onDeleteTemp(id); }} className="text-slate-400 hover:text-red-600 text-xs" aria-label={t(`删除 ${id}`, `Delete ${id}`)}><i className="fa-solid fa-xmark"></i></button>
              </span>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              value={approveId}
              onChange={e => { setApproveId(e.target.value.replace(/\D/g, '')); setApproveMsg(''); }}
              onKeyDown={e => { if (e.key === 'Enter') approveByInput(); }}
              placeholder={t('输司机号转正', 'Driver ID to approve')}
              className="w-44 px-3 py-2 border-2 border-orange-200 rounded-xl text-xs font-mono focus:border-teal-600 focus:outline-none bg-white"
            />
            <button onClick={approveByInput} disabled={!approveId} className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-black hover:bg-slate-800 transition-all disabled:opacity-30">{t('转正', 'Approve')}</button>
            {approveMsg && <span className="text-xs font-bold text-orange-700">{approveMsg}</span>}
            <span className="text-xs text-orange-800 ml-auto">{t('会自动同步给同事。转正后再点「上传名册」', 'Shared with colleagues automatically. After approving, press "Upload roster"')}</span>
          </div>
        </div>
      )}
      <div className="px-8 py-4 bg-emerald-50/40 border-b border-slate-100">
        <p className="text-sm font-bold text-slate-900 mb-1">{t('中介 WhatsApp 群链接', 'Broker WhatsApp groups')}</p>
        <p className="text-xs text-slate-600 mb-3">{t('群资料里的邀请链接。填好后「发群」页能一键打开群。', 'The invite link from the group info. The Messages page then opens the group in one click.')}</p>
        <div className="flex flex-wrap gap-3">
          {AGENCIES.map(team => (
            <div key={team}>
              <p className={`text-[9px] font-black px-1.5 py-0.5 rounded border inline-block mb-1 ${getAgencyColor(team)}`}>{team}</p>
              <input
                value={teamContacts[team] || ''}
                onChange={e => onSetContact(team, e.target.value)}
                placeholder="https://chat.whatsapp.com/…"
                className="block w-56 px-3 py-2 border-2 border-slate-100 rounded-xl text-[10px] font-mono focus:border-emerald-400 focus:outline-none bg-white"
              />
            </div>
          ))}
        </div>
      </div>
      <div className="px-8 py-4 bg-orange-50/40 border-b border-slate-100 flex flex-wrap items-end gap-3">
        <div>
          <p className="text-xs font-bold text-slate-600 mb-1">{t('NB 号', 'NB ID')}</p>
          <input value={newId} onChange={e => setNewId(e.target.value.replace(/\D/g, ''))} aria-label={t('新司机的 NB 号', 'New driver NB ID')} placeholder="90001024" className="w-24 px-3 py-2 border-2 border-slate-100 rounded-xl text-xs font-mono focus:border-teal-600 focus:outline-none bg-white" />
        </div>
        <div>
          <p className="text-[9px] font-black text-slate-400 uppercase mb-1">{t('名字', 'Name')}</p>
          <input value={newName} onChange={e => setNewName(e.target.value)} aria-label={t('新司机的名字', 'New driver name')} className="w-32 px-3 py-2 border-2 border-slate-100 rounded-xl text-xs focus:border-teal-600 focus:outline-none bg-white" />
        </div>
        <div>
          <p className="text-[9px] font-black text-slate-400 uppercase mb-1">{t('归属', 'Team')}</p>
          <select value={newGroup} aria-label={t('新司机归哪家', 'New driver team')} onChange={e => setNewGroup(e.target.value)} className="px-3 py-2 border-2 border-slate-100 rounded-xl text-xs font-bold focus:border-teal-600 focus:outline-none bg-white">
            {groupsOrder.map(g => <option key={g} value={g}>{g === 'Company' ? t('个人司机', 'Own driver') : g}</option>)}
          </select>
        </div>
        <div>
          <p className="text-[9px] font-black text-slate-400 uppercase mb-1">{t('最多几单', 'Max')}</p>
          <input value={newMax} aria-label={t('新司机最多几单', 'New driver max orders')} onChange={e => setNewMax(e.target.value.replace(/\D/g, ''))} placeholder="300" className="w-20 px-3 py-2 border-2 border-slate-100 rounded-xl text-xs font-mono focus:border-teal-600 focus:outline-none bg-white" />
        </div>
        <button onClick={addDriver} disabled={!newId || !newName.trim()} className="px-5 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-black hover:bg-slate-800 transition-all disabled:opacity-30">
          <i className="fa-solid fa-plus mr-1"></i>{t('加司机', 'Add driver')}
        </button>
      </div>
      <div className="overflow-x-auto max-h-[60vh] overflow-y-auto">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 border-b border-slate-100 sticky top-0">
            <tr className="text-slate-400 font-black uppercase text-[10px] tracking-widest">
              <th className="px-8 py-3">{t('NB 司机号', 'NB ID')}</th>
              <th className="px-4 py-3">{t('名字', 'Name')}</th>
              <th className="px-4 py-3">{t('归属', 'Team')}</th>
              <th className="px-4 py-3">{t('最多几单', 'Max')}</th>
              <th className="px-4 py-3">{t('UniUni 号', 'UniUni ID')}</th>
              <th className="px-8 py-3 text-right"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-50">
            {rows.map(([id, d]) => (
              <tr key={id} className="hover:bg-slate-50/50">
                <td className="px-8 py-2.5">
                  {looksNb(id) ? <span className="font-mono text-xs font-bold text-slate-800">{id}{isTeamMain(id) && <span className="ml-1 font-sans font-normal text-slate-600">{t('主号', 'main')}</span>}</span> : (
                    <input value={d.nbId ?? NB_IDS[id] ?? ''} placeholder={NB_TEAMS[d.group] ? t(`主号 ${NB_TEAMS[d.group]}`, `main ${NB_TEAMS[d.group]}`) : t('还没有', 'none yet')} aria-label={t(`${d.name} 的 NB 司机号`, `NB ID of ${d.name}`)}
                      onChange={e => { const v = e.target.value.replace(/\D/g, ''); onUpsert(id, { ...d, nbId: v || undefined }); }}
                      className="w-24 font-mono text-xs font-bold text-slate-800 bg-transparent border-b border-slate-200 focus:border-teal-600 focus:outline-none" />
                  )}
                </td>
                <td className="px-4 py-2.5">
                  <input
                    value={d.name}
                    title={d.nbName}
                    aria-label={t(`${id} 的名字`, `Name of ${id}`)}
                    onChange={e => onUpsert(id, { ...d, name: e.target.value })}
                    className="font-bold text-slate-800 bg-transparent border-b border-transparent focus:border-teal-600 focus:outline-none w-36"
                  />
                </td>
                <td className="px-4 py-2.5">
                  <select
                    value={d.group}
                    aria-label={t(`${d.name} 归哪家`, `Team of ${d.name}`)}
                    onChange={e => onUpsert(id, { ...d, group: e.target.value })}
                    className={`px-2 py-1 rounded-lg text-[10px] font-black uppercase border cursor-pointer ${getAgencyColor(d.group)}`}
                  >
                    {groupsOrder.map(g => <option key={g} value={g}>{g}</option>)}
                  </select>
                </td>
                <td className="px-4 py-2.5">
                  <input
                    value={d.maxCapacity ?? DRIVER_MAX_CAPACITIES[id] ?? ''}
                    onChange={e => {
                      const v = e.target.value.replace(/\D/g, '');
                      onUpsert(id, { ...d, maxCapacity: v ? parseInt(v) : undefined });
                    }}
                    aria-label={t(`${d.name} 最多几单`, `Max orders for ${d.name}`)}
                    placeholder="∞"
                    className="w-16 font-mono text-xs bg-transparent border-b border-transparent focus:border-teal-600 focus:outline-none"
                  />
                </td>
                <td className="px-4 py-2.5 font-mono text-xs text-slate-600">{looksNb(id) ? '' : id}</td>
                <td className="px-8 py-2.5 text-right">
                  {!isTeamMain(id) && <button
                    onClick={() => { if (window.confirm(t(`删除 ${d.name}（${id}）？名册和选司机的地方都会没有这个人。`, `Delete ${d.name} (${id})? They disappear from the roster and from every driver list.`))) onDelete(id); }}
                    className="p-2 text-slate-400 hover:text-red-600 transition-all"
                    aria-label={t(`删除 ${d.name}`, `Delete ${d.name}`)}
                  >
                    <i className="fa-solid fa-trash-can text-xs"></i>
                  </button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {oldCount > 0 && <button onClick={() => setShowUni(v => !v)} className="m-4 text-xs font-bold text-slate-600 underline underline-offset-4 hover:text-slate-900">{showUni ? t('不看中介的 UniUni 号', 'Hide UniUni broker IDs') : t(`还有 ${oldCount} 个中介的 UniUni 号，NB 用不到，点这里看`, `${oldCount} UniUni broker IDs are hidden. NB does not use them. Show`)}</button>}
      </div>
    </div>
  );
};

const BookmarksView: React.FC = () => {
  const bookmarks = [
    { title: 'NB 派送规划', desc: '排单、圈区、派司机', url: NB_URL, icon: 'fa-route' },
    { title: 'NB 后台首页', desc: '订单、批次、司机', url: 'https://manage.neighbourexpress.com/', icon: 'fa-house' },
    { title: '旧派单工具', desc: 'UniUni 系统用这个', url: 'https://linyuncao73-ai.github.io/LinC-s-work-6-23/', icon: 'fa-clock-rotate-left' },
    { title: '司机取货表', desc: 'Check in, Check out, Hopper', url: 'https://dispatch_ca.uniuni.site/', icon: 'fa-truck-ramp-box' },
    { title: '排单助手', desc: '生成取货表, 修改return to office状态', url: 'https://tools.uniuni.com:8080/', icon: 'fa-chart-pie' },
    { title: '重新规划CA', desc: '分红车工具', url: 'https://tools.uniuni.com:8052/', icon: 'fa-draw-polygon' },
    { title: '查找跨区单', desc: '查找该批次下的司机号所有的Parcel ID', url: 'https://tools.uniuni.com/driver_orders.php', icon: 'fa-magnifying-glass-location' },
    { title: '排班表', desc: 'Print Out复制表格', url: 'https://docs.google.com/spreadsheets/d/1YLRC0KssOIhbQPuro9cqS1CyfjOYpLnwbuBr_0zRK2A/', icon: 'fa-table' },
    { title: '远区Bonus', desc: '19，22，45，50，55 Bonus记录', url: 'https://docs.google.com/spreadsheets/d/1BtVe8esXwSQ9NUR6V0nGxrD1YqBYxuXjv9ioCRHlmNk/edit?gid=874354702#gid=874354702', icon: 'fa-star' }
  ];
  return (
    <div className="space-y-6">
    <NightSteps open />
    <SopCard />
    <InstallCard open />
    <DaySteps />
    <div className="bg-white rounded-3xl shadow-sm border border-slate-100 p-8 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-6 gap-6">
      {bookmarks.map((b, i) => (
        <a key={i} href={b.url} onClick={e => { if (b.url === NB_URL) { e.preventDefault(); showNb(); } }} target="_blank" rel="noopener noreferrer" className="p-6 rounded-2xl bg-slate-50 border border-slate-100 hover:border-orange-200 hover:bg-orange-50 transition-all group">
          <i className={`fa-solid ${b.icon} text-2xl text-orange-500 mb-4 block`}></i>
          <h4 className="font-bold text-slate-800">{b.title}</h4>
          <p className="text-xs text-slate-600 mt-1">{b.desc}</p>
        </a>
      ))}
    </div>
    <TrialCard />
    </div>
  );
};

const PrintView: React.FC<{ routes: RouteData[], registry: DriverRegistry, batchInfo: BatchInfo }> = ({ routes, registry, batchInfo }) => {
  const printRef = useRef<HTMLDivElement>(null);
  const [exporting, setExporting] = useState<'none' | 'png' | 'print' | 'excel'>('none');

  const groups = useMemo(() => buildLines(routes).map(l => ({
    base: l.base,
    scanId: SCAN_ID_MAP[l.base] || l.rows[0]?.row.scanId || '',
    rows: l.rows.map(x => {
      const nb = nbDriver(x.row.driverId || '', x.row.driverGroup, registry);
      return { routeNum: zoneName(x.row.routeNum).replace(/ ✂\d+$/, ''), driverId: nb.id && !nb.team ? nb.id : 'TBD', driverName: x.row.driverId ? x.row.driverName : '', range: rangeLabel(l, x), isHold: x.row.isHold };
    }),
  })), [routes, registry]);
  const guess = buildLines(routes).filter(l => l.total > 0 && !isChecked(l)).map(l => l.base);

  const captureCanvas = async () => {
    if (!printRef.current) return null;
    const html2canvas = (await import('html2canvas')).default;
    return await html2canvas(printRef.current, {
      scale: 3,
      backgroundColor: '#ffffff',
      logging: false,
      useCORS: true,
      windowWidth: 1600
    });
  };

  const handleExportPNG = async () => {
    setExporting('png');
    const canvas = await captureCanvas();
    if (canvas) {
      const link = document.createElement('a');
      link.download = `YOW-NB-${batchInfo.date.replace(/\//g, '-')}.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
    }
    setExporting('none');
  };

  /**
   * Generates a "Square/Grid" layout string for Excel.
   * Groups are laid out in blocks of columns side-by-side.
   */
  const handleCopyForExcelGrid = () => {
    setExporting('excel');
    
    const GROUPS_PER_EXCEL_ROW = 3; // Number of "squares" (blocks) side-by-side
    const COLUMNS_PER_GROUP = 3; // Data columns in a block (Route-Driver, Range, Spacer/HOLD)
    const maxCols = GROUPS_PER_EXCEL_ROW * COLUMNS_PER_GROUP; // 3 * 3 = 9
    const allExcelLines: string[][] = [];
    const allExcelHolds: boolean[][] = [];

    // Header info line
    const headerRow = Array(maxCols).fill('');
    headerRow[0] = `YOW Dispatch (NB) - ${batchInfo.date} - ${batchInfo.batchId}`;
    allExcelLines.push(headerRow);
    allExcelHolds.push(Array(maxCols).fill(false));
    
    allExcelLines.push(Array(maxCols).fill(''));
    allExcelHolds.push(Array(maxCols).fill(false));

    // Iterate through groups in chunks
    for (let i = 0; i < groups.length; i += GROUPS_PER_EXCEL_ROW) {
      const rowGroups = groups.slice(i, i + GROUPS_PER_EXCEL_ROW);
      const maxRowsInChunk = Math.max(...rowGroups.map(g => g.rows.length)) + 2; // +2 for Group Title and Headers

      // Initialize buffer for this vertical chunk of squares (using fully padded, non-sparse arrays)
      const chunkBuffer: string[][] = Array.from({ length: maxRowsInChunk }, () => Array(maxCols).fill(''));
      const chunkHoldBuffer: boolean[][] = Array.from({ length: maxRowsInChunk }, () => Array(maxCols).fill(false));

      rowGroups.forEach((g, groupIdx) => {
        const baseCol = groupIdx * COLUMNS_PER_GROUP;
        
        // Line 0: Group Title
        chunkBuffer[0][baseCol] = `📍 ${g.base} (#${g.scanId})`;
        
        // Line 1: Table Headers (Added padding to header to force width in Excel)
        chunkBuffer[1][baseCol] = "Route—Driver ID             ";
        chunkBuffer[1][baseCol + 1] = "Range";
        
        // Lines 2+: Data
        g.rows.forEach((r, rowIdx) => {
          const col0 = baseCol;
          const col1 = baseCol + 1;
          const col2 = baseCol + 2;

          chunkBuffer[rowIdx + 2][col0] = `${r.routeNum}—${r.driverId}`;
          chunkBuffer[rowIdx + 2][col1] = r.range;
          
          if (r.isHold) {
            chunkBuffer[rowIdx + 2][col2] = "HOLD";
            
            // Mark hold cells
            chunkHoldBuffer[rowIdx + 2][col0] = true;
            chunkHoldBuffer[rowIdx + 2][col1] = true;
            chunkHoldBuffer[rowIdx + 2][col2] = true;
          }
        });
      });

      // Add chunk to main sheet with separator rows
      chunkBuffer.forEach((line, lineIdx) => {
        allExcelLines.push(line);
        allExcelHolds.push(chunkHoldBuffer[lineIdx]);
      });
      
      allExcelLines.push(Array(maxCols).fill(''), Array(maxCols).fill('')); // Spacer rows between horizontal chunks
      allExcelHolds.push(Array(maxCols).fill(false), Array(maxCols).fill(false));
    }

    // Convert string[][] to TSV
    const tsvContent = allExcelLines
      .map(row => row.map(cell => cell || '').join('\t'))
      .join('\n');

    // Create styled HTML table so pasting into Excel retains red text for "HOLD"
    let htmlContent = `<table style="border-collapse: collapse; font-family: Calibri, sans-serif; font-size: 11pt;">`;
    allExcelLines.forEach((row, rowIdx) => {
        htmlContent += `<tr>`;
        row.forEach((cell, colIdx) => {
            const isRed = allExcelHolds[rowIdx]?.[colIdx];
            const cleanCell = cell || '';
            const style = `font-size: 11pt; padding: 4px; border: 1px solid #E2E8F0; ${isRed ? 'color: #DC2626; font-weight: bold;' : ''}`;
            htmlContent += `<td style="${style}">${cleanCell}</td>`;
        });
        htmlContent += `</tr>`;
    });
    htmlContent += `</table>`;

    try {
        const tsvBlob = new Blob([tsvContent], { type: 'text/plain' });
        const htmlBlob = new Blob([htmlContent], { type: 'text/html' });
        const item = new ClipboardItem({
            'text/plain': tsvBlob,
            'text/html': htmlBlob
        });
        navigator.clipboard.write([item]).then(() => {
            alert(t('已复制。粘到 Excel，HOLD 的是红字', 'Copied. Paste it into Excel. Routes on hold are red'));
            setExporting('none');
        }).catch(err => {
            throw err;
        });
    } catch (e) {
        // Fallback for browsers/contexts with strict clipboard policies
        navigator.clipboard.writeText(tsvContent).then(() => {
            alert(t('已复制（没有颜色）', 'Copied (no colors)'));
            setExporting('none');
        }).catch(err => {
            console.error('Failed to copy: ', err);
            setExporting('none');
        });
    }
  };

  const handlePrint = async () => {
     setExporting('print');
     const canvas = await captureCanvas();
     if (canvas) {
        const imgData = canvas.toDataURL('image/png');
        const printWindow = window.open('', '_blank');
        if (printWindow) {
            printWindow.document.write(`
                <html>
                    <head><title>Print Dispatch - ${batchInfo.batchId}</title></head>
                    <body style="margin:0;padding:0;display:flex;justify-content:center;background:#fff;">
                        <img src="${imgData}" style="width:100%;max-width:210mm;" onload="window.print();window.close();">
                    </body>
                </html>
            `);
            printWindow.document.close();
        }
     }
     setExporting('none');
  };

  return (
    <div className="space-y-8 pb-20">
      <div className="bg-white rounded-3xl shadow-sm border border-slate-100 p-8">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
          <div>
            <h3 className="text-xl font-black text-slate-800">{t('打印装车表', 'Print the load sheet')}</h3>
            {guess.length > 0 && <p role="alert" className="text-amber-900 text-sm font-bold mt-1">{t(`带 ≈ 的号段还是估的：${guess.join('、')}`, `Ranges with ≈ are still estimates: ${guess.join(', ')}`)}</p>}
          </div>
          <div className="flex flex-wrap items-center gap-3">
             <button 
                onClick={handleExportPNG}
                disabled={exporting !== 'none'}
                className="bg-slate-100 text-slate-800 px-6 py-3 rounded-2xl text-sm font-black hover:bg-slate-200 transition-all flex items-center gap-2 disabled:opacity-50"
              >
                {exporting === 'png' ? <i className="fa-solid fa-spinner animate-spin"></i> : <i className="fa-solid fa-image"></i>}
                {t('存图片', 'Save image')}
              </button>
              <button 
                onClick={handleCopyForExcelGrid}
                disabled={exporting !== 'none'}
                className="bg-slate-900 text-white px-6 py-3 rounded-2xl text-sm font-black hover:bg-slate-800 transition-all shadow-lg flex items-center gap-2 disabled:opacity-50"
              >
                {exporting === 'excel' ? <i className="fa-solid fa-spinner animate-spin"></i> : <i className="fa-solid fa-table-columns"></i>}
                {t('复制到 Excel', 'Copy for Excel')}
              </button>
              <button 
                onClick={handlePrint}
                disabled={exporting !== 'none'}
                className="bg-orange-500 text-white px-8 py-3 rounded-2xl text-sm font-black hover:bg-orange-600 transition-all shadow-lg shadow-orange-100 flex items-center gap-2 disabled:opacity-50"
              >
                {exporting === 'print' ? <i className="fa-solid fa-spinner animate-spin"></i> : <i className="fa-solid fa-print"></i>}
                {t('打印', 'Print')}
              </button>
          </div>
        </div>
      </div>

      <div className="overflow-x-auto bg-slate-200 p-10 rounded-[40px] shadow-inner">
          <div ref={printRef} className="mx-auto w-[1100px] bg-white p-12 shadow-2xl rounded-lg border border-slate-100">
            <style dangerouslySetInnerHTML={{ __html: `
              .grid-print-cols { 
                  display: grid;
                  grid-template-columns: repeat(4, 1fr);
                  gap: 12px;
              }
              .group-card {
                border: 2px solid #E2E8F0;
                border-radius: 12px;
                overflow: hidden;
                background: white;
              }
              .group-header {
                background: #0F172A;
                color: white;
                padding: 6px 12px;
                font-weight: 900;
                font-size: 15px;
                display: flex;
                justify-content: space-between;
              }
            `}} />
            
            <div className="mb-10 flex justify-between items-end border-b-8 border-slate-900 pb-5">
               <div>
                  <h2 className="text-4xl font-black text-slate-900 tracking-tighter uppercase italic">YOW Dispatch · NB</h2>
                  <p className="text-xs font-bold text-slate-500 uppercase tracking-[0.3em] mt-2">Hub: Ottawa (YOW) — Load Sheet</p>
               </div>
               <div className="text-right">
                  <div className="flex gap-10 items-center">
                    <div>
                        <p className="text-[10px] font-black text-slate-400 uppercase">Dispatch Date</p>
                        <p className="text-xl font-black text-slate-900">{batchInfo.date}</p>
                    </div>
                    <div>
                        <p className="text-[10px] font-black text-slate-400 uppercase">Volume</p>
                        <p className="text-xl font-black text-slate-900">{routes.reduce((s, r) => s + (Number(r.orderVolume) || 0), 0)} pcs</p>
                    </div>
                  </div>
                  <p className="text-[10px] font-mono text-slate-400 mt-2">{batchInfo.batchId}</p>
               </div>
            </div>

            <div className="grid-print-cols">
              {groups.map((g, i) => (
                <div key={i} className="group-card">
                  <div className="group-header">
                    <span>{g.base}</span>
                    <span className="opacity-40 text-[10px]">#{g.scanId}</span>
                  </div>
                  <table className="w-full text-[11px] border-collapse">
                    <thead className="bg-slate-50 border-b-2 border-slate-100">
                      <tr className="text-slate-400 font-black uppercase text-[8px] tracking-wider">
                        {/* Modified: Added explicit width to ensure Route—Driver ID column is wider */}
                        <th className="px-2 py-2 text-left w-[70%]">Route—Driver ID</th>
                        <th className="px-2 py-2 text-center w-[30%]">Range</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-50">
                      {g.rows.map((row, ri) => (
                        <tr key={ri}>
                          <td className="px-2 py-2">
                             <div className="font-black text-slate-900 text-[11px] leading-tight mb-0.5">
                                {row.routeNum}—{row.driverId}
                             </div>
                             <div className="text-[10px] text-slate-600 font-bold uppercase truncate max-w-[110px]">{row.driverName}</div>
                          </td>
                          <td className="px-2 py-2 text-center">
                             <span className="inline-block px-1.5 py-0.5 rounded bg-orange-50 text-orange-600 font-mono font-black text-[10px]">
                                {row.range}
                                {row.isHold && <span className="text-red-600 font-bold ml-1 font-sans">HOLD</span>}
                             </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ))}
            </div>
            
            <div className="mt-12 border-t-2 border-slate-100 pt-5 flex justify-between text-[9px] font-bold text-slate-300 uppercase tracking-[0.4em]">
               <div>Verified for Terminal Operations — YOW_NB</div>
               <div className="font-mono">{new Date().toLocaleTimeString()}</div>
            </div>
          </div>
      </div>
    </div>
  );
};

const MainEditor: React.FC<{
    routes: RouteData[],
    registry: DriverRegistry,
    offDriverIds: Set<string>,
    onUpdate: (id: string, updates: Partial<RouteData>) => void,
    onAssign: (id: string, driverId: string) => void,
    onAddRow: () => void,
    onDeleteRow: (id: string) => void,
    onOpenSplit: (route: RouteData) => void,
    onOpenReassign: (route: RouteData) => void,
    onOpenFeedback: () => void,
}> = ({ routes, registry, offDriverIds, onUpdate, onAssign, onAddRow, onDeleteRow, onOpenSplit, onOpenReassign, onOpenFeedback }) => {
    const [teamFilter, setTeamFilter] = useState<string>('All');
    const sortedRoutes = useMemo(() => [...routes].sort((a, b) => compareRouteNums(a.routeNum, b.routeNum)), [routes]);
    const holdSuggestions = useMemo(() => getHoldSuggestions(routes), [routes]);
    const suggestedHoldIds = useMemo(() => new Set(holdSuggestions.flatMap(s => s.routeIds)), [holdSuggestions]);

    const teamCounts = useMemo(() => {
        const counts: Record<string, number> = {};
        for (const r of routes) {
            const g = r.driverGroup && r.driverGroup !== '' ? r.driverGroup : 'Unassigned';
            counts[g] = (counts[g] || 0) + 1;
        }
        return counts;
    }, [routes]);
    const volumeByTeam = useMemo(() => {
        const v: Record<string, number> = {};
        for (const r of routes) if (!r.isHold) { const g = r.driverGroup || 'Unassigned'; v[g] = (v[g] || 0) + (Number(r.orderVolume) || 0); }
        return v;
    }, [routes]);
    const totalVolume = Object.values(volumeByTeam).reduce((a, b) => a + b, 0);
    const ranges = useMemo(() => rangeMap(routes), [routes]);
    const filterChips = ['Company', ...AGENCIES, 'Unassigned'].filter(g => (teamCounts[g] || 0) > 0);
    const visibleRoutes = teamFilter === 'All'
        ? sortedRoutes
        : sortedRoutes.filter(r => ((r.driverGroup && r.driverGroup !== '') ? r.driverGroup : 'Unassigned') === teamFilter);

    return (
        <div className="bg-white rounded-3xl shadow-xl border border-slate-100 overflow-hidden min-h-[400px]">
            <div className="bg-slate-50 border-b border-slate-100 px-8 py-4 flex justify-between items-center">
                <div>
                    <h3 className="text-lg font-black text-slate-800">{t('谁跑哪条线', 'Who runs which route')}</h3>
                    <p className="text-slate-600 text-xs font-bold">{t('带 ≈ 的单数和号段是估的，在 NB 圈好区后会换成真的', 'Numbers with ≈ are estimates until the zones are drawn in NB')}</p>
                </div>
                <div className="flex items-center gap-3">
                  <button onClick={onOpenFeedback} className="bg-emerald-600 text-white px-6 py-2 rounded-xl text-xs font-black hover:bg-emerald-700 transition-all flex items-center gap-2 shadow-lg shadow-emerald-100">
                      <i className="fa-solid fa-paste"></i> {t('粘贴中介回复', 'Paste broker reply')}
                  </button>
                  <button onClick={onAddRow} className="bg-slate-900 text-white px-6 py-2 rounded-xl text-xs font-black hover:bg-slate-800 transition-all flex items-center gap-2 shadow-lg shadow-slate-100">
                      <i className="fa-solid fa-plus"></i> {t('加一段', 'Add a route')}
                  </button>
                </div>
            </div>
            {holdSuggestions.length > 0 && (
              <div className="px-8 py-3 border-b border-amber-100 bg-amber-50/70 flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-black text-amber-700 uppercase tracking-wider">
                  <i className="fa-solid fa-hand mr-1"></i>{t('建议 Hold', 'Suggested holds')}
                </span>
                {holdSuggestions.map(s => (
                  <button
                    key={s.label}
                    onClick={() => s.routeIds.forEach(id => onUpdate(id, { isHold: true }))}
                    className="px-3 py-1.5 rounded-xl text-[11px] font-black bg-white text-amber-800 border border-amber-300 hover:bg-amber-100 transition-all shadow-sm"
                    title={s.routeNums.map(zoneName).join(' + ')}
                  >
                    {t(`${s.label} 只有 ${s.volume} 单，点这里 Hold`, `${s.label} has only ${s.volume} orders. Hold it`)}
                  </button>
                ))}
                <span className="text-xs text-amber-800">{t('偏远线单太少，押一天一起送。点错了在那一行取消', 'Remote routes with few orders wait a day. Undo it in the row')}</span>
              </div>
            )}
            {routes.length > 0 && (
              <div className="px-8 py-3 border-b border-slate-100 flex flex-wrap items-center gap-2">
                <button
                  onClick={() => setTeamFilter('All')}
                  className={`px-3.5 py-1.5 rounded-xl text-[11px] font-black border transition-all ${teamFilter === 'All' ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-500 border-slate-200 hover:border-slate-400'}`}
                >
                  {t('全部', 'All')} {routes.length}
                </button>
                {filterChips.map(g => (
                  <button
                    key={g}
                    onClick={() => setTeamFilter(teamFilter === g ? 'All' : g)}
                    className={`px-3.5 py-1.5 rounded-xl text-[11px] font-black border transition-all ${teamFilter === g ? getAgencyColor(g) + ' ring-2 ring-offset-1 ring-slate-400' : 'bg-white text-slate-500 border-slate-200 hover:border-slate-400'}`}
                  >
                    {g === 'Company' ? t('个人司机', 'Own drivers') : g === 'Unassigned' ? t('未定', 'Not set') : g} {teamCounts[g]}{totalVolume > 0 && <span className="ml-1 opacity-70" title={t(`${volumeByTeam[g] || 0} 单`, `${volumeByTeam[g] || 0} orders`)}>{Math.round((volumeByTeam[g] || 0) / totalVolume * 100)}%</span>}
                  </button>
                ))}
                {teamFilter !== 'All' && (
                  <span className="text-xs text-slate-600 ml-2">{t(`只看这 ${visibleRoutes.length} 段`, `Showing ${visibleRoutes.length} routes`)}</span>
                )}
              </div>
            )}
            <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                    <thead className="bg-slate-50 border-b border-slate-100">
                        <tr className="text-slate-400 font-black uppercase text-[10px] tracking-widest">
                            <th className="px-4 py-4">{t('线', 'Route')}</th>
                            <th className="px-4 py-4">{t('地方', 'Area')}</th>
                            <th className="px-4 py-4">{t('时间', 'Time')}</th>
                            <th className="px-4 py-4">{t('归属', 'Team')}</th>
                            <th className="px-4 py-4">{t('谁跑', 'Driver')}</th>
                            <th className="px-4 py-4">{t('NB 号', 'NB ID')}</th>
                            <th className="px-4 py-4 text-center">{t('单数', 'Orders')}</th>
                            <th className="px-4 py-4 text-center">{t('号段', 'Range')}</th>
                            <th className="px-4 py-4 text-right"></th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-50">
                        {visibleRoutes.map(route => {
                            const baseRoutePart = route.routeNum.split('-')[0];
                            const showHoldBtn = ['33045', '33050', '33055'].includes(baseRoutePart);
                            const isOff = !!route.driverId && offDriverIds.has(route.driverId);
                            const nb = nbDriver(route.driverId || '', route.driverGroup, registry), manual = !/^33\d{3}-\d-\d/.test(route.routeNum) || route.id.startsWith('manual-');
                            const inNb = (r: RouteData) => { const st = assignState(r, registry), id = r.nbAssigned!.replace(/^\?/, ''); return <div className={`font-sans text-[11px] ${/wrong|extra/.test(st) ? 'text-red-700' : st === 'ok' ? 'text-teal-800' : 'text-amber-900'}`}>{st === 'ok' ? t('✓ NB 已派', '✓ in NB') : st === 'parked' ? t('NB 里等转单', 'to transfer in NB') : st === 'unsure' ? t('NB 派了，不知道谁', 'assigned, not clear') : t(`NB 派了 ${id || '一部分'}`, `NB has ${id || 'part of it'}`)}</div>; };
                            const rowBg = route.isHold
                              ? 'bg-rose-50/40'
                              : isOff
                              ? 'bg-red-50/80'
                              : route.capacityStatus === 'split-recommended'
                              ? 'bg-orange-50/50'
                              : route.capacityStatus === 'warn'
                              ? 'bg-yellow-50/40'
                              : '';
                            return (
                                <tr key={route.id} className={`hover:bg-slate-50/50 transition-all group ${rowBg}`}>
                                    <td className="px-4 py-4">
                                        <div className="flex items-center gap-2 flex-wrap">
                                            {manual ? (
                                              <input value={route.routeNum} aria-label={t('线号，例如 33014-1', 'Route number, e.g. 33014-1')} onChange={e => onUpdate(route.id, { routeNum: e.target.value })} className={`w-32 bg-transparent border-b border-slate-300 focus:border-teal-600 focus:outline-none font-bold ${route.isHold ? 'text-red-700 line-through' : 'text-slate-900'}`} />
                                            ) : <span className={`font-bold whitespace-nowrap ${route.isHold ? 'text-red-700 line-through' : 'text-slate-900'}`}>{zoneName(route.routeNum)}</span>}
                                            {route.isHold && <span className="bg-red-100 text-red-800 text-[8px] font-black px-1.5 py-0.5 rounded border border-red-200 uppercase tracking-wider">HOLD</span>}
                                            {!route.isHold && suggestedHoldIds.has(route.id) && (
                                              <span className="bg-amber-100 text-amber-700 text-[8px] font-black px-1.5 py-0.5 rounded border border-amber-200 uppercase tracking-wider" >{t('可 Hold', 'can hold')}</span>
                                            )}
                                            {isOff && (
                                              <>
                                                <span className="bg-red-600 text-white text-[11px] font-black px-2 py-0.5 rounded-md">{t('休息', 'Off')}</span>
                                                <button
                                                  onClick={e => { e.stopPropagation(); onOpenReassign(route); }}
                                                  className="bg-amber-300 text-slate-900 text-[11px] font-black px-3 py-1 rounded-lg hover:bg-amber-400"
                                                >
                                                  {t('换人', 'Reassign')}
                                                </button>
                                              </>
                                            )}
                                            {!isOff && route.capacityStatus === 'split-recommended' && (
                                              <span className="bg-orange-100 text-orange-700 text-[8px] font-black px-1.5 py-0.5 rounded border border-orange-200 ">{t('要剪单', 'split')}</span>
                                            )}
                                            {!isOff && route.capacityStatus === 'warn' && (
                                              <span className="bg-yellow-100 text-yellow-700 text-[8px] font-black px-1.5 py-0.5 rounded border border-yellow-200 ">{t('偏多', 'over')}</span>
                                            )}
                                        </div>
                                    </td>
                                    <td className="px-4 py-4">
                                        <input value={route.routeLocation || ''} onChange={e => onUpdate(route.id, { routeLocation: e.target.value })} className="w-32 bg-transparent border-b border-transparent focus:border-teal-600 focus:outline-none font-bold text-slate-800" aria-label={t(`${zoneName(route.routeNum)} 的地方`, `Area of ${zoneName(route.routeNum)}`)} />
                                    </td>
                                    <td className="px-4 py-4">
                                        <select
                                            value={route.timeSlot || ''}
                                            onChange={e => onUpdate(route.id, { timeSlot: e.target.value })}
                                            aria-label={t(`${zoneName(route.routeNum)} 几点`, `Time for ${zoneName(route.routeNum)}`)}
                                            className="w-28 bg-transparent border-b border-transparent focus:border-teal-600 focus:outline-none font-bold text-blue-600 appearance-none cursor-pointer"
                                        >
                                            <option value="" disabled>{t('时间', 'Time')}</option>
                                            {ALLOWED_TIME_SLOTS.map(x => <option key={x} value={x}>{x}</option>)}
                                        </select>
                                    </td>
                                    <td className="px-4 py-4">
                                        <span className={`px-3 py-1 rounded-full text-[10px] font-black uppercase border transition-colors ${getAgencyColor(route.driverGroup || '')}`}>
                                            {route.driverGroup === 'Company' ? t('个人', 'Own') : !route.driverGroup || route.driverGroup === 'Unassigned' ? t('未定', 'Not set') : route.driverGroup}
                                        </span>
                                    </td>
                                    <td className="px-4 py-4">
                                        <DriverSelect value={route.driverId || ''} group={route.driverGroup} name={route.driverName} usual={usualOf(route.routeNum)} registry={registry} off={offDriverIds} label={t(`${zoneName(route.routeNum)} 谁跑`, `Driver for ${zoneName(route.routeNum)}`)} onPick={id => onAssign(route.id, id)} />
                                    </td>
                                    <td className="px-4 py-4 font-mono text-xs font-bold whitespace-nowrap">
                                        {!route.driverId ? '' : nb.team ? <span className="font-sans text-amber-800">{t('等报司机', 'waiting')}</span> : nb.id ? <span className="text-slate-800">{nb.id}</span> : <span className="font-sans text-red-700">{t('没有', 'none')}</span>}
                                        {route.nbAssigned && inNb(route)}
                                    </td>
                                    <td className="px-4 py-4 text-center">
                                        <input type="number" value={route.orderVolume} aria-label={t(`${zoneName(route.routeNum)} 单数`, `Orders for ${zoneName(route.routeNum)}`)} onChange={e => onUpdate(route.id, { orderVolume: parseInt(e.target.value) || 0 })} className={`w-16 text-center border-b border-transparent focus:border-teal-600 focus:outline-none font-black ${route.capacityStatus === 'split-recommended' ? 'text-orange-600' : route.capacityStatus === 'warn' ? 'text-yellow-600' : ''}`} />
                                        {(route.capacityExcess ?? 0) > 0 && (
                                          <div className="text-[11px] text-orange-700 font-bold mt-0.5">{t(`多 ${route.capacityExcess}`, `+${route.capacityExcess}`)}</div>
                                        )}
                                    </td>
                                    <td className="px-4 py-4 text-center font-mono text-xs font-bold text-slate-600 whitespace-nowrap">{ranges[route.id]}</td>
                                    <td className="px-4 py-4 text-right flex items-center justify-end gap-2">
                                        {showHoldBtn && (
                                            <button
                                                onClick={(e) => { e.stopPropagation(); onUpdate(route.id, { isHold: !route.isHold }); }}
                                                className={`p-2 transition-all shadow-sm rounded-lg ${route.isHold ? 'text-red-600 bg-red-100/50 hover:bg-red-100' : 'text-slate-300 hover:text-red-500'}`}
                                                aria-label={route.isHold ? t('取消 Hold', 'Undo hold') : 'Hold'}
                                            >
                                                <i className="fa-solid fa-hand"></i>
                                            </button>
                                        )}
                                        <button
                                          onClick={(e) => { e.stopPropagation(); onOpenSplit(route); }}
                                          className={`p-2 transition-all shadow-sm rounded-lg ${route.capacityStatus === 'split-recommended' ? 'text-orange-500 bg-orange-50 hover:bg-orange-100 animate-pulse' : 'text-slate-300 hover:text-orange-600'}`}
                                          title={t('剪单', 'Split')} aria-label={t(`${zoneName(route.routeNum)} 剪单`, `Split ${zoneName(route.routeNum)}`)}
                                        >
                                          <i className="fa-solid fa-scissors"></i>
                                        </button>
                                        <button onClick={(e) => { e.stopPropagation(); onDeleteRow(route.id); }} aria-label={t(`删除 ${zoneName(route.routeNum)}`, `Delete ${zoneName(route.routeNum)}`)} className="p-2 text-slate-300 hover:text-red-500 transition-all shadow-sm"><i className="fa-solid fa-trash-can"></i></button>
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>
        </div>
    );
};

/** Delete tombstones minus anyone who has been brought back onto the roster. */
const liveTombstones = (ids: string[]): string[] =>
  ids.filter(id => !REVIVED_DRIVER_IDS.includes(id));

/** 代码里的名册打底，存下来的优先，删掉的去掉。旧存档里没有后来加的人（比如中介主号），不补上就认不出 */
const withCodeDrivers = (reg: DriverRegistry, deleted: string[]): DriverRegistry => {
  const out = { ...INITIAL_DRIVER_REGISTRY, ...reg };
  for (const id of [...REMOVED_DRIVER_IDS, ...deleted]) delete out[id];
  return out;
};
/** 换一天，昨天做到哪一步、发过什么都不算数了 */
const PROGRESS = ['nb_steps', 'nb_steps2', 'nb_sent'];
const forgetProgress = () => { for (const k of PROGRESS) try { localStorage.removeItem(k); } catch { /* 没有就算了 */ } };
/** 表是从别处换来的，上次照 NB 对过的单量就不算数了。批次还记着，免得又自己换回去 */
const freshSeen = (seen: Seen | null): Seen | null => seen && { ...seen, totals: {} };
const volumeOf = (list: RouteData[]) => list.reduce((n, r) => n + (Number(r.orderVolume) || 0), 0);
/** 连着 NB 时网站自己换掉的表。after 是换上的那张：又改过就不能换回去了，免得冲掉新改的 */
interface Undo { text: string; label: string; after: RouteData[]; routes: RouteData[]; batchInfo: BatchInfo; off: Record<string, boolean>; offDate: string; progress: (string | null)[] }

const App: React.FC = () => {
  const [loading, setLoading] = useState(false);
  const [hasStarted, setHasStarted] = useState(false);
  
  const [batchInfo, setBatchInfo] = useState<BatchInfo>(() => {
    const saved = localStorage.getItem('nb_dispatch_batch');
    return saved ? JSON.parse(saved) : { date: getDispatchDateString(), batchId: '', totalVolume: 0 };
  });
  const [routes, setRoutes] = useState<RouteData[]>(() => {
    const saved = localStorage.getItem('nb_dispatch_routes');
    return saved ? tidyRows(JSON.parse(saved), INITIAL_DRIVER_REGISTRY) : [];
  });
  const [view, setView] = useState<'main' | 'reports' | 'allocations' | 'print' | 'bookmarks' | 'drivers'>(wantsTrial() ? 'bookmarks' : 'main'); // 网址后面带 ?auto，直接到试用书签
  const [deletedDriverIds, setDeletedDriverIds] = useState<string[]>(() => {
    try { return liveTombstones(JSON.parse(localStorage.getItem('nb_dispatch_deleted') || '[]')); } catch { return []; }
  });
  // True while this browser has roster edits not yet pushed to Supabase
  const [rosterDirty, setRosterDirty] = useState(() => localStorage.getItem('nb_roster_dirty') === '1');
  // Broker team → WhatsApp group invite link
  const [teamContacts, setTeamContacts] = useState<Record<string, string>>(() => {
    try { return withDefaultContacts(JSON.parse(localStorage.getItem('nb_team_contacts') || '{}')); }
    catch { return { ...DEFAULT_TEAM_CONTACTS }; }
  });
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  // Deleted temp-driver tombstones: synced through the pending row so a
  // wrong ID removed on one machine stays removed everywhere.
  const [tempTombstones, setTempTombstones] = useState<string[]>(() => {
    try { return JSON.parse(localStorage.getItem('nb_temp_deleted') || '[]'); } catch { return []; }
  });
  const [registry, setRegistry] = useState<DriverRegistry>(() => {
    const saved = localStorage.getItem('nb_dispatch_registry');
    let tombstones: string[] = [];
    try { tombstones = liveTombstones(JSON.parse(localStorage.getItem('nb_dispatch_deleted') || '[]')); } catch { /* none */ }
    if (!saved) {
      const initial = { ...INITIAL_DRIVER_REGISTRY };
      for (const id of [...REMOVED_DRIVER_IDS, ...tombstones]) delete initial[id];
      return initial;
    }
    try {
      const parsed = JSON.parse(saved);
      // Merge rule: code defaults win for name/group so roster corrections
      // reach existing browsers — EXCEPT entries edited in the Drivers screen,
      // which are user-owned. maxCapacity always persists from saved.
      const merged: DriverRegistry = { ...parsed };
      for (const [id, def] of Object.entries(INITIAL_DRIVER_REGISTRY)) {
        // A driver who has just been brought back takes the code entry whole:
        // whatever a browser or the shared roster still holds for him is from
        // before he left, right down to an out-of-date max capacity.
        const revived = REVIVED_DRIVER_IDS.includes(id);
        if (parsed[id]?.edited && !revived) continue;
        merged[id] = revived
          ? { ...def }
          : { ...(parsed[id] || {}), ...def, maxCapacity: parsed[id]?.maxCapacity ?? (def as any).maxCapacity };
      }
      // Purge saved entries whose group no longer exists (e.g. removed broker teams)
      const validGroups = new Set(['Company', 'Unassigned', ...AGENCIES]);
      for (const id of Object.keys(merged)) {
        if (!validGroups.has(merged[id].group)) delete merged[id];
      }
      for (const id of [...REMOVED_DRIVER_IDS, ...tombstones]) delete merged[id];
      return merged;
    } catch (e) {
      return INITIAL_DRIVER_REGISTRY;
    }
  });
  const [splittingRoute, setSplittingRoute] = useState<RouteData | null>(null);

  const [ebinderData, setEbinderData] = useState<EbinderData | null>(() => {
    const saved = localStorage.getItem('nb_dispatch_ebinder');
    try {
      // Red cells now carry fixed weekly days off, which stay valid across
      // weeks — keep the data; one-time text offs simply stop matching.
      return saved ? JSON.parse(saved) : null;
    } catch { return null; }
  });
  const [ebinderManualOverrides, setEbinderManualOverrides] = useState<Record<string, boolean>>(() => {
    try {
      return JSON.parse(localStorage.getItem('nb_dispatch_overrides') || '{}');
    } catch { return {}; }
  });
  /** 休息名单是给哪天点的。先点休息、后贴单量也不会丢；换了一天才清 */
  const [offDate, setOffDate] = useState(() => localStorage.getItem('nb_off_date') || '');
  useEffect(() => localStorage.setItem('nb_off_date', offDate), [offDate]);
  const [showAvailabilityPanel, setShowAvailabilityPanel] = useState(true);
  const [reassigningRoute, setReassigningRoute] = useState<RouteData | null>(null);
  const [showBatchSplitModal, setShowBatchSplitModal] = useState(false);
  /** 开着中介回复的窗口。字符串是已经复制好、打开就读的那段 */
  const [reply, setReply] = useState<string | null>(null);
  /** 表填好以后接着请书签做的事 */
  const [askNext, setAskNext] = useState<Ask | null>(null);
  const [showPasteTableModal, setShowPasteTableModal] = useState(false);
  const [pasteTableError, setPasteTableError] = useState('');
  const [prefill, setPrefill] = useState<Prefill | null>(null);
  // 每条线各子区通常占多少，从旧系统粘贴的表里学
  const [learned, setLearned] = useState<Record<string, number[]>>(() => { try { return JSON.parse(localStorage.getItem('nb_shares') || '{}'); } catch { return {}; } });
  useEffect(() => { localStorage.setItem('nb_shares', JSON.stringify(learned)); }, [learned]);
  const openImport = (p: Prefill | null = null) => { setPasteTableError(''); setPrefill(p); setShowPasteTableModal(true); };
  const [showApiKeyModal, setShowApiKeyModal] = useState(false);
  const [cloudStatus, setCloudStatus] = useState<{ type: 'loading' | 'success' | 'error' | 'info'; message: string } | null>(null);
  const importFileRef = useRef<HTMLInputElement>(null);

  // 正在排哪天的班。页面常常开着不关，所以每分钟看一次
  const [dispatchDate, setDispatchDate] = useState(() => getDispatchDateString());
  /** 表是别的日子的：昨天的没换掉，或者今天的已经发完了 */
  const otherDay = routes.length > 0 && !boardCovers(batchInfo, dispatchDate);
  useEffect(() => {
    const tick = () => setDispatchDate(getDispatchDateString());
    const timer = setInterval(tick, 60_000);
    document.addEventListener('visibilitychange', tick);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', tick); };
  }, []);

  const offDriverIdsFinal = useMemo<Set<string>>(() => {
    const result = ebinderData ? getOffDriverIds(ebinderData, dispatchDate) : new Set<string>();
    if (ebinderData) {
      // The e-binder sheet is the roster of record: company drivers missing
      // from it (quit, long leave) must not be scheduled.
      const rosterIds = new Set(ebinderData.drivers.map(d => d.driverId));
      for (const [id, d] of Object.entries(registry)) {
        if (d.group === 'Company' && !rosterIds.has(id)) result.add(id);
      }
    }
    for (const [id, isOff] of Object.entries(ebinderManualOverrides)) {
      if (isOff) result.add(id); else result.delete(id);
    }
    return result;
  }, [ebinderData, dispatchDate, ebinderManualOverrides, registry]);

  useEffect(() => {
    localStorage.setItem('nb_dispatch_routes', JSON.stringify(routes));
    if (routes.length > 0 && !hasStarted) setHasStarted(true);
  }, [routes]);

  useEffect(() => localStorage.setItem('nb_dispatch_batch', JSON.stringify(batchInfo)), [batchInfo]);
  useEffect(() => localStorage.setItem('nb_dispatch_registry', JSON.stringify(registry)), [registry]);
  useEffect(() => { if (ebinderData) localStorage.setItem('nb_dispatch_ebinder', JSON.stringify(ebinderData)); }, [ebinderData]);
  useEffect(() => { localStorage.setItem('nb_dispatch_overrides', JSON.stringify(ebinderManualOverrides)); }, [ebinderManualOverrides]);
  useEffect(() => { localStorage.setItem('nb_dispatch_deleted', JSON.stringify(deletedDriverIds)); }, [deletedDriverIds]);
  useEffect(() => { localStorage.setItem('nb_team_contacts', JSON.stringify(teamContacts)); }, [teamContacts]);
  useEffect(() => { localStorage.setItem('nb_temp_deleted', JSON.stringify(tempTombstones)); }, [tempTombstones]);
  useEffect(() => {
    if (cloudStatus?.type !== 'success' && cloudStatus?.type !== 'info') return;
    const t = setTimeout(() => setCloudStatus(null), cloudStatus.type === 'info' ? 12000 : 5000);
    return () => clearTimeout(t);
  }, [cloudStatus]);

  const buildSnapshot = (): DispatchSnapshot => ({
    routes,
    batchInfo,
    registry,
    ebinderData,
    ebinderManualOverrides,
    deletedDriverIds,
    savedAt: new Date().toISOString(),
  });

  const markRosterDirty = (dirty: boolean) => {
    setRosterDirty(dirty);
    try { localStorage.setItem('nb_roster_dirty', dirty ? '1' : '0'); } catch { /* non-fatal */ }
  };

  const handleUpsertDriver = (id: string, entry: DriverRegistry[string]) => {
    setRegistry(prev => ({ ...prev, [id]: { ...entry, edited: true } }));
    setDeletedDriverIds(prev => prev.filter(x => x !== id));
    markRosterDirty(true);
  };

  const handleDeleteDriver = (id: string) => {
    setRegistry(prev => { const next = { ...prev }; delete next[id]; return next; });
    setDeletedDriverIds(prev => [...new Set([...prev, id])]);
    markRosterDirty(true);
  };

  const applyCloudRoster = (reg: DriverRegistry, deletedRaw: string[]) => {
    const deleted = liveTombstones(deletedRaw);
    const validGroups = new Set(['Company', 'Unassigned', ...AGENCIES]);
    // Code defaults are the base, the cloud row wins per driver. Without this
    // a driver added in types.ts never survives startup: the roster row was
    // pushed while he was still in REMOVED_DRIVER_IDS, so it doesn't have him,
    // and replacing the registry outright would drop him again. Deletions made
    // in the Drivers screen still win — they carry a tombstone in `deleted`.
    const merged: DriverRegistry = { ...INITIAL_DRIVER_REGISTRY, ...reg };
    for (const id of REVIVED_DRIVER_IDS) {
      if (INITIAL_DRIVER_REGISTRY[id]) merged[id] = { ...INITIAL_DRIVER_REGISTRY[id] };
    }
    const cleaned: DriverRegistry = {};
    for (const [id, d] of Object.entries(merged)) {
      if (validGroups.has(d.group) && !REMOVED_DRIVER_IDS.includes(id) && !deleted.includes(id)) cleaned[id] = d;
    }
    // The cloud roster only holds approved drivers — keep local temp ones
    // 从 NB 读来的子账号云端没有，也留着
    setRegistry(prev => ({ ...Object.fromEntries(Object.entries(prev).filter(([id, d]) => d.nbName && !deleted.includes(id))), ...keepNames(cleaned, prev), ...partitionRegistry(prev).temp }));
    setDeletedDriverIds(deleted);
  };

  // On startup, pull the shared roster (unless this browser has un-pushed
  // edits) and always merge in the shared pending (temp) drivers row.
  useEffect(() => {
    (async () => {
      if (!rosterDirty) {
        try {
          const result = await loadRoster();
          if (result) {
            applyCloudRoster(result.data.registry, result.data.deletedDriverIds || []);
            if (result.data.teamContacts) setTeamContacts(withDefaultContacts(result.data.teamContacts));
          }
        } catch { /* offline or unconfigured — keep local roster */ }
      }
      try {
        const pendingRow = await loadPending();
        if (pendingRow) {
          // Union of local + cloud tombstones wins over any pending entry
          let localDead: string[] = [];
          try { localDead = JSON.parse(localStorage.getItem('nb_temp_deleted') || '[]'); } catch { /* none */ }
          const dead = new Set([...localDead, ...pendingRow.deleted]);
          if (pendingRow.deleted.length > 0) {
            setTempTombstones(prev => [...new Set([...prev, ...pendingRow.deleted])]);
          }
          setRegistry(prev => {
            const merged = { ...prev };
            for (const id of dead) {
              if (merged[id]?.temp) delete merged[id];
            }
            for (const [id, d] of Object.entries(pendingRow.pending)) {
              if (!merged[id] && !dead.has(id)) merged[id] = { ...d, temp: true };
            }
            return merged;
          });
        }
      } catch { /* ignore */ }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Auto-sync the temp (pending) drivers to their own cloud row — silent,
  // debounced, no password: this is the staging area for approval.
  const lastPendingSyncRef = useRef<string | null>(null);
  useEffect(() => {
    const temp = partitionRegistry(registry).temp;
    const json = JSON.stringify({ temp, tempTombstones });
    if (lastPendingSyncRef.current === null) {
      // Skip the initial render — only push actual changes
      lastPendingSyncRef.current = json;
      return;
    }
    if (json === lastPendingSyncRef.current) return;
    lastPendingSyncRef.current = json;
    const t = setTimeout(() => { savePending(temp, tempTombstones).catch(() => { /* offline — next change retries */ }); }, 1000);
    return () => clearTimeout(t);
  }, [registry, tempTombstones]);

  const handleApproveTemp = (id: string) => {
    setRegistry(prev => {
      const entry = prev[id];
      if (!entry?.temp) return prev;
      return { ...prev, [id]: { ...entry, temp: undefined, edited: true } };
    });
    markRosterDirty(true);
  };

  const handleApproveAllTemp = () => {
    setRegistry(prev => {
      const next = { ...prev };
      let changed = false;
      for (const [id, d] of Object.entries(next)) {
        if (d.temp) { next[id] = { ...d, temp: undefined, edited: true }; changed = true; }
      }
      return changed ? next : prev;
    });
    markRosterDirty(true);
  };

  const handleDeleteTemp = (id: string) => {
    setRegistry(prev => { const next = { ...prev }; delete next[id]; return next; });
    // Tombstone syncs to the cloud so other machines delete it too instead
    // of re-uploading their stale copy.
    setTempTombstones(prev => (prev.includes(id) ? prev : [...prev, id]));
  };

  const handleSetTeamContact = (team: string, link: string) => {
    setTeamContacts(prev => ({ ...prev, [team]: link.trim() }));
    markRosterDirty(true);
  };

  /** 从总表粘贴进来，返回一句话说明结果 */
  const handleRosterImport = (text: string): string => {
    const got = parseNbRoster(text, registry);
    if (!got) return t('没认出来。要连表头一起复制，表头里有「NB 司机号」和「姓名」。', 'Could not read it. Copy the header row too. It must have "NB 司机号" and "姓名".');
    setRegistry(got.registry);
    setDeletedDriverIds(prev => prev.filter(id => !got.registry[id]));
    markRosterDirty(true);
    return t(`对好 ${got.matched} 个个人司机，新加 ${got.added} 个中介司机。${got.skipped.length ? `没用上：${got.skipped.join('、')}。` : ''}想让同事也看到，点「上传名册」。`, `Matched ${got.matched} own drivers, added ${got.added} broker drivers. ${got.skipped.length ? `Not used: ${got.skipped.join(', ')}. ` : ''}Press "Upload roster" to share it.`);
  };

  const handleRestoreArchive = async (entry: ArchiveEntry) => {
    if (!window.confirm(t(`用 ${entry.dateLabel} 的排线盖掉现在这张表？\n只改这台电脑，云端不变。`, `Replace this board with the one from ${entry.dateLabel}?\nOnly this computer changes. The cloud copy stays.`))) return;
    setCloudStatus({ type: 'loading', message: t(`正在打开 ${entry.dateLabel} 的…`, `Opening ${entry.dateLabel}…`) });
    try {
      const snap = await loadArchive(entry.id);
      if (!snap) { setCloudStatus({ type: 'error', message: t('这一份打不开', 'This copy cannot be opened') }); return; }
      applySnapshot(snap);
      setShowHistoryModal(false);
      setCloudStatus({ type: 'success', message: t(`这是 ${entry.dateLabel} 的排线`, `Showing the board from ${entry.dateLabel}`) });
    } catch (err: any) {
      cloudError(err, t('没打开，再试一次', 'Could not open it. Try again'));
    }
  };

  const handleRosterPush = async () => {
    if (!getTeamPasscode() && !window.confirm(t('这台电脑没填团队口令，名册会不加密地存到云端，知道网址的人都能读到司机名字和号码。\n要先去右上角「设置」填口令，点「取消」。', 'No team passcode on this computer. The roster will be stored without encryption, so anyone with the site address can read driver names and IDs.\nPress Cancel to set a passcode first (Settings, top right).'))) return;
    const pw = window.prompt(t('输入密码，上传名册：', 'Type the password to upload the roster:'));
    if (pw === null) return;
    if (pw !== '1011') {
      setCloudStatus({ type: 'error', message: t('密码不对，没有上传。', 'Wrong password. Nothing uploaded.') });
      return;
    }
    setCloudStatus({ type: 'loading', message: t('正在上传名册…', 'Uploading the roster…') });
    try {
      const { permanent } = partitionRegistry(registry);
      await saveRoster({ registry: permanent, deletedDriverIds, teamContacts, savedAt: new Date().toISOString() });
      markRosterDirty(false);
      setCloudStatus({ type: 'success', message: t(`名册已上传，${Object.keys(permanent).length} 个号。别的电脑打开网页就是新的。`, `Roster uploaded, ${Object.keys(permanent).length} IDs. Other computers get it when they open the site.`) });
    } catch (err: any) {
      setCloudStatus({ type: 'error', message: err.message || t('没传上去，再试一次', 'Upload failed. Try again') });
    }
  };

  const handleApplyFeedback = (ops: FeedbackOp[], addUnknownDrivers: boolean, go = false) => {
    const fresh = addUnknownDrivers ? collectUnknownDrivers(ops, routes, registry) : [];
    const additions: DriverRegistry = Object.fromEntries(fresh.map(u => [u.id, { name: u.name, group: u.group, temp: true }]));
    const all = { ...registry, ...additions };
    if (fresh.length) {
      // A deliberately re-added ID must escape its old tombstone
      setTempTombstones(prev => prev.filter(x => !additions[x]));
      setDeletedDriverIds(prev => prev.filter(x => !additions[x]));
      setRegistry(all);
    }
    const { routes: told, notes, touched } = applyReply(routes, ops, all), moving = touched.filter(x => x.todo === 'move'), moves = moving.length, fresh1 = touched.some(x => x.todo !== 'move' && x.todo !== 'done');
    setRoutes(told.map(r => (r.driverId ? { ...r, ...evalCapacity(r.driverId, r.orderVolume) } : r)));
    setReply(null);
    const at = go && moves ? buildLines(told).filter(isConfirmed).flatMap(l => segments(l).map(s => ({ base: l.base, s }))).find(x => moving.some(m => m.row.id === x.s.row.id)) : undefined;
    if (at) { toNb(); setAskNext({ act: 'tick', no: at.base, from: at.s.start, to: at.s.end, run: true }); }
    setCloudStatus({
      type: 'success',
      message: [t(`${ops.length} 条已填到表上`, `${ops.length} filled in`), moves ? t(`${moves} 段要转给子账号，已经在书签面板最上面，也可以在「3 发群」点「去 NB 转单」`, `${moves} to transfer to sub-accounts. They are at the top of the bookmark panel, or press "Transfer in NB" on "3 Messages"`) : '', fresh1 ? t('没派过的去「2 NB 排单」派', 'Assign the rest on "2 NB steps"') : '', fresh.length ? t(`${fresh.length} 个新号记进名册`, `${fresh.length} new IDs added to the roster`) : '', ...notes].filter(Boolean).join(t('。', '. ')),
    });
  };

  const applySnapshot = (snap: DispatchSnapshot) => {
    if (!snap || !Array.isArray(snap.routes)) throw new Error(t('这份数据里没有排线', 'No board in this data'));
    // 本机多出来的人留着（比如刚贴过总表），那边删掉的去掉
    const reg = snap.registry ? withCodeDrivers({ ...registry, ...keepNames(snap.registry, registry) }, liveTombstones(snap.deletedDriverIds || [])) : registry;
    if (!snap.batchInfo || boardDay(snap.batchInfo) !== boardDay(batchInfo)) forgetProgress();
    setRoutes(nameRows(tidyRows(snap.routes, reg), reg)); setNbReport(null); setNbOdd(null); setNbSeen(freshSeen);
    if (snap.batchInfo) setBatchInfo(snap.batchInfo);
    setRegistry(reg);
    setEbinderData(snap.ebinderData ?? null);
    setEbinderManualOverrides(snap.ebinderManualOverrides || {});
    setOffDate(snap.batchInfo?.date ?? '');
    if (Array.isArray(snap.deletedDriverIds)) setDeletedDriverIds(snap.deletedDriverIds);
    if (snap.routes.length > 0) { setHasStarted(true); setView('main'); }
  };

  const formatSavedTime = (iso: string) => {
    try {
      return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(iso));
    } catch { return iso; }
  };

  const markCloudSeen = (iso: string) => {
    try { localStorage.setItem('nb_cloud_seen', iso); } catch { /* non-fatal */ }
  };

  /** 新电脑没填团队口令：存之前问一次，点「取消」就去填。答应过先这样存的，不再问 */
  const mayStorePlain = () => {
    if (getTeamPasscode() || localStorage.getItem('nb_plain_ok')) return true;
    const ok = window.confirm(t('这台电脑还没填团队口令。这样存上去不加密，也不带司机名字。\n有口令的点「取消」，填好再存。口令问 Lin。\n没有口令，点「确定」先这样存。', 'No team passcode on this computer. The copy will not be locked, and driver names are left out.\nIf you have the passcode, press Cancel and enter it first. Ask Lin for it.\nPress OK to save without it.'));
    if (!ok) { setShowApiKeyModal(true); return false; }
    try { localStorage.setItem('nb_plain_ok', '1'); } catch { /* 下次再问 */ } return true;
  };
  /** 云端那份加了密，这台没口令或者填错了：说清楚，把填口令的窗口打开 */
  const cloudError = (err: any, other: string) => {
    if (!/口令/.test(err?.message ?? '')) return setCloudStatus({ type: 'error', message: err?.message || other });
    setCloudStatus({ type: 'error', message: getTeamPasscode() ? t('团队口令不对，打不开云端那份。口令问 Lin。', 'The team passcode is wrong, so the cloud copy cannot be opened. Ask Lin for it.') : t('云端那份加了密。填上团队口令，再点一次。口令问 Lin。', 'The cloud copy is locked. Enter the team passcode, then try again. Ask Lin for it.') });
    setShowApiKeyModal(true);
  };

  const handleCloudSave = async () => {
    if (!mayStorePlain()) return;
    setCloudStatus({ type: 'loading', message: t('正在存到云端…', 'Saving to the cloud…') });
    try {
      // Don't blindly clobber a colleague's newer snapshot
      const cloudUpdatedAt = await fetchCloudUpdatedAt().catch(() => null);
      const seen = localStorage.getItem('nb_cloud_seen') || '';
      if (cloudUpdatedAt && cloudUpdatedAt > seen) {
        const ok = window.confirm(
          t(`云端有一份 ${formatSavedTime(cloudUpdatedAt)} 存的，比你这份新，可能是同事存的。\n用你的盖掉它吗？先点「取消」，再点「打开云端的」看一眼更稳妥。`, `The cloud has a newer copy saved at ${formatSavedTime(cloudUpdatedAt)}, maybe by a colleague.\nReplace it with yours? It is safer to press Cancel and open the cloud copy first.`)
        );
        if (!ok) { setCloudStatus(null); return; }
      }
      const savedAt = new Date().toISOString();
      const snap = buildSnapshot();
      await saveSnapshot(snap);
      markCloudSeen(cloudUpdatedAt && cloudUpdatedAt > savedAt ? cloudUpdatedAt : savedAt);
      let archiveNote = '';
      try {
        await saveArchive(snap, boardDay(batchInfo)); // 顺延过的按原来那天存，不会盖掉上班那天自己的表
      } catch {
        archiveNote = t('。当天的历史没存上，下次再存', '. The day copy was not kept, it will retry next time');
      }
      setCloudStatus({ type: 'success', message: t(`已存到云端 ${formatSavedTime(savedAt)}${getTeamPasscode() ? '' : '。没填团队口令，没有加密'}`, `Saved to the cloud ${formatSavedTime(savedAt)}${getTeamPasscode() ? '' : '. No team passcode, so it is not encrypted'}`) + archiveNote });
    } catch (err: any) {
      setCloudStatus({ type: 'error', message: err.message || t('没存上，再试一次', 'Not saved. Try again') });
    }
  };

  const handleCloudLoad = async () => {
    setCloudStatus({ type: 'loading', message: t('正在打开云端的…', 'Opening the cloud copy…') });
    try {
      const result = await loadSnapshot();
      if (!result) {
        setCloudStatus({ type: 'error', message: t('云端还没有。先在排好的那台电脑上点「存到云端」。', 'Nothing in the cloud yet. Save it first on the computer that has the board.') });
        return;
      }
      if (routes.length && !window.confirm(t(`用云端 ${formatSavedTime(result.updatedAt)} 存的那份（${result.data.batchInfo?.date ?? '?'} 的班）盖掉现在这张表？`, `Replace this board with the cloud copy saved at ${formatSavedTime(result.updatedAt)} (shift ${result.data.batchInfo?.date ?? '?'})?`))) {
        setCloudStatus(null);
        return;
      }
      applySnapshot(result.data);
      markCloudSeen(result.updatedAt);
      setCloudStatus({ type: 'success', message: t(`这是云端 ${formatSavedTime(result.updatedAt)} 存的`, `Showing the cloud copy saved at ${formatSavedTime(result.updatedAt)}`) });
    } catch (err: any) {
      cloudError(err, t('没打开，再试一次', 'Could not open it. Try again'));
    }
  };

  const handleExportFile = () => {
    const snap = buildSnapshot();
    const blob = new Blob([JSON.stringify(snap, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    const d = new Date();
    a.download = `yow-nb-dispatch-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]; if (!file) return;
    try {
      const text = await file.text();
      const snap = JSON.parse(text);
      if (!Array.isArray(snap?.routes)) throw new Error(t('这不是从这里导出的文件', 'This file was not exported from here'));
      if (!window.confirm(t(`用文件里的 ${snap.routes.length} 段盖掉现在这张表？`, `Replace this board with the ${snap.routes.length} routes in the file?`))) return;
      applySnapshot(snap);
      setCloudStatus({ type: 'success', message: t('已换成文件里的', 'Loaded from the file') });
    } catch (err: any) {
      setCloudStatus({ type: 'error', message: err.message || t('文件读不了', 'Could not read the file') });
    } finally {
      e.target.value = '';
    }
  };

  const handleManualToggle = (driverId: string, setOff: boolean) => {
    // 名单是别的日子的，从头点
    const mine = [dispatchDate, batchInfo.date, boardDay(batchInfo)].includes(offDate);
    setEbinderManualOverrides(prev => ({ ...(mine ? prev : {}), [driverId]: setOff }));
    if (!mine) setOffDate(dispatchDate);
  };

  const evalCapacity = useCallback((driverId: string, volume: number): Pick<RouteData, 'capacityStatus' | 'capacityExcess'> => {
    const driverData = registry[driverId];
    const maxCap = driverData?.maxCapacity ?? DRIVER_MAX_CAPACITIES[driverId];
    if (maxCap === undefined) return { capacityStatus: undefined, capacityExcess: 0 };
    const excess = volume - maxCap;
    const capacityExcess = Math.max(0, excess);
    let capacityStatus: RouteData['capacityStatus'];
    if (excess <= 20) capacityStatus = 'ok';
    else if (excess < 100) capacityStatus = 'warn';
    else if (maxCap >= 150) capacityStatus = 'split-recommended';
    else capacityStatus = 'warn';
    return { capacityStatus, capacityExcess };
  }, [registry]);

  const withCapacity = (r: RouteData): RouteData => (r.driverId ? { ...r, ...evalCapacity(r.driverId, r.orderVolume) } : { ...r, capacityStatus: undefined, capacityExcess: 0 });

  /** 占位号换成默认司机 */
  const autoAssign = (list: RouteData[]): RouteData[] => list.map(route => {
    const key = route.driverId || '', realId = PLACEHOLDER_MAPPING[key], parts = key.split('-'), base = baseOf(route.routeNum);
    const place = ZONE_NAMES[route.routeNum] || ZONE_NAMES[key] || (parts.length >= 3 ? ZONE_NAMES[`${parts[0]}-${parts[parts.length - 1]}`] : '') || route.routeLocation;
    const row = { ...route, routeLocation: place, timeSlot: route.timeSlot || getDefaultTimeSlot(base, dispatchDate) };
    if (!realId) return row; const who = driverFields(realId, registry); return withCapacity({ ...row, ...who, guess: who.driverId });
  });
  /** 只补空着的，不动已经定好的 */
  const handleAutoAssign = () => {
    const empty = new Set(routes.filter(r => !r.driverId && PLACEHOLDER_MAPPING[r.routeNum]).map(r => r.id));
    setRoutes(prev => prev.map(r => (empty.has(r.id) ? autoAssign([{ ...r, driverId: r.routeNum }])[0] : r)));
    setCloudStatus({ type: 'success', message: empty.size ? t(`补上了 ${empty.size} 段的默认司机`, `Filled in ${empty.size} default drivers`) : t('没有要补的，每段都有人了', 'Nothing to fill. Every route has a driver') });
  };

  /** 新的一天：换表、派好默认司机。先点过的明天休息的人留着 */
  const startDay = (list: RouteData[], info: BatchInfo, message: string, to: 'main' | 'allocations' = 'main'): RouteData[] | null => {
    if (routes.length && [batchInfo.date, boardDay(batchInfo)].includes(info.date) && !window.confirm(t(`已经有一张 ${info.date} 的表了，改过的司机会丢。还是要换掉吗？`, `There is already a board for ${info.date}. Your driver changes will be lost. Replace it?`))) return null;
    const next = autoAssign(tidyRows(list, registry));
    if (offDate !== info.date) { setEbinderManualOverrides({}); setOffDate(info.date); }
    forgetProgress(); setNbReport(null); setNbOdd(null); setNbSeen(freshSeen);
    setRoutes(next);
    setBatchInfo(info);
    setHasStarted(true);
    setView(to);
    setShowPasteTableModal(false);
    setCloudStatus({ type: 'success', message });
    return next;
  };
  const startedSay = (list: RouteData[], date: string) => t(`${date}：${buildLines(list).length} 条线、${volumeOf(list)} 单，默认司机已派上。看看谁休息`, `${date}: ${buildLines(list).length} lines, ${volumeOf(list)} orders, default drivers filled in. Check who is off`);
  /** 同一张表，单数换成新的。顺延改过的日期留着 */
  const putVolumes = (list: RouteData[], batchId: string) => {
    const up = refreshTotals(routes, autoAssign(list));
    setRoutes(up.routes.map(withCapacity));
    setBatchInfo(prev => ({ ...prev, batchId, totalVolume: volumeOf(up.routes) }));
    setCloudStatus({ type: 'success', message: [up.changed.length ? t(`单数更新了 ${up.changed.join('、')}，司机没动`, `Volumes updated for ${up.changed.join(', ')}. Drivers kept`) : t('单数和原来一样，没有改', 'Same volumes as before. Nothing changed'), up.lostCuts.length ? t(`${up.lostCuts.join('、')} 剪过的单要重剪`, `Split ${up.lostCuts.join(', ')} again`) : ''].filter(Boolean).join(t('。', '. ')) });
  };

  /** 单量表后面跟着的号段：表换好以后再套上去，NB 里已经派的人一起填 */
  const [then, setThen] = useState('');
  useEffect(() => { if (!then) return; setThen(''); const say = handleNbTable(then, true), took = say && say !== true ? say.all.reduce((n, r) => n + (r.took ?? 0), 0) : 0; if (say && say !== true && say.good) setCloudStatus({ type: 'success', message: t(`单量填好了，NB 里排好的 ${say.good} 条线号段也填了${took ? `，${took} 段的司机照 NB 里派的` : ''}`, `Volumes are in, with ranges for ${say.good} lines already scheduled in NB${took ? ` and ${took} drivers as assigned there` : ''}`) }); }, [then]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleCreateFromTotals = (totals: Totals, exact: Record<string, number[]>, sourceText: string) => {
    const batch = findBatch(sourceText), date = batch?.date ?? (routes.length && !otherDay ? boardDay(batchInfo) : dispatchDate), list = buildFromTotals(totals, date, learned, exact);
    const more = isNbTable(sourceText) ? sourceText.slice(sourceText.search(/(^|\n)NB号段/)).trim() : '';
    if (!routes.length || boardDay(batchInfo) !== date) { if (startDay(list, { date, batchId: batch?.batchId ?? '', totalVolume: volumeOf(list) }, startedSay(list, date))) setThen(more); return; }
    // 同一张表再贴一次：只换单数
    putVolumes(list, batch?.batchId || batchInfo.batchId); setThen(more);
    setView('main');
    setShowPasteTableModal(false);
  };

  /** 侧边栏的 Claude 分的人和这里不一样的那几段，等人点一下 */
  const [planAsk, setPlanAsk] = useState<PlanAsk[]>([]);
  const planDiff = useMemo(() => planDiffs(routes, planAsk, registry), [routes, planAsk, registry]);
  const answerPlan = (yes: boolean) => { if (yes) setRoutes(prev => takePlan(prev, planDiff, registry).map(withCapacity)); setPlanAsk([]); };

  /** 上一次贴号段表的结果，写在「2 NB 排单」里。换了一天就收掉，免得第二天还看着昨晚的 */
  const [nbReport, setNbReport] = useState<TableSay | null>(null);
  useEffect(() => setNbReport(null), [dispatchDate]);

  /**
   * 照 NB 真实的派法换表。fresh：从头起一张。返回要说的话。连着 NB 时自己换，所以有两种线不照换：
   * kept 没派完的，先留着网站的；odd 人和表上不一样的，人留着表上的，派错的标红，等人看过再定。
   */
  const putBoard = (all: NbBoard, fresh: boolean, kept: { base: string; n: number }[] = [], odd = new Set<string>()) => {
    const pick = (yes: boolean): NbBoard => ({ ...all, lines: all.lines.filter(l => odd.has(l.base) === yes) }), board = pick(false);
    const date = board.date || dispatchDate, out = applyNbBoard(fresh ? [] : routes, board, registry, date), next = (odd.size ? applyNbTable(out.routes, asNbTable(pick(true), out.routes), registry, () => []).routes : out.routes).map(withCapacity), left = (l: { base: string; n: number }) => t(`${l.base} ${l.n} 单`, `${l.base} ${l.n}`);
    if (fresh) {
      forgetProgress();
      if (offDate !== date) { setEbinderManualOverrides({}); setOffDate(date); }
    }
    setRoutes(next);
    setPlanAsk([]); setNbReport(null);
    setLearned(prev => ({ ...prev, ...learnShares(buildLines(out.routes).filter(isConfirmed).flatMap(l => l.rows.map(r => r.row))) }));
    setBatchInfo(prev => ({ ...(fresh ? { date, batchId: '' } : prev), ...(board.batchId ? { batchId: board.batchId } : {}), totalVolume: volumeOf(next) }));
    setHasStarted(true);
    const got = board.lines.length, sum = board.lines.reduce((n, l) => n + l.rows.reduce((s, r) => s + r.n, 0), 0);
    return { next, bad: out.left.length > 0 || out.loose.length > 0, say: [got ? t(`照 NB 填好了：${got} 条线，${sum} 单`, `Filled in from NB: ${got} lines, ${sum} orders`) : '',
      out.sent.length ? t(`司机已经在送了，${out.sent.map(l => `${l.base} 少了 ${l.n} 单`).join('、')}，是送掉的，不是没派`, `Drivers are already delivering. ${out.sent.map(l => `${l.base} shows ${l.n} fewer`).join(', ')}: those are delivered, not unassigned`) : '',
      out.left.length ? t(`还没派的没放进来：${out.left.map(left).join('、')}`, `Not assigned yet, left out: ${out.left.map(left).join(', ')}`) : '',
      kept.length ? t(`没派完的线没动：${kept.map(left).join('、')}没派`, `Lines not fully assigned were left alone: ${kept.map(left).join(', ')} still open`) : '',
      out.loose.length ? t(`${out.loose.join('、')} 的号段接不上，要照 NB 填`, `Ranges for ${out.loose.join(', ')} do not join up. Type them from NB`) : ''].filter(Boolean).join(t('。', '. ')) };
  };
  /** 书签的派单结果：NB 里谁跑哪段、多少单，照着把表换掉。null = 不是这种表 */
  const handleNbBoard = (text: string): true | null => {
    const board = parseNbBoard(text);
    if (!board?.lines.length) return null;
    const other = routes.length > 0 && !!board.date && boardDay(batchInfo) !== board.date, diffs = other ? [] : boardDiffs(routes, doneOnly(board, routes).table, registry);
    if (other ? !window.confirm(t(`派单结果是 ${board.date} 的班，网站上这张是 ${batchInfo.date} 的。\n换成 ${board.date} 的？`, `These assignments are for ${board.date}, but the board is for ${batchInfo.date}.\nReplace it with ${board.date}?`))
      : routes.length > 0 && !window.confirm(t('照 NB 里真实的派法，换掉这张表的司机、单数和号段？', 'Replace the drivers, counts and ranges on this board with what is really assigned in NB?')
        + (diffs.length ? t(`\n\n有 ${diffs.length} 处和表上的人不一样，先看看是不是派错了：\n`, `\n\n${diffs.length} drivers differ from this board. Check that these are not wrong assignments:\n`) + diffs.slice(0, 15).map(d => d.text).join('\n') : ''))) return true;
    const { bad, say } = putBoard(board, other || !routes.length); setNbOdd(null);
    setShowPasteTableModal(false);
    setView('main');
    setCloudStatus({ type: bad ? 'error' : 'success', message: say });
    return true;
  };

  /**
   * 书签的号段表：号段、单数、NB 里派给了谁，一次更新所有线。null = 不是书签的表；true = 用不着再说什么。
   * live：连着 NB 自己送来的，存好一条送一条。不换页面；前面几条说过要看的，还留着
   */
  const handleNbTable = (text: string, live = false): TableSay | true | null => {
    // 单量表贴到号段那格里也认：打开「粘贴单量」，看一眼再用
    if (!live && isNbTotals(text)) { openImport({ text, totals: parseLineTotals(text) }); return true; }
    if (!live && parseNbBoard(text)) return handleNbBoard(text);
    const table = parseNbTable(text);
    if (!table?.lines.length) return null;
    const other = routes.length > 0 && !!table.date && boardDay(batchInfo) !== table.date;
    const out = applyNbTable(other ? [] : routes, table, registry, (base, counts) => autoAssign(buildFromTotals({ [base]: { total: counts.reduce((a, b) => a + b, 0), k: counts.length } }, table.date || dispatchDate, learned, { [`${base}-${counts.length}`]: counts })));
    const fresh = other || !routes.length, date = table.date || dispatchDate, on = new Set(out.routes.map(r => baseOf(r.routeNum)));
    // 顺延过的表，日期比该排的那天早，也还算这一班
    const due = date !== dispatchDate && (fresh || otherDay) ? dispatchDate : '';
    const tell = (list: typeof out.results) => sayTable(list, { batchId: table.batchId, date, due, live }, base => on.has(base), other ? batchInfo.date : ''), say = tell(out.results), mine = new Set(table.lines.map(l => l.base));
    const report = live ? tell([...(nbReport?.all ?? []).filter(r => !mine.has(r.base)), ...out.results].sort((a, b) => a.base.localeCompare(b.base))) : say;
    // 一条能用的都没有（NB 里还没排）：表和日期都不动，只说清楚怎么回事
    if (!say.good) { setNbReport(report); if (!live) { setShowPasteTableModal(false); if (routes.length) setView('allocations'); } return say; }
    if (other && !window.confirm(t(`号段表是 ${table.date} 的班，网站上这张是 ${batchInfo.date} 的。\n换成 ${table.date} 的，从默认司机重新开始？`, `These ranges are for ${table.date}, but the board is for ${batchInfo.date}.\nStart a new board for ${table.date} with the default drivers?`))) return true;
    if (fresh) {
      forgetProgress();
      if (offDate !== date) { setEbinderManualOverrides({}); setOffDate(date); }
    }
    setNbReport(report);
    setRoutes(out.routes.map(withCapacity));
    const asks = out.results.flatMap(r => r.ask ?? []), others = new Set(routes.filter(r => !mine.has(baseOf(r.routeNum))).map(r => r.id));
    setPlanAsk(prev => [...(live ? prev.filter(a => others.has(a.row)) : []), ...asks]);
    // 真圈出来的单数记下来，下次估得更准
    setLearned(prev => ({ ...prev, ...learnShares(buildLines(out.routes).filter(isConfirmed).flatMap(l => l.rows.map(r => r.row))) }));
    setBatchInfo(prev => ({ ...(fresh ? { date, batchId: '' } : prev), ...(table.batchId && !live ? { batchId: table.batchId } : {}), totalVolume: volumeOf(out.routes) }));
    setHasStarted(true);
    if (!live) { setShowPasteTableModal(false); setView('allocations'); }
    return say;
  };

  /* ---- 和 NB 直接连着，不用来回复制（src/link.ts）。能自己定的自己换上，说一声、能换回来；会丢东西的才问 ---- */
  /** NB 开着的批次和单量，2.5 秒一次 */
  const [nbNow, setNbNow] = useState<NbNow | null>(null);
  /** 这个批次的单量上次拿到哪了 */
  const [nbSeen, setNbSeen] = useState<Seen | null>(() => { try { return JSON.parse(localStorage.getItem('nb_link_totals') || 'null'); } catch { return null; } });
  useEffect(() => { if (nbSeen) localStorage.setItem('nb_link_totals', JSON.stringify(nbSeen)); }, [nbSeen]);
  /** 派单结果里，人和表上不一样的线。人看过才照 NB 改 */
  const [nbOdd, setNbOdd] = useState<NbBoard | null>(null), oddNow = useMemo(() => (nbOdd ? boardDiffs(routes, nbOdd, registry) : []), [nbOdd, routes, registry]);
  const takeOdd = () => {
    const { next, say } = putBoard({ ...nbOdd!, lines: nbOdd!.lines.filter(l => oddNow.some(d => d.base === l.base)) }, false);
    setNbOdd(null); setUndo(undoOf(next, `${say}${t('。', '.')}`, t('换回原来的', 'Put it back')));
  };
  /** 最近收到了什么 */
  const [nbLast, setNbLast] = useState('');
  /** 别的批次送来的表，先放在书签那边等人点。refused 是人说了不要的 */
  const [nbHeld, setNbHeld] = useState<{ batchId: string; date: string; ids: string[] } | null>(null), refused = useRef(new Set<string>());
  const [undo, setUndo] = useState<Undo | null>(null);
  /** 自己起表的时候，云端已经有同事存的这一班 */
  const [cloudCopy, setCloudCopy] = useState<{ day: string; at: string; data: DispatchSnapshot } | null>(null);

  const undoOf = (after: RouteData[], text: string, label: string): Undo => ({ text, label, after, routes, batchInfo, off: ebinderManualOverrides, offDate, progress: PROGRESS.map(k => localStorage.getItem(k)) });
  const takeBack = (u: Undo) => {
    setRoutes(u.routes); setBatchInfo(u.batchInfo); setEbinderManualOverrides(u.off); setOffDate(u.offDate); setUndo(null); setNbReport(null); setNbOdd(null); setPlanAsk([]);
    u.progress.forEach((v, i) => { if (v !== null) localStorage.setItem(PROGRESS[i], v); });
  };
  const rowsFor = (now: NbNow, bases: string[], zones: Record<string, number> = {}) => buildFromTotals(Object.fromEntries(bases.map(b => [b, { total: now.totals[b], k: zones[b] || defaultK(b) }])), now.date, learned);
  /** 照 NB 开着的批次起一张新表 */
  const startFromNb = (now: NbNow) => {
    const list = rowsFor(now, Object.keys(now.totals)), was = batchInfo.date, back = undoOf([], '', ''), next = startDay(list, { date: now.date, batchId: now.batchId, totalVolume: volumeOf(list) }, startedSay(list, now.date));
    if (!next) return;
    setNbSeen(seenAfter(now, null)); setNbLast(t(`单量到了：${buildLines(list).length} 条线，${volumeOf(list)} 单`, `Volumes are in: ${buildLines(list).length} lines, ${volumeOf(list)} orders`));
    setUndo(back.routes.length ? { ...back, after: next, text: t(`NB 换到了 ${now.date} 的班，这里也换好了。`, `NB is on the ${now.date} shift, so this board changed too.`), label: t(`换回 ${was} 的`, `Back to ${was}`) } : null);
    // 同事已经排过这一班的，提醒去打开，免得排出两份
    loadSnapshot().then(got => { if (got?.data?.batchInfo && got.data.routes?.length && boardDay(got.data.batchInfo) === now.date) setCloudCopy({ day: now.date, at: got.updatedAt, data: got.data }); }).catch(() => { /* 没连上云端 */ });
  };
  const takeVolumes = (now: NbNow, bases: string[]) => {
    setNbLast(t(`单量变了：${bases.join('、')}`, `Volumes changed: ${bases.join(', ')}`)); putVolumes(rowsFor(now, bases, Object.fromEntries(buildLines(routes).map(l => [l.base, zonesOf(l).length]))), batchInfo.batchId || now.batchId);
  };
  const [nbLive, setNbLive] = useState<Live | null>(null);
  const onNbHello = (batch: string, totals: string, live: Live | null, look: boolean) => {
    setNbLive(was => (JSON.stringify(was) === JSON.stringify(live) ? was : live));
    const now = readNow(batch, totals), step = linkStep(now, routes, batchInfo, dispatchDate, nbSeen);
    // NB 正在忙的时候只报批次，单量先用上一次的
    setNbNow(was => (JSON.stringify(was) === JSON.stringify(now) || (now && was?.batchId === now.batchId && !Object.keys(now.totals).length) ? was : now));
    if (!now || look) return;
    if (step.go === 'start') return startFromNb(now);
    if (step.go !== 'same') return;
    if (step.lines.length) takeVolumes(now, step.lines); else if (!batchInfo.batchId) setBatchInfo(prev => ({ ...prev, batchId: now.batchId }));
    const seen = seenAfter(now, nbSeen, step.risky); if (JSON.stringify(seen) !== JSON.stringify(nbSeen)) setNbSeen(seen);
  };
  const onNbTable = (text: string, id: string): Reply => {
    if (isNbPeople(text)) { const all = takePeople(text, registry, deletedDriverIds); if (all !== registry) { setRegistry(all); setRoutes(prev => nameRows(prev, all)); } return { say: '' }; }
    const batch = findBatch(text);
    if (!batch) return { say: t('认不出批次，网站没动', 'Batch not recognised. The site was not changed') };
    if (refused.current.has(id)) return { say: t('没换，网站上还是原来那张表', 'Not taken. The site kept its board') };
    if (!routes.length || !sameBatch(batchInfo, batch)) { setNbHeld(h => (h?.batchId === batch.batchId ? (h.ids.includes(id) ? h : { ...h, ids: [...h.ids, id] }) : { ...batch, ids: [id] })); return { wait: true, say: '' }; }
    setNbHeld(null);
    if (isNbGiven(text)) {
      const out = applyNbGiven(routes, text); setRoutes(out.routes); setNbLast(t('派好的几段记下了', 'Assigned ranges are recorded'));
      return { say: out.miss.length ? t(`网站上没有 ${out.miss.join('、')} 这一段，点「读号段」对一遍`, `The site has no ${out.miss.join(', ')}. Press "Read ranges" to match them up`) : '' };
    }
    if (isNbBoard(text)) {
      const { table, kept } = doneOnly(parseNbBoard(text)!, routes); if (!table.lines.length) return { say: t('还没有哪条线派完，网站没动', 'No line is fully assigned yet. The site was not changed') };
      const diffs = boardDiffs(routes, table, registry), odd = new Set(diffs.map(d => d.base)), { next, say } = putBoard(table, false, kept, odd);
      setNbOdd(odd.size ? { ...table, lines: table.lines.filter(l => odd.has(l.base)) } : null); setUndo(odd.size < table.lines.length ? undoOf(next, `${say}${t('。', '.')}`, t('换回原来的', 'Put it back')) : null);
      setNbLast(t(`派单结果到了，${table.lines.length} 条线${odd.size ? '' : '，人都对得上'}`, `Assignments are in, ${table.lines.length} lines${odd.size ? '' : '. All drivers match'}`)); return { say };
    }
    const say = handleNbTable(text, true); if (!say || say === true) return { say: '' };
    const mine = say.all.filter(r => r.kind !== 'todo' && !r.same), look = mine.filter(r => /bad|rebuilt/.test(r.kind)).map(r => `${r.base} ${r.note}`), took = mine.reduce((n, r) => n + (r.took ?? 0), 0), fine = mine.filter(r => r.kind !== 'bad').length, good = fine ? (mine.length === 1 ? t(`${mine[0].base} 的号段填好了`, `${mine[0].base} is filled in`) : t(`${fine} 条线的号段填好了`, `${fine} lines are filled in`)) + (took ? t(`，${took} 段的司机照 NB 里派的`, `, ${took} drivers as assigned in NB`) : '') : '';
    if (good || look.length) setNbLast([good, look.length ? t(`${look.length} 条要看一下，在「2 NB 排单」里`, `${look.length} to check on "2 NB steps"`) : ''].filter(Boolean).join(t('，', ', ')));
    return { say: [good, ...look].filter(Boolean).join(t('；', '; ')) };
  };

  const step = linkStep(nbNow, routes, batchInfo, dispatchDate, nbSeen), twin = !!nbNow && routes.length > 0 && sameBatch(batchInfo, nbNow), cardBatch = twin ? nbNow.batchId : batchInfo.batchId, here = useMemo(() => (twin ? arrived(routes, nbLive) : null), [twin, routes, nbLive]);
  const notices: Notice[] = [], nameOf = (b: { batchId: string; date: string }) => (b.date === batchInfo.date ? b.batchId : t(`${b.date} 的班`, `the ${b.date} shift`));
  const heldNow = !!nbHeld && nbHeld.batchId === nbNow?.batchId, start = nbNow && { label: nbNow.date === dispatchDate ? t(`开始排 ${nbNow.date}`, `Start ${nbNow.date}`) : t(`就用 ${nbNow.date} 的`, `Use ${nbNow.date}`), go: () => startFromNb(nbNow) };
  if (nbNow && start && step.go === 'ask') notices.push({ id: 'ask', ask: true, acts: [start], text: nbNow.date !== dispatchDate ? t(`NB 开着的是 ${nbNow.date} 的班，现在该排 ${dispatchDate} 的。在 NB 选对批次，单量自己过来。`, `NB is on the ${nbNow.date} shift, but the shift to plan is ${dispatchDate}. Pick the right batch in NB and the volumes come over.`)
    : routes.length ? t(`NB 开着的是 ${nameOf(nbNow)}，这张表是 ${batchInfo.date} 的。`, `NB is on ${nameOf(nbNow)}, but this board is for ${batchInfo.date}.`) : t(`NB 开着的是 ${nbNow.date} 的班，这里还没有表。`, `NB is on the ${nbNow.date} shift. There is no board here yet.`) });
  if (nbNow && start && step.go === 'apart') notices.push({ id: 'apart', ask: heldNow, text: heldNow ? t(`NB 送来的是 ${nameOf(nbNow)}，这张表是 ${batchInfo.date} 的。要换过去吗？`, `NB sent ${nameOf(nbNow)}, but this board is for ${batchInfo.date}. Change to it?`) : t(`NB 开着的是 ${nameOf(nbNow)}，和这张表不是一批，这张没动。`, `NB is on ${nameOf(nbNow)}, not the batch of this board, so nothing here changed.`),
    acts: [{ ...start, label: t(`换成 ${nameOf(nbNow)}`, `Change to ${nameOf(nbNow)}`) }, ...(heldNow ? [{ label: t('不换', 'Keep this board'), go: () => { nbHeld!.ids.forEach(id => refused.current.add(id)); setNbHeld(null); } }] : [])] });
  if (nbNow && step.go === 'same' && step.risky.length) {
    const was = new Map(buildLines(routes).map(l => [l.base, l.total])), list = step.risky.map(b => `${b} ${nbSeen?.batch === nbNow.batchId ? nbSeen.totals[b] ?? was.get(b) : was.get(b)} → ${nbNow.totals[b]}`).join(t('，', ', '));
    notices.push({ id: 'risky', ask: true, text: t(`NB 的单量变了：${list}。换上的话，这几条的号段和剪过的单要重来。`, `Volumes changed in NB: ${list}. If you take them, redo the ranges and splits on these lines.`),
      acts: [{ label: t('换上', 'Take them'), go: () => { takeVolumes(nbNow, step.risky); setNbSeen(seenAfter(nbNow, nbSeen)); } }, { label: t('先不换', 'Not now'), go: () => setNbSeen(seenAfter(nbNow, nbSeen)) }] });
  }
  if (oddNow.length) notices.push({ id: 'odd', ask: true, text: t(`NB 里派的人，有 ${oddNow.length} 处和这张表不一样：${oddNow.slice(0, 4).map(d => d.text).join('；')}${oddNow.length > 4 ? '……' : ''}。特意换的，点「照 NB 的改」。不是的话就是派错了，告诉 Lin。`, `${oddNow.length} drivers in NB differ from this board: ${oddNow.slice(0, 4).map(d => d.text).join('; ')}${oddNow.length > 4 ? '…' : ''}. If that was on purpose, press "Use what NB has". If not, it is a wrong assignment: tell Lin.`),
    acts: [{ label: t('照 NB 的改', 'Use what NB has'), go: takeOdd }, { label: t('先不改', 'Not now'), go: () => setNbOdd(null) }] });
  if (planDiff.length > 0 && view !== 'allocations') notices.push({ id: 'plan', ask: true, text: t(`侧边栏的 Claude 分的人，有 ${planDiff.length} 段和这里不一样。`, `Claude in the side panel planned other drivers for ${planDiff.length} ranges.`), acts: [{ label: t('去看', 'Show me'), go: () => setView('allocations') }] });
  if (cloudCopy && cloudCopy.day === boardDay(batchInfo)) notices.push({ id: 'cloud', text: t(`云端有同事 ${formatSavedTime(cloudCopy.at)} 存的这一班，可能已经排过了。`, `The cloud has this shift, saved at ${formatSavedTime(cloudCopy.at)}. A colleague may have planned it already.`),
    acts: [{ label: t('打开云端的', 'Open the cloud copy'), go: () => { applySnapshot(cloudCopy.data); markCloudSeen(cloudCopy.at); setCloudCopy(null); } }, { label: t('用这张', 'Keep this one'), go: () => setCloudCopy(null) }] });
  if (undo && undo.after === routes) notices.push({ id: 'undo', text: undo.text, acts: [{ label: undo.label, go: () => takeBack(undo) }] });

  const card = useMemo<Card>(() => ({
    batch: routes.length ? cardBatch : '', k: Object.fromEntries(buildLines(routes).filter(l => l.total > 0).map(l => [l.base, zonesOf(l).length])), jobs: routes.length ? assignList(routes, registry, offDriverIdsFinal, cardBatch, true).text : undefined, need: here?.miss ?? [], bare: !!here && !here.ranged, ask: '',
  }), [routes, registry, offDriverIdsFinal, cardBatch, here]);
  const [link, nbBookmark, askNb] = useNbLink({ ...card, lang, ask: notices.find(n => n.ask)?.text ?? '' }, { onHello: onNbHello, onTable: onNbTable }), linked = link === 'on' || link === 'other';
  /** 切到 NB，让书签接着做。只在两边是同一批、书签听得懂的时候有 */
  const toNb = () => { if (link === 'on') showNb(); else setNbLast(t('已经告诉 NB 了，切到 NB 那一页看。', 'NB has been told. Switch to the NB tab.')); }; // 另一页打开的 NB，浏览器不让从这一页切过去
  const goNb = linked && twin && nbLive ? (a: Ask) => { toNb(); askNb(a); } : undefined;
  // 排在 useNbLink 后面：新的派单表先送到书签，再请它勾
  useEffect(() => { if (askNext) { askNb(askNext); setAskNext(null); } }, [askNext, askNb]);
  useSameBoard({
    nb_dispatch_routes: v => setRoutes(JSON.parse(v)), nb_dispatch_batch: v => setBatchInfo(JSON.parse(v)), nb_dispatch_registry: v => setRegistry(JSON.parse(v)), nb_dispatch_deleted: v => setDeletedDriverIds(JSON.parse(v)), nb_temp_deleted: v => setTempTombstones(JSON.parse(v)),
    nb_dispatch_overrides: v => setEbinderManualOverrides(JSON.parse(v)), nb_off_date: setOffDate, nb_dispatch_ebinder: v => setEbinderData(JSON.parse(v)), nb_team_contacts: v => setTeamContacts(JSON.parse(v)), nb_shares: v => setLearned(JSON.parse(v)), nb_link_totals: v => setNbSeen(JSON.parse(v)),
  });

  /** 书签复制的表，贴在哪都行。细的写在「2 NB 排单」里，还没有表的时候那一页看不到，就在这里说全 */
  const pasteTable = (text: string) => {
    const say = handleNbTable(text), bad = say && say !== true ? say.notes.filter(x => x.kind === 'bad').map(x => x.base) : [];
    if (say && say !== true) setCloudStatus({ type: bad.length ? 'error' : say.good ? 'success' : say.calm ? 'info' : 'error', message: [say.title, say.filled ? t(`${say.filled} 段的司机照侧边栏 Claude 分的填了。`, `${say.filled} ranges use the drivers Claude in the side panel planned.`) : '', bad.length ? t(`${bad.join('、')} 要看一下。`, `Check ${bad.join(', ')}.`) : '', say.good || routes.length ? '' : say.next].filter(Boolean).join(t('', ' ')) });
  };
  /** 不是书签的表，就看是不是中介的回复：读得出哪条线给谁，才打开窗口 */
  const pasteAny = (text: string): boolean => {
    if (isNbTotals(text) || isNbTable(text) || isNbBoard(text)) { pasteTable(text); return true; }
    if (!routes.length || text.length > 20000) return false;
    const read = parseReply(text, candidatesOf(routes), registry); if (!read.ops.length && !read.skipped.some(x => x.pick) && !(view === 'reports' && read.skipped.length)) return false;
    setReply(text); return true;
  };
  const pasteRef = useRef(pasteAny); pasteRef.current = pasteAny;
  useEffect(() => {
    const on = (e: ClipboardEvent) => {
      const to = e.target as HTMLElement | null, text = e.clipboardData?.getData('text') ?? '';
      if (e.defaultPrevented || to?.closest?.('input,textarea,select,[contenteditable],[role=dialog]') || document.querySelector('[role=dialog]')) return;
      if (pasteRef.current(text)) e.preventDefault();
    };
    document.addEventListener('paste', on); return () => document.removeEventListener('paste', on);
  }, []);

  /** 一条线改成几个人跑：这条线按默认司机重来，别的线不动 */
  const handleSetK = (base: string, k: number) => {
    const line = buildLines(routes).find(l => l.base === base);
    if (!line || !window.confirm(t(`${base} 改成 ${k} 段？这条线的司机会回到默认，要重新看一遍。`, `Change ${base} to ${k} zones? Its drivers go back to the defaults, so check them again.`))) return;
    const rows = autoAssign(buildFromTotals({ [base]: { total: line.total, k } }, batchInfo.date, learned));
    setRoutes(prev => [...prev.filter(r => baseOf(r.routeNum) !== base), ...rows]);
  };

  const handleImportFileOrders = async (file: File): Promise<Prefill | null> => {
    const XLSX = await import('xlsx');
    // CSV 按 UTF-8 当文字读，否则没有 BOM 的中文表头会变乱码
    const wb = /\.csv$/i.test(file.name) ? XLSX.read(await file.text(), { type: 'string', raw: true }) : XLSX.read(await file.arrayBuffer());
    const rows = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: false, defval: '' });
    const { parseRows } = await import('./core/importer');
    let parsed: ReturnType<typeof parseRows>;
    try {
      const postal = await fetch('./postal-yow.json').then(r => r.json()).catch(() => ({}));
      parsed = parseRows(rows, postal);
    } catch {
      // 不是逐单的表：先按旧系统的 Excel 读，再当普通表格认线号和单数
      const old = await parseExcelFile(file, registry).catch(() => null);
      if (old && old.routes.some(r => /-\d+-\d+/.test(r.routeNum))) { startDay(old.routes, old.batchInfo, t(`读到 ${old.routes.length} 段`, `Read ${old.routes.length} routes`)); return null; }
      const totals = parseLineTotals(rows.map(r => r.join('\t')).join('\n'));
      if (!Object.keys(totals).length) throw new Error(t('这个表里没找到线号，也没有坐标或邮编。', 'No route numbers, coordinates or postal codes in this file.'));
      return { totals };
    }
    const { assignRoutes, countZones } = await import('./core/orders');
    const { byRoute, stray } = assignRoutes(parsed.orders);
    const totals = Object.fromEntries(Object.entries(byRoute).filter(([, o]) => o.length).map(([r, o]) => [r, o.length]));
    return {
      totals, exact: countZones(byRoute),
      notes: [`读到 ${parsed.orders.length} 单，按位置数出了每个区的真实单数。`, ...parsed.notes, ...(stray.length ? [`${stray.length} 单不在 18 条线里，没有算进来。`] : [])],
    };
  };

  const handlePasteTableImport = async (text: string) => {
    setPasteTableError('');
    try {
      const { parsePastedDispatchTable } = await import('./services/textTableParser');
      const data = parsePastedDispatchTable(text, registry);
      setLearned(prev => ({ ...prev, ...learnShares(data.routes) }));
      startDay(data.routes, data.batchInfo, t(`${data.batchInfo.totalVolume} 单，${data.routes.length} 段，默认司机已派上`, `${data.batchInfo.totalVolume} orders in ${data.routes.length} routes, default drivers filled in`));
    } catch (err: any) {
      setPasteTableError(err.message || t('没读出来，检查一下粘的内容', 'Could not read it. Check what you pasted'));
    }
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]; if (!file) return;
    setLoading(true);
    try {
      const { parseImageFile } = await import('./services/geminiParser');
      const data = await parseImageFile(file, registry);
      const only = totalsOnly(data.routes);
      if (only) openImport({ totals: only, notes: [t('从截图读到了每条线的单数，对一眼再生成。', 'Read the volumes from the screenshot. Check them before you create the board.')] });
      else startDay(data.routes, data.batchInfo, t(`从截图读到 ${data.routes.length} 段`, `Read ${data.routes.length} routes from the screenshot`));
    } catch (err: any) { setCloudStatus({ type: 'error', message: t(`截图没读出来：${err.message || ''}`, `Could not read the screenshot: ${err.message || ''}`) }); }
    finally { setLoading(false); e.target.value = ''; }
  };

  /** 手填的号名册里没有：能看出是哪家的就先记成新司机，之后在「司机」页转正 */
  const remember = (id: string) => {
    const team = teamOfNbId(id);
    if (!id || registry[id] || !team || isTeamMain(id)) return;
    setRegistry(prev => ({ ...prev, [id]: { name: `${team} Team`, group: team, temp: true } }));
    setDeletedDriverIds(prev => prev.filter(x => x !== id));
    setTempTombstones(prev => prev.filter(x => x !== id));
  };

  const handleSplit = (firstVolume: number, secondDriverId: string | null) => {
    if (!splittingRoute) return;
    const team = NB_TEAMS[splittingRoute.driverGroup || ''];
    if (secondDriverId) remember(secondDriverId);
    // 中介的线剪开、人还没报，另一半还是这家的
    const second = driverFields(secondDriverId || team || '', registry);
    setRoutes(prev => {
      const idx = prev.findIndex(r => r.id === splittingRoute.id);
      if (idx === -1) return prev;
      const part: RouteData = { ...splittingRoute, ...second, id: `split-${splittingRoute.id}-${Date.now()}`, routeNum: nextCut(prev, splittingRoute.routeNum), orderVolume: splittingRoute.orderVolume - firstVolume, parentId: splittingRoute.id, isHold: false, isSplit: true };
      const updated = [...prev];
      updated[idx] = withCapacity({ ...splittingRoute, orderVolume: firstVolume, isSplit: true });
      updated.splice(idx + 1, 0, withCapacity(part));
      return updated;
    });
    setSplittingRoute(null);
  };

  const handleAssign = (routeId: string, driverId: string) => {
    remember(driverId);
    setRoutes(prev => prev.map(r => (r.id !== routeId ? r : withCapacity(markMove({ ...r, ...driverFields(driverId, registry), guess: undefined }, registry)))));
    setReassigningRoute(null);
  };

  const handleBatchSplit = (picks: Record<string, string | null>) => {
    setRoutes(prev => {
      const result = [...prev];
      for (const route of prev.filter(r => r.capacityStatus === 'split-recommended' && picks[r.id])) {
        const idx = result.findIndex(r => r.id === route.id), extra = route.capacityExcess ?? 0;
        const part: RouteData = { ...route, ...driverFields(picks[route.id]!, registry), id: `split-${route.id}-${Date.now()}-${idx}`, routeNum: nextCut(result, route.routeNum), orderVolume: extra, parentId: route.id, isHold: false, isSplit: true };
        result[idx] = withCapacity({ ...route, orderVolume: route.orderVolume - extra, isSplit: true });
        result.splice(idx + 1, 0, withCapacity(part));
      }
      return result;
    });
    setShowBatchSplitModal(false);
  };

  const addEmptyRow = () => {
    const newRoute: RouteData = { id: 'manual-' + Date.now(), routeNum: '33011-1', driver: '', driverId: '', driverName: 'Unassigned', driverGroup: 'Unassigned', routeLocation: 'Unknown', timeSlot: '08:00 AM', orderVolume: 0, scanId: '8257' };
    setRoutes(prev => [...prev, newRoute]);
    setHasStarted(true);
    setView('main');
  };

  const onUpdateRoute = (id: string, up: Partial<RouteData>) => {
    setRoutes(prev => {
      const target = prev.find(r => r.id === id);
      if (!target) return prev;

      let finalUpdates = { ...up };
      if (up.routeNum !== undefined) {
        const val = up.routeNum.trim();
        const normVal = val.split('.')[0];
        const parts = normVal.split('-');
        const matchedLocation = ZONE_NAMES[val] ||
                                ZONE_NAMES[normVal] ||
                                (parts.length >= 3 ? ZONE_NAMES[`${parts[0]}-${parts[parts.length - 1]}`] : '') ||
                                ZONE_NAMES[parts[0]];
        if (matchedLocation) {
          finalUpdates.routeLocation = matchedLocation;
        }
        if (parts[0] && SCAN_ID_MAP[parts[0]]) {
          finalUpdates.scanId = SCAN_ID_MAP[parts[0]];
        }
      }

      // Handle time propagation for specific major groups
      if (finalUpdates.timeSlot !== undefined) {
        const parts = (target.routeNum || '').split('-');
        const majorId = parts[0];
        const syncGroups = Object.keys(SCAN_ID_MAP);

        if (syncGroups.includes(majorId)) {
          return prev.map(r => {
            if (r.id === id) return { ...r, ...finalUpdates };
            
            const rParts = (r.routeNum || '').split('-');
            // Same major group and same sub-group (e.g. 33011-4 members: 33011-4-1, 33011-4-2)
            const sameSubGroup = parts.length >= 3 && rParts.length >= 3 && parts[0] === rParts[0] && parts[1] === rParts[1];
            // OR same base route for splits (e.g. 33011-1 and 33011-1.1)
            const targetBase = (target.routeNum || '').split('.')[0];
            const rBase = (r.routeNum || '').split('.')[0];
            const sameBaseForSplit = targetBase === rBase && targetBase !== '';
            
            if (sameSubGroup || sameBaseForSplit) {
              return { ...r, timeSlot: finalUpdates.timeSlot! };
            }
            return r;
          });
        }
      }

      return prev.map(r => {
        if (r.id !== id) return r;
        const updated = { ...r, ...finalUpdates };
        if ('orderVolume' in finalUpdates && updated.driverId) {
          return { ...updated, ...evalCapacity(updated.driverId, updated.orderVolume) };
        }
        return updated;
      });
    });
  };
  const onDeleteRoute = (id: string) => {
    const row = routes.find(r => r.id === id);
    if (row && !row.parentId && row.orderVolume > 0 && !window.confirm(t(`删除 ${zoneName(row.routeNum)}？这 ${row.orderVolume} 单就没人跑了。`, `Delete ${zoneName(row.routeNum)}? Nobody will run its ${row.orderVolume} orders.`))) return;
    setRoutes(prev => {
      const target = prev.find(r => r.id === id);
      if (target?.parentId) {
        return prev.map(r => r.id === target.parentId ? { ...r, orderVolume: r.orderVolume + target.orderVolume } : r).filter(r => r.id !== id);
      }
      return prev.filter(r => r.id !== id);
    });
  };

  const availableCompanyDrivers = useMemo(() => companyDrivers(registry).filter(id => !offDriverIdsFinal.has(id)), [registry, offDriverIdsFinal]);
  const showLanding = !hasStarted && routes.length === 0 && !loading;
  // 这台电脑还没装过书签：首页先教装书签，装好了自己收起来
  const [ready, setReady] = useState(hasBookmark), nowReady = useCallback(() => { gotBookmark(); setReady(true); }, []);
  const [asking, setAsking] = useState(askLang);

  return (
    <div className="min-h-screen bg-[#F8FAFC] font-sans">
        <header className="bg-white border-b sticky top-0 z-[1000] px-4 md:px-8 py-3 md:py-4 flex flex-wrap gap-3 justify-between items-center shadow-sm">
            <div className="flex items-center gap-4">
                <div className="w-10 h-10 bg-teal-700 rounded-xl flex items-center justify-center text-white shadow-lg shadow-teal-100">
                    <i className="fa-solid fa-truck-fast"></i>
                </div>
                <div>
                  <h1 className="text-xl font-black text-slate-900 tracking-tight">YOW <span className="text-teal-700">NB</span> {t('排线', 'Dispatch')}</h1>
                  <p className="text-[11px] text-slate-500">{t('版本', 'Version')} {(() => {
                    try {
                      return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(process.env.BUILD_TIME || 0));
                    } catch { return process.env.BUILD_TIME || 'dev'; }
                  })()}</p>
                </div>
            </div>
            <div className="flex flex-wrap items-center gap-3 min-w-0">
              <nav aria-label={t('每晚照 1、2、3、4 走', 'Work through 1, 2, 3, 4 each night')} className="flex bg-slate-100 p-1 rounded-2xl max-w-full overflow-x-auto [&>button]:shrink-0">
                  {([
                    ['main', t('1 排司机', '1 Drivers')], ['allocations', t('2 NB 排单', '2 NB steps')], ['reports', t('3 发群', '3 Messages')], ['print', t('4 打印', '4 Print')],
                    ['drivers', t('名册', 'Roster')], ['bookmarks', t('书签和链接', 'Bookmark, links')],
                  ] as const).map(([id, label]) => (
                      <button key={id} onClick={() => setView(id)} aria-current={view === id ? 'page' : undefined} className={`px-4 py-2 rounded-xl text-[13px] font-bold transition-all ${view === id ? 'bg-white text-teal-800 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}>
                          {label}
                      </button>
                  ))}
              </nav>
              <button
                onClick={handleCloudSave}
                title={t('存到云端，同事在别的电脑能打开', 'Save to the cloud for colleagues')} aria-label={t('存到云端', 'Save to the cloud')}
                className="h-10 min-w-10 px-3 rounded-xl flex items-center justify-center gap-2 whitespace-nowrap bg-blue-50 text-[13px] font-bold text-blue-700 hover:bg-blue-100 transition-all"
              >
                <i className="fa-solid fa-cloud-arrow-up text-sm"></i><span className="hidden sm:inline">{t('存到云端', 'Save to the cloud')}</span>
              </button>
              <button
                onClick={handleCloudLoad}
                title={t('打开云端的', 'Open the cloud copy')} aria-label={t('打开云端的', 'Open the cloud copy')}
                className="h-10 min-w-10 px-3 rounded-xl flex items-center justify-center gap-2 whitespace-nowrap bg-blue-50 text-[13px] font-bold text-blue-700 hover:bg-blue-100 transition-all"
              >
                <i className="fa-solid fa-cloud-arrow-down text-sm"></i><span className="hidden sm:inline">{t('打开云端的', 'Open the cloud copy')}</span>
              </button>
              <button
                onClick={() => setShowHistoryModal(true)}
                title={t('以前的排线', 'Past days')} aria-label={t('以前的排线', 'Past days')}
                className="w-10 h-10 rounded-xl flex items-center justify-center bg-slate-100 text-slate-500 hover:bg-slate-200 transition-all"
              >
                <i className="fa-solid fa-clock-rotate-left text-sm"></i>
              </button>
              <button
                onClick={() => setShowApiKeyModal(true)}
                title={t('设置：团队口令', 'Settings: team passcode')} aria-label={t('设置', 'Settings')}
                className="w-10 h-10 rounded-xl flex items-center justify-center bg-slate-100 text-slate-500 hover:bg-slate-200 transition-all"
              >
                <i className="fa-solid fa-gear text-sm"></i>
              </button>
              <button onClick={() => setLang(lang === 'zh' ? 'en' : 'zh')} className="h-10 px-3 rounded-xl bg-slate-100 text-slate-600 text-xs font-bold hover:bg-slate-200 transition-all">{lang === 'zh' ? 'English' : '中文'}</button>
            </div>
        </header>
        <BookmarkCheck linked={linked} onReady={nowReady} onInstall={trial => { if (trial) window.history.replaceState(null, '', '?auto'); setView('bookmarks'); window.scrollTo(0, 0); }} />
        {cloudStatus && (
          <div className={`fixed top-20 left-1/2 -translate-x-1/2 z-[1090] px-5 py-2.5 rounded-2xl text-xs flex items-center gap-2 shadow-lg border ${
            cloudStatus.type === 'loading' ? 'bg-blue-50 text-blue-700 border-blue-100'
            : cloudStatus.type === 'success' ? 'bg-emerald-50 text-emerald-700 border-emerald-100'
            : cloudStatus.type === 'info' ? 'bg-white text-slate-800 border-slate-200'
            : 'bg-red-50 text-red-700 border-red-100'
          }`}>
            {cloudStatus.type === 'loading' && <i className="fa-solid fa-spinner animate-spin text-xs"></i>}
            {cloudStatus.type === 'success' && <i className="fa-solid fa-circle-check text-xs"></i>}
            {cloudStatus.type === 'info' && <i className="fa-solid fa-circle-info text-xs text-slate-500"></i>}
            {cloudStatus.type === 'error' && <i className="fa-solid fa-circle-xmark text-xs"></i>}
            <span className="font-medium">{cloudStatus.message}</span>
            {cloudStatus.type !== 'loading' && (
              <button onClick={() => setCloudStatus(null)} aria-label={t('关掉', 'Close')} className="ml-2 opacity-70 hover:opacity-100 text-base leading-none">✕</button>
            )}
          </div>
        )}

        <main className="max-w-7xl mx-auto px-4 md:px-8 mt-8">
            {asking && (
              <div role="group" aria-label="Language" className="mb-6 flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-3 text-sm">
                <b className="mr-auto text-slate-900">Read this site in English? 用中文还是英文？</b>
                <button onClick={() => setLang('en')} className="rounded-lg bg-teal-700 px-5 py-2 font-bold text-white hover:bg-teal-800">English</button>
                <button onClick={() => { keepZh(); setAsking(false); }} className="rounded-lg border border-slate-300 px-5 py-2 font-bold text-slate-800 hover:bg-slate-50">中文</button>
              </div>
            )}
            {view === 'main' && showLanding && !ready && <InstallCard onHave={nowReady} />}
            {view !== 'drivers' && view !== 'bookmarks' && !loading && <LinkStrip state={link} version={nbBookmark} line={nbLast} live={liveSay(nbLive)} here={linked && nbNow && twin ? here : null} noBatch={linked && !nbNow} onRead={goNb && (nos => goNb({ act: 'read', nos }))} notices={link === 'on' ? notices : notices.filter(n => /^(odd|plan|cloud|undo)$/.test(n.id))} onInstall={() => { setView('bookmarks'); window.scrollTo(0, 0); }} />}
            {otherDay && view !== 'drivers' && view !== 'bookmarks' && !loading && !(link === 'on' && step.go === 'ask') && (
              <div role="alert" className="mb-6 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl border border-amber-300 bg-amber-50 px-5 py-3 text-sm text-amber-950">
                <b>{t(`这张表是 ${batchInfo.date} 的班，现在该排 ${dispatchDate} 的了。`, `This board is for ${batchInfo.date}. The next shift to plan is ${dispatchDate}.`)}{linked && t('在 NB 换到新批次，就自己开始。', ' Pick the new batch in NB and it starts by itself.')}</b>
                {!linked && <button onClick={() => openImport()} className="ml-auto rounded-lg bg-amber-900 px-4 py-2 text-xs font-bold text-white hover:bg-amber-950">{t(`开始排 ${dispatchDate}`, `Start ${dispatchDate}`)}</button>}
              </div>
            )}
            {!loading && view === 'main' && !showLanding && (
              <>
              <div className="mb-6 flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-4">
                  <button onClick={() => openImport()} className={`rounded-xl px-4 py-2.5 text-sm font-bold ${linked ? 'border border-slate-300 text-slate-900 hover:border-teal-600' : 'bg-teal-700 text-white hover:bg-teal-800'}`}>{t('粘贴单量', 'Paste volumes')}</button>
                  <button onClick={handleAutoAssign} className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-bold text-slate-800 hover:bg-slate-50">{t('补默认司机', 'Fill default drivers')}</button>
                  {routes.some(r => r.capacityStatus === 'split-recommended') && (
                    <button onClick={() => setShowBatchSplitModal(true)} className="rounded-xl border border-orange-400 bg-orange-50 px-4 py-2.5 text-sm font-bold text-orange-900 hover:bg-orange-100">{t(`${routes.filter(r => r.capacityStatus === 'split-recommended').length} 段超上限，剪单`, `${routes.filter(r => r.capacityStatus === 'split-recommended').length} over the limit, split`)}</button>
                  )}
                  {!showAvailabilityPanel && <button onClick={() => setShowAvailabilityPanel(true)} className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-bold text-slate-800 hover:bg-slate-50">{t('谁休息', 'Who is off')}</button>}
                  <p className="ml-auto text-sm text-slate-700"><b className="text-slate-900">{batchInfo.date}</b> {t('的班，', 'shift, ')}<b className="text-slate-900">{routes.reduce((n, r) => n + (Number(r.orderVolume) || 0), 0)}</b> {t('单', 'orders')} <span className="font-mono text-xs text-slate-500">{batchInfo.batchId}</span></p>
                  <button onClick={handleExportFile} title={t('存成文件', 'Save as a file')} aria-label={t('存成文件', 'Save as a file')} className="px-2 py-1 text-slate-500 hover:text-slate-900"><i className="fa-solid fa-file-export"></i></button>
                  <button onClick={() => importFileRef.current?.click()} title={t('打开文件', 'Open a file')} aria-label={t('打开文件', 'Open a file')} className="px-2 py-1 text-slate-500 hover:text-slate-900"><i className="fa-solid fa-file-import"></i></button>
                  <input type="file" ref={importFileRef} onChange={handleImportFile} className="hidden" accept=".json,application/json" />
              </div>
              {showAvailabilityPanel && view === 'main' && (
                <AvailabilityPanel
                  offDriverIds={offDriverIdsFinal}
                  registry={registry}
                  batchDate={batchInfo.date}
                  onManualToggle={handleManualToggle}
                  onClose={() => setShowAvailabilityPanel(false)}
                />
              )}
              </>
            )}

            {loading ? (
                <div className="py-40 text-center animate-pulse">
                  <div className="w-20 h-20 border-8 border-orange-100 border-t-orange-500 rounded-full animate-spin mx-auto mb-8"></div>
                  <h3 className="text-2xl font-black">{t('正在读截图…', 'Reading the screenshot…')}</h3>
                </div>
            ) : (
                <div className="animate-in fade-in duration-500">
                    {/* Prioritize Bookmarks View regardless of data presence */}
                    {view === 'bookmarks' ? (
                      <BookmarksView />
                    ) : view === 'drivers' ? (
                      <DriversView registry={registry} dirty={rosterDirty} onUpsert={handleUpsertDriver} onDelete={handleDeleteDriver} onPush={handleRosterPush} onImport={handleRosterImport} onApproveTemp={handleApproveTemp} onApproveAllTemp={handleApproveAllTemp} onDeleteTemp={handleDeleteTemp} teamContacts={teamContacts} onSetContact={handleSetTeamContact} />
                    ) : showLanding ? (
                      /* Show the full landing page if on a data-driven view with no data */
                      <div className="py-10 max-w-2xl mx-auto space-y-6">
                          <div>
                            <h2 className="text-3xl font-black text-slate-900 tracking-tight">{t(`排 ${dispatchDate} 的班`, `Plan the ${dispatchDate} shift`)}</h2>
                            <p className="mt-2 text-slate-700">{t('点上面的「打开 NB」开始。单量自己过来，默认司机也派好了，不用抄。', 'Press "Open NB" above to start. The volumes come over by themselves and the default drivers are filled in.')}</p>
                          </div>
                          <NightSteps open />
                          <p className="flex flex-wrap items-center gap-x-5 gap-y-2 px-1 text-sm text-slate-600 [&>button]:font-bold [&>button]:text-teal-800 [&>button]:underline [&>button]:underline-offset-4">
                              {t('不从 NB 开始：', 'Start another way: ')}
                              <button onClick={() => openImport()}>{t('粘贴单量', 'Paste volumes')}</button>
                              <button onClick={handleCloudLoad}>{t('打开同事存的', "Open a colleague's board")}</button>
                              <label className="cursor-pointer font-bold text-teal-800 underline underline-offset-4">
                                  {t('用截图（要 key）', 'Use a screenshot (needs a key)')}
                                  <input type="file" onChange={handleImageUpload} className="hidden" accept="image/*" />
                              </label>
                          </p>
                          {ready && <InstallCard />}
                      </div>
                    ) : (
                      /* Regular Views with Data */
                      <>
                        {view === 'main' && <MainEditor routes={routes} registry={registry} offDriverIds={offDriverIdsFinal} onUpdate={onUpdateRoute} onAssign={handleAssign} onDeleteRow={onDeleteRoute} onAddRow={addEmptyRow} onOpenSplit={setSplittingRoute} onOpenReassign={setReassigningRoute} onOpenFeedback={() => setReply('')} />}
                        {view === 'reports' && <MessagesView routes={routes} registry={registry} batchInfo={batchInfo} off={offDriverIdsFinal} contacts={teamContacts} color={getAgencyColor} onAssign={handleAssign} onReply={() => setReply('')} onNb={goNb} onBatch={b => setBatchInfo(prev => ({ ...(b.date === undefined ? {} : { day: boardDay(prev) }), ...prev, ...b }))} />}
                        {view === 'allocations' && <NbView routes={routes} registry={registry} off={offDriverIdsFinal} batchId={batchInfo.batchId} onOpenEditor={() => setView('main')} onReply={() => setReply('')} onTable={handleNbTable} report={nbReport} planDiff={planDiff} onPlan={answerPlan} onSetK={handleSetK} linked={linked} live={twin && link === 'on' ? nbLive : null} onNb={goNb} onPatch={v => Object.entries(v).forEach(([id, x]) => onUpdateRoute(id, x))} />}
                        {view === 'print' && <PrintView routes={routes} registry={registry} batchInfo={batchInfo} />}
                      </>
                    )}
                </div>
            )}
        </main>
        {splittingRoute && (
          <SplitModal
            route={splittingRoute}
            teamDrivers={teamDrivers(splittingRoute.driverGroup || '', registry).map(id => ({ id, name: registry[id].name }))}
            driverCap={splittingRoute.driverId ? registry[splittingRoute.driverId]?.maxCapacity : undefined}
            onClose={() => setSplittingRoute(null)}
            onConfirm={handleSplit}
          />
        )}
        {reassigningRoute && (
          <ReassignModal
            route={reassigningRoute}
            registry={registry}
            availableDrivers={availableCompanyDrivers}
            onClose={() => setReassigningRoute(null)}
            onReassign={(driverId) => handleAssign(reassigningRoute.id, driverId)}
          />
        )}
        {showBatchSplitModal && (
          <BatchSplitModal
            overRoutes={routes.filter(r => r.capacityStatus === 'split-recommended')}
            onClose={() => setShowBatchSplitModal(false)}
            onConfirm={handleBatchSplit}
          />
        )}
        {showApiKeyModal && <ApiKeyModal onClose={() => setShowApiKeyModal(false)} />}
        {showHistoryModal && <HistoryModal onClose={() => setShowHistoryModal(false)} onRestore={handleRestoreArchive} />}
        {showPasteTableModal && (
          <ImportModal prefill={prefill} error={pasteTableError} onClose={() => setShowPasteTableModal(false)}
            shift={dispatchDate} board={routes.length && !otherDay ? { day: boardDay(batchInfo), date: batchInfo.date, zones: Object.fromEntries(buildLines(routes).map(l => [l.base, zonesOf(l).length])) } : null}
            onImportUni={handlePasteTableImport}
            onCreate={handleCreateFromTotals} onFile={handleImportFileOrders}
            onTable={pasteTable} />
        )}
        {reply !== null && (
          <FeedbackModal
            routes={routes}
            registry={registry}
            first={reply} linked={linked} canGo={!!goNb}
            onClose={() => setReply(null)}
            onApply={handleApplyFeedback}
          />
        )}
    </div>
  );
};

export default App;
