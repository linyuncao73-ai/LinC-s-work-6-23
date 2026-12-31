import { useEffect, useRef, useState } from 'react';
import { BOOKMARK_NEWS, BOOKMARK_VERSION, TRIAL_VERSION, bookmarkHref } from '../bookmarklet';
import { markTried } from './BookmarkCheck';
import { t } from '../i18n';

/** 不用拖的装法：复制代码，自己新建书签 */
function ByHand({ trial = false, open = false }: { trial?: boolean; open?: boolean }) {
  const [state, setState] = useState<'' | 'ok' | 'bad'>('');
  const copy = async () => { try { await navigator.clipboard.writeText(bookmarkHref(trial)); setState('ok'); markTried(); } catch { setState('bad'); } };
  return (
    <details open={open} className="mt-4 rounded-lg bg-slate-50 p-4 text-sm text-slate-700">
      <summary className="cursor-pointer font-bold text-slate-900">{t('拖不上去，或者点了书签会跳到网页？换这个装法', 'Dragging fails, or the bookmark opens a web page? Do it this way')}</summary>
      <ol className="mt-2 list-decimal space-y-1.5 pl-5">
        <li><button onClick={copy} className="rounded border border-slate-400 bg-white px-3 py-1 font-bold text-slate-900 hover:bg-slate-100">{state === 'ok' ? t('已复制 ✓', 'Copied ✓') : trial ? t('复制自动排线的代码', 'Copy the auto schedule code') : t('复制书签代码', 'Copy bookmark code')}</button>{state === 'bad' && <span className="ml-2 text-red-700">{t('没复制上，再点一次', 'Copy failed. Try again')}</span>}</li>
        <li>{t('在书签栏空白的地方点右键，选「添加网页」。', 'Right-click an empty spot on the bookmarks bar and choose "Add page".')}</li>
        <li>{t(`名称写「${trial ? 'NB 自动排线' : 'NB 排线助手'}」。把「网址」那格清空，按 Ctrl + V 粘贴，点「保存」。`, `Name it "${trial ? 'NB auto schedule' : 'NB helper'}". Clear the URL box, press Ctrl + V, then Save.`)}</li>
        <li>{t('回到这一页点一下它，一样要跳出「✓」。', 'Click it on this page. You should see "✓" here too.')}</li>
      </ol>
    </details>
  );
}

