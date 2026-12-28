// โมเดลวงจรแบบ radial: แหล่งจ่าย -> MDB -> ตู้ย่อย/โหลด
// แก้ทั้งระบบแบบ phasor แยก 3 เฟสและนิวทรัล ไม่มี DOM ในไฟล์นี้ จึงทดสอบด้วย Node ได้
import { SIZES, BREAKERS, WIRES, ampacity, tempFactor, groupFactor, resistance20 } from './electrical.js';
import { ENC, WAYS, wayOf, wayFactor, gearOf } from './gear.js';
import { cleanSig, sigIssues, sigText } from './signal.js';
export { ENC, WAYS, wayOf };

export const KINDS = {
  light:  { name: 'แสงสว่าง', kW: 0.6, pf: 0.95, len: 20, In: 10, curve: 'C' },
  outlet: { name: 'เต้ารับ', kW: 1.8, pf: 0.9, len: 20, In: 16, curve: 'C', rcd: 1 },
  air:    { name: 'แอร์', kW: 1.8, pf: 0.9, len: 15, In: 16, curve: 'C' },
  heater: { name: 'เครื่องทำน้ำอุ่น', kW: 4.5, pf: 1, len: 15, In: 16, curve: 'C', rcd: 1 },
  motor:  { name: 'มอเตอร์', kW: 7.5, pf: 0.85, eff: 0.9, len: 25, In: 10, curve: 'D', phases: 3, k: 1.25, start: 6 },
  ev:     { name: 'EV Charger', kW: 7.36, pf: 1, len: 15, In: 16, curve: 'C', rcd: 2, k: 1, cable: 1.25 },
  pv:     { name: 'โซลาร์เซลล์ (Inverter)', kW: 5, pf: 1, len: 20, In: 16, curve: 'C', k: 1.25 },
  cap:    { name: 'Capacitor bank', kW: 50, pf: 1, len: 5, In: 16, curve: 'C', phases: 3, k: 1.5 },
  spare:  { name: 'เบรกเกอร์สำรอง (ยังไม่มีโหลด)', kW: 0, pf: 1, len: 10, In: 16, curve: 'C' },
  spd:    { name: 'กันไฟกระชาก (SPD)', kW: 0, pf: 1, len: 1, In: 32, curve: 'C' },
  other:  { name: 'โหลดอื่น', kW: 2, pf: 0.9, len: 20, In: 16, curve: 'C' },
};
// อุปกรณ์ในตู้ที่ไม่กินไฟ ไม่มีสายออกไปหาโหลด
export const idle = (n) => n.kind === 'spare' || n.kind === 'spd';
export const RCDS = { none: 'ไม่มี', AC30: 'Type AC 30 mA', A30: 'Type A 30 mA', A30DC: 'Type A 30 mA + ตรวจ DC 6 mA', B30: 'Type B 30 mA', A300S: 'Type A 300 mA หน่วงเวลา' };
const RCD_MA = { AC30: 30, A30: 30, A30DC: 30, B30: 30, A300S: 300 };
export const KAS = [6, 10, 15, 25, 36, 50, 65, 85, 100];
export const METERS = { none: 'ไม่ระบุ', '15(45)': '15(45) A', '30(100)': '30(100) A' };
const METER_LIMIT = { '15(45)': [30, 50], '30(100)': [75, 100] };
export { WIRES };
export const PH = ['L1', 'L2', 'L3'];
const MAG = { B: [3, 5], C: [5, 10], D: [10, 20] };
const VD_MAX = 5, X = 0.08, hotOf = (n) => 1 + 0.00393 * (WIRES[n.wire].t - 20);

const num = (v, d, lo, hi) => { v = Number(v); return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d; };
const pick = (v, list, d) => (list.includes(v) ? v : d);
const str = (v, d, n = 60) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, n) : d);
let seq = 0;
export const uid = () => 'n' + Date.now().toString(36) + (seq++).toString(36);
export const peFor = (s) => (s <= 16 ? s : s <= 35 ? 16 : SIZES.find((q) => q >= s / 2));
const peEv = (s) => (s <= 10 ? s : s <= 35 ? 16 : SIZES.find((q) => q >= s / 2));
const rho = (n) => WIRES[n.wire].al ?? 1, okSize = (n, s) => s >= (WIRES[n.wire].min ?? 0) && s <= (WIRES[n.wire].max ?? 1e4);
const accs = (a) => (Array.isArray(a) ? a : []).filter((q) => Array.isArray(q) && typeof q[0] === 'string' && /^\w{1,24}$/.test(q[0]) && (!globalThis.BLIB || gearOf(q[0]))).slice(0, 40).map((q) => [q[0], Math.round(num(q[1], 1, 1, 99))]);
// กระแสสตาร์ตตามชุดสตาร์ตที่ใส่ในวงจร
export const startX = (n) => Math.min(KINDS[n.kind]?.start ?? 0, ...(n.acc ?? []).map((q) => gearOf(q[0])?.st ?? 99));
const peNeed = (n) => (n.kind === 'ev' ? peEv : peFor)(n.size);

// ข้อมูลจากไฟล์หรือจากคนอื่นต้องผ่านตรงนี้เสมอ
export function normalize(raw) {
  const s = raw?.src ?? {}, phases = s.phases === 1 ? 1 : 3;
  const p = { v: 1, name: str(raw?.name, 'โปรเจกต์ใหม่', 120), building: pick(raw?.building, ['house', 'public', 'factory', 'other'], 'other'),
    src: { kind: pick(s.kind, ['utility', 'transformer'], 'utility'), phases, volts: phases === 1 ? num(s.volts, 230, 200, 260) : num(s.volts, 400, 200, 690),
      kVA: num(s.kVA, 500, 10, 5000), z: num(s.z, 4, 1, 15), kA: num(s.kA, phases === 1 ? 6 : 10, 0.2, 100),
      earth: pick(s.earth, ['TN', 'TT'], 'TN'), RA: num(s.RA, 5, 0.1, 1000), RB: num(s.RB, 5, 0.1, 1000), meter: pick(s.meter, Object.keys(METERS), 'none'), gen: num(s.gen, 0, 0, 5000), acc: accs(s.acc) }, nodes: [] };
  if (p.src.kind === 'transformer' && p.src.phases === 1) { p.src.phases = 3; p.src.volts = 400; }
  const list = (Array.isArray(raw?.nodes) ? raw.nodes : []).slice(0, 400), ids = new Set(), one = (n, i) => {
    const type = n?.type === 'board' ? 'board' : 'load', kind = pick(n?.kind, Object.keys(KINDS), 'other'), K = KINDS[kind];
    const id = typeof n?.id === 'string' && /^[\w-]{1,40}$/.test(n.id) && !ids.has(n.id) ? n.id : uid(); ids.add(id);
    return { id, type, parent: typeof n?.parent === 'string' ? n.parent : null, name: str(n?.name, type === 'board' ? `DB${i}` : K.name),
      ...(type === 'load' ? { kind, model: typeof n?.model === 'string' && /^\w{1,24}$/.test(n.model) ? n.model : '', kW: K.kW === 0 ? 0 : num(n?.kW || undefined, K.kW, 0.001, 5000), qty: Math.round(num(n?.qty, 1, 1, 200)), pf: num(n?.pf, K.pf, 0.1, 1), eff: num(n?.eff, K.eff ?? 1, 0.1, 1) } : { df: num(n?.df, 1, 0.1, 1) }),
      phases: n?.phases === 1 ? 1 : n?.phases === 3 ? 3 : type === 'board' ? p.src.phases : K.phases ?? 1, ph: pick(n?.ph, [0, 1, 2], 0),
      In: pick(Number(n?.In), BREAKERS, type === 'board' ? 63 : K.In), curve: pick(n?.curve, ['B', 'C', 'D'], K.curve), kA: pick(Number(n?.kA), KAS, 6), rcd: pick(n?.rcd, Object.keys(RCDS), 'none'),
      size: pick(Number(n?.size), SIZES, 2.5), runs: Math.round(num(n?.runs, 1, 1, 8)), pe: pick(Number(n?.pe), SIZES, 2.5), wire: pick(n?.wire, Object.keys(WIRES), 'IEC01'),
      aB: n?.aB !== false, aC: n?.aC !== false, aT: n?.aT !== false, pos: Number.isInteger(n?.pos) && n.pos >= 0 && n.pos < 400 ? n.pos : null, len: num(n?.len, type === 'board' ? 20 : K.len, 0.5, 5000), way: pick(n?.way, Object.keys(WAYS), ''), np: n?.np === true, acc: accs(n?.acc), ...(type === 'board' ? { enc: pick(n?.enc, Object.keys(ENC), '') } : {}), amb: num(n?.amb, 40, 10, 60), grp: Math.round(num(n?.grp, 1, 1, 9)) };
  };
  p.nodes = list.map(one);
  let root = p.nodes.find((n) => n.type === 'board' && !p.nodes.some((q) => q.id === n.parent));
  if (!root) { root = one({ type: 'board', name: 'MDB', len: 10, In: 63, kA: 10, size: 25, pe: 16 }, 0); p.nodes.unshift(root); }
  root.parent = null; root.phases = p.src.phases;
  const by = new Map(p.nodes.map((n) => [n.id, n]));
  for (const n of p.nodes) if (n !== root && by.get(n.parent)?.type !== 'board') n.parent = root.id;
  for (const n of p.nodes) { const seen = new Set(); let q = n; while (q && q !== root) { if (seen.has(q.id)) { n.parent = root.id; break; } seen.add(q.id); q = by.get(q.parent); } }
  const sig = raw?.sig ? cleanSig(raw.sig, p.nodes) : null; if (sig) p.sig = sig; return p;
}
export const blank = () => normalize({ name: 'โปรเจกต์ใหม่' });
export const clone = (p) => JSON.parse(JSON.stringify(p));
export const rootOf = (p) => p.nodes.find((n) => !n.parent);
export const kidsOf = (p, id) => p.nodes.filter((n) => n.parent === id);
export const pathOf = (p, id) => { const o = []; let n = p.nodes.find((q) => q.id === id); while (n) { o.push(n); n = p.nodes.find((q) => q.id === n.parent); } return o; };
export const treeOf = (p, id) => [id, ...kidsOf(p, id).flatMap((k) => treeOf(p, k.id))];

