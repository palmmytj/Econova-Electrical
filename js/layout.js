// จัดผัง Single Line อัตโนมัติ: เส้นตรงมุมฉากเสมอ ลำดับซ้ายไปขวาตามลำดับในโปรเจกต์
import { kidsOf, rootOf } from './model.js';
export const COL = 118, DROP = 214;
export function layout(p) {
  const at = {}, root = rootOf(p); let deep = 0;
  const width = (n) => (n.type === 'load' ? COL : Math.max(COL * 1.35, kidsOf(p, n.id).reduce((s, k) => s + width(k), 0) + 28));
  const put = (n, x0, y) => { // y = จุดเริ่มสายป้อนของ n
    const w = width(n), end = y + DROP; deep = Math.max(deep, end);
    const a = at[n.id] = { x: x0 + w / 2, y, end, x0, w }; if (n.type === 'load') return;
    let x = x0 + 14; const ks = kidsOf(p, n.id), sum = ks.reduce((s, k) => s + width(k), 0); x += (w - 28 - sum) / 2;
    a.b0 = x0 + 14; a.b1 = x0 + w - 14; for (const k of ks) { put(k, x, end); x += width(k); }
  };
  put(root, 0, 96); return { at, w: width(root), h: deep + 100 };
}
// ตำแหน่งที่ปล่อยเมาส์: ตู้ที่ลึกที่สุดที่ครอบจุดนั้น และลำดับที่จะแทรก
export function dropAt(p, L, id, x, y, banned) {
  let best = null; for (const n of p.nodes) { if (n.type !== 'board' || banned.has(n.id)) continue; const a = L.at[n.id]; if (x >= a.x0 && x <= a.x0 + a.w && y >= a.end - 40 && (!best || a.end > L.at[best.id].end)) best = n; }
  if (!best) return null; const before = kidsOf(p, best.id).filter((k) => k.id !== id).find((k) => L.at[k.id].x > x); return { parent: best.id, before: before?.id ?? null };
}
