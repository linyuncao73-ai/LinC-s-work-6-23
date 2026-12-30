/** 每条线每种分法的起点、终点（Lin 2026-12-30 定）：起点是从仓库过来在 1 区先碰到的地方，终点是最后一区里离它自己入口最远的那个角。
 *  和书签排次序的规矩一样（helper/tour.js）。以前挑的是模拟下来总路程最短的一对，起终点会落在单子中间。
 *  先跑 build.py，再 node scripts/fsa/ends.cjs。--check 只比新旧、不写文件。 */
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '../..'), LF = path.join(root, 'src/data/lines.json'), read = f => JSON.parse(fs.readFileSync(f, 'utf8'));
const D = read(path.join(__dirname, 'work.json')), L = read(LF), Z = read(path.join(root, 'src/data/zones.json')).templates, HUB = [-75.60588, 45.3845], km = (a, b) => Math.hypot((a[0] - b[0]) * 78.3, (a[1] - b[1]) * 111.2);
const inR = (x, y, r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [a, b] = r[i], [p, q] = r[j]; if ((b > y) !== (q > y) && x < ((p - a) * (y - b)) / (q - b) + a) c = !c; } return c; };
/** 最靠前的 2% 里挑最居中的一个真邮编，不让一个偏远的点说了算 */
const tip = (pts, far) => { const m = [...pts].sort((a, b) => far(a) - far(b)).slice(0, Math.max(3, Math.round(pts.length * 0.02))), mid = [0, 1].map(k => m.map(p => p[k]).sort((a, b) => a - b)[m.length >> 1]); return m.reduce((a, b) => (km(b, mid) < km(a, mid) ? b : a)); };
const ll = p => [+p[1].toFixed(5), +p[0].toFixed(5)];
for (const key of Object.keys(D).sort()) {
  const d = D[key], k = +key.slice(6), zone = z => d.pts.filter(p => Z[key].findIndex(t => t.rings.some(r => inR(p[0], p[1], r))) === z), gate = z => tip(zone(z), p => km(p, HUB)), g = gate(k - 1), start = ll(gate(0)), end = ll(tip(zone(k - 1), p => -km(p, g)));
  console.log(key, start, end, '以前', L[key]?.start, L[key]?.end); L[key] = { share: d.share, start, end };
}
if (!process.argv.includes('--check')) fs.writeFileSync(LF, JSON.stringify(Object.fromEntries(Object.entries(L).sort(([a], [b]) => (a < b ? -1 : 1)))));
