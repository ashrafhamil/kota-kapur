// Real frames per second while driving down the main street and standing at the station. QS="&q=medium"
import { launch } from './browser.mjs';
const b = await launch({ draw: true, args: ['--window-size=1600,900'], defaultViewport: { width: 1600, height: 900 } }), p = await b.newPage();
p.setDefaultNavigationTimeout(120000);
await p.goto(process.env.URL + '?auto=1&h=11' + (process.env.QS || ''));
await p.waitForFunction('window.READY||window.ERR', { timeout: 240000 });
const spots = { street: [-46, 6, 2.9], station: [-500, -34, -1.98], padang: [-300, -120, -1.2], chase: [-46, 6, 2.9] };
for (const [n, [x, z, yaw]] of Object.entries(spots)) {
  await p.evaluate((n, x, z, yaw) => { G.player.teleport(x, 0.2, z, yaw); G.camYaw = yaw; G.wanted = n === 'chase' ? 3 : 0; }, n, x, z, yaw);
  await new Promise((r) => setTimeout(r, 9000));
  console.log(n, await p.evaluate(() => new Promise((ok) => { const T = []; let l = performance.now(); const f = (t) => { T.push(t - l); l = t; T.length < 120 ? requestAnimationFrame(f) : (T.shift(), T.sort((a, b) => a - b), ok({ fps: +(1000 / (T.reduce((a, b) => a + b) / T.length)).toFixed(1), slowest5: +T[Math.floor(T.length * 0.95)].toFixed(0) + ' ms', scale: +G.rs.toFixed(2) })); }; requestAnimationFrame(f); })));
}
await b.close();
