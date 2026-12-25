/*
 * 接上侧边栏的 Claude，计算部分。只拼进试用书签。
 * 它用 /yow-nb-dispatch 技能的脚本排线，把每段切点、打算给谁、派了谁存在这个浏览器里（localStorage 的 yowT，按批次分）。这里只读，不改它存的东西。
 */
const NBSide = (() => {
  const id = v => (/^\d{5}(\d{3})?$/.test(v) ? String(v) : '');
  /** 这个批次里它存过的线：{ 33014: [{ cut: [1, 116], own, got, auto }] }。own 打算给谁，got 派了谁，auto 是它自动圈的（手工补的切点没有坐标那一栏）。号不是从 1 一路接下来的不要 */
  const linesOf = (text, batch, fits) => {
    const out = {}; let rows; try { rows = JSON.parse(text)?.[batch]; } catch { /* 存坏了就当没有 */ }
    for (const r of Array.isArray(rows) ? rows : []) if (/^33\d{3}$/.test(r?.no)) (out[r.no] ??= []).push({ cut: [+r.a, +r.b], own: id(r.own), got: id(r.drv), auto: !!r.at });
    for (const [no, l] of Object.entries(out)) { l.sort((a, b) => a.cut[0] - b.cut[0]); if (!fits(l.map(r => r.cut), l[l.length - 1].cut[1])) delete out[no]; }
    return out;
  };
  /** 跟在号段表后面，第二格是 = 的：这一段它打算给谁。网站拿去和自己排的比 */
  const planText = lines => lines.flatMap(L => (L.side || []).filter(r => r.own).map(r => `\n${L.no}\t=\t${r.cut.join('-')}\t${r.own}`)).join('');
  return { linesOf, planText };
})();