// ---------- เวลาปลดวงจร (ค่าช้าสุดโดยประมาณตามรูปแบบ IEC 60898 / 60947-2) ----------
export function tripTime(In, curve, amps) {
  const m = amps / In, big = In > 125, hold = big ? 1.05 : 1.13, conv = big ? 1.3 : 1.45, T = In > 63 ? 7200 : 3600;
  if (m >= MAG[curve][1]) return 0.1;
  if (m < conv) return Infinity; // ระหว่าง hold ถึง conv อาจตัดหรือไม่ตัดก็ได้
  if (m >= 2.55) return 60 * (2.55 / m) ** 2;
  return Math.exp(Math.log(T) + (Math.log(60) - Math.log(T)) * (Math.log(m / conv) / Math.log(2.55 / conv)));
}
export const mayTrip = (In, amps) => amps / In > (In > 125 ? 1.05 : 1.13);
export function rcdTime(rcd, mA) {
  const d = RCD_MA[rcd]; if (!d || mA < d) return Infinity;
  if (rcd === 'A300S') return mA >= 5 * d ? 0.15 : mA >= 2 * d ? 0.2 : 0.5;
  return mA >= 5 * d ? 0.04 : mA >= 2 * d ? 0.15 : 0.3;
}

// ---------- แก้วงจร ----------
// opt.pv = คิดกำลังจากโซลาร์ด้วย (ใช้ดูการทำงาน ไม่ใช้เลือกขนาดสายเมน)
export function solve(p, opt = {}) {
  const R = {}, src = p.src, U0 = src.phases === 1 ? src.volts : src.volts === 400 ? 230 : src.volts / Math.sqrt(3);
  const by = new Map(p.nodes.map((n) => [n.id, n])), kids = new Map(p.nodes.map((n) => [n.id, []]));
  for (const n of p.nodes) if (n.parent) kids.get(n.parent).push(n);
  const zsrc = src.kind === 'transformer' ? U0 / (1.1 * src.kVA * 1000 / (Math.sqrt(3) * src.volts) * 100 / src.z) : U0 / (src.kA * 1000);
  const root = rootOf(p);
  const down = (n, up) => { // up = เฟสที่ตู้ต้นทางมีให้
    const one = up.n === 1 || n.phases === 1, r = R[n.id] = { phases: one ? 1 : 3, ph: up.n === 1 ? up.ph : one ? n.ph : null, bad: up.n === 1 && n.phases === 3 };
    let I = [[0, 0], [0, 0], [0, 0]], kW = 0;
    if (n.type === 'load') {
      kW = n.kW * n.qty / n.eff; const a = kW * 1000 / ((one ? 1 : 3) * U0 * n.pf), lag = Math.acos(n.pf);
      for (const k of one ? [r.ph] : [0, 1, 2]) { const t = -k * 2 * Math.PI / 3 + (n.kind === 'cap' ? Math.PI / 2 : n.kind === 'pv' ? Math.PI : -lag); I[k] = [a * Math.cos(t), a * Math.sin(t)]; }
      if (n.kind === 'cap') kW = 0; if (n.kind === 'pv') kW = -kW;
    } else for (const c of kids.get(n.id)) { const q = down(c, { n: r.phases, ph: r.ph }); if (c.kind === 'pv' && !opt.pv) continue; const d = c.kind === 'pv' || c.kind === 'cap' ? 1 : n.df; q.I.forEach((v, k) => { I[k][0] += v[0] * d; I[k][1] += v[1] * d; }); kW += q.kW * d; }
    const A = I.map((v) => Math.hypot(...v)), Ib = Math.max(...A), kVA = A.reduce((s, x) => s + x, 0) * U0 / 1000;
    return Object.assign(r, { I, A, Ib, kW, kVA, pf: kVA > 0 ? Math.max(-1, Math.min(1, kW / kVA)) : 1, neutral: one ? Ib : Math.hypot(I[0][0] + I[1][0] + I[2][0], I[0][1] + I[1][1] + I[2][1]) });
  };
  if (root) down(root, { n: src.phases, ph: src.phases === 1 ? 0 : null });
  const go = (n, z) => {
    const r = R[n.id], one = r.phases === 1, km = n.len / 1000 / n.runs, r20 = resistance20(n.size) * rho(n) * km, hot = hotOf(n), x = X * km, rpe = resistance20(n.pe) * km;
    r.Iz = ampacity(n.size, one ? 2 : 3, n.wire) * tempFactor(n.amb, WIRES[n.wire].t) * groupFactor(n.grp) * wayFactor(wayOf(p, n), n.size, WIRES[n.wire].t) * n.runs;
    // ส่วนจริงและส่วนรีแอกทีฟของแต่ละเฟส ใช้เฟสที่ตกมากสุด
    const vk = (one ? [r.ph] : [0, 1, 2]).map((k) => { const t = k * 2 * Math.PI / 3, c = Math.cos(t), s = Math.sin(t), [a, b] = r.I[k]; return [a * c - b * s, -(a * s + b * c)]; });
    r.vk = vk; r.vm = (one ? 2 : 1) / U0 * 100; r.vd = r.vm * Math.max(...vk.map(([a, b]) => a * r20 * hot + b * x));
    r.cum = z.cum + r.vd; r.volts = U0 * (1 - r.cum / 100);
    r.ikStart = U0 / (one ? Math.hypot(z.lr, z.lx) : Math.hypot(z.r, z.x));
    const e = { r: z.r + r20, x: z.x + x, lr: z.lr + 2 * r20, lx: z.lx + 2 * x, er: z.er + (r20 + rpe) * hot, ex: z.ex + 2 * x, cum: r.cum };
    r.ikEnd = U0 / (one ? Math.hypot(e.lr, e.lx) : Math.hypot(e.r, e.x)); r.Zs = Math.hypot(e.er, e.ex);
    r.ifault = src.earth === 'TT' ? U0 / (src.RA + src.RB) : 0.9 * U0 / r.Zs;
    r.tMcb = tripTime(n.In, n.curve, r.ifault); r.tEarth = Math.min(r.tMcb, rcdTime(n.rcd, r.ifault * 1000));
    for (const c of kids.get(n.id)) go(c, e);
  };
  if (root) go(root, { r: 0, x: zsrc, lr: 0, lx: zsrc, er: 0, ex: zsrc, cum: 0 });
  return { R, U0, by, kids, root, srcFault: U0 / zsrc };
}

