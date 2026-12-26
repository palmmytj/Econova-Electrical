// ข้อมูลแบบตู้ วิธีเดินสาย และคลังอุปกรณ์ประกอบไฟฟ้า (โมเดลอยู่ใน models/electrical.js)
// out = ติดตั้งภายนอก, main = ตั้งพื้น, hood = หลังคากันฝน, clear = ฝาใส, leg = ขายกพื้น, cols = ช่องตู้ข้าง
export const ENC = {
  cuplas: { name: 'Consumer unit พลาสติก', use: 'บ้าน ภายในอาคาร', c: 0xf6f6f3, r: 0.35 },
  cusmk: { name: 'Consumer unit ฝาใสสีชา', use: 'บ้าน ภายในอาคาร', c: 0xf3f3ef, r: 0.35, clear: 0x4a3a30 },
  lcsteel: { name: 'Load center เหล็กพ่นสี', use: 'อาคาร ภายใน ติดลอย', c: 0xd9dcd6 },
  lcflush: { name: 'Load center ฝังผนัง', use: 'อาคาร ภายใน ฝังเรียบผนัง', c: 0xe4e6e1, flush: 1 },
  dbwall: { name: 'ตู้ DB เหล็กติดผนัง ฝาทึบ', use: 'โรงงาน ภายใน', c: 0xc9ceca },
  ctrl: { name: 'ตู้คอนโทรลเหล็ก RAL 7035', use: 'ควบคุมเครื่องจักร ภายใน', c: 0xd0d3cd },
  sswall: { name: 'ตู้สแตนเลส 304 ติดผนัง', use: 'อาหาร ยา ใกล้ทะเล', c: 0xc9cfd3, m: 0.85, r: 0.3 },
  poly: { name: 'ตู้พลาสติกกันน้ำ IP65 ฝาใส', use: 'ภายใน ห้องเปียก', c: 0xc7ccca, r: 0.5, clear: 0x9fb6bd },
  exd: { name: 'ตู้กันระเบิด Ex d อะลูมิเนียม', use: 'พื้นที่อันตราย', c: 0x8d9296, m: 0.5, r: 0.5, bolt: 1 },
  mdb: { name: 'ตู้ MDB ตั้งพื้น 1 ช่อง', use: 'ห้องไฟฟ้า ภายใน', c: 0xd9dcd6, main: 1 },
  mdb3: { name: 'ตู้ MDB ตั้งพื้น 3 ช่อง (Form 3b/4)', use: 'ห้องไฟฟ้า ภายใน', c: 0xd9dcd6, main: 1, cols: 2 },
  mcc: { name: 'ตู้ MCC ลิ้นชักถอดได้', use: 'ห้องไฟฟ้า ควบคุมมอเตอร์', c: 0xd2d5cf, main: 1, cols: 2, drw: 1 },
  emdb: { name: 'ตู้ EMDB ไฟฉุกเฉิน สีแดง', use: 'ห้องไฟฟ้า วงจรช่วยชีวิต', c: 0xb3262b, main: 1 },
  outwall: { name: 'ตู้เหล็กกันฝนติดเสา หลังคาลาด', use: 'ภายนอก', c: 0xcfd2cc, out: 1, hood: 1, leg: 0.8 },
  outss: { name: 'ตู้สแตนเลสกันฝน 2 ชั้น', use: 'ภายนอก ใกล้ทะเล', c: 0xc9cfd3, m: 0.85, r: 0.3, out: 1, hood: 1, leg: 0.8 },
  outmdb: { name: 'ตู้ MDB ภายนอก กันฝน ตั้งพื้น', use: 'ภายนอก', c: 0xcfd2cc, main: 1, out: 1, hood: 1 },
  pillar: { name: 'Feeder pillar ตู้ริมทาง', use: 'ภายนอก ไฟถนน จ่ายไฟใต้ดิน', c: 0x4d6a58, main: 1, out: 1, hood: 1 },
  frp: { name: 'ตู้ไฟเบอร์กลาส FRP กันน้ำ IP66', use: 'ภายนอก สารเคมี ทะเล', c: 0xb9bfbb, r: 0.6, out: 1, leg: 0.9 },
  temp: { name: 'ตู้ไฟชั่วคราวหน้างานก่อสร้าง', use: 'ภายนอก เคลื่อนย้ายได้', c: 0xe0a21c, out: 1, hood: 1, leg: 0.45 },
};
// shape: pipe ท่อกลม, box รางสี่เหลี่ยมปิด, tray รางเปิด, clip เกาะผนัง, bury ฝังดิน
export const WAYS = {
  emt: { name: 'ท่อ EMT', use: 'ภายในอาคาร ผนังบาง', shape: 'pipe', c: 0xc3c9ce, m: 0.8, r: 1 },
  imc: { name: 'ท่อ IMC', use: 'ภายนอกและฝังคอนกรีต', shape: 'pipe', c: 0xaeb5ba, m: 0.8, r: 1.08 },
  rsc: { name: 'ท่อ RSC เหล็กหนา', use: 'พื้นที่อันตราย รับแรงกระแทก', shape: 'pipe', c: 0x8f979c, m: 0.8, r: 1.15 },
  pvcw: { name: 'ท่อ PVC ขาว (ร้อยสายไฟ)', use: 'บ้าน เดินลอย', shape: 'pipe', c: 0xf5f5f1, m: 0, r: 1.05 },
  pvcy: { name: 'ท่อ PVC เหลือง', use: 'ฝังผนังและฝังปูน', shape: 'pipe', c: 0xf0c02c, m: 0, r: 1.05 },
  flex: { name: 'ท่ออ่อนโลหะกันน้ำ', use: 'ต่อเข้ามอเตอร์และเครื่องสั่น', shape: 'pipe', c: 0x5c6368, m: 0.1, r: 1.12 },
  hdpe: { name: 'ท่อ HDPE ฝังดิน', use: 'ใต้ดินภายนอกอาคาร', shape: 'bury', c: 0x23272a, m: 0, r: 1.3 },
  bury: { name: 'ฝังดินโดยตรง', use: 'ใต้ดิน ใช้สายที่มีเปลือก', shape: 'bury', bare: 1, c: 0x23272a, m: 0, r: 1 },
  wireway: { name: 'รางเดินสาย Wireway เหล็ก', use: 'ห้องไฟฟ้า โรงงาน', shape: 'box', c: 0xe07b2c, m: 0.1, r: 1 },
  trunk: { name: 'รางครอบสาย PVC (Trunking)', use: 'สำนักงาน เดินลอยผนัง', shape: 'box', c: 0xf6f6f3, m: 0, r: 0.9 },
  busway: { name: 'บัสเวย์ (Busway)', use: 'กระแสสูง อาคารสูง โรงงาน', shape: 'box', c: 0xb9c0c5, m: 0.6, r: 1.5, solid: 1 },
  tray: { name: 'Cable tray เจาะรู', use: 'โรงงาน สายที่มีเปลือก', shape: 'tray', bare: 1, c: 0xb9c1c6, m: 0.8, r: 1 },
  ladder: { name: 'Cable ladder', use: 'สายป้อนหลายเส้น', shape: 'tray', bare: 1, c: 0xaab3b9, m: 0.8, r: 1.15, step: 0.3 },
  mesh: { name: 'รางตะแกรง (Wire mesh)', use: 'Data center สายควบคุม', shape: 'tray', bare: 1, c: 0xcfd5d9, m: 0.85, r: 1, step: 0.1, wire: 1 },
  clip: { name: 'เดินลอยเกาะผนัง (กิ๊บ/แคลมป์)', use: 'บ้าน งานปรับปรุง', shape: 'clip', bare: 1, c: 0xf4f4f0, m: 0, r: 1 },
};
// ตัวคูณพิกัดฝังดิน (ท่อ, ดิน 30°C) เทียบกับร้อยท่อในอากาศ 40°C ประมาณจาก IEC 60364-5-52 วิธี D1 ใช้เฉพาะค่าที่ต่ำกว่า 1
const D_P = { 25: 0.95, 35: 0.91, 50: 0.88, 70: 0.85, 95: 0.83, 120: 0.82, 150: 0.82, 185: 0.82, 240: 0.81, 300: 0.8 }, D_X = { 6: 0.95, 10: 0.9, 16: 0.87, 25: 0.83, 35: 0.81, 50: 0.79, 70: 0.76, 95: 0.74, 120: 0.73, 150: 0.72, 185: 0.72, 240: 0.72, 300: 0.71 };
export const wayFactor = (way, size, t) => (WAYS[way]?.shape === 'bury' ? (t > 80 ? D_X : D_P)[size] ?? 1 : 1);
export const wayOf = (p, n) => (WAYS[n.way] ? n.way : p.building === 'house' ? 'pvcw' : 'emt');
const L = () => globalThis.BLIB?.items ?? {};
export const gearOf = (k) => { const i = L()[k]; return i?.pl ? i : null; };
export const PLACE = { din: 'ใส่ในตู้', door: 'ติดหน้าฝาตู้', wall: 'ติดผนังในวงจร', out: 'วางที่แหล่งจ่าย', mat: 'ลงรายการวัสดุ' };
let cache = null; export const gears = () => (cache?.length ? cache : cache = Object.entries(L()).filter(([, i]) => i.pl).map(([key, i]) => ({ key, name: i.name, alias: i.al ?? '', group: i.gp, pl: i.pl, sym: i.sy })));
// ตัวเพิ่ม/ลด เก็บเป็น [รหัส, จำนวน]
export const addAcc = (o, key, d = 1) => { o.acc ??= []; const a = o.acc.find((q) => q[0] === key); if (a) a[1] = Math.min(99, a[1] + d); else if (d > 0) o.acc.push([key, d]); o.acc = o.acc.filter((q) => q[1] > 0); };
