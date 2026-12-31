import { useEffect, useRef, useState } from 'react';
import { BOOKMARK_NEWS, BOOKMARK_VERSION, TRIAL_VERSION, bookmarkHref } from '../bookmarklet';
import { markTried } from './BookmarkCheck';
import { t } from '../i18n';

/** 不用拖的装法：复制代码，自己新建书签 */
function ByHand({ trial = false }: { trial?: boolean }) {
  const [state, setState] = useState<'' | 'ok' | 'bad'>('');
  const copy = async () => { try { await navigator.clipboard.writeText(bookmarkHref(trial)); setState('ok'); markTried(); } catch { setState('bad'); } };
  return (
    <div className="mt-4 rounded-lg bg-slate-50 p-4 text-sm text-slate-700">
      <p className="font-bold text-slate-900">{t('拖不上去，或者点了书签会跳到网页，就这样装：', 'If dragging fails, or the bookmark opens a web page, do this:')}</p>
      <ol className="mt-2 list-decimal space-y-1.5 pl-5">
        <li><button onClick={copy} className="rounded border border-slate-400 bg-white px-3 py-1 font-bold text-slate-900 hover:bg-slate-100">{state === 'ok' ? t('已复制 ✓', 'Copied ✓') : trial ? t('复制自动排线的代码', 'Copy the auto schedule code') : t('复制书签代码', 'Copy bookmark code')}</button>{state === 'bad' && <span className="ml-2 text-red-700">{t('没复制上，再点一次', 'Copy failed. Try again')}</span>}</li>
        <li>{t('在书签栏空白的地方点右键，选「添加网页」。', 'Right-click an empty spot on the bookmarks bar and choose "Add page".')}</li>
        <li>{t(`名称写「${trial ? 'NB 自动排线' : 'NB 排线助手'}」。把「网址」那格清空，按 Ctrl + V 粘贴，点「保存」。`, `Name it "${trial ? 'NB auto schedule' : 'NB helper'}". Clear the URL box, press Ctrl + V, then Save.`)}</li>
        <li>{t('回到这一页点一下它，一样要跳出「✓」。', 'Click it on this page. You should see "✓" here too.')}</li>
      </ol>
    </div>
  );
}