// ---------- ตรวจข้อกำหนด ----------
// sev: fail = ผิดหลักวิศวกรรมหรือข้อกำหนดที่ยืนยันแล้ว, warn = ควรแก้, verify = ต้องเทียบต้นฉบับ/ผู้ผลิต, info
const f1 = (x) => (x >= 100 ? Math.round(x).toLocaleString('en-US') : String(+x.toFixed(x < 10 ? 2 : 1)));
export const fmt = f1;
export const powerText = (n) => { if (idle(n)) return n.kind === 'spd' ? 'ไม่กินไฟ' : 'ไม่มีโหลด'; const u = n.kind === 'cap' ? 'kvar' : 'kW'; return `${n.qty > 1 ? n.qty + '×' : ''}${n.kW < 1 && u === 'kW' ? f1(n.kW * 1000) + ' W' : f1(n.kW) + ' ' + u}`; };
export const sizeText = (n) => `${n.runs > 1 ? n.runs + '×' : ''}${n.size}`;
// จำนวนตัวนำต่อชุด ไม่รวมสายดิน: Heater แบบเดลตาและมอเตอร์ไม่ใช้นิวทรัล
export const coresOf = (n, phases) => (phases === 1 ? 2 : n.kind === 'motor' || n.kind === 'cap' || n.model === 'e_ducth' ? 3 : 4);
export const wireShort = (n) => (n.wire === 'IEC01' ? 'THW (IEC01)' : n.wire);
export const cableText = (n) => `${n.wire} ${sizeText(n)}`;
export function check(p, S = solve(p)) {
  const F = [], R = S.R, src = p.src, EV = 'กฟภ. MPESTD-001:2563';
  const add = (id, n, area, sev, title, why, fix, source, conf, auto = false) => F.push({ id: id + ':' + (n?.id ?? 'src'), node: n?.id ?? null, area, sev, title, why, fix, source, conf, auto });
  const IEC = 'หลักการ IEC 60364';
  for (const n of p.nodes) {
    const r = R[n.id], K = KINDS[n.kind], nm = n.name; if (!r) continue;
    if (r.bad) add('phase', n, 'load', 'fail', `${nm}: โหลด 3 เฟสต่ออยู่กับตู้ 1 เฟส`, 'ตู้ต้นทางมีไฟเฟสเดียว โหลดนี้จึงทำงานไม่ได้', 'ย้ายไปต่อกับตู้ 3 เฟส หรือเปลี่ยนโหลดเป็น 1 เฟส', IEC, 'C');
    if (r.Ib > n.In * 1.0001) add('ib', n, 'load', 'fail', `${nm}: กระแสโหลดเกินพิกัดเบรกเกอร์`, `Ib = ${f1(r.Ib)} A มากกว่า In = ${n.In} A`, 'เพิ่มพิกัดเบรกเกอร์พร้อมสาย หรือแบ่งโหลดเป็นหลายวงจร', IEC + ' Ib ≤ In', 'C', true);
    if (idle(n)) { if (r.ikStart > n.kA * 1000) add('ka', n, 'prot', 'fail', `${nm}: พิกัดตัดลัดวงจรไม่พอ`, `กระแสลัดวงจรที่เบรกเกอร์ ${f1(r.ikStart / 1000)} kA มากกว่าพิกัด ${n.kA} kA`, 'ใช้เบรกเกอร์ที่มี kA สูงขึ้น', IEC + ' ส่วนลัดวงจร', 'C', true); continue; }
    if (n.In > r.Iz * 1.0001) add('iz', n, 'load', 'fail', `${nm}: สายเล็กกว่าพิกัดเบรกเกอร์`, `In = ${n.In} A มากกว่า Iz = ${f1(r.Iz)} A (สาย ${sizeText(n)} mm²) สายอาจร้อนเกินก่อนเบรกเกอร์ตัด`, 'เพิ่มขนาดสาย หรือลดเบรกเกอร์ถ้าโหลดยอมให้ลดได้', IEC + ' In ≤ Iz', 'C', true);
    if (r.cum > VD_MAX && (n.type === 'load' || !S.kids.get(n.id).length)) add('vd', n, 'load', 'warn', `${nm}: แรงดันตกมาก`, `ตกรวมจากต้นทาง ${f1(r.cum)}% (เกณฑ์ตั้งต้น ${VD_MAX}%) เหลือราว ${Math.round(r.volts)} V ที่โหลด`, 'เพิ่มขนาดสาย ลดระยะ หรือย้ายตู้เข้าใกล้โหลด', 'ค่าออกแบบตั้งต้น ต้องตรวจ วสท. 022001-22', 'C', true);
    if (r.ikStart > n.kA * 1000) add('ka', n, 'prot', 'fail', `${nm}: พิกัดตัดลัดวงจรไม่พอ`, `กระแสลัดวงจรที่เบรกเกอร์ ${f1(r.ikStart / 1000)} kA มากกว่าพิกัด ${n.kA} kA เบรกเกอร์อาจเสียหายขณะตัด`, 'ใช้เบรกเกอร์ที่มี kA สูงขึ้น', IEC + ' ส่วนลัดวงจร', 'C', true);
    if (n.type === 'load' && K.k > 1 && n.In < r.Ib * K.k && n.In >= r.Ib) add('mot', n, 'prot', 'warn', `${nm}: เผื่อกระแสมอเตอร์น้อย`, `In = ${n.In} A แต่ 1.25 × ${f1(r.Ib)} = ${f1(1.25 * r.Ib)} A`, 'เพิ่มเบรกเกอร์และสาย แล้วตั้งโอเวอร์โหลดรีเลย์ตามกระแสพิกัด', 'ค่าออกแบบทั่วไป ต้องตรวจ วสท. ตาราง 6-3', 'C', true);
    const sx = startX(n); if (n.type === 'load' && K.start && sx * r.Ib >= MAG[n.curve][0] * n.In) add('start', n, 'prot', 'warn', `${nm}: เบรกเกอร์อาจทริปตอนสตาร์ต`, `กระแสสตาร์ตราว ${sx} เท่า = ${f1(sx * r.Ib)} A ถึงช่วงปลดทันทีของ Curve ${n.curve} (เริ่มที่ ${MAG[n.curve][0] * n.In} A)`, 'ใช้ Curve D หรือใช้ Star-Delta, Soft starter, VSD', 'กระแสสตาร์ต 6 เท่าเป็นค่าสมมติ ให้ดู nameplate', 'C', true);
    if (n.kind === 'pv' && r.phases === 1 && n.kW > 5) add('pv1', n, 'law', 'verify', `${nm}: โซลาร์ 1 เฟสเกิน 5 kW`, `${f1(n.kW)} kW`, 'ตรวจเพดานต่อเฟสกับการไฟฟ้า หรือใช้ Inverter 3 เฟส', 'ระเบียบ กฟน./กฟภ. ยังไม่ได้เทียบต้นฉบับ', 'C');
    const lim = n.type === 'load' ? 0.4 : 5, parentRcd = pathOf(p, n.parent).some((q) => rcdTime(q.rcd, r.ifault * 1000) <= lim);
    if (r.tEarth > lim && !parentRcd) add('zs', n, 'earth', 'fail', `${nm}: ไฟรั่วลงโครงแล้วตัดไม่ทัน`, `กระแสลัดลงดินราว ${f1(r.ifault)} A เบรกเกอร์ ${n.curve}${n.In} ใช้เวลา ${r.tMcb === Infinity ? 'นานมากหรือไม่ตัด' : 'ถึง ' + f1(r.tMcb) + ' วินาที'} แต่ต้องการไม่เกิน ${lim} วินาที`, src.earth === 'TT' ? 'ระบบ TT ต้องพึ่ง RCD ให้ติดตั้งที่วงจรนี้' : 'เพิ่ม RCD หรือเพิ่มขนาดสายเฟสและสายดินให้กระแสลัดลงดินสูงขึ้น', 'หลักการ IEC 60364-4-41', 'C', true);
    if (n.pe < peNeed(n)) add('pe', n, 'earth', n.kind === 'ev' ? 'fail' : 'warn', `${nm}: สายดินเล็ก`, `สายดิน ${n.pe} mm² ขณะที่สายเฟส ${n.size} mm² ควรใช้ ${peNeed(n)} mm²`, 'เพิ่มขนาดสายดิน', n.kind === 'ev' ? EV + ' ข้อ 4.4' : 'หลักการ IEC 60364-5-54 ต้องตรวจ วสท. ตาราง 4-2', n.kind === 'ev' ? 'A' : 'C', true);
    if (n.type === 'load' && K.rcd === 1 && !pathOf(p, n.id).some((q) => RCD_MA[q.rcd] === 30)) add('rcd', n, 'earth', 'warn', `${nm}: ควรมีเครื่องตัดไฟรั่ว 30 mA`, 'วงจรที่คนสัมผัสบ่อยหรืออยู่ใกล้น้ำ เบรกเกอร์ธรรมดาไม่ตัดกระแสที่ไหลผ่านร่างกาย', 'ใส่ RCD 30 mA ที่วงจรนี้', 'แนวปฏิบัติ IEC ต้องตรวจ วสท. 022001-22', 'C', true);
    if (n.kind === 'ev') {
      if (n.rcd !== 'B30' && n.rcd !== 'A30DC') add('evr', n, 'earth', 'fail', `${nm}: ชนิด RCD ไม่ตรงกับ EV`, `ใช้ ${RCDS[n.rcd]} อยู่ ไฟรั่วกระแสตรงอาจทำให้ RCD ทั่วไปไม่ทำงาน`, 'ใช้ Type B 30 mA หรือ Type A ร่วมกับอุปกรณ์ตรวจ DC 6 mA (เว้นแต่มีการแยกทางไฟฟ้า)', EV + ' ข้อ 3.1', 'A', true);
      if (n.qty > 1) add('evq', n, 'law', 'fail', `${nm}: 1 วงจรจ่าย EV ได้ 1 เครื่อง`, `ตอนนี้ ${n.qty} เครื่องอยู่ในวงจรเดียว`, 'แยกเป็นวงจรละเครื่อง', EV + ' ข้อ 3.3', 'A', true);
      if (r.Iz < 1.25 * r.Ib) add('evc', n, 'load', 'fail', `${nm}: สาย EV ต้องเผื่อ 125%`, `Iz = ${f1(r.Iz)} A แต่ 1.25 × ${f1(r.Ib)} = ${f1(1.25 * r.Ib)} A`, 'เพิ่มขนาดสาย', EV + ' ข้อ 3.4', 'A', true);
      const up = pathOf(p, n.parent).find((q) => q.rcd !== 'none' && q.rcd !== 'B30'); if (up && n.rcd === 'B30') add('evb', n, 'earth', 'fail', `${nm}: RCD Type B อยู่ใต้ RCD ชนิดอื่น`, `${up.name} มี ${RCDS[up.rcd]} อยู่ต้นทาง กระแสรั่ว DC อาจทำให้ตัวต้นทางไม่ทำงาน`, `แยกวงจร EV ไปต่อก่อน RCD ของ ${up.name}`, EV + ' ข้อ 3.1', 'A');
    }
    const way = wayOf(p, n), W1 = WAYS[way]; if (!okSize(n, n.size)) add('wsz', n, 'load', 'fail', `${nm}: ไม่มีสาย ${WIRES[n.wire].name} ขนาด ${n.size} mm²`, `ชนิดนี้ใช้ได้ช่วง ${WIRES[n.wire].min ?? 1.5} ถึง ${WIRES[n.wire].max ?? 300} mm²`, 'เปลี่ยนขนาดหรือชนิดสาย', 'ช่วงขนาดที่ผลิตทั่วไป', 'C', true);
    if ((n.wire === 'IEC01' || n.wire === 'THWA') && W1.bare) add('way', n, 'law', 'warn', `${nm}: สายไม่มีเปลือกใช้กับ ${W1.name} ไม่เหมาะ`, `${WIRES[n.wire].name} มีแค่ฉนวน ควรร้อยท่อหรือใช้รางปิด`, 'เปลี่ยนเป็นสายมีเปลือก เช่น NYY หรือ CV หรือเปลี่ยนวิธีเดินสาย', 'แนวปฏิบัติทั่วไป ต้องตรวจ วสท. บทที่ 5', 'C', true);
    if (n.wire === 'VAF' && W1.shape === 'bury') add('way', n, 'law', 'warn', `${nm}: ห้ามฝังสาย VAF`, 'เปลือกสายแบนไม่ได้ออกแบบให้รับความชื้นและแรงกดในดิน', 'ใช้ NYY หรือ CV', 'แนวปฏิบัติทั่วไป ต้องตรวจ วสท. บทที่ 5', 'C', true);
    if (LIFE.test(n.model ?? '') && n.wire !== 'FRC' && n.wire !== 'MI') add('frc', n, 'law', 'verify', `${nm}: อาจต้องใช้สายทนไฟ`, `ตอนนี้ใช้ ${WIRES[n.wire].name} กับวงจรที่ต้องทำงานตอนเพลิงไหม้`, 'เปลี่ยนเป็น FRC หรือเปิดให้ระบบเลือกชนิดสาย', 'ต้องตรวจ วสท. บทที่ 12', 'C', true);
    if (n.type === 'board') {
      const rw = raceway(p, S, n.id); if (rw.on && rw.box && rw.live > 30) add('rw', n, 'load', 'verify', `${nm}: สายในรางเดียวกัน ${rw.live} เส้น`, `รวม ${rw.n} วงจรลง ${racewayText(rw)} ถ้าตัวนำที่มีกระแสเกิน 30 เส้นอาจต้องลดพิกัดกระแส`, 'แยกเป็น 2 ราง หรือใส่จำนวนวงจรในช่อง "วงจรในท่อเดียวกัน" ให้ระบบลดพิกัด', 'เกณฑ์ 30 เส้นและพื้นที่ 20% ต้องตรวจ วสท. บทที่ 5', 'C');
      const kids = S.kids.get(n.id), big = kids.filter((k) => k.In >= n.In);
      if (big.length) add('sel', n, 'prot', 'warn', `${nm}: เบรกเกอร์ลูกไม่เล็กกว่าตัวเมน`, `เมน ${n.In} A แต่ ${big.slice(0, 3).map((k) => `${k.name} ${k.In} A`).join(', ')} ตัวเมนอาจตัดก่อนจนดับทั้งตู้`, 'จัดพิกัดให้ตัวต้นทางใหญ่กว่า แล้วตรวจตาราง selectivity ของผู้ผลิต', 'หลักการประสานการป้องกัน', 'C', true);
      const hot = kids.filter((k) => !idle(k) && R[k.id].ikStart * Math.sqrt(0.02) / WIRES[k.wire].k > k.size * k.runs); if (hot.length) add('i2t', n, 'prot', 'verify', `${nm}: ต้องเช็กสายทนลัดวงจร ${hot.length} วงจร`, `ที่ ${f1(R[hot[0].id].ikStart / 1000)} kA หากตัดใน 0.02 วินาที สายเล็กสุดที่ทนได้คือราว ${f1(R[hot[0].id].ikStart * Math.sqrt(0.02) / WIRES[hot[0].wire].k)} mm² เบรกเกอร์แบบจำกัดกระแสมักปล่อยพลังงานน้อยกว่านี้`, 'เทียบค่า I²t ของเบรกเกอร์จากผู้ผลิตกับ k²S² ของสาย', 'สูตร adiabatic k = 115 (PVC) หรือ 143 (XLPE)', 'C');
      if (r.phases === 3 && r.Ib > 5) { const av = (r.A[0] + r.A[1] + r.A[2]) / 3, u = (r.Ib - av) / av * 100; if (u > 20) { // บอกให้แก้เฉพาะเมื่อสลับเฟสแล้วดีขึ้นจริง
          const q = clone(p); balance(q); const z = solve(q).R[n.id], zv = (z.A[0] + z.A[1] + z.A[2]) / 3, best = (z.Ib - zv) / zv * 100, can = best < u - 2, now = `L1 ${f1(r.A[0])} / L2 ${f1(r.A[1])} / L3 ${f1(r.A[2])} A นิวทรัล ${f1(r.neutral)} A`;
          add('bal', n, 'load', can ? 'warn' : 'info', `${nm}: โหลดไม่สมดุลเฟส ${Math.round(u)}%`, can ? now : now + ' จำนวนหรือขนาดวงจรแบ่งสามเฟสไม่ลงตัว สลับเฟสแล้วไม่ดีขึ้น', can ? 'ย้ายวงจร 1 เฟสไปเฟสที่ว่างกว่า' : 'ยอมรับได้ถ้ากระแสไม่เกินพิกัด หรือแบ่งโหลดเป็นวงจรย่อยลง', 'ค่าออกแบบตั้งต้น 20%', 'C', can); } }
    }
  }
  const root = S.root, rr = R[root?.id];
  if (rr) {
    if (src.kind === 'transformer') {
      if (rr.kVA > src.kVA) add('tx', null, 'load', 'fail', 'หม้อแปลงรับโหลดเกินพิกัด', `โหลดหลังดีมานด์ ${f1(rr.kVA)} kVA มากกว่า ${src.kVA} kVA`, 'เพิ่มขนาดหม้อแปลง หรือลดโหลดพร้อมกัน', 'พิกัดหม้อแปลง', 'C');
      const fl = src.kVA * 1000 / (Math.sqrt(3) * src.volts); if (root.In > 1.25 * fl) add('txp', root, 'prot', 'verify', 'เมนเบรกเกอร์ใหญ่กว่าหม้อแปลงมาก', `เมน ${root.In} A แต่กระแสพิกัดหม้อแปลง ${f1(fl)} A`, 'ตรวจการป้องกันโหลดเกินของหม้อแปลง', 'ต้องตรวจ วสท. ตาราง 6-5', 'C');
    } else add('src', null, 'prot', 'verify', 'กระแสลัดวงจรจากการไฟฟ้าเป็นค่าที่กรอก', `ใช้ ${src.kA} kA ในการเลือก kA ของเบรกเกอร์`, 'ขอค่าจริงจาก กฟน. หรือ กฟภ. แล้วแก้ที่แหล่งจ่าย', 'ข้อมูลหน้างาน', 'C');
    const M = METER_LIMIT[src.meter];
    if (M && rr.Ib > M[0]) add('ml', null, 'law', 'verify', 'โหลดเกินที่มิเตอร์รองรับ', `โหลด ${f1(rr.Ib)} A แต่มิเตอร์ ${src.meter} รองรับราว ${M[0]} A`, 'ขอเพิ่มขนาดมิเตอร์', 'แหล่งรอง ต้องตรวจ วสท. ตาราง 3-4/3-5', 'B');
    if (M && root.In > M[1]) add('mb', root, 'law', 'verify', 'เมนเบรกเกอร์ใหญ่เกินมิเตอร์', `เมน ${root.In} A แต่มิเตอร์ ${src.meter} ใช้เมนได้ถึงราว ${M[1]} A`, 'ลดเมน หรือขอเพิ่มขนาดมิเตอร์', 'แหล่งรอง ต้องตรวจ วสท. ตาราง 3-4/3-5', 'B');
    const pv = p.nodes.filter((n) => n.kind === 'pv').reduce((s, n) => s + n.kW * n.qty, 0);
    if (pv) { const st = 'สื่อรายงานประกาศ กกพ. มีผล 4 เม.ย. 2568';
      add('pvl', null, 'law', 'verify', `ใบอนุญาตโซลาร์ ${f1(pv)} kW`, pv >= 1000 ? 'ถึง 1,000 kVA ต้องขอใบอนุญาตผลิตไฟฟ้า' : pv >= 200 ? 'ยกเว้นใบอนุญาตผลิต แต่ต้องแจ้ง และต้องมี พค.2' : 'ยกเว้นใบอนุญาตผลิต แต่ต้องแจ้ง', 'ยื่นขอขนานไฟกับการไฟฟ้า และตรวจประกาศล่าสุดของ กกพ.', st, 'B');
      if (pv > 5) add('pvx', null, 'law', 'verify', 'โซลาร์เกิน 5 kW ต้องดูเรื่องกันไฟย้อน', `รวม ${f1(pv)} kW`, 'ตรวจข้อกำหนดอุปกรณ์กันไฟย้อนและบัญชี Inverter ที่รับรอง', 'แหล่งรอง ต้องตรวจกับ กฟน./กฟภ.', 'B');
      const q = solve(p, { pv: true }).R[root.id]; if (q.kW < 0) add('pvb', null, 'load', 'verify', 'ช่วงแดดจัดไฟไหลย้อนออกระบบ', `ผลิตเกินโหลดราว ${f1(-q.kW)} kW`, 'ตั้งจำกัดการส่งออก หรือยื่นขายไฟ', 'ผลคำนวณตามค่าที่กรอก', 'C'); }
    if (src.gen && rr.kVA > src.gen) add('gen', null, 'load', 'fail', 'เครื่องปั่นไฟรับโหลดทั้งหมดไม่ได้', `โหลด ${f1(rr.kVA)} kVA มากกว่าเครื่องปั่นไฟ ${f1(src.gen)} kVA`, 'เพิ่มขนาดเครื่อง หรือแยกตู้ฉุกเฉินให้จ่ายเฉพาะโหลดสำคัญ', 'พิกัดเครื่องปั่นไฟ', 'C');
    if (src.phases === 3 && rr.kVA > 30 && rr.pf < 0.85) add('pf', null, 'load', 'verify', `ตัวประกอบกำลังต่ำ ${rr.pf.toFixed(2)}`, `กำลังรีแอกทีฟราว ${f1(Math.sqrt(rr.kVA ** 2 - rr.kW ** 2))} kvar`, 'พิจารณาติด Capacitor bank และตรวจฮาร์มอนิกก่อน', 'เกณฑ์ค่าปรับ kvar ต้องดูอัตราค่าไฟปัจจุบัน', 'C');
    const cv = p.nodes.filter((n) => WIRES[n.wire].t === 90); if (cv.length) add('t90', null, 'load', 'verify', `สาย 90°C ต้องดูพิกัดขั้วต่อ ${cv.length} วงจร`, 'พิกัดกระแสคิดที่ตัวนำ 90°C แต่ขั้วเบรกเกอร์และอุปกรณ์จำนวนมากรับได้ 70 หรือ 75°C', 'เช็กพิกัดอุณหภูมิขั้วต่อจากผู้ผลิต ถ้ารับไม่ถึงให้เพิ่มขนาดสาย', 'หลักการติดตั้งสาย XLPE', 'C');
    const total = p.nodes.filter((n) => n.type === 'load' && n.kind !== 'pv' && n.kind !== 'cap').reduce((s, n) => s + R[n.id].kVA, 0), size = src.kind === 'transformer' ? src.kVA : total, need = p.building === 'public' ? 200 : 300;
    const mot = p.nodes.filter((n) => n.kind === 'motor').reduce((s, n) => s + n.kW * n.qty, 0);
    if (size >= need || mot >= 7.5) add('eng', null, 'law', 'info', 'งานออกแบบนี้เข้าเกณฑ์วิศวกรรมควบคุม', size >= need ? `ระบบราว ${f1(size)} kVA ถึงเกณฑ์ ${need} kVA` : `เครื่องจักรกลไฟฟ้ารวม ${f1(mot)} kW ถึงเกณฑ์ 7.5 kW`, 'ให้ผู้มีใบอนุญาตประกอบวิชาชีพวิศวกรรมควบคุมเป็นผู้ออกแบบและลงนาม', 'กฎกระทรวงวิศวกรรมควบคุม พ.ศ. 2565 ข้อ 9(1)(ค)', 'A');
    if (p.nodes.some((n) => n.type === 'load' && !idle(n))) add('amp', null, 'law', 'verify', 'พิกัดกระแสสายเป็นค่าประมาณ', 'คำนวณจาก IEC วิธี B1/B2 เดินร้อยท่อในอากาศ ฐาน 40°C ตรงกับตาราง วสท. เฉพาะจุดที่ตรวจพบ', 'เทียบกับ วสท. ตาราง 5-20 (PVC) และ 5-27 (XLPE) ก่อนใช้งานจริง', 'IEC 60364-5-52', 'C');
  }
  for (const q of sigIssues(p)) add('sigd:' + q.term, p.nodes.find((n) => n.id === q.board) ?? null, 'law', 'warn', `ขั้วสัญญาณ ${q.term} ถูกใช้ ${q.cabs.length} เส้น`, q.cabs.map((c) => c.name).join(', '), 'แก้ชื่อขั้วในหน้าสายสัญญาณ', 'ผังขั้วในโปรเจกต์นี้', 'C');
  const held = (p.sig?.cab ?? []).filter((c) => c.hold); if (held.length) add('sigh', null, 'law', 'verify', `สายสัญญาณที่พักไว้ ${held.length} เส้น`, held.map((c) => `${p.sig.eq.find((e) => e.id === c.eq).name} ${c.name}`).join(', '), 'ยืนยันชนิดสัญญาณหรือรุ่นอุปกรณ์ก่อนต่อ', 'ผังขั้วในโปรเจกต์นี้', 'C');
  const o = { fail: 0, warn: 1, verify: 2, info: 3 }; return F.sort((a, b) => o[a.sev] - o[b.sev]);
}
export const AREAS = { load: 'โหลดและสาย', prot: 'ลัดวงจรและการป้องกัน', earth: 'สายดินและไฟดูด', law: 'กฎหมายและเอกสาร' };
export function score(F) {
  const one = (a) => Math.max(0, 100 - F.filter((x) => x.area === a).reduce((s, x) => s + ({ fail: 25, warn: 8, verify: 2, info: 0 })[x.sev], 0));
  const areas = Object.fromEntries(Object.keys(AREAS).map((a) => [a, one(a)])); return { areas, total: Math.round(Object.values(areas).reduce((s, x) => s + x, 0) / 4) };
}

