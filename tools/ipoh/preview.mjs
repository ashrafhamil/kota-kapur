// Draws the raw OpenStreetMap extract from above, so coverage and orientation can be checked by eye.
import fs from 'node:fs';
import sharp from 'sharp';
const LAT = 4.5968, LON = 101.0785, K = 111320, C = Math.cos((LAT * Math.PI) / 180);
const els = JSON.parse(fs.readFileSync('data/osm-ipoh.json', 'utf8')).elements;
const xy = p => [(p.lon - LON) * K * C, -(p.lat - LAT) * K];
const out = { x0: -1200, z0: -1050, w: 2950, h: 2100 };
const path = g => g.map((p, i) => (i ? 'L' : 'M') + xy(p).map(v => v.toFixed(1)).join(' ')).join('');
const W = { trunk: 14, primary: 13, secondary: 11, tertiary: 9, residential: 7, unclassified: 7, service: 3 };
let s = '', t = '';
for (const e of els) {
  const g = e.tags || {};
  if (e.type === 'way' && e.geometry) {
    if (g.waterway) s += `<path d="${path(e.geometry)}" stroke="#39c" stroke-width="${g.waterway === 'river' ? 30 : 8}" fill="none"/>`;
    else if (g.leisure || g.landuse === 'grass') s += `<path d="${path(e.geometry)}Z" fill="#9c9"/>`;
    else if (g.building) s += `<path d="${path(e.geometry)}Z" fill="#b65"/>`;
    else if (W[g.highway]) s += `<path d="${path(e.geometry)}" stroke="#444" stroke-width="${W[g.highway]}" fill="none"/>`;
    else if (g.railway === 'rail') s += `<path d="${path(e.geometry)}" stroke="#c0c" stroke-width="2" fill="none"/>`;
  }
  if (g.name && (g.building || g.leisure) && e.geometry) { const [x, z] = xy(e.geometry[0]); t += `<text x="${x}" y="${z}" font-size="15" font-family="Arial">${g.name.replace(/[<&]/g, '')}</text>`; }
}
let grid = '';
for (let x = -1200; x <= 1700; x += 250) grid += `<path d="M${x} -1050V1050" stroke="#0003"/><text x="${x}" y="-1030" font-size="22">${x}</text>`;
for (let z = -1000; z <= 1000; z += 250) grid += `<path d="M-1200 ${z}H1750" stroke="#0003"/><text x="-1195" y="${z}" font-size="22">${z}</text>`;
await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1950" height="1390" viewBox="${out.x0} ${out.z0} ${out.w} ${out.h}"><rect x="-1200" y="-1050" width="2950" height="2100" fill="#eee"/>${s}${grid}${t}</svg>`)).png().toFile(process.argv[2]);
