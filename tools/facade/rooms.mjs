// Packs the rooms behind shopfronts and lit windows into one 4 x 4 sheet: node tools/facade/rooms.mjs FOLDER_WITH_00..09.png
// The first ten come from tools/blender/shoprooms.py; the last six are homes and offices cut from rooms.webp.
import sharp from 'sharp'; import path from 'path'; import { fileURLToPath } from 'url';
const T = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../public/assets/tex'), w = 640, h = 480, L = [];
for (let i = 0; i < 16; i++) L.push({ input: await (i < 10 ? sharp(`${process.argv[2]}/0${i}.png`) : sharp(`${T}/rooms.webp`).extract({ left: ((i - 2) % 4) * 512, top: ((i - 2) >> 2) * 384, width: 512, height: 384 })).resize(w, h, { fit: 'fill' }).removeAlpha().png().toBuffer(), left: (i % 4) * w, top: (i >> 2) * h });
const r = await sharp({ create: { width: w * 4, height: h * 4, channels: 3, background: '#000' } }).composite(L).webp({ quality: 86, effort: 5 }).toFile(`${T}/shoprooms.webp`); console.log((r.size / 1024).toFixed(0) + ' KB');