// ---------- เลือกขนาดอัตโนมัติ ----------
const CABLES = []; for (const s of SIZES) CABLES.push([s, 1]); for (let r = 2; r <= 8; r++) for (const s of [95, 120, 150, 185, 240, 300]) CABLES.push([s, r]);
CABLES.sort((a, b) => a[0] * a[1] - b[0] * b[1] || a[1] - b[1]);
const LIFE = /^(emlight|exit|exexit|al_dmg203|jockey|fpump|fcp|strobe)$/, MOVE = /^(weld|robot|crane|hoist|jib|gantry|liftt|sciss|agv|stack|sump|spotac|acport)$/, OUTSIDE = /^(pole\w*|himast|garden|walllt|flood\w*|condr|ctower|vrf|rtu|sgate|solar|ev)$/;
// ชนิดสายที่เหมาะตามการใช้งานและกระแส พร้อมเหตุผลที่แสดงให้ผู้ใช้เห็น
export function wireFor(n, way = n.way) {
  const m = n.model ?? ''; if (WAYS[way]?.bare && !LIFE.test(m) && !MOVE.test(m)) return n.In > 100 ? ['CV', 'กระแสสูง มีเปลือก เดินบนรางหรือฝังดินได้'] : way === 'clip' && n.phases === 1 && n.In <= 32 && n.type === 'load' ? ['VAF', 'เดินลอยเกาะผนัง'] : ['NYY', 'มีเปลือก เดินบนรางหรือฝังดินได้']; if (LIFE.test(m)) return ['FRC', 'วงจรที่ต้องทำงานตอนเพลิงไหม้']; if (MOVE.test(m)) return ['VCT', 'เครื่องที่เคลื่อนหรือสั่น ต้องใช้สายอ่อน'];
  if (OUTSIDE.test(m) || n.kind === 'pv' || n.kind === 'ev') return ['NYY', 'อยู่ภายนอกหรือโดนแดดฝนได้']; if (n.In > 100) return ['CV', 'กระแสสูง ใช้สายเล็กลงได้']; return ['IEC01', 'เดินร้อยท่อในอาคาร'];
}
// fresh = เลือกใหม่หมด, ไม่ fresh = เปลี่ยนเฉพาะค่าที่ไม่พอ, brk/cab = ส่วนที่ให้เปลี่ยน
export function sizeNode(p, n, fresh = false, { brk = true, cab = true, keepRcd = false } = {}) {
  let r = solve(p).R[n.id]; const K = n.type === 'load' ? KINDS[n.kind] : { k: 1, In: 16, curve: 'C' }, kids = kidsOf(p, n.id);
  if (brk) {
    if (n.kind === 'motor' && (fresh || startX(n) * r.Ib >= MAG[n.curve][0] * n.In)) n.curve = 'D';
    const need = Math.max(r.Ib * (K.k ?? 1), K.In, ...(kids.length ? [BREAKERS.find((b) => b > Math.max(...kids.map((k) => k.In))) ?? 2500] : []));
    if (fresh || n.In < need) n.In = BREAKERS.find((b) => b >= need - 1e-6) ?? 2500;
  }
  if (cab) {
    if (n.aT) n.wire = wireFor(n, wayOf(p, n))[0]; const w = WIRES[n.wire], want = Math.max(n.In, (K.cable ?? 1) * r.Ib), old = n.size * n.runs, f = tempFactor(n.amb, w.t) * groupFactor(n.grp), room = n.type === 'board' ? 2 : Math.max(1, VD_MAX - (r.cum - r.vd)) * 0.98, lo = n.type === 'load' && n.kind === 'light' ? 1.5 : 2.5;
    for (const [s, runs] of CABLES) {
      if (!fresh && s * runs < old || s < lo || !okSize(n, s)) continue; n.size = s; n.runs = runs; if (ampacity(s, r.phases === 1 ? 2 : 3, n.wire) * f * wayFactor(wayOf(p, n), s, w.t) * runs < want) continue;
      const km = n.len / 1000 / runs; if (r.vm * Math.max(...r.vk.map(([a, b]) => a * resistance20(s) * rho(n) * km * hotOf(n) + b * X * km)) <= room) break;
    }
    if (fresh || n.pe < peNeed(n)) n.pe = peNeed(n);
  }
  r = solve(p).R[n.id]; if (brk && (fresh || n.kA * 1000 < r.ikStart)) n.kA = KAS.find((k) => k * 1000 >= r.ikStart) ?? 100;
  if (!brk) return; const covered = pathOf(p, n.parent).some((q) => RCD_MA[q.rcd] === 30);
  if (fresh && !keepRcd) n.rcd = 'none';
  if (K.rcd === 2 && n.rcd !== 'B30' && n.rcd !== 'A30DC') n.rcd = pathOf(p, n.parent).some((q) => q.rcd !== 'none' && q.rcd !== 'B30') ? 'A30DC' : 'B30';
  if (K.rcd === 1 && !covered && RCD_MA[n.rcd] !== 30) n.rcd = 'A30';
  r = solve(p).R[n.id]; const lim = n.type === 'load' ? 0.4 : 5;
  if (r.tEarth > lim && n.rcd === 'none') n.rcd = n.type === 'load' && n.kind !== 'motor' ? 'A30' : 'A300S';
}
// ปรับตามอัตโนมัติทุกครั้งที่แบบเปลี่ยน โดยไม่แตะส่วนที่ผู้ใช้กำหนดเอง
export function auto(p) {
  const L = [...p.nodes].sort((a, b) => depth(p, b) - depth(p, a)); for (let i = 0; i < 3; i++) { const was = JSON.stringify(p.nodes); for (const n of L) if (n.aB || n.aC) sizeNode(p, n, true, { brk: n.aB, cab: n.aC, keepRcd: true }); for (const n of L) if (idle(n)) { const k = solve(p).R[n.id].ikStart; if (n.kA * 1000 < k) n.kA = KAS.find((x) => x * 1000 >= k) ?? 100; } if (JSON.stringify(p.nodes) === was) break; } return p;
}
export function balance(p, boardId) {
  const S = solve(p), one = p.nodes.filter((n) => n.type === 'load' && n.phases === 1 && S.R[n.id].phases === 1 && (!boardId || treeOf(p, boardId).includes(n.id)));
  const free = one.filter((n) => S.R[n.parent]?.phases === 3); if (!free.length) return;
  // สมดุลในแต่ละตู้ก่อน แล้วชดเชยยอดรวมของทั้งระบบ
  const tot = [0, 0, 0], own = {};
  for (const n of p.nodes) if (n.type === 'load' && !free.includes(n)) S.R[n.id].A.forEach((a, k) => { tot[k] += a; (own[n.parent] ??= [0, 0, 0])[k] += a; });
  for (const n of free.sort((a, b) => S.R[b.id].Ib - S.R[a.id].Ib)) { const o = own[n.parent] ??= [0, 0, 0], c = [0, 1, 2].map((k) => o[k] * 2 + tot[k]), k = c.indexOf(Math.min(...c)); n.ph = k; o[k] += S.R[n.id].Ib; tot[k] += S.R[n.id].Ib; }
}
const depth = (p, n) => pathOf(p, n.id).length;
export function sizeAll(p, fresh = true) { balance(p); for (let i = 0; i < 2; i++) for (const n of [...p.nodes].sort((a, b) => depth(p, b) - depth(p, a))) sizeNode(p, n, fresh); return p; }
const LABEL = { In: ['เบรกเกอร์', ' A'], curve: ['Curve', ''], kA: ['พิกัดตัด', ' kA'], rcd: ['RCD', ''], wire: ['ชนิดสาย', ''], size: ['สาย', ' mm²'], runs: ['จำนวนชุดสาย', ''], pe: ['สายดิน', ' mm²'], ph: ['เฟส', ''], qty: ['จำนวน', ''] };
export function diff(a, b) {
  const o = [], show = (k, v) => (k === 'rcd' ? RCDS[v] : k === 'wire' ? WIRES[v].name : k === 'ph' ? PH[v] : v + LABEL[k][1]);
  for (const n of b.nodes) { const m = a.nodes.find((q) => q.id === n.id); if (!m) { o.push({ name: n.name, what: 'เพิ่มใหม่', from: '', to: '' }); continue; }
    for (const k in LABEL) if (m[k] !== n[k] && n[k] !== undefined && !(k === 'ph' && n.phases === 3)) o.push({ name: n.name, what: LABEL[k][0], from: show(k, m[k]), to: show(k, n[k]) }); }
  for (const m of a.nodes) if (!b.nodes.some((n) => n.id === m.id)) o.push({ name: m.name, what: 'ลบ', from: '', to: '' }); return o;
}
// แก้เฉพาะสิ่งที่ออกแบบได้ ไม่เปลี่ยนโหลดจริง ระยะ แหล่งจ่าย หรือค่าดีมานด์
export function fixAll(p0, only) {
  const p = clone(p0), hit = (x) => x.auto && (!only || x.id === only);
  for (let i = 0; i < 10; i++) {
    const F = check(p).filter(hit); if (!F.length) break;
    for (const x of F.filter((q) => q.id.startsWith('evq:'))) { const n = p.nodes.find((q) => q.id === x.node); const c = n.qty; n.qty = 1; for (let k = 2; k <= c; k++) p.nodes.splice(p.nodes.indexOf(n) + k - 1, 0, { ...n, id: uid(), name: `${n.name} (${k})` }); }
    if (F.some((q) => q.id.startsWith('bal:'))) balance(p);
    const ids = new Set(F.filter((q) => !/^(bal|evq):/.test(q.id)).map((q) => q.node));
    for (const n of p.nodes.filter((q) => ids.has(q.id)).sort((a, b) => depth(p, b) - depth(p, a))) {
      sizeNode(p, n); const r = solve(p).R[n.id];
      if (F.some((q) => q.id === 'vd:' + n.id) && r.cum > VD_MAX) for (const q of pathOf(p, n.parent)) if (solve(p).R[q.id].vd > 1) { const k = CABLES.findIndex((c) => c[0] === q.size && c[1] === q.runs); if (CABLES[k + 1]) { [q.size, q.runs] = CABLES[k + 1]; q.pe = peNeed(q); q.aC = false; } }
    }
  }
  return { p, changes: diff(p0, p), left: check(p).filter((x) => x.sev === 'fail' || x.sev === 'warn') };
}

