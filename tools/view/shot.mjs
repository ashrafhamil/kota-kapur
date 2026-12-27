// node tools/view/shot.mjs OUTDIR name "cam=..&look=..&h=.." [name query ...]
import { launch } from '../../tests/browser.mjs';
const [out, ...a] = process.argv.slice(2), b = await launch({ draw: true, args: ['--window-size=1600,900'], defaultViewport: { width: 1600, height: 900 } });
for (let i = 0; i < a.length; i += 2) {
  const p = await b.newPage(), log = new Set();
  p.on('console', (m) => ['error', 'warn'].includes(m.type()) && log.add(m.text().slice(0, 900)));
  p.on('pageerror', (e) => log.add('PAGEERR ' + e.message));
  await p.goto('http://localhost:5180/view.html?' + a[i + 1]);
  await p.waitForFunction('window.READY||window.ERR', { timeout: 120000, polling: 300 }).catch(() => log.add('TIMEOUT'));
  await new Promise((r) => setTimeout(r, 2500));
  console.log(a[i], JSON.stringify(await p.evaluate(() => ({ err: window.ERR, build: window.BUILD, fps: window.FPS?.toFixed(1), calls: window.r?.info.render.calls, tris: window.r?.info.render.triangles }))));
  await p.screenshot({ path: `${out}/${a[i]}.png` });
  [...log].slice(0, 6).forEach((l) => console.log('  !', l));
  await p.close();
}
await b.close();