/** 整晚的步骤，不用 Claude 也能做完 */
export function NightSteps() {
  const steps: [string, string, string, string][] = [
    ['连上 NB', 'Link to NB', '在网站点「打开 NB」，选好批次，点书签「NB 排线助手」。单量、已经排好的号段自己过来，默认司机也派好了。网站最上面写着还缺什么。觉得不对，就再点一次书签。已经开着 NB 的，在书签面板上点「连上排线网站」也一样。面板挡住 NB 的按钮时，按住它的标题拖开。', 'Press "Open NB" on the site, pick the batch and click the "NB helper" bookmark. The volumes and any ranges already scheduled come over, and the default drivers are filled in. The top of the site shows what is still missing. If something looks wrong, click the bookmark again. If NB is already open, press "Link the dispatch site" in the bookmark panel instead. If the panel covers NB buttons, drag it away by its title.'],
    ['定司机', 'Drivers', '在「1 排司机」看谁休息、谁跑哪条线。一条线几段都是同一个人，就改成分 1 段。', 'On "1 Drivers" check who is off and who runs what. If one person runs every zone of a line, change it to 1 zone.'],
    ['排线、圈区', 'Schedule', '在 NB 的书签面板上点线号：整条线勾好，起点终点填好。接下来点 NB 的哪个按钮，有个圈指着，写着「点这里」：「排单」→「单区域排单」→「开始排单」→「深度优先」那张的「应用此结果」。再点面板上的「圈好 3 个区」，替你圈好、改好区名。看一眼 NB 地图，点「确认并入库」，弹窗里再点一次。存好一条，号段自己记到网站，点中间的「接着排 330xx」就是下一条。没圈准的它会收掉，照地图上画的线自己圈。NB 的「批量排单」别用，那是照模板直接派给固定司机的，没有渥太华。', 'Press a line number in the bookmark panel in NB. It ticks the whole line and sets start and end. A ring marked "Click here" then shows which NB button to press: 「排单」 → 「单区域排单」 → 「开始排单」 → 「应用此结果」 on the 「深度优先」 card. Next press "Draw the 3 zones" in the panel. It draws and names them. Look at the NB map, press 「确认并入库」, then again in the pop-up. The ranges go to the site by themselves. Press "Go on with 330xx" in the middle for the next line. If the zones come out wrong, the bookmark removes them and you draw them along the lines on the map. Do not use 「批量排单」 in NB: it assigns by templates and has none for Ottawa.'],
    ['飞单', 'Stray orders', '测试单、定位到外省外国的、位置像是错的（离这条线别的单 3 公里以上，又在线外面），书签先不勾，列在面板上。看着没错就点「照排」。NB 自己弹出「检测到疑似飞单」时，点「保留全部并继续排单」，别点蓝色的「排除」。这条线的司机都派完以后，面板「飞单」里点「排这几单」，照着圈排好，点「应用路径」存，再点「派给 Lin」，照着圈派掉。写着「不像飞单」的，先问 Lin。', 'Test orders, orders located in another province or country, and orders whose location looks wrong (over 3 km from the rest of the line and outside it) are left out and listed in the panel. If one is fine, press "Include". If NB itself opens 「检测到疑似飞单」 (possible stray orders), press 「保留全部并继续排单」 (keep all), not the blue 「排除…」 (leave out). When every driver of the line is assigned, press "Schedule" under "Stray orders" in the panel, follow the ring, save with 「应用路径」, then press "Give to Lin" and follow the ring again. If it says "Does not look stray", ask Lin first.'],
    ['派单', 'Assign', '号段到了、司机定了，要派的自己出现在面板的「派司机」里。一段一段点「选中」，在 NB 点「分配司机」，司机号自己填好，名字和单数都对，再点「确认派单」。勾上「派好一段，自动勾下一段」，就不用每段都点「选中」。个人司机直接派给本人，中介先派到他家大号。', 'Once a line has its ranges and drivers, it shows up under "Assign drivers" in the panel. Press "Tick" one by one, then 「分配司机」 in NB. The driver ID fills in by itself. If the name and the number of orders are right, press 「确认派单」. With "After each one, tick the next by itself" on, you do not have to press "Tick" every time. Own drivers get theirs directly. Brokers go to their main ID first.'],
    ['发中介', 'Messages', '「3 发群」先看日期对不对，再一家一家「复制并打开群」，粘贴发出。', 'On "3 Messages" check the date first, then "Copy and open group" for each broker and paste.'],
    ['中介回了司机号', 'Broker replies', '在 WhatsApp 复制回复，回网站按 Ctrl + V，几家的可以一起贴。写「Adam 换成 Bilal」这种没写线号的也认得。看一眼，点「用这几条，去 NB 转单」那个绿色按钮，书签勾好一段，你在 NB 点「转单」，号自己填好，看清名字点「确定」。NB 会再问一遍，单数对，再点一次「确定」，它接着勾下一段。旁边的「撤销」别点，点了这段就没人派了。', 'Copy the reply in WhatsApp and press Ctrl + V on the site. Several brokers at once is fine, and so is "Adam instead of Bilal" without a line number. Check the list, then press the green button to use them and transfer in NB. The bookmark ticks one range. Press 「转单」 in NB. The ID fills in by itself. Check the name and press 「确定」. NB asks once more: if the number of orders is right, press 「确定」 again, and it ticks the next range. Do not press 「撤销」 next to it: that takes the orders away.'],
    ['最后核对', 'Final check', '在书签面板点「读派单结果」，读完自己送到网站，照 NB 换好。白天司机已经在送了也能读。单数和 NB 一样、没有「等报司机」就做完了。', 'Press "Read assignments" in the bookmark panel. It goes to the site and the board changes to what is really in NB. It also works while drivers are delivering. You are done when the total matches NB and nothing says "waiting".'],
  ];
  return (
    <details className="bg-white rounded-2xl border border-slate-200 p-5 text-left">
      <summary className="cursor-pointer font-bold text-slate-900">{t('整晚怎么走：从排线到发中介', 'The whole night: from scheduling to messaging brokers')}</summary>
      <ol className="mt-3 list-decimal space-y-2.5 pl-5 text-sm leading-relaxed text-slate-700">{steps.map(([a, b, zh, e]) => <li key={a}><b className="text-slate-900">{t(a, b)}</b><span className="block">{t(zh, e)}</span></li>)}</ol>
      <p className="mt-3 text-sm text-slate-700">{t('线是侧边栏的 Claude 排好、派好的，直接从第 6 步开始：先做第 8 步，把 NB 里真实的派法搬过来，再发中介。', 'If Claude in the side panel already scheduled and assigned everything, do step 8 first to bring in what is really in NB, then start from step 6.')}</p>
      <p className="mt-2 text-sm text-slate-700">{t('网站和 NB 连不上时，照旧能用复制：书签上点「复制…」，回网站按 Ctrl + V；「2 NB 排单」里有「复制派单表」，贴进书签。', 'If the site and NB will not link, copying still works: press a "Copy…" button in the bookmark and Ctrl + V on the site. "Copy assign list" on "2 NB steps" goes into the bookmark.')}</p>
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

/** 把书签拖到书签栏。React 不让写 javascript: 链接，所以装好之后再挂上去 */
export default function InstallCard({ open = false }: { open?: boolean }) {
  const link = useRef<HTMLAnchorElement>(null), trialLink = useRef<HTMLAnchorElement>(null);
  useEffect(() => { link.current?.setAttribute('href', bookmarkHref()); trialLink.current?.setAttribute('href', bookmarkHref(true)); }, []);
  const click = (e: React.MouseEvent) => { e.preventDefault(); window.alert(t('把这个按钮拖到书签栏，不是点它。', 'Drag this button to the bookmarks bar instead of clicking it.')); };
  return (
    <details open={open} className="bg-white rounded-2xl border border-slate-200 p-5 text-left">
      <summary className="cursor-pointer font-bold text-slate-900">{t('第一次用这台电脑：装书签「NB 排线助手」', 'First time on this computer: add the "NB helper" bookmark')}<span className="mt-1 block pl-4 text-sm font-normal text-slate-600">{t('在 NB 里点书签，却跳到了这个网页？也看这里。', 'Clicked the bookmark in NB and landed on this site? Look here too.')}</span></summary>
      <ol className="mt-3 list-decimal pl-5 space-y-1.5 text-sm text-slate-700">
        <li>{t('用 Chrome 打开本页，按 Ctrl + Shift + B 显示书签栏（Mac 是 ⌘ + Shift + B）。旧书签先删掉。', 'Open this page in Chrome. Press Ctrl + Shift + B to show the bookmarks bar (⌘ + Shift + B on a Mac). Delete the old bookmark first.')}</li>
        <li>{t('按住下面的按钮，拖到书签栏再松手。别点地址栏的星星，那样存的是网页。', 'Hold the button below, drag it onto the bookmarks bar and let go. Do not use the star in the address bar. That saves the web page instead.')}</li>
        <li>{t('就在这一页点一下刚装的书签。跳出「✓ 书签装好了」才算对。', 'Click the new bookmark right here on this page. You should see "✓ The bookmark works".')}</li>
      </ol>
      <a ref={link} onClick={click} onDragStart={markTried}
        className="mt-4 inline-block cursor-grab rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-teal-800">{t('NB 排线助手', 'NB helper')}</a>
      <p className="mt-3 text-xs text-slate-600">{t(`版本 ${BOOKMARK_VERSION}。它在 NB 页面里读单量和号段、送到这个网站，帮忙勾单、填起点终点、圈区、改区名、填司机号。「排单」「确认并入库」「确认派单」都是你自己点。`, `Version ${BOOKMARK_VERSION}. It reads volumes and ranges in NB and sends them to this site, ticks orders, sets start and end, draws and names the zones, and fills in driver IDs. You press schedule, save and assign yourself.`)}<span className="block">{t(`这版多了：${BOOKMARK_NEWS.zh}。`, `New in this version: ${BOOKMARK_NEWS.en}.`)}</span></p>
      <ByHand />
      {(
        <div className="mt-5 border-t border-slate-200 pt-4">
          <p className="font-bold text-slate-900">{t('试用：自己排线、照表派司机的书签', 'Trial: schedules the lines and assigns the list')}</p>
          <div className="mt-1 space-y-2 text-sm text-slate-700">
            <p><b>{t('线是侧边栏的 Claude 排的：', 'Claude in the side panel scheduled the lines: ')}</b>{t('等它做完，在同一个 Chrome 里点书签 →「读号段」，读完自己送到这个网站。切点、派了谁、打算给谁，都照它存的来。它正在动 NB 时，书签会等着。', 'when it is finished, click the bookmark in the same Chrome → "Read ranges". The result goes to this site by itself. The cuts, who was assigned and who is planned all come from what Claude saved. While Claude is using NB, the bookmark waits.')}</p>
            <p><b>{t('不用 Claude，让书签自己排：', 'Let the bookmark schedule, without Claude: ')}</b>{t('点「自动排线」。先画图给你看会怎么圈，这一步不动 NB；第一条圈好会停下，你点了「存」才存进去，后面的自己排完。', 'use "Auto schedule". First it draws the zones for you to see and changes nothing in NB. It stops after drawing the first line and saves only when you say so, then it does the rest.')}</p>
            <p><b>{t('照表派司机：', 'Assign the whole list: ')}</b>{t('线排好以后，先看「派司机」里每一段的人对不对，要换先换好，再点「派这 n 段」。第一段填好会停下，你看过 NB 窗口里的名字和单数，点了「对，派」才派；后面的自己派完，每段都核对，一不对就停。中介的先派到大号上。派错了不好改，第一次先只派一条线试。', 'when the lines are scheduled, check the driver of each range under "Assign drivers" and change them first. Then press "Assign these". It stops at the first one until you have checked the name and the count in the NB window. The rest go by themselves. Each one is checked, and it stops if something is wrong. Broker ranges go to the main ID first. Wrong assignments are hard to undo, so try one line the first time.')}</p>
            <p>{t('同样的做法 12/25 在真的 NB 上排过 11 条线，这个书签自己还没在真 NB 上点过，所以先拿一条单少的线试。装好后先刷新 NB 页面，再点它。两个书签别在同一页一起开。', 'The same steps scheduled 11 lines on the real NB on 12/25, but this bookmark itself has not been clicked there yet, so try one small line first. After adding it, reload the NB page, then click it. Do not open both bookmarks on one page.')}</p>
          </div>
          <a ref={trialLink} onClick={click} onDragStart={markTried} className="mt-3 inline-block cursor-grab rounded-lg border border-teal-700 px-5 py-2.5 text-sm font-bold text-teal-800 hover:bg-teal-50">{t('NB 自动排线（试用）', 'NB auto schedule (trial)')}</a>
          <p className="mt-2 text-xs text-slate-600">{t(`版本 ${TRIAL_VERSION}`, `Version ${TRIAL_VERSION}`)}</p>
          <ByHand trial />
        </div>
      )}
    </details>
  );
}