/** 一页速查：整晚怎么走、什么不能点、卡住了怎么办。能打印出来放在电脑旁边。细节在 SOP 里，这里每步只写两三句 */
export function NightSteps({ open = false }: { open?: boolean }) {
  const steps: { name: string; at: string; how: string; ok: string }[] = [
    { name: t('连上 NB', 'Link to NB'), at: t('网站 → NB', 'Site → NB'), how: t('点「打开 NB」，登录，打开「路径规划」，点「选择批次」，双击当天的 THIRD 那一行。再点书签「NB 排线助手」。', 'Press "Open NB" and log in. Open 「路径规划」, press 「选择批次」 and double-click the THIRD row for the day. Then click the "NB helper" bookmark.'), ok: t('面板写着「✓ 连着排线网站」', 'The panel says "✓ Linked to the dispatch site"') },
    { name: t('看司机', 'Check drivers'), at: t('网站', 'Site'), how: t('「1 排司机」里点今天休息的人。他的线变红，点「换人」。', 'On "1 Drivers" click whoever is off. Their lines turn red. Press "Reassign".'), ok: t('没有红色的线', 'No red lines') },
    { name: t('排线', 'Schedule the lines'), at: 'NB', how: t('在书签面板上点线号，然后橙色的圈指哪里，就点哪里。区圈好了，看一眼地图，再点「确认并入库」。', 'Press a line number in the bookmark panel, then press whatever the orange ring points at. When the zones are drawn, look at the map, then press 「确认并入库」 (confirm and save).'), ok: t('出现「✓ 33014 存好了」。点「接着排」做下一条', 'You see "✓ 33014 is saved". Press "Go on with" for the next line') },
    { name: t('发中介', 'Message the brokers'), at: t('网站 → WhatsApp', 'Site → WhatsApp'), how: t('「3 发群」先看日期，再一家一家点「复制并打开群」，在群里按 Ctrl + V，看一眼再发。他们回复要等，所以先发。', 'On "3 Messages" check the date. For each broker press "Copy and open group", press Ctrl + V in the group, read it, then send. Do this early, because the replies take time.'), ok: t('每家都发了', 'Every broker has a message') },
    { name: t('派自己的司机', 'Assign our own drivers'), at: 'NB', how: t('面板「派司机」里点「选中」，再照着圈点。名字对、单数对，才点「确认派单」。中介的先留着，等他们报司机。', 'Under "Assign drivers" press "Tick", then follow the ring. Press 「确认派单」 (confirm) only if the name and the number of orders are right. Leave the broker ranges until they name their drivers.'), ok: t('这一段收进「✓ 派好了」', 'The range moves to "✓ done"') },
    { name: t('贴中介的回复', 'Paste the replies'), at: t('WhatsApp → 网站 → NB', 'WhatsApp → site → NB'), how: t('复制他们的回复，在网站上按 Ctrl + V，看一眼，点绿色按钮。再去 NB 把他们的几段也派了。', 'Copy a reply and press Ctrl + V on the site. Check the list and press the green button. Then assign those ranges in NB too.'), ok: t('没有「等报司机」了', 'Nothing says "waiting"') },
    { name: t('核对', 'Final check'), at: t('NB → 网站', 'NB → site'), how: t('全部派完，在面板点「读派单结果」。和表上不一样的，问 Lin。再打印、存到云端。', 'When everything is assigned, press "Read assignments" in the panel. If something differs from the board, ask Lin. Then print and save to the cloud.'), ok: t('「2 NB 排单」左边每条线都是 ✓', 'Every line on the left of "2 NB steps" has a ✓') },
  ];
  const never: [string, string][] = [
    [t('「重置」', '「重置」 (reset)'), t('所有排单都会没了', 'It wipes all the scheduling')],
    [t('「撤销」', '「撤销」 (undo)'), t('这一段就没人派了', 'The range loses its driver')],
    [t('「批量排单」', '「批量排单」 (batch)'), t('会直接派给模板里的司机，不是我们的', 'It assigns to template drivers, not ours')],
    [t('飞单窗口里蓝色的「排除」', 'The blue 「排除…」 in the stray order window'), t('点「保留全部并继续排单」', 'Press 「保留全部并继续排单」 (keep all) instead')],
  ], stuck: [string, string][] = [
    [t('面板不见了，或者 NB 刷新过', 'The panel is gone, or NB was reloaded'), t('再点一次书签，存过的都在', 'Click the bookmark again. Saved work is still there')],
    [t('一直转，点不动', 'It keeps spinning'), t('点「停」，等几秒，再点一次刚才的按钮', 'Press "Stop", wait a few seconds, then press the same button again')],
    [t('名字或单数对不上', 'The name or the number is wrong'), t('不要确认，点「取消」，问 Lin', 'Do not confirm. Press 「取消」 (cancel) and ask Lin')],
    [t('拿不准', 'Not sure'), t('停下来问 Lin，不要猜', 'Stop and ask Lin. Do not guess')],
  ];
  const card = useRef<HTMLDivElement>(null);
  /** 只打印这一张：抄一份放在页面最外面，打印时别的都藏起来（index.css 的 .paper） */
  const print = () => {
    const paper = document.createElement('div'); paper.className = 'paper'; paper.append(card.current!.cloneNode(true)); document.body.append(paper);
    window.addEventListener('afterprint', () => paper.remove(), { once: true }); window.print();
  };
  const list = (rows: [string, string][]) => <ul className="mt-1.5 space-y-1.5">{rows.map(([a, b]) => <li key={a}><b className="text-slate-900">{a}</b><span className="block">{b}</span></li>)}</ul>;
  return (
    <details open={open} className="bg-white rounded-2xl border border-slate-200 p-5 text-left">
      <summary className="cursor-pointer font-bold text-slate-900">{t('一页速查：整晚怎么走', 'Quick guide: the whole night')}</summary>
      <div ref={card} className="mt-3 text-sm leading-relaxed text-slate-700">
        <h2 className="hidden text-lg font-black text-slate-900 print:mb-4 print:block">{t('YOW NB 排线：一页速查', 'YOW NB dispatch: quick guide')}</h2>
        <ol className="divide-y divide-slate-100">{steps.map((s, i) => (
          <li key={s.name} className="grid grid-cols-[1.75rem_1fr] gap-x-2 py-2.5 first:pt-0">
            <span aria-hidden="true" className="grid h-6 w-6 place-items-center rounded-full bg-teal-700 text-xs font-bold text-white print:border print:border-slate-900 print:text-slate-900">{i + 1}</span>
            <div><b className="text-slate-900">{s.name}</b><span className="ml-2 text-xs text-slate-500">{s.at}</span><p>{s.how}</p><p className="font-bold text-teal-800">✓ {s.ok}</p></div>
          </li>))}</ol>
        <div className="mt-3 grid gap-4 border-t border-slate-200 pt-3 sm:grid-cols-2 print:grid-cols-2">
          <div><p className="font-bold text-red-800">{t('NB 里不要点', 'Never press in NB')}</p>{list(never)}</div>
          <div><p className="font-bold text-slate-900">{t('卡住了', 'If you get stuck')}</p>{list(stuck)}</div>
        </div>
      </div>
      <button onClick={print} className="mt-4 rounded-lg border border-slate-300 px-4 py-2 text-sm font-bold text-slate-800 hover:bg-slate-50">{t('打印这一页', 'Print this page')}</button>
    </details>
  );
}

