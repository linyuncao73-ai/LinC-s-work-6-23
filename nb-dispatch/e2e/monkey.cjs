/* 乱点：网站、书签、NB 上看得见的按钮随便点，看会不会报错、白屏、卡住不放、写出 undefined。npm run build && SEED=1 N=3 SECS=45 node e2e/monkey.cjs */
const { chromium } = require('playwright'), A = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const root = path.join(__dirname, '..'), shots = process.argv[2], T = Date.now(), log = m => console.log(`${((Date.now() - T) / 1000).toFixed(1)}s ${m}`), read = f => fs.readFileSync(path.join(root, f), 'utf8');
const NB = 'https://manage.neighbourexpress.com', SITE = 'https://linyuncao73-ai.github.io/LinC-s-work-6-23/nb/', zones = JSON.parse(read('src/data/zones.json')), vue = read('node_modules/vue/dist/vue.global.prod.js'), mock = read('e2e/mock-nb.js');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.woff2': 'font/woff2' };
const LINES = [{ no: '33014', counts: [116, 117, 116], unscheduled: 999 }, { no: '33018', counts: [143, 159], unscheduled: 999 }, { no: '33019', counts: [86, 87], unscheduled: 999 }, { no: '33026', counts: [60, 72, 71], unscheduled: 999 }];
(async () => {
  const errs = [], names = { '90008': 'Ben', '90004': 'Alain', '90020': 'Hamal' };
  /** 一台电脑：网站和 NB 各开各的标签页，时钟是假的。一种情况一个浏览器：剪贴板是整个浏览器共用的 */
  const desk = async (name, { lines = LINES, english = false, coop = false, set = '' } = {}) => {
    const br = await chromium.launch(), ctx = await br.newContext({ viewport: { width: 1500, height: 900 }, permissions: ['clipboard-read', 'clipboard-write'], timezoneId: 'America/Toronto', deviceScaleFactor: shots ? 2 : 1 });
    await ctx.clock.install({ time: new Date('2026-12-24T02:00:00Z') });
    await ctx.route(/raw\.githubusercontent\.com/, r => (/zones/.test(r.request().url()) ? r.fulfill({ json: zones, headers: { 'access-control-allow-origin': '*' } }) : r.abort())); await ctx.route(/supabase\.co|tile\.openstreetmap/, r => r.abort());
    await ctx.route(`${SITE}**`, r => { const p = decodeURIComponent(r.request().url().slice(SITE.length).split(/[?#]/)[0]), f = path.join(root, 'dist', p || 'index.html'); return fs.existsSync(f) ? r.fulfill({ body: fs.readFileSync(f), contentType: TYPES[path.extname(f)] || 'application/octet-stream' }) : r.fulfill({ status: 404, body: '' }); });
    const boot = `startMock({ lines: ${JSON.stringify(lines)}, zones: ${JSON.stringify(zones.templates)}, driverFormat: 'number', auto: true }); nb.s.tab = '区域'; nb.s.names = ${JSON.stringify(names)}; ${set}`;
    await ctx.route(`${NB}/**`, r => { const u = new URL(r.request().url()); return u.pathname === '/' ? r.fulfill({ contentType: 'text/html', headers: coop ? { 'cross-origin-opener-policy': 'same-origin' } : {}, body: '<!doctype html><meta charset=utf-8><title>NB</title><div id=app></div><script src=/vue.js></script><script src=/mock.js></script><script src=/boot.js></script>' }) : u.pathname in { '/vue.js': 1, '/mock.js': 1, '/boot.js': 1 } ? r.fulfill({ contentType: 'text/javascript; charset=utf-8', body: { '/vue.js': vue, '/mock.js': mock, '/boot.js': boot }[u.pathname] }) : r.fulfill({ status: 404, body: '' }); });
    await ctx.route(/whatsapp/, r => r.abort()); ctx.on('page', g => { g.setDefaultTimeout(5000); g.on('pageerror', e => errs.push(`${name}: ${e.message} ${(e.stack || '').split('\n').slice(1, 4).map(l => l.trim().slice(0, 90)).join(' | ')}`)); g.on('dialog', d => { d.accept().catch(() => {}); }); });
    if (english) await ctx.addInitScript(() => { if (location.protocol !== 'https:') return; if (location.host.includes('github')) localStorage.setItem('nb_lang', 'en'); else localStorage.setItem('nbh_v1', JSON.stringify({ lang: 'en', pos: [905, 12] })); }); else await ctx.addInitScript(() => { if (location.host.includes('neighbour')) localStorage.setItem('nbh_v1', localStorage.getItem('nbh_v1') || JSON.stringify({ lang: 'zh', pos: [905, 12] })); });
    const x = {
      ctx, close: () => br.close(), href: '', openSite: async () => { const g = await ctx.newPage(); await g.goto(SITE); return g; }, openNb: async () => { const g = await ctx.newPage(); await g.goto(`${NB}/#/m-basic/planning/index`); return g; },
      /** 时钟往前走。消息是真的在两页之间传，所以一小步一小步走，每步让两页都喘口气 */
      run: async (ms, step = 500) => { for (let n = 0; n < ms; n += step) { await ctx.clock.runFor(step); for (const g of ctx.pages()) await g.evaluate(() => new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = () => r(); c.port2.postMessage(0); })).catch(() => {}); } },
      mark: async (g, code = x.href) => { await g.evaluate(c => { (0, eval)(decodeURIComponent(c)); }, code.slice(11)); await x.run(3000); },
      /** 点了会开新标签页的按钮 */
      pop: async f => { const p = ctx.waitForEvent('page'); await f(); const g = await p; await g.waitForLoadState(); await g.waitForURL(/^https/); await g.waitForLoadState(); return g; },
      shot: (g, n, o = {}) => (shots ? g.screenshot({ path: path.join(shots, `${name}-${n}.png`), ...o }) : null),
    };
    return x;
  };
  const N = +(process.env.N || 4), S0 = +(process.env.SEED || 1), bad = [];
  const rnd = seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const HELP = `(r, no) => { const root = document.querySelector('#nb-helper')?.shadowRoot; if (!root) return ''; const all = [...root.querySelectorAll('button,select,input[type=checkbox]')].filter(b => !b.disabled && b.getClientRects().length); const b = all[Math.floor(r * all.length)]; if (!b) return ''; if (b.tagName === 'SELECT') { b.selectedIndex = Math.floor(r * 997) % b.options.length; b.dispatchEvent(new Event('change', { bubbles: true })); return 'select ' + (b.getAttribute('aria-label') || ''); } b.click(); return b.innerText || b.getAttribute('aria-label') || b.tagName; }`;
  const APP = `r => { const top = [...document.querySelectorAll('.el-message-box,.el-dialog,[role=dialog]')].filter(e => e.getClientRects().length).pop(), all = [...(top && r < 0.85 ? top : document).querySelectorAll('button,a[role=button],summary,select')].filter(b => !b.disabled && b.getClientRects().length && !/打印|Print|重置/.test(b.innerText)); const b = all[Math.floor(r * 7919) % all.length]; if (!b) return ''; if (b.tagName === 'SELECT') { b.selectedIndex = Math.floor(r * 997) % b.options.length; b.dispatchEvent(new Event('change', { bubbles: true })); return 'select ' + (b.getAttribute('aria-label') || ''); } b.click(); return (b.innerText || b.getAttribute('aria-label') || '').slice(0, 30); }`;
  const one = async seed => {
    const r = rnd(seed), eng = seed % 3 === 0, x = await desk(`#${seed}`, { english: eng, set: seed % 2 ? `nb.assign('33014', 1, 116, '90008'); nb.grow('33018', 6); nb.reopen();` : '' }), trail = [], end = Date.now() + (+process.env.SECS || 45) * 1000;
    await x.ctx.addInitScript(() => { window.print = () => {}; });
    let site = await x.openSite(), nb = await x.openNb(); x.href = await site.evaluate(() => { const b = [...document.querySelectorAll('summary,button')].find(e => /第一次用这台电脑|First time on this computer/.test(e.innerText)); b?.click(); return new Promise(r => setTimeout(() => r(document.querySelector('a[href^="javascript:"]')?.getAttribute('href') || ''), 0)); }) || x.href;
    if (!x.href) { await x.run(500); x.href = await site.locator('a[href^="javascript:"]').first().getAttribute('href'); } await x.mark(nb);
    let busy = 0; const strange = (where, t) => { const m = t.match(/undefined|NaN|\[object|Infinity|\bnull\b/); if (m) bad.push(`#${seed} ${where} 写着 ${m[0]}：${t.slice(Math.max(0, m.index - 80), m.index + 60).replace(/\s+/g, ' ')}\n   ${trail.slice(-8).join(' → ')}`); };
    while (Date.now() < end) {
      if (site.isClosed()) site = await x.openSite(); if (nb.isClosed()) { nb = await x.openNb(); await x.mark(nb); }
      const k = r(); let did = '';
      if (k < 0.3) did = 'O:' + await nb.evaluate(() => { const r = document.querySelector('#nb-helper')?.shadowRoot.querySelector('.ring'); if (!r || r.hidden) return ''; const q = r.getBoundingClientRect(), e = document.elementFromPoint(q.x + q.width / 2, q.y + q.height / 2)?.closest('button,div'); e?.click(); return e?.innerText.slice(0, 20) || ''; }).catch(e => 'X ' + e.message.slice(0, 60)); else if (k < 0.6) did = 'B:' + await nb.evaluate(`(${HELP})(${r()})`).catch(e => 'X ' + e.message.slice(0, 60)); else if (k < 0.78) did = 'N:' + await nb.evaluate(`(${APP})(${r()})`).catch(e => 'X ' + e.message.slice(0, 60)); else if (k < 0.96) did = 'S:' + await site.evaluate(`(${APP})(${r()})`).catch(e => 'X ' + e.message.slice(0, 60));
      else if (k < 0.975) { did = '刷新 NB'; await nb.reload(); await x.mark(nb); } else if (k < 0.99) { did = '刷新网站'; await site.reload(); } else { did = '再点书签'; await x.mark(nb); }
      trail.push(did.replace(/\s+/g, ' ')); await x.run(r() < 0.3 ? 4000 : 700, 500);
      for (const g of x.ctx.pages()) if (g !== site && g !== nb) { if (/github/.test(g.url())) { if (r() < 0.5) { await site.close(); site = g; } else await g.close(); } else await g.close(); }
      if (site.isClosed()) continue;
      const st = await nb.evaluate(() => { const h = window.__nbHelper; return h ? { busy: h.state.busy, text: document.querySelector('#nb-helper').shadowRoot.querySelector('.box').innerText, veil: !document.querySelector('#nb-helper').shadowRoot.querySelector('.veil').hidden } : null; }).catch(() => null);
      if (st) { strange('书签', st.text); if (eng && /[\u4e00-\u9fff]/.test('') ) bad.push(''); busy = st.busy ? busy + 1 : 0; if (busy > 60) { bad.push(`#${seed} 书签一直在忙：${st.busy}\n   ${trail.slice(-70, -58).join(' → ')}`); busy = 0; } if (st.veil && !st.busy) bad.push(`#${seed} 不忙了还盖着 NB\n   ${trail.slice(-6).join(' → ')}`); }
      const t = await site.evaluate(() => document.body.innerText).catch(() => ''); if (!t.trim()) { await site.waitForLoadState().catch(() => {}); await x.run(1000); await new Promise(r => setTimeout(r, 1500)); if (!(await site.evaluate(() => document.body.innerText).catch(() => 'x')).trim()) { bad.push(`#${seed} 网站白屏\n   ${trail.slice(-8).join(' → ')}`); await site.reload(); } } else strange('网站', t);
      if (errs.length) { bad.push(...errs.splice(0).map(e => `${e}\n   ${trail.slice(-8).join(' → ')}`)); }
      if (bad.length > 25) break;
    }
    console.log(`#${seed} 点了 ${trail.length} 下`); await x.close();
  };
  await Promise.all(Array.from({ length: N }, (_, i) => one(S0 + i).catch(e => bad.push(`#${S0 + i} ${e.stack.slice(0, 400)}`))));
  const uniq = [...new Map(bad.map(b => [b.split('\n')[0].replace(/^#\d+/, ''), b])).values()]; console.log(uniq.length ? uniq.join('\n') : '乱点没点出问题'); process.exit(uniq.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