// ---------- จำลองเหตุ ----------
export function simulate(p, { type, node, k = 2, mA = 100 }) {
  if (type === 'outage') { const S = solve(p), root = S.root, k = S.R[root.id].kVA, g = p.src.gen, ok = g && k <= g; return { type, node: root.id, title: 'ไฟฟ้าหลักดับ', amps: 0, events: [], trip: null, also: [], path: [], gen: !!ok, dead: ok ? [] : treeOf(p, root.id), note: ok ? `ATS โอนไปเครื่องปั่นไฟ ${f1(g)} kVA รับโหลด ${f1(k)} kVA (${Math.round(k / g * 100)}%)` : g ? `เครื่องปั่นไฟ ${f1(g)} kVA รับโหลด ${f1(k)} kVA ไม่ได้ จึงดับทั้งระบบ` : 'ไม่มีเครื่องปั่นไฟสำรอง จึงดับทั้งระบบ' }; }
  const S = solve(p), n = S.by.get(node); if (!n) return null; const path = pathOf(p, node), r = S.R[node], ev = []; let title, amps, note = '';
  const flow = (q) => (type === 'overload' ? Math.max(...S.R[q.id].A.map((a, i) => a + (r.A[i] * (k - 1)) * path.slice(1, path.indexOf(q) + 1).reduce((s, b) => s * (b.df ?? 1), 1))) : amps);
  if (type === 'overload') { amps = r.Ib * k; title = `โหลดเกิน ${k} เท่าที่ ${n.name}`; for (const q of path) ev.push({ id: q.id, by: 'เบรกเกอร์', amps: flow(q), t: tripTime(q.In, q.curve, flow(q)), maybe: mayTrip(q.In, flow(q)) }); }
  else if (type === 'short') { amps = r.ikEnd; title = `ลัดวงจรที่ปลายสาย ${n.name}`; for (const q of path) ev.push({ id: q.id, by: 'เบรกเกอร์', amps, t: tripTime(q.In, q.curve, amps) }); }
  else if (type === 'ground') { amps = r.ifault; title = `ไฟรั่วลงโครงเต็มที่ที่ ${n.name}`; for (const q of path) { ev.push({ id: q.id, by: 'เบรกเกอร์', amps, t: tripTime(q.In, q.curve, amps) }); if (q.rcd !== 'none') ev.push({ id: q.id, by: 'RCD', amps, t: rcdTime(q.rcd, amps * 1000) }); } }
  else { amps = type === 'shock' ? S.U0 / 1000 : mA / 1000; title = type === 'shock' ? `คนสัมผัสสายเฟสที่ ${n.name}` : `ไฟรั่ว ${mA} mA ที่ ${n.name}`; for (const q of path) if (q.rcd !== 'none') ev.push({ id: q.id, by: 'RCD', amps, t: rcdTime(q.rcd, amps * 1000) }); }
  ev.sort((a, b) => a.t - b.t); const first = ev.find((e) => e.t < Infinity) ?? null, same = first ? ev.filter((e) => e.t === first.t) : [];
  const near = same.find((e) => e.id === node) ?? same.sort((a, b) => path.findIndex((q) => q.id === a.id) - path.findIndex((q) => q.id === b.id))[0] ?? null;
  const also = near ? [...new Set(same.filter((e) => e.id !== near.id).map((e) => e.id))] : [], dead = near ? treeOf(p, near.id) : [];
  if (type === 'shock') { const t = Math.min(3, Math.max(0.03, near ? near.t : 3)), lim = 116 / Math.sqrt(t); note = `สมมติร่างกาย 1,000 Ω กระแสราว ${Math.round(amps * 1000)} mA ขีดเสี่ยงหัวใจตามแบบจำลอง IEEE 80 ที่ ${f1(t)} วินาที คือราว ${Math.round(lim)} mA ${amps * 1000 > lim ? 'จึงเกินขีดเสี่ยง' : 'แม้ต่ำกว่าขีดนี้ก็ยังเจ็บหรือบาดเจ็บได้ ไม่ใช่ค่าที่ปลอดภัย'}`; }
  if (idle(n)) return null;
  if (type === 'overload' && n.kind === 'motor') note = 'เบรกเกอร์มอเตอร์มีไว้กันลัดวงจรเป็นหลัก การป้องกันโหลดเกินต้องใช้โอเวอร์โหลดรีเลย์ตั้งตามกระแส nameplate ซึ่งโปรแกรมนี้ยังไม่จำลอง';
  if (type === 'short' && near) { const q = S.by.get(near.id), ik = S.R[q.id].ikStart; if (ik > q.kA * 1000) note = `คำเตือน: ถ้าลัดวงจรใกล้เบรกเกอร์จะถึง ${f1(ik / 1000)} kA เกินพิกัดตัด ${q.kA} kA`; }
  return { type, node, title, amps, events: ev, trip: near, also, dead, note, path: path.map((q) => q.id), maybe: !near && ev.some((e) => e.maybe) };
}
// kvar ที่ต้องเติมเพื่อให้ได้ PF เป้าหมาย
export function kvarFor(p, target = 0.95) { const r = solve(p).R[rootOf(p).id]; if (r.pf >= target || r.kW <= 0) return 0; return r.kW * (Math.tan(Math.acos(r.pf)) - Math.tan(Math.acos(target))); }
export const timeText = (t) => (t === Infinity ? 'ไม่ตัด' : t < 1 ? `${Math.round(t * 1000)} มิลลิวินาที` : t < 90 ? `${f1(t)} วินาที` : `${Math.round(t / 60)} นาที`);

