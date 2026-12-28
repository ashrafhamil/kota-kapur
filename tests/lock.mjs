// One heavy job (browser or Blender) at a time on this machine: parallel checkouts wait for each other.
// As a command: node tests/lock.mjs <program> [args...]
import fs from 'fs'; import os from 'os'; import path from 'path'; import { spawnSync } from 'child_process';
const CLI = process.argv[1]?.replace(/\\/g, '/').endsWith('tests/lock.mjs'), F = path.join(os.tmpdir(), CLI ? 'kota-kapur-tool.lock' : 'kota-kapur.lock'), alive = (p) => { try { process.kill(p, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
export async function lock() {
  for (;;) {
    try { fs.writeFileSync(F, String(process.pid), { flag: 'wx' }); break; } catch (e) {
      if (e.code !== 'EEXIST' && e.code !== 'EPERM') throw e;
      let p = 0; try { p = +fs.readFileSync(F, 'utf8'); } catch { }
      if (p && !alive(p)) { try { fs.unlinkSync(F); } catch { } }
      await new Promise((r) => setTimeout(r, 300 + Math.random() * 500));
    }
  }
  process.on('exit', free);
}
export function free() { try { if (+fs.readFileSync(F, 'utf8') === process.pid) fs.unlinkSync(F); } catch { } }
if (CLI) { await lock(); const r = spawnSync(process.argv[2], process.argv.slice(3), { stdio: 'inherit' }); free(); process.exit(r.status ?? 1); }
