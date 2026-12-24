// node build.mjs [名册.json] [输出.html]。真名册不进仓库（仓库是公开的）
import { readFileSync as r, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname } from 'node:path';
const at = p => new URL(p, import.meta.url);
const roster = process.argv[2] || (existsSync(at('roster.local.json')) ? at('roster.local.json') : at('roster.example.json'));
const out = process.argv[3] || at('dist/nb-helper.html').pathname;
const put = (s, k, v) => s.split(k).join(v);
let js = r(at('src/core.js'), 'utf8').replace(/^if \(typeof module.*$/m, '') + r(at('src/page.js'), 'utf8');
js = put(js, '__CONFIG__', JSON.stringify(JSON.parse(r(at('config.json'), 'utf8'))));
js = put(js, '__ROSTER__', JSON.stringify(JSON.parse(r(roster, 'utf8'))));
js = put(js, '__CSS__', JSON.stringify(r(at('src/style.css'), 'utf8')));
const code = `(()=>{${js}\n})();`;
new Function(code); // 语法错就在这里停
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, put(r(at('install.html'), 'utf8'), '__HREF__', 'javascript:' + encodeURIComponent(code).replace(/'/g, '%27')));
writeFileSync(out.replace(/\.html$/, '.js'), code);
console.log(out, (code.length / 1024).toFixed(0) + ' KB');