// ---------- ผังเบรกเกอร์ในตู้ ----------
export const POLES = 18, BIGS = 4; // โพลต่อแถวราง DIN และจำนวน MCCB ต่อแถว
export const polesOf = (S, k) => (S.R[k.id].phases === 3 ? 3 : k.kind === 'ev' ? 2 : 1) + (k.np && !(k.kind === 'ev' && S.R[k.id].phases === 1) ? 1 : 0) + (k.rcd !== 'none' ? 2 : 0);
function fill(items, per) { const occ = new Set(), at = {}; let top = 0; for (const { k, w } of items) { const ok = (s) => s >= 0 && s % per + w <= per && Array.from({ length: w }, (_, i) => s + i).every((i) => !occ.has(i)); const home = k.pos ?? 0; let s = home; for (let d = 1; !ok(s); d++) { if (home - d >= 0 && k.pos != null && ok(home - d)) { s = home - d; break; } s = home + d; } for (let i = 0; i < w; i++) occ.add(s + i); at[k.id] = s; top = Math.max(top, s + w); } return { at, rows: Math.max(1, Math.ceil(top / per)) }; }
// ตำแหน่งจริงของทุกตัว: ตัวใหญ่กว่า 63 A อยู่โซน MCCB ที่เหลืออยู่บนราง DIN
export function panel(p, S, id, first) {
  const ks = kidsOf(p, id), one = (big) => { const L = ks.filter((k) => k.In > 63 === big).map((k) => ({ k, w: big ? 1 : polesOf(S, k) })).sort((a, b) => (b.k.id === first) - (a.k.id === first) || (a.k.pos ?? 1e4) - (b.k.pos ?? 1e4)), per = big ? BIGS : POLES, f = fill(L, per); return { big, per, rows: L.length || !big ? f.rows : 0, items: L.map(({ k, w }) => ({ k, w, pos: f.at[k.id] })), used: L.reduce((a, q) => a + q.w, 0) }; };
  return [one(true), one(false)];
}
// ย้ายเบรกเกอร์ไปตำแหน่ง pos ตัวที่ทับอยู่ขยับไปช่องว่างถัดไป และลำดับใน Diagram ตามไปด้วย
export function placeBreaker(p, id, pos) {
  const n = p.nodes.find((q) => q.id === id), S = solve(p), big = n.In > 63, w = big ? 1 : polesOf(S, n), per = big ? BIGS : POLES; for (const z of panel(p, S, n.parent)) for (const q of z.items) q.k.pos = q.pos;
  pos = Math.max(0, Math.min(399 - per, pos)); n.pos = Math.min(pos, Math.floor(pos / per) * per + per - w); const Z = panel(p, S, n.parent, id); for (const z of Z) for (const q of z.items) q.k.pos = q.pos;
  const order = Z.flatMap((z) => z.items.sort((a, b) => a.pos - b.pos).map((q) => q.k)), rest = p.nodes.filter((q) => q.parent !== n.parent), i = rest.findIndex((q) => q.id === n.parent); rest.splice(i + 1, 0, ...order); p.nodes = rest;
}