/** 白天司机要把几单给别人。真 NB 上还没点过，写明先拿两三单试 */
export function DaySteps() {
  const steps: [string, string, string, string][] = [
    ['打开正在送的批次', 'Open the batch being delivered', '在 NB「路径规划」选今天在送的批次，点书签。批次号里的日期是前一天的。', 'In NB 「路径规划」, pick the batch being delivered today and click the bookmark. The date in the batch number is the day before.'],
    ['填三格', 'Fill in three boxes', '「转几单给别人」里填从谁、哪几号（30-50）、转给谁。也可以把「90005 30-50 90003」这样一句话贴进任意一格。整条都转，「哪几号」写「全部」。', 'Under "Move some orders" enter who gives them, the numbers (30-50) and who takes them. Or paste one line like "90005 30-50 90003" into any box. For the whole route, write "all" as the numbers.'],
    ['点「勾上」', 'Press "Tick"', '书签在「司机」里把这几单勾好。他有几条线都有这几号，或者司机说的是他自己的第几单，书签会先问。', 'The bookmark ticks those orders under the driver. If the numbers are on more than one of their lines, or the driver counted on their own list, it asks first.'],
    ['自己点「转单」', 'Press 「转单」 yourself', '点这个规划号上面的「转单」，司机号自己填好，看清名字再点「确定」。NB 会再问一遍，单数对，再点一次「确定」。旁边的「撤销」别点，点了这段就没人派了。', 'Press 「转单」 above that plan. The driver ID fills in by itself. Check the name and press 「确定」. NB asks once more: if the number of orders is right, press 「确定」 again. Do not press 「撤销」 next to it: that takes the orders away from everyone.'],
    ['看到 ✓ 才算转好', 'Done when you see ✓', '书签会写这几单已经在谁名下。过几秒还没打勾，就点「核对」。', 'The bookmark says who has the orders now. If there is no ✓ after a few seconds, press "Check".'],
  ];
  return (
    <details className="bg-white rounded-2xl border border-slate-200 p-5 text-left">
      <summary className="cursor-pointer font-bold text-slate-900">{t('白天：司机要把几单转给别人', 'Daytime: a driver gives some orders to someone else')}</summary>
      <ol className="mt-3 list-decimal space-y-2.5 pl-5 text-sm leading-relaxed text-slate-700">{steps.map(([a, b, zh, e]) => <li key={a}><b className="text-slate-900">{t(a, b)}</b><span className="block">{t(zh, e)}</span></li>)}</ol>
      <p className="mt-3 text-sm text-slate-700">{t('「哪几号」是 NB 里单子右边的那个号。这一块还没在真的 NB 上用过，第一次先拿两三单试，转完去「司机」里看一眼。', 'The numbers are the ones on the right side of each order in NB. This part has not been used on the real NB yet, so try two or three orders first and look at the 「司机」 panel afterwards.')}</p>
    </details>
  );
}

