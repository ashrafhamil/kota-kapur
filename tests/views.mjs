// Many screenshots from one page load: node tests/views.mjs OUTDIR "query" views.json
// views.json: [{ "name": "a", "at": [x, z, camYaw], "h": 16.5, "js": "optional", "wait": 2500 }]
import fs from 'fs'; import { launch, T } from './browser.mjs';
const [out, q, file] = process.argv.slice(2), V = JSON.parse(fs.readFileSync(file, 'utf8')); fs.mkdirSync(out, { recursive: true });
const b = await launch({ draw: true, protocolTimeout: 900000, args: ['--window-size=1600,900'], defaultViewport: { width: 1600, height: 900 } }), p = await b.newPage(), log = new Set();
p.on('console', (m) => ['error', 'warn'].includes(m.type()) && log.add(m.text().slice(0, 500))); p.on('pageerror', (e) => log.add('PAGEERR ' + e.message));
p.setDefaultNavigationTimeout(T(120000)); p.setDefaultTimeout(T(120000)); p.setDefaultNavigationTimeout(120000); await p.goto(process.env.URL + '?auto=1&fix=1&' + q); await p.waitForFunction('window.READY||window.ERR', { timeout: T(180000), polling: 200 });
for (const v of V) {
  await p.evaluate((v) => { const g = G, P = g.player; if (v.h !== undefined) g.sky.hour = v.h; if (v.at) { P.teleport(v.at[0], 0.2, v.at[1], v.at[2] || 0); P.cur = P.prev = null; g.camYaw = v.at[2] || 0; } }, v);
  if (v.js) console.log(v.name, 'js:', JSON.stringify(await p.evaluate(v.js).catch((e) => 'JSERR ' + e.message)));
  await new Promise((r) => setTimeout(r, v.wait || 2500)); await p.screenshot({ path: `${out}/${v.name}.png` });
  console.log(v.name, JSON.stringify(await p.evaluate(() => ({ fps: G.fps?.toFixed(1), rs: G.rs, calls: G.renderer.info.render.calls, tris: G.renderer.info.render.triangles, err: window.ERR }))));
}
log.forEach((l) => console.log('  !', l)); await b.close();