// ---------- รายการวัสดุ ----------
export function bom(p) {
  const m = new Map(), S = solve(p), add = (g, name, q, u) => { const k = g + '|' + name + '|' + u, o = m.get(k) ?? { group: g, name, qty: 0, unit: u }; o.qty += q; m.set(k, o); }, L = globalThis.BLIB?.items ?? {}, src = p.src;
  if (src.kind === 'transformer') add('แหล่งจ่าย', `หม้อแปลง ${f1(src.kVA)} kVA`, 1, 'ชุด'); if (src.gen) add('แหล่งจ่าย', `เครื่องปั่นไฟ ${f1(src.gen)} kVA พร้อม ATS`, 1, 'ชุด'); const ac = (a) => { for (const [k, q] of a ?? []) { const i = gearOf(k); if (i) add(i.gp, i.name, q, 'ชุด'); } }; ac(src.acc);
  for (const n of p.nodes) {
    const r = S.R[n.id], one = r.phases === 1, big = n.In > 63; if (n.type === 'board') add('ตู้ไฟฟ้า', ENC[n.enc]?.name ?? `ตู้ไฟ ${one ? '1' : '3'} เฟส เมน ${n.In} A`, 1, 'ตู้'); else if (!idle(n)) add('อุปกรณ์ใช้ไฟฟ้า', `${L[n.model]?.name ?? KINDS[n.kind].name} ${powerText({ ...n, qty: 1 })}`, n.qty, 'ชุด');
    add('เบรกเกอร์', n.kind === 'spd' ? `SPD ${one ? '1' : '3'} เฟส พร้อมเบรกเกอร์ ${n.In} A` : `${big ? 'MCCB' : n.rcd !== 'none' ? 'RCBO' : 'MCB'} ${polesText(S, n)} ${n.curve}${n.In} A ${n.kA} kA${n.rcd !== 'none' ? ' ' + RCDS[n.rcd] : ''}`, 1, 'ตัว'); ac(n.acc); if (idle(n)) continue;
    const N = coresOf(n, r.phases); add('สายไฟ', `${WIRES[n.wire].name} ${n.size} mm² (ตัวนำเฟสและนิวทรัล)`, n.len * N * n.runs, 'ม.'); add('สายไฟ', `สายดิน ${n.pe} mm²`, n.len * n.runs, 'ม.'); add('ท่อและราง', WAYS[wayOf(p, n)].name, n.len * (WAYS[wayOf(p, n)].shape === 'pipe' ? n.runs : 1) / n.grp, 'ม.');
  }
  for (const c of p.sig?.cab ?? []) { add('สายสัญญาณ', sigText(c.t), 1, 'เส้น'); if (c.len) add('สายสัญญาณ', sigText(c.t), c.len, 'ม.'); }
  for (const n of p.nodes) if (n.type === 'board') { const r = raceway(p, S, n.id); if (r.on) add('ท่อและราง', `แนวลงตู้ ${racewayText(r)} (${r.n} วงจร)`, 1, 'จุด'); }
  return [...m.values()].map((o) => ({ ...o, qty: o.unit === 'ม.' ? Math.ceil(o.qty) : o.qty }));
}
export const polesText = (S, n) => { const k = S.R[n.id]?.phases === 3 ? 3 : 1; return `${k + (n.np || n.kind === 'ev' && k === 1 ? 1 : 0)}P`; };