/** 把书签拖到书签栏。React 不让写 javascript: 链接，所以装好之后再挂上去。onHave：这台电脑还没装过，排在首页最前面，装过的点一下就收掉 */
export default function InstallCard({ open = false, onHave }: { open?: boolean; onHave?: () => void }) {
  const link = useRef<HTMLAnchorElement>(null);
  useEffect(() => { link.current?.setAttribute('href', bookmarkHref()); }, []);
  const mac = /Mac/i.test(navigator.userAgent), key = mac ? '⌘ + Shift + B' : 'Ctrl + Shift + B';
  return (
    <details open={open || !!onHave} className={`bg-white rounded-2xl border p-5 text-left ${onHave ? 'mb-6 border-teal-600' : 'border-slate-200'}`}>
      <summary className="cursor-pointer font-bold text-slate-900">{t('第一次用这台电脑：装书签「NB 排线助手」', 'First time on this computer: add the "NB helper" bookmark')}{!onHave && <span className="mt-1 block pl-4 text-sm font-normal text-slate-600">{t('在 NB 里点书签，却跳到了这个网页？也看这里。', 'Clicked the bookmark in NB and landed on this site? Look here too.')}</span>}</summary>
      {!/Chrome\//.test(navigator.userAgent) && <p role="alert" className="mt-3 rounded-lg bg-amber-50 px-4 py-2 text-sm font-bold text-amber-950">{t('请用 Chrome 打开这个网站。别的浏览器没试过。', 'Please open this site in Chrome. Other browsers have not been tried.')}</p>}
      <ol className="mt-4 list-decimal space-y-4 pl-5 text-slate-700">
        <li>{t('按 ', 'Press ')}<kbd className="rounded border border-slate-300 bg-slate-50 px-2 py-0.5 text-sm font-bold text-slate-900">{key}</kbd>{t('，网址下面就多出一条书签栏。已经有了就不用按。', ' to show the bookmarks bar under the address bar. Skip this if it is already there.')}</li>
        <li>{t('按住这个按钮，拖到书签栏上，松手：', 'Hold this button, drag it onto the bookmarks bar and let go:')}
          <span className="mt-2 block"><a ref={link} onClick={noClick} onDragStart={markTried} className="inline-block cursor-grab rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-teal-800">{t('NB 排线助手', 'NB helper')}</a></span></li>
        <li>{t('就在这一页，点一下书签栏上的它。跳出「✓ 书签装好了」才算对。', 'Stay on this page and click it on the bookmarks bar. You should see "✓ The bookmark works".')}</li>
      </ol>
      <p className="mt-3 text-xs text-slate-600">{t(`版本 ${BOOKMARK_VERSION}。有旧的，先在旧书签上点右键删掉。别点地址栏的星星，那样存的是网页。`, `Version ${BOOKMARK_VERSION}. If there is an old one, right-click it and delete it first. Do not use the star in the address bar. That saves the web page instead.`)}{!onHave && <span className="block">{t(`这版多了：${BOOKMARK_NEWS.zh}。`, `New in this version: ${BOOKMARK_NEWS.en}.`)}</span>}</p>
      <ByHand open={!onHave} />
      {onHave && <button onClick={onHave} className="mt-4 text-sm font-bold text-teal-800 underline underline-offset-4">{t('这台电脑已经装过了，收起来', 'Already added on this computer. Hide this')}</button>}
    </details>
  );
}
const noClick = (e: React.MouseEvent) => { e.preventDefault(); window.alert(t('把这个按钮拖到书签栏，不是点它。', 'Drag this button to the bookmarks bar instead of clicking it.')); };

/** 网址后面带 ?auto，或者试用书签旧了点「去重装」：直接到试用那一块 */
export const wantsTrial = () => /[?&]auto\b/.test(window.location.search);
/** 试用书签。单独收在最下面，第一次用的人不会装错 */
export function TrialCard() {
  const link = useRef<HTMLAnchorElement>(null), box = useRef<HTMLDetailsElement>(null), [open] = useState(wantsTrial);
  useEffect(() => { link.current?.setAttribute('href', bookmarkHref(true)); if (open) { box.current?.scrollIntoView(); window.history.replaceState(null, '', window.location.pathname); } }, [open]);
  return (
    <details ref={box} open={open} className="bg-white rounded-2xl border border-slate-200 p-5 text-left">
      <summary className="cursor-pointer font-bold text-slate-900">{t('试用书签：自己排线、照表派司机', 'Trial bookmark: schedules the lines and assigns the list')}<span className="mt-1 block pl-4 text-sm font-normal text-slate-600">{t('平常不用装。Lin 让你装，再打开这里。', 'You do not need this one. Open it only if Lin asks you to.')}</span></summary>
      <div className="mt-3 space-y-2 text-sm text-slate-700">
        <p><b>{t('线是侧边栏的 Claude 排的：', 'Claude in the side panel scheduled the lines: ')}</b>{t('等它做完，在同一个 Chrome 里点书签 →「读号段」，读完自己送到这个网站。切点、派了谁、打算给谁，都照它存的来。它正在动 NB 时，书签会等着。', 'when it is finished, click the bookmark in the same Chrome → "Read ranges". The result goes to this site by itself. The cuts, who was assigned and who is planned all come from what Claude saved. While Claude is using NB, the bookmark waits.')}</p>
        <p><b>{t('不用 Claude，让书签自己排：', 'Let the bookmark schedule, without Claude: ')}</b>{t('点「自动排线」。先画图给你看会怎么圈，这一步不动 NB；第一条圈好会停下，你点了「存」才存进去，后面的自己排完。', 'use "Auto schedule". First it draws the zones for you to see and changes nothing in NB. It stops after drawing the first line and saves only when you say so, then it does the rest.')}</p>
        <p><b>{t('照表派司机：', 'Assign the whole list: ')}</b>{t('线排好以后，先看「派司机」里每一段的人对不对，要换先换好，再点「派这 n 段」。第一段填好会停下，你看过 NB 窗口里的名字和单数，点了「对，派」才派；后面的自己派完，每段都核对，一不对就停。中介的先派到大号上。派错了不好改，第一次先只派一条线试。', 'when the lines are scheduled, check the driver of each range under "Assign drivers" and change them first. Then press "Assign these". It stops at the first one until you have checked the name and the count in the NB window. The rest go by themselves. Each one is checked, and it stops if something is wrong. Broker ranges go to the main ID first. Wrong assignments are hard to undo, so try one line the first time.')}</p>
        <p>{t('同样的做法 12/25 在真的 NB 上排过 11 条线，这个书签自己还没在真 NB 上点过，所以先拿一条单少的线试。装好后先刷新 NB 页面，再点它。两个书签别在同一页一起开。', 'The same steps scheduled 11 lines on the real NB on 12/25, but this bookmark itself has not been clicked there yet, so try one small line first. After adding it, reload the NB page, then click it. Do not open both bookmarks on one page.')}</p>
      </div>
      <a ref={link} onClick={noClick} onDragStart={markTried} className="mt-3 inline-block cursor-grab rounded-lg border border-teal-700 px-5 py-2.5 text-sm font-bold text-teal-800 hover:bg-teal-50">{t('NB 自动排线（试用）', 'NB auto schedule (trial)')}</a>
      <p className="mt-2 text-xs text-slate-600">{t(`版本 ${TRIAL_VERSION}`, `Version ${TRIAL_VERSION}`)}</p>
      <ByHand trial open />
    </details>
  );
}
