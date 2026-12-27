// Where things are in town: the shops you can enter and the places people wait. Names are invented; positions snap to real shopfronts.
import { city } from './city.js';
import { signId } from './facades.js';
// near: roughly where on the map. till: what a robbery pays. room: which interior it uses.
const SHOPS = [
  { id: 'safe', name: 'Rumah Sewa Abang Long', c: '#ffffff', near: [-62, 36], room: 'safe' },
  { id: 'bar', name: 'Kopitiam Seri Pelangi', c: '#ffc46b', near: [-20, 12], room: 'bar', till: [250, 600] },
  { id: 'wear', name: 'Butik Melati', c: '#ff9ecb', near: [-52, -95], room: 'wear', till: [300, 800] },
  { id: 'arms', name: 'Kedai Senapang Rimba', c: '#ff6b57', near: [40, 60], room: 'arms', till: [600, 1200] },
  { id: 'custom', name: 'Bengkel Abang Lan', c: '#c792ff', near: [30, -80], room: null },
  { id: 'runcit', name: 'Kedai Runcit Pak Mat', c: '#8fe3a0', near: [-100, 0], room: 'kedai', till: [200, 500] },
  { id: 'emas', name: 'Kedai Emas Delima', c: '#ffd75e', near: [330, -60], room: 'emas', till: [2500, 5000], heat: 3 },
  { id: 'gadai', name: 'Pajak Gadai Maju', c: '#ffd75e', near: [-120, 250], room: 'emas', till: [1200, 2600], heat: 2.4 },
  { id: 'jam', name: 'Kedai Jam Waktu', c: '#8fe3a0', near: [420, 90], room: 'emas', till: [900, 2000], heat: 2.2 },
  { id: 'farmasi', name: 'Farmasi Sihat Selalu', c: '#8fe3a0', near: [250, 60], room: 'kedai', till: [300, 700] },
];
export let shops = [];
export function placeShops() {
  shops = SHOPS.map((s) => {
    const f = city.front(...s.near),
      k = city.kerb(f.x + Math.sin(f.yaw) * 4, f.z + Math.cos(f.yaw) * 4);
    (f.b.sign ||= {})[f.i + ',' + f.k] = signId(s.name.toUpperCase());
    // the workshop is a place on the road, the rest are doors under the five-foot way
    return { ...s, x: s.room ? f.x : k.x, z: s.room ? f.z : k.z, yaw: f.yaw, kerb: k };
  });
  return shops;
}
export const shop = (id) => shops.find((s) => s.id === id);