// ---------- แนวสายลงตู้: วงจรน้อยใช้ท่อแยก วงจรมากรวมลงราง ----------
const DUCTS = [[50, 50], [100, 50], [100, 100], [150, 100], [200, 100], [200, 150], [300, 100], [300, 150], [400, 150], [400, 200], [600, 200]], odOf = (s) => 1.55 * Math.sqrt(s) + 1.7;
export const BUNDLE = 4; // ตั้งแต่กี่วงจรจึงรวมลงราง
export function raceway(p, S, id) {
  const ks = kidsOf(p, id).filter((k) => !idle(k)), big = (k) => ['box', 'tray'].includes(WAYS[k.way]?.shape), can = ks.filter((k) => !k.way || big(k)), own = can.filter(big); if (can.length < BUNDLE && !own.length) return { on: false, ids: [], n: ks.length };
  const votes = {}; for (const k of own) votes[k.way] = (votes[k.way] ?? 0) + 1; const way = Object.keys(votes).sort((a, b) => votes[b] - votes[a])[0] ?? (p.building === 'house' ? 'trunk' : 'wireway');
  let area = 0, live = 0; for (const k of can) { const three = S.R[k.id].phases === 3, w = three ? (k.kind === 'motor' || k.kind === 'cap' ? 3 : 4) : 2; area += (w * odOf(k.size) ** 2 + odOf(k.pe) ** 2) * Math.PI / 4 * k.runs; live += (three ? 3 : 2) * k.runs; }
  const box = WAYS[way].shape === 'box', size = DUCTS.find(([a, b]) => area <= a * b * (box ? 0.2 : 0.4)) ?? DUCTS.at(-1); return { on: true, ids: can.map((k) => k.id), n: can.length, way, w: size[0], h: size[1], fill: area / size[0] / size[1] * 100, live, box };
}
export const racewayText = (r) => `${WAYS[r.way].name} ${r.w}×${r.h} มม.`;

// สรุปเบรกเกอร์ในตู้: นับรวมตามชนิด จำนวนขั้ว และขนาด
export const breakerKind = (n) => (n.kind === 'spd' ? 'SPD' : n.In > 63 ? 'MCCB' : n.rcd !== 'none' ? 'RCBO' : 'MCB');
export function breakerList(p, S, id) {
  const main = p.nodes.find((n) => n.id === id), rows = kidsOf(p, id).map((n) => ({ id: n.id, name: n.name, kind: breakerKind(n), poles: polesText(S, n), In: n.In, text: `${breakerKind(n)} ${polesText(S, n)} ${n.In} A`, Ib: S.R[n.id].Ib, idle: idle(n) })), m = new Map();
  for (const r of rows) { const o = m.get(r.text) ?? { text: r.text, kind: r.kind, poles: r.poles, In: r.In, n: 0 }; o.n++; m.set(r.text, o); }
  return { main: { text: `${breakerKind(main)} ${polesText(S, main)} ${main.In} A`, kA: main.kA, Ib: S.R[id].Ib }, rows, groups: [...m.values()].sort((a, b) => b.In - a.In || b.poles.localeCompare(a.poles)), total: rows.length + 1 };
}
