// Agent ไฟฟ้า: อ่านคำสั่งภาษาไทย แก้ Diagram วิเคราะห์ และหาสาเหตุ ทำงานด้วยกฎในเครื่อง ไม่เรียก AI ภายนอก
import { gears, addAcc, PLACE } from './gear.js';
import { KINDS, AREAS, idle, ENC, WAYS, RCDS, PH, normalize, clone, rootOf, kidsOf, pathOf, treeOf, solve, check, score, sizeAll, sizeNode, auto, cableText, balance, fixAll, diff, uid, simulate, timeText, kvarFor, fmt } from './model.js';
import { BREAKERS, SIZES } from './electrical.js';
import { devices, DEFAULT_MODEL } from './devices.js';

const norm = (t) => String(t).replace(/[๐-๙]/g, (d) => '๐๑๒๓๔๕๖๗๘๙'.indexOf(d)).replace(/(\d),(?=\d{3})/g, '$1').replace(/\s+/g, ' ').trim();
const N = '(\\d+(?:\\.\\d+)?)';
const grab = (t, re) => { const m = t.match(re); return m ? Number(m[1]) : null; };
const W = [
  ['air', /แอร์|เครื่องปรับอากาศ/g], ['heater', /(?:เครื่อง)?ทำน้ำอุ่น|เครื่องน้ำอุ่น|น้ำอุ่น/g], ['ev', /ev\s*charger|\bev\b|ที่ชาร์จรถ|เครื่องชาร์จ(?:รถ)?|หัวชาร์จ/gi],
  ['pump', /ปั๊มน้ำ|ปั๊ม(?!ลม|โลหะ)/g], ['comp', /ปั๊มลม|คอมเพรสเซอร์|air\s*compressor/gi], ['motor', /มอเตอร์|motor/gi], ['lift', /ลิฟต์/g], ['weld', /เครื่องเชื่อม|ตู้เชื่อม/g], ['cnc', /\bcnc\b/gi], ['chiller', /chiller|ชิลเลอร์/gi],
  ['stove', /เตาไฟฟ้า|เตาแม่เหล็ก/g], ['oven', /ตู้อบ|เตาอบ/g], ['fridge', /ตู้เย็น/g], ['washer', /เครื่องซักผ้า/g], ['solar', /โซลาร์(?:เซลล์)?|โซล่า(?:เซลล์)?|solar|\bpv\b/gi],
  ['light', /แสงสว่าง|ไฟส่องสว่าง|หลอดไฟ|โคมไฟ|โคม|ดวงโคม/g], ['outlet', /เต้ารับ|ปลั๊ก(?:ไฟ)?/g], ['other', /โหลด(?:อื่น|ทั่วไป)/g],
];
// แยกข้อความเป็นรายการโหลด เช่น "แอร์ 18000 BTU 2 ตัว ห่าง 20 เมตร"
export function parseLoads(text) {
  const t = norm(text), hit = [];
  for (const [k, re] of W) for (const m of t.matchAll(re)) if (!hit.some((h) => m.index < h.e && m.index + m[0].length > h.i)) hit.push({ k, i: m.index, e: m.index + m[0].length });
  const D = devices(), used = (i, e) => hit.some((h) => i < h.e && e > h.i);
  for (const d of [...D].sort((a, b) => b.name.length - a.name.length)) { const key = norm(d.name.replace(/\s*\(.*\)|\s*\d.*$/g, '')).toLowerCase(); if (key.length < 5) continue; const i = t.toLowerCase().indexOf(key); if (i < 0) continue; const e = i + key.length; if (used(i, e)) { const h = hit.find((q) => i < q.e && e > q.i); if (e - i <= h.e - h.i) continue; hit.splice(hit.indexOf(h), 1); if (used(i, e)) { hit.push(h); continue; } } hit.push({ d, i, e }); }
  hit.sort((a, b) => a.i - b.i);
  return hit.map((h, j) => {
    const s = t.slice(h.e, hit[j + 1]?.i ?? t.length), k = h.k, dev = (key) => D.find((d) => d.key === key);
    const count = grab(s, new RegExp(N + '\\s*(?:ตัว|เครื่อง|ชุด|หัว|ตู้(?!\\S)|อัน|ดวง|จุด|วงจร)')) ?? 1, points = /จุด|ดวง/.test(s) && !/วงจร/.test(s), len = grab(s, new RegExp('(?:ห่าง|ระยะ|ยาว|ไกล)\\s*' + N)) ?? grab(s, new RegExp(N + '\\s*(?:เมตร|ม\\.|m\\b)', 'i'));
    const kw = grab(s, new RegExp(N + '\\s*(?:kwp?|กิโลวัตต์)', 'i')), w = grab(s, new RegExp(N + '\\s*(?:w\\b|วัตต์)', 'i')), hp = grab(s, new RegExp(N + '\\s*(?:hp|แรงม้า)', 'i')), btu = grab(s, new RegExp(N + '\\s*(?:btu|บีทียู)', 'i')), ph = grab(s, /([13])\s*(?:เฟส|phase|ph\b)/i);
    const power = kw ?? (w ? w / 1000 : null) ?? (hp ? hp * 0.746 : null), kind = h.d ? h.d.kind : { pump: 'motor', comp: 'motor', lift: 'motor', cnc: 'other', chiller: 'motor', weld: 'other', stove: 'other', oven: 'other', fridge: 'other', washer: 'other', solar: 'pv' }[k] ?? k;
    const base = h.d ?? dev(k) ?? dev(DEFAULT_MODEL[kind]) ?? {}, K = KINDS[kind];
    let kW = power ?? (btu ? btu / 3412 / 3 : null) ?? (h.d || ['pump', 'comp', 'lift', 'weld', 'cnc', 'chiller', 'stove', 'oven', 'fridge', 'washer'].includes(k) ? base.kW : null) ?? K.kW, qty = 1, n = count;
    if (kind === 'outlet' && points) { kW = 0.18; const g = Math.ceil(count / 10); qty = Math.ceil(count / g); n = g; } else if (kind === 'light' && points) { kW = power ?? 0.02; qty = count; n = 1; }
    const name = h.d ? h.d.name : k === 'air' && btu ? `แอร์ ${btu} BTU` : { pump: 'ปั๊มน้ำ', comp: 'ปั๊มลม', lift: 'ลิฟต์', weld: 'เครื่องเชื่อม', cnc: 'เครื่อง CNC', chiller: 'Chiller', stove: 'เตาไฟฟ้า', oven: 'ตู้อบ', fridge: 'ตู้เย็น', washer: 'เครื่องซักผ้า' }[k] ?? K.name;
    const model = k === 'air' ? ((btu ?? 18000) <= 10000 ? 'ac9' : (btu ?? 18000) <= 14000 ? 'ac12' : (btu ?? 18000) <= 20000 ? 'acwall' : (btu ?? 0) >= 30000 ? 'accass' : 'ac24') : base.key ?? DEFAULT_MODEL[kind];
    return { n: Math.min(60, Math.max(1, Math.round(n))), node: { type: 'load', kind, model, name, kW, qty, eff: kind === 'motor' && (power || !h.d && k === 'motor') ? 0.9 : 1, pf: K.pf, len: len ?? K.len, phases: ph ?? (kind === 'ev' ? (kW > 7.5 ? 3 : 1) : kind === 'heater' || kind === 'light' || kind === 'outlet' ? 1 : kind === 'pv' ? (kW > 5 ? 3 : 1) : k === 'motor' ? (kW >= 0.75 ? 3 : 1) : kW >= 3.7 ? 3 : 1) } };
  });
}
const names = (p, base, n) => { const o = []; let i = 1; const has = new Set(p.nodes.map((q) => q.name)); while (o.length < n) { const s = n === 1 && !has.has(base) && !o.length ? base : `${base} ${i++}`; if (!has.has(s)) { has.add(s); o.push(s); } } return o; };
export function addLoads(p, parentId, items) {
  const out = []; for (const it of items) for (const name of names(p, it.node.name, it.n)) { const id = uid(), q = { ...it.node, id, parent: parentId, name }; if (solve(p).R[parentId]?.phases === 1) q.phases = 1; p.nodes.push(q); out.push(id); const c = normalize(p); p.nodes = c.nodes; }
  balanceNew(p, out); for (const id of out) sizeNode(p, p.nodes.find((n) => n.id === id), true);
  for (const b of pathOf(p, parentId)) sizeNode(p, b); return out;
}
function balanceNew(p, ids) { for (const id of ids) { const n = p.nodes.find((q) => q.id === id); if (n.phases === 3) continue; let best = 0, low = Infinity; for (const k of [0, 1, 2]) { n.ph = k; const S = solve(p), v = S.R[n.parent].Ib * 1.5 + S.R[S.root.id].Ib; if (v < low - 1e-6) { low = v; best = k; } } n.ph = best; } }

// ---------- ออกแบบทั้งระบบจากคำสั่ง ----------
export function design(text) {
  const t = norm(text), L = parseLoads(t), has = (k) => L.filter((x) => x.node.kind === k), kva = grab(t, new RegExp(N + '\\s*kva', 'i'));
  const area = grab(t, new RegExp(N + '\\s*(?:ตร\\.?\\s*ม|ตารางเมตร|m2)', 'i')), bed = grab(t, new RegExp(N + '\\s*(?:ห้อง)?นอน')) ?? grab(t, new RegExp('นอน\\s*' + N)), bath = grab(t, new RegExp(N + '\\s*(?:ห้อง)?น้ำ(?!อุ่น|เย็น)'));
  const fac = /โรงงาน|โกดัง|คลังสินค้า|เวิร์กช็อป|อู่/.test(t), office = /สำนักงาน|ออฟฟิศ|ร้าน|อาคาร|คลินิก|โรงแรม|โรงเรียน/.test(t), house = !fac && !office, notes = [];
  const p = normalize({ name: fac ? 'ระบบไฟฟ้าโรงงาน' : office ? 'ระบบไฟฟ้าอาคาร' : 'ระบบไฟฟ้าบ้าน', building: fac ? 'factory' : office ? 'other' : 'house', src: { kind: 'utility', phases: 3 }, nodes: [{ id: 'mdb', type: 'board', name: house ? 'ตู้เมน' : 'MDB', len: house ? 15 : 10 }] });
  const mk = (kind, model, name, kW, x = {}) => ({ n: 1, node: { type: 'load', kind, model, name, kW, qty: 1, eff: 1, pf: KINDS[kind].pf, len: KINDS[kind].len, phases: 1, ...x } }), rest = [...L];
  if (house) {
    const b = Math.min(12, bed ?? 3), w = Math.min(12, bath ?? 2); if (bed == null) notes.push('ไม่ได้ระบุห้องนอน ใช้ 3 ห้อง'); if (bath == null) notes.push('ไม่ได้ระบุห้องน้ำ ใช้ 2 ห้อง');
    const items = []; if (!has('light').length) items.push(mk('light', 'dl', 'แสงสว่างในบ้าน', 0.012, { qty: 8 + b * 4 + w * 2 }), mk('light', 'walllt', 'แสงสว่างนอกบ้าน', 0.012, { qty: 6, len: 30 }));
    if (!has('outlet').length) { items.push(mk('outlet', 'outlet', 'เต้ารับห้องนอน', 0.18, { qty: Math.min(10, b * 3) }), mk('outlet', 'outlet', 'เต้ารับห้องนั่งเล่น', 0.18, { qty: 6 }), mk('outlet', 'outlet', 'เต้ารับครัว', 0.5, { qty: 4 })); }
    if (!has('air').length) items.push({ n: b, node: { ...mk('air', 'ac12', 'แอร์ห้องนอน', 1.1).node } }, mk('air', 'ac24', 'แอร์ห้องนั่งเล่น', 2.3)); if (!has('heater').length) items.push({ n: w, node: mk('heater', 'heater', 'เครื่องทำน้ำอุ่น', 4.5).node });
    if (!L.some((x) => x.node.name === 'ปั๊มน้ำ')) items.push(mk('motor', 'pump', 'ปั๊มน้ำ', 0.4, { len: 25 }));
    addLoads(p, 'mdb', [...items, ...rest]); p.nodes[0].df = 0.6; notes.push('ดีมานด์แฟกเตอร์ตู้เมน 0.6 เป็นค่าตั้งต้น');
  } else {
    const m2 = area ?? (fac ? 600 : 300); if (!area) notes.push(`ไม่ได้ระบุพื้นที่ ใช้ ${m2} ตร.ม.`);
    const board = (id, name, df, len) => { p.nodes.push({ id, type: 'board', parent: 'mdb', name, df, len }); p.nodes = normalize(p).nodes; };
    board('dbl', 'DB-L แสงสว่าง/เต้ารับ', 0.8, 25);
    if (!has('light').length) addLoads(p, 'dbl', [{ n: Math.max(1, Math.ceil(m2 * 8 / 1500)), node: fac ? { ...mk('light', 'hibay', 'แสงสว่าง', 0.15).node, qty: Math.max(1, Math.round(Math.min(1500, m2 * 8) / 150)), len: 35 } : { ...mk('light', 'panel', 'แสงสว่าง', 0.04).node, qty: Math.max(1, Math.round(Math.min(1500, m2 * 8) / 40)), len: 30 } }]);
    if (!has('outlet').length) addLoads(p, 'dbl', [{ n: Math.max(2, Math.ceil(m2 / 100)), node: { ...mk('outlet', 'outlet', 'เต้ารับ', 0.18).node, qty: 8, len: 30 } }]);
    const small = rest.filter((x) => ['light', 'outlet'].includes(x.node.kind)), air = rest.filter((x) => x.node.kind === 'air'), pw = rest.filter((x) => !small.includes(x) && !air.includes(x));
    if (small.length) addLoads(p, 'dbl', small);
    if (!air.length && office) air.push({ n: Math.max(1, Math.round(m2 / 45)), node: mk('air', 'accass', 'แอร์ 36000 BTU', 3.4).node });
    if (air.length) { board('dba', 'DB-A ปรับอากาศ', 0.9, 30); addLoads(p, 'dba', air); }
    const direct = pw.filter((x) => x.node.kind === 'pv' || x.node.kind === 'cap' || x.node.kW >= 30), other = pw.filter((x) => !direct.includes(x));
    if (other.length) { board('dbp', 'DB-P เครื่องจักร', 0.8, 30); addLoads(p, 'dbp', other); } if (direct.length) addLoads(p, 'mdb', direct); if (!pw.length && fac) notes.push('ยังไม่มีเครื่องจักร พิมพ์เพิ่มได้ เช่น "เพิ่มมอเตอร์ 15 kW 3 ตัว"');
    notes.push('ดีมานด์แฟกเตอร์ของตู้ย่อย 0.8 ถึง 0.9 เป็นค่าตั้งต้น');
  }
  sizeAll(p); const S = solve(p), r = S.R[S.root.id];
  if (kva || r.kVA > (house ? 60 : 100)) { p.src.kind = 'transformer'; const T = [50, 100, 160, 250, 315, 400, 500, 630, 800, 1000, 1250, 1600, 2000, 2500]; p.src.kVA = kva ?? T.find((x) => x >= r.kVA * 1.25) ?? 2500; p.src.z = p.src.kVA > 630 ? 6 : 4; notes.push(`หม้อแปลง ${p.src.kVA} kVA %Z ${p.src.z} ${kva ? '' : 'เลือกเผื่อ 25%'}`); }
  else if (r.Ib < 75 && house) { if (!p.nodes.some((n) => n.phases === 3 && n.type === 'load') && r.A.reduce((a, b) => a + b, 0) <= 75) { p.src.phases = 1; p.src.volts = 230; p.src.kA = 6; p.src.meter = '30(100)'; p.nodes = normalize(p).nodes; } else p.src.meter = r.Ib <= 30 ? '15(45)' : '30(100)'; }
  if (/tt\b|หลักดินแยก/i.test(t)) p.src.earth = 'TT';
  sizeAll(p); const f = fixAll(p); return { p: auto(f.p), notes };
}

// ---------- วิเคราะห์อาการหน้างาน ----------
const SAFE = 'ก่อนเปิดฝาตู้หรือแตะสาย ให้ตัดไฟ ล็อกและแขวนป้าย แล้วทดสอบว่าไม่มีไฟ ถ้ามีกลิ่นไหม้หรือควัน ให้ตัดเมนและเรียกช่างที่มีหนังสือรับรอง';
const CASES = [
  { re: /(?:ไฟรั่ว|กันดูด|rcd|rcbo|elcb|safe-?t-?cut).*(?:ตัด|ทริป|ตก)|(?:ตัด|ทริป).*(?:ไฟรั่ว|กันดูด|rcd|rcbo)|ฝนตก.*(?:ตัด|ทริป)/i, title: 'เครื่องตัดไฟรั่วทริป', steps: () => ['ปลดโหลดทุกตัวในวงจร แล้วสับ RCD ใหม่ ถ้าไม่ทริปแสดงว่าเครื่องใช้ตัวใดตัวหนึ่งรั่ว ให้เสียบกลับทีละตัว', 'ถ้ายังทริปทั้งที่ปลดโหลดแล้ว ให้ช่างวัดค่าฉนวนสาย (L-PE, N-PE) ด้วยเมกเกอร์ โดยปลดอุปกรณ์อิเล็กทรอนิกส์ก่อน', 'ตรวจว่านิวทรัลหลัง RCD ไม่ต่อรวมกับวงจรอื่นหรือลงดิน', 'ถ้าทริปเฉพาะตอนฝนตกหรือชื้น ให้ดูเต้ารับ โคมนอกบ้าน และกล่องต่อสาย', 'ถ้ามี Inverter หรือ EV หลายตัวใต้ RCD ตัวเดียว กระแสรั่วปกติอาจรวมกันจนทริป ให้แยกวงจร'] },
  { re: /สตาร์ต|สตาร์ท|start/i, title: 'มีปัญหาตอนสตาร์ตมอเตอร์', live: (p, S, n) => { const m = n?.kind === 'motor' ? n : p.nodes.find((q) => q.kind === 'motor'); if (!m) return []; const r = S.R[m.id], up = pathOf(p, m.id).reduce((s, q) => { const z = S.R[q.id]; return s + z.vd * (z.Ib ? (z.Ib + 5 * r.Ib) / z.Ib : 1); }, 0); return [`${m.name}: กระแสพิกัด ${fmt(r.Ib)} A กระแสสตาร์ตตรงราว ${fmt(6 * r.Ib)} A เบรกเกอร์ ${m.curve}${m.In}`, `แรงดันตกตอนสตาร์ตประมาณ ${fmt(up)}% (ประมาณจากกระแส 6 เท่า โดยยังไม่รวมหม้อแปลง)`]; }, steps: () => ['ถ้าเบรกเกอร์ตัดทันที ให้ตรวจ Curve และตั้งค่าปลดทันที เทียบกระแสสตาร์ตบน nameplate', 'ถ้าโอเวอร์โหลดตัดหลังหมุนไปสักพัก ให้วัดกระแสทั้ง 3 เฟส เทียบ nameplate และดูภาระทางกล', 'ถ้าไฟหรี่ทั้งอาคาร ให้ใช้ Star-Delta, Soft starter หรือ VSD และตรวจขนาดสาย', 'ถ้ามอเตอร์ครางแต่ไม่หมุน ให้ตัดไฟทันที แล้วตรวจว่าไฟขาดเฟส ลูกปืนติด หรือปั๊มตัน'] },
  { re: /ไฟตก|แรงดันตก|ไฟหรี่|หรี่|ไฟไม่พอ|แรงดันต่ำ/i, title: 'ไฟตกหรือไฟหรี่', live: (p, S) => p.nodes.filter((n) => n.type === 'load').sort((a, b) => S.R[b.id].cum - S.R[a.id].cum).slice(0, 3).map((n) => `${n.name}: ตกรวม ${fmt(S.R[n.id].cum)}% เหลือราว ${Math.round(S.R[n.id].volts)} V`), steps: () => ['วัดแรงดันที่เมนและที่ปลายวงจรในเวลาเดียวกัน ขณะใช้โหลดมาก', 'ถ้าต่ำตั้งแต่เมน เป็นปัญหาฝั่งการไฟฟ้าหรือสายเมน ให้แจ้งการไฟฟ้าพร้อมค่าที่วัด', 'ถ้าต่ำเฉพาะปลายวงจร สายยาวหรือเล็กเกิน ให้เพิ่มขนาดสายหรือย้ายตู้เข้าใกล้', 'ถ้าบางเฟสสูง บางเฟสต่ำสลับกัน ให้สงสัยนิวทรัลหลวมหรือขาด ตัดไฟและเรียกช่างทันที เพราะเครื่องใช้เสียหายได้'] },
  { re: /ร้อน|ไหม้|กลิ่น|ละลาย|ควัน/i, title: 'สาย เต้ารับ หรือเบรกเกอร์ร้อน', urgent: true, live: (p, S) => p.nodes.filter((n) => S.R[n.id].Ib > 0.8 * Math.min(n.In, S.R[n.id].Iz)).slice(0, 4).map((n) => `${n.name}: ใช้ ${fmt(S.R[n.id].Ib)} A จากเบรกเกอร์ ${n.In} A สายรับได้ ${fmt(S.R[n.id].Iz)} A`), steps: () => ['หยุดใช้และตัดวงจรนั้นก่อน', 'จุดที่ร้อนเฉพาะจุดมักมาจากขั้วต่อหลวม ให้ช่างตรวจแรงขันและรอยไหม้ แล้วเปลี่ยนชิ้นที่เสียหาย', 'ถ้าร้อนตลอดเส้น ให้วัดกระแสเทียบพิกัดสาย และดูว่าหลายวงจรอยู่ในท่อเดียวกันหรือไม่', 'ห้ามแก้ด้วยการเพิ่มขนาดเบรกเกอร์อย่างเดียว เพราะสายจะร้อนกว่าเดิม'] },
  { re: /ไฟดูด|ดูด|ช็อต(?!วงจร)|ช็อก/i, title: 'มีคนถูกไฟดูดหรือจับแล้วรู้สึกว่ามีไฟ', urgent: true, live: (p, S) => { const L = p.nodes.filter((n) => n.type === 'load' && !idle(n) && !pathOf(p, n.id).some((q) => /30/.test(q.rcd) && q.rcd !== 'A300S')); return [L.length ? `${L.length} วงจรไม่มี RCD 30 mA: ${L.slice(0, 4).map((n) => n.name).join(', ')}` : 'ทุกวงจรมี RCD 30 mA']; }, steps: () => ['ถ้ามีคนกำลังถูกดูด ให้ตัดไฟก่อน อย่าจับตัวเขา โทร 1669 และทำ CPR ถ้าไม่หายใจ', 'หยุดใช้เครื่องนั้น ตรวจสายดินว่าต่อถึงโครงและต่อเนื่องถึงตู้', 'ให้ช่างวัดกระแสรั่วและค่าฉนวน แล้วทดสอบปุ่ม Test ของ RCD', 'คนที่ถูกไฟดูดควรพบแพทย์แม้ยังรู้สึกปกติ'] },
  { re: /นิวทรัล|neutral|ไม่สมดุล/i, title: 'นิวทรัลมีกระแสมากหรือโหลดไม่สมดุล', cmd: 'สมดุลเฟส', live: (p, S) => p.nodes.filter((n) => n.type === 'board' && S.R[n.id].phases === 3).slice(0, 4).map((n) => { const r = S.R[n.id]; return `${n.name}: L1 ${fmt(r.A[0])} / L2 ${fmt(r.A[1])} / L3 ${fmt(r.A[2])} A นิวทรัล ${fmt(r.neutral)} A`; }), steps: () => ['ย้ายวงจร 1 เฟสให้กระแสแต่ละเฟสใกล้กัน', 'ถ้าสมดุลแล้วนิวทรัลยังร้อน ให้วัดฮาร์มอนิก โดยเฉพาะอันดับ 3 จาก LED, UPS และคอมพิวเตอร์ โปรแกรมนี้ยังไม่คำนวณฮาร์มอนิก', 'ตรวจขั้วนิวทรัลหลวม เพราะทำให้แรงดันบางเฟสสูงขึ้นได้'] },
  { re: /เบรกเกอร์.*(?:ตัด|ทริป|ตก|เด้ง)|(?:ตัด|ทริป|เด้ง)บ่อย|เมน.*(?:ตัด|ทริป)|ไฟดับ|ไฟตัด|breaker/i, title: 'เบรกเกอร์ทริป', cmd: 'แก้ปัญหาทั้งหมด', live: (p, S, n) => { const L = n ? [n] : p.nodes.filter((q) => S.R[q.id].Ib > 0.8 * q.In).slice(0, 4); return L.map((q) => { const r = S.R[q.id]; return `${q.name}: โหลด ${fmt(r.Ib)} A จาก ${q.curve}${q.In} (${Math.round(r.Ib / q.In * 100)}%) ถ้าลัดวงจรปลายสายราว ${fmt(r.ikEnd)} A จะตัดใน ${timeText(simulate(p, { type: 'short', node: q.id }).trip?.t ?? Infinity)}`; }); }, steps: () => ['ตัดทันทีที่สับ: สงสัยลัดวงจรหรือไฟรั่ว อย่าสับซ้ำหลายครั้ง ปลดโหลดทั้งหมดแล้วให้ช่างวัดฉนวนสาย', 'ตัดหลังใช้ไปหลายนาที: สงสัยโหลดเกิน ให้วัดกระแสเทียบพิกัด แล้วแยกวงจร', 'ตัดตอนมอเตอร์หรือแอร์เริ่มทำงาน: ดูกระแสสตาร์ตและ Curve', 'กระแสต่ำกว่าพิกัดแต่ยังตัด: ตรวจขั้วหลวม ตู้ร้อน หรือเบรกเกอร์เสื่อม'] },
];
export function diagnose(p, text, sel) {
  const c = CASES.find((x) => x.re.test(norm(text))); if (!c) return null; const S = solve(p), n = find(p, text) ?? null, live = c.live?.(p, S, n) ?? [];
  const F = check(p, S).filter((x) => (x.sev === 'fail' || x.sev === 'warn') && (!n || pathOf(p, n.id).some((q) => q.id === x.node))).slice(0, 4);
  return { title: c.title, urgent: !!c.urgent, live, steps: c.steps(), F, node: n?.id ?? null, cmd: c.cmd };
}
export function find(p, text) { const t = norm(text).toLowerCase(); return p.nodes.filter((n) => { const q = norm(n.name).toLowerCase(), i = t.indexOf(q); return i >= 0 && !/\d/.test(t[i + q.length] ?? '') ; }).sort((a, b) => b.name.length - a.name.length)[0] ?? null; }
export function review(p) {
  const S = solve(p), F = check(p, S), sc = score(F); return { score: sc, areas: Object.entries(AREAS).map(([k, name]) => ({ k, name, score: sc.areas[k], fail: F.filter((x) => x.area === k && x.sev === 'fail').length, warn: F.filter((x) => x.area === k && x.sev === 'warn').length, verify: F.filter((x) => x.area === k && x.sev === 'verify').length })), F, S };
}
const count = (F) => `ไม่ผ่าน ${F.filter((x) => x.sev === 'fail').length} ควรแก้ ${F.filter((x) => x.sev === 'warn').length} ต้องยืนยัน ${F.filter((x) => x.sev === 'verify').length}`;
export const HELP = ['ออกแบบบ้าน 3 ห้องนอน 2 ห้องน้ำ EV 7.4 kW', 'ออกแบบโรงงาน 800 ตร.ม. มอเตอร์ 15 kW 3 ตัว ปั๊มลม 1 ตัว', 'เพิ่มแอร์ 18000 BTU 2 ตัว ห่าง 20 เมตร', 'วิเคราะห์ระบบ', 'แก้ปัญหาทั้งหมด', 'เบรกเกอร์ทริปบ่อย'];

// คืนค่า { say:[บรรทัด], p?, sel?, changes?, F?, steps?, review?, sim?, confirm?, actions? }
// หาอุปกรณ์จากคำในคำสั่ง ให้คะแนนตามความยาวคำที่ตรง
const words = (x) => x.toLowerCase().split(/[\s()/,+]+/).filter((w) => w.length > 1);
function gearIn(t) { const q = ` ${t.toLowerCase()} `; let best = null; for (const g of gears()) { let s = 0; for (const w of new Set([...words(g.name), ...words(g.alias)])) if (/^[a-z]/.test(w)) { if (!/^(?:kva?|kw|mm|va|vdc|din)$/.test(w) && new RegExp(`(?:^|[^a-z0-9])${w.replace(/[^a-z0-9ก-๙]/g, '.')}(?:$|[^a-z0-9])`).test(q)) s += Math.max(6, w.length); } else if (/^\d/.test(w)) { if (q.includes(` ${w} `)) s += 1; } else if (q.includes(w)) s += w.length > 3 ? w.length : w.length * 0.4; if (s > 5 && (!best || s > best.s)) best = { g, s }; } return best?.g; }
const ENCW = [[/ชั่วคราว|หน้างาน/, 'temp'], [/กันระเบิด/, 'exd'], [/ริมทาง|pillar/i, 'pillar'], [/สแตนเลส.*(?:ภายนอก|กันฝน|กันน้ำ|นอก)/, 'outss'], [/สแตนเลส/, 'sswall'], [/ไฟเบอร์|frp/i, 'frp'], [/mdb.*(?:ภายนอก|กันฝน)/i, 'outmdb'], [/ภายนอก|กันฝน|กลางแจ้ง|นอกอาคาร/, 'outwall'], [/กันน้ำ|ip65/i, 'poly'], [/mcc/i, 'mcc'], [/ฉุกเฉิน|emdb/i, 'emdb'], [/ฝังผนัง/, 'lcflush'], [/consumer|คอนซูมเมอร์/i, 'cuplas'], [/load\s*center|โหลดเซ็นเตอร์/i, 'lcsteel'], [/คอนโทรล|control/i, 'ctrl']], encIn = (t) => ENCW.find(([re]) => re.test(t))?.[1];
const WAYW = [[/busway|บัสเวย์|บัสดัก/i, 'busway'], [/ladder|แลดเดอร์|รางบันได/i, 'ladder'], [/ตะแกรง|mesh/i, 'mesh'], [/cable\s*tray|เคเบิลเทรย์|รางเคเบิล|tray/i, 'tray'], [/wireway|ไวร์เวย์/i, 'wireway'], [/trunking|รางครอบ|รางพลาสติก/i, 'trunk'], [/hdpe/i, 'hdpe'], [/ฝังดิน|ใต้ดิน/, 'bury'], [/ท่ออ่อน|flex/i, 'flex'], [/imc/i, 'imc'], [/rsc/i, 'rsc'], [/emt/i, 'emt'], [/ท่อเหลือง|pvc\s*เหลือง/i, 'pvcy'], [/ท่อขาว|ท่อ\s*pvc|pvc\s*ขาว/i, 'pvcw'], [/เดินลอย|กิ๊บ|เกาะผนัง/, 'clip']], wayIn = (t) => WAYW.find(([re]) => re.test(t))?.[1];
export function run(p0, text, ctx = {}) {
  const t = norm(text), p = clone(p0), sel = p.nodes.find((n) => n.id === ctx.sel) ?? null, named = find(p, t), target = named ?? sel, root = rootOf(p);
  const done = (say, x = {}) => (auto(p), { say, p, changes: diff(p0, p), before: check(p0), after: check(p), ...x });
  if (!t) return { say: ['พิมพ์คำสั่งหรืออาการที่พบได้เลย'], actions: HELP };
  if (/^(?:ช่วย|help|ทำอะไรได้)/i.test(t) && t.length < 25) return { say: ['สั่งออกแบบ เพิ่มหรือแก้วงจร วิเคราะห์ แก้ให้ผ่าน จำลองเหตุ หรือบอกอาการหน้างานได้ เช่น'], actions: HELP };
  if (/(?:ออกแบบ|สร้าง|วางระบบ|ทำ).*(?:บ้าน|โรงงาน|อาคาร|สำนักงาน|ออฟฟิศ|ร้าน|คลังสินค้า|โกดัง|คลินิก|โรงแรม|โรงเรียน|ทาวน์)|ห้องนอน.*ห้องน้ำ/.test(t)) {
    const d = design(t), r = solve(d.p), q = r.R[r.root.id], F = check(d.p, r);
    return { say: [`ออกแบบแล้ว ${d.p.nodes.filter((n) => n.type === 'load').length} วงจร ใน ${d.p.nodes.filter((n) => n.type === 'board').length} ตู้ โหลดหลังดีมานด์ ${fmt(q.kVA)} kVA ${fmt(q.Ib)} A`, `ผลตรวจ: ${count(F)}`], assume: d.notes, p: d.p, replace: true, confirm: p0.nodes.some((n) => n.type === 'load') ? 'แบบใหม่จะแทนที่งานที่เปิดอยู่' : null, F: F.filter((x) => x.sev === 'fail' || x.sev === 'warn') };
  }
  const sm = /ลัดวงจร|ช็อตวงจร|short/i.test(t) ? 'short' : /โหลดเกิน|overload/i.test(t) ? 'overload' : /ไฟรั่ว.*mA/i.test(t) ? 'leak' : /ไฟรั่ว|ลงโครง|ลงดิน/.test(t) ? 'ground' : /คน.*(?:จับ|สัมผัส|ดูด)|ไฟดูด/.test(t) ? 'shock' : /ไฟดับ|ไฟฟ้าดับ/.test(t) ? 'outage' : null;
  if (/จำลอง|ถ้า|ลอง/.test(t) && sm) { const n = target ?? p.nodes.find((q) => q.type === 'load' && !idle(q)) ?? root; if (idle(n) && sm !== 'outage') return { say: ['วงจรนี้ยังไม่มีโหลด เลือกวงจรที่มีโหลดก่อน'] }; const a = { type: sm, node: n.id, k: grab(t, new RegExp(N + '\\s*เท่า')) ?? 2, mA: grab(t, new RegExp(N + '\\s*mA', 'i')) ?? 100 }; return { say: ['จำลองแล้ว ดูผลที่ Diagram และ 3 มิติ'], sim: a, sel: n.id }; }
  if (/สมดุล(?:เฟส|โหลด)?|balance/i.test(t) && !/ไม่สมดุล|ทำไม/.test(t)) { balance(p); const a = solve(p0), b = solve(p); return done([`สลับเฟสแล้ว กระแสสูงสุดที่เมน ${fmt(a.R[root.id].Ib)} → ${fmt(b.R[root.id].Ib)} A นิวทรัล ${fmt(a.R[root.id].neutral)} → ${fmt(b.R[root.id].neutral)} A`]); }
  if (/(?:pf|power factor|ตัวประกอบกำลัง|เพาเวอร์แฟกเตอร์)/i.test(t)) {
    const want = Math.min(0.99, grab(t, /(0\.\d+)/) ?? 0.95), q = kvarFor(p, want), r = solve(p).R[root.id]; if (solve(p).R[root.id].phases === 1) return { say: ['ระบบ 1 เฟสของบ้านไม่จำเป็นต้องติด Capacitor bank'] }; if (q < 1) return { say: [`PF ตอนนี้ ${r.pf.toFixed(2)} ถึงเป้าหมาย ${want} แล้ว`] };
    const step = [5, 10, 15, 20, 25, 30, 40, 50, 60, 75, 100, 125, 150, 200, 250, 300, 400, 500].find((x) => x >= q) ?? Math.ceil(q / 50) * 50; addLoads(p, root.id, [{ n: 1, node: { type: 'load', kind: 'cap', model: 'capb', name: 'Capacitor bank', kW: step, pf: 1, eff: 1, phases: 3, len: 5, qty: 1 } }]);
    return done([`ต้องเติมราว ${fmt(q)} kvar จึงใส่ ${step} kvar PF ${r.pf.toFixed(2)} → ${solve(p).R[root.id].pf.toFixed(2)}`, 'ควรใช้ชุดควบคุมอัตโนมัติ และตรวจฮาร์มอนิกก่อนติดตั้ง']);
  }
  if (/^(?:ช่วย)?\s*(?:แก้|ซ่อม|ปรับ)(?:ไข|ให้)?\s*(?:ปัญหา|ผ่าน|ทั้งหมด|ระบบ|อัตโนมัติ|เกณฑ์|ที่ไม่ผ่าน)|แก้ให้ผ่าน|แก้ปัญหา/.test(t)) {
    const f = fixAll(p0); if (!f.changes.length) return { say: [f.left.length ? 'ข้อที่เหลือแก้เองไม่ได้ ต้องตัดสินใจจากข้อมูลจริง' : 'ไม่มีข้อที่ต้องแก้'], F: f.left };
    return { say: [`แก้แล้ว ${f.changes.length} รายการ`, `ก่อน: ${count(check(p0))}`, `หลัง: ${count(check(f.p))}`, 'ไม่ได้เปลี่ยนโหลดจริง ระยะ แหล่งจ่าย หรือดีมานด์'], p: f.p, changes: f.changes, F: f.left };
  }
  if (/^(?:ช่วย)?\s*(?:วิเคราะห์|ตรวจ|รีวิว|ประเมิน|analy)/i.test(t) && !CASES.some((c) => c.re.test(t))) return { say: [], review: review(p0) };
  if (/^(?:ลบ|เอา.*ออก|ตัดออก)/.test(t)) { const n = named ?? sel; if (!n) return { say: ['ไม่พบชื่อวงจรที่จะลบ พิมพ์ชื่อให้ตรงกับใน Diagram หรือเลือกก่อน'] }; if (n === root) return { say: ['ลบตู้เมนไม่ได้'] }; const ids = treeOf(p, n.id); p.nodes = p.nodes.filter((q) => !ids.includes(q.id)); return done([`ลบ ${n.name}${ids.length > 1 ? ` พร้อมของในตู้ ${ids.length - 1} รายการ` : ''}`], { confirm: `จะลบ ${n.name}`, sel: n.parent }); }
  if (/^(?:ช่วย)?\s*(?:เพิ่ม|ใส่|ติดตั้ง|ติด|วาง|ต่อ)/.test(t)) {
    { const nt = named ? t.replace(named.name, ' ') : t, g = !/เครื่องปั่นไฟ|เบรกเกอร์(?!.*(?:motor|มอเตอร์))/i.test(t) && !parseLoads(nt).length && !/^\S*\s*ตู้/.test(t) ? gearIn(nt) : null; if (g) { const c = Math.min(24, grab(t, new RegExp(N + '\\s*(?:ตัว|ชุด|อัน|จุด)')) ?? 1), n = g.pl === 'out' ? null : named ?? sel ?? root; addAcc(n ? p.nodes.find((q) => q.id === n.id) : p.src, g.key, c); return done([`เพิ่ม ${g.name}${c > 1 ? ` ${c} ชุด` : ''} ที่ ${n ? n.name : 'แหล่งจ่าย'} (${PLACE[g.pl]})`, 'ปรับจำนวนหรือลบได้ที่หัวข้อ "อุปกรณ์ประกอบ"'], { sel: n?.id ?? 'src' }); } }
    const host = named?.type === 'board' ? named : sel?.type === 'board' ? sel : sel ? p.nodes.find((n) => n.id === sel.parent) ?? root : root;
    if (/เครื่องปั่นไฟ|generator|\bgen\b/i.test(t)) { const r = solve(p).R[root.id], k = grab(t, new RegExp(N + '\\s*kva', 'i')) ?? [20, 30, 50, 80, 100, 150, 200, 250, 300, 400, 500, 650, 800, 1000, 1250, 1500, 2000].find((x) => x >= r.kVA * 1.25) ?? 2500; p.src.gen = k; return done([`เพิ่มเครื่องปั่นไฟ ${fmt(k)} kVA พร้อม ATS โหลดตอนนี้ ${fmt(r.kVA)} kVA`, 'ยังไม่ได้ตรวจแรงดันตกตอนสตาร์ตมอเตอร์จากเครื่องปั่นไฟ']); }
    const b = t.match(/(?:ตู้(?:ย่อย|ไฟ)?|\bdb\b)\s*(?:ชื่อ\s*)?([A-Za-z][\w-]{0,20})?/i);
    if (b && !parseLoads(t).length) { const id = uid(), len = grab(t, new RegExp(N + '\\s*(?:เมตร|ม\\.|m\\b)', 'i')) ?? 20; p.nodes.push({ id, type: 'board', parent: host.id, name: b[1] ?? names(p, 'DB', 1)[0], len, enc: encIn(t) ?? '', phases: /1\s*เฟส/.test(t) ? 1 : 3 }); p.nodes = normalize(p).nodes; const n = p.nodes.find((q) => q.id === id); sizeNode(p, n, true); return done([`เพิ่มตู้ ${n.name} ต่อจาก ${host.name}`], { sel: id }); }
    if (/เบรกเกอร์|breaker|ลูกย่อย|สำรอง|\b(?:mcb|mccb|rcbo|spd)\b|กันไฟกระชาก/i.test(t) && !parseLoads(t).length) {
      const spd = /spd|กระชาก/i.test(t), A = grab(t, new RegExp(N + '\\s*(?:a\\b|แอมป์|แอมแปร์|at\\b)', 'i')) ?? (spd ? 32 : 16), ct = Math.min(24, grab(t, new RegExp(N + '\\s*(?:ตัว|ลูก|อัน)')) ?? 1), three = solve(p).R[host.id].phases === 3 && (spd || /3\s*(?:เฟส|p\b|โพล)/i.test(t) || A > 63); if (!BREAKERS.includes(A)) return { say: [`ไม่มีเบรกเกอร์ ${A} A ในรายการ ขนาดที่ใช้ได้ ${BREAKERS.filter((x) => x <= 630).join(', ')}`] };
      const ids = names(p, spd ? 'SPD' : 'สำรอง', ct).map((name) => { const id = uid(); p.nodes.push({ id, type: 'load', kind: spd ? 'spd' : 'spare', parent: host.id, name, In: A, phases: three ? 3 : 1, rcd: /rcbo|กันดูด/i.test(t) ? 'A30' : 'none', aB: false }); return id; }); p.nodes = normalize(p).nodes;
      return done([`เพิ่ม${spd ? ' SPD' : `เบรกเกอร์สำรอง ${A} A ${three ? '3' : '1'} เฟส`} ${ct} ตัวที่ ${host.name}`, ...(spd ? ['เลือกค่า Up, In และ Imax กับเบรกเกอร์หรือฟิวส์สำรองตามคู่มือผู้ผลิต'] : ['เลือกเบรกเกอร์แล้วกด "เลือกโหลด" เมื่อรู้ว่าจะจ่ายอะไร'])], { sel: ids[0] });
    }
    const L = parseLoads(named?.type === 'board' ? t.replace(new RegExp('(?:ที่|ใน|เข้า)?\\s*(?:ตู้\\s*)?' + named.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'), ' ') : t); if (!L.length) return { say: ['ยังไม่รู้จักอุปกรณ์นี้ ลองระบุชนิดกับขนาด เช่น "เพิ่มมอเตอร์ 7.5 kW 2 ตัว ห่าง 30 เมตร" หรือเลือกจากคลังอุปกรณ์'] };
    const ids = addLoads(p, host.id, L), S = solve(p); return done([`เพิ่ม ${ids.length} วงจรที่ ${host.name} พร้อมเลือกสายและเบรกเกอร์`, ...ids.slice(0, 6).map((id) => { const n = p.nodes.find((q) => q.id === id), r = S.R[id]; return `${n.name}: ${fmt(r.Ib)} A ใช้ ${n.curve}${n.In} สาย ${cableText(n)} mm² ตก ${fmt(r.cum)}%`; })], { sel: ids[0] });
  }
  if (/^(?:เปลี่ยน|ปรับ|ตั้ง|แก้|ย้าย|กำหนด|เดิน)/.test(t) && target) {
    const n = p.nodes.find((q) => q.id === target.id), rest = named ? t.replace(new RegExp(named.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'), ' ') : t, say = [];
    const mm = grab(rest.replace(/iec\s*01/i, ''), new RegExp('สาย[^\\d]*' + N)) ?? grab(rest, new RegExp(N + '\\s*(?:mm|ตร\\.?\\s*มม|sq)', 'i')), A = grab(rest, new RegExp('(?:เบรกเกอร์|breaker)[^\\d]*' + N, 'i')) ?? grab(rest, new RegExp(N + '\\s*(?:a\\b|แอมป์|แอมแปร์)', 'i')), len = grab(rest, new RegExp('(?:ระยะ|ยาว|ห่าง)[^\\d]*' + N)), kw = grab(rest, new RegExp(N + '\\s*(?:kw|กิโลวัตต์)', 'i')), L = rest.match(/\bL([123])\b/i), cv = rest.match(/(?:curve|เคิร์ฟ|โค้ง)\s*([BCD])/i);
    if (/ย้าย/.test(t)) { const b = p.nodes.filter((q) => q.type === 'board' && q.id !== n.id && t.toLowerCase().includes(q.name.toLowerCase())).pop(); if (b && n !== root && !treeOf(p, n.id).includes(b.id)) { n.parent = b.id; n.pos = null; say.push(`ย้าย ${n.name} ไป ${b.name}`); } }
    if (n.type === 'board' && encIn(rest) && !wayIn(rest)) { n.enc = encIn(rest); say.push(`แบบตู้ ${ENC[n.enc].name}`); } if (wayIn(rest)) { n.way = wayIn(rest); say.push(`เดินด้วย ${WAYS[n.way].name}`); }
    const wt = rest.match(/\b(nyy|vct|cv|frc|thw|iec\s*01)\b|xlpe|ทนไฟ/i); if (wt) { const u = wt[0].toLowerCase().replace(/\s/g, ''); n.wire = u === 'thw' || u === 'iec01' ? 'IEC01' : u === 'xlpe' ? 'CV' : u === 'ทนไฟ' ? 'FRC' : u.toUpperCase(); n.aT = false; say.push(`ชนิดสาย ${n.wire}`); }
    if (mm != null) { if (SIZES.includes(mm)) { n.size = mm; n.runs = 1; n.aC = false; say.push(`สาย ${mm} mm²`); } else return { say: [`ไม่มีสาย ${mm} mm² ในรายการ ขนาดที่ใช้ได้ ${SIZES.join(', ')}`] }; } if (A != null) { if (BREAKERS.includes(A)) { n.In = A; n.aB = false; say.push(`เบรกเกอร์ ${A} A`); } else return { say: [`ไม่มีเบรกเกอร์ ${A} A ในรายการ`] }; }
    if (len) { n.len = len; say.push(`ระยะ ${len} ม.`); } if (kw && n.type === 'load') { n.kW = kw; say.push(`โหลด ${kw} kW`); } if (L && n.phases === 1) { n.ph = L[1] - 1; say.push(`เฟส ${PH[n.ph]}`); } if (cv) { n.curve = cv[1].toUpperCase(); n.aB = false; say.push(`Curve ${n.curve}`); }
    if (say.length) { p.nodes = normalize(p).nodes; auto(p); const F = check(p).filter((x) => x.node === n.id && (x.sev === 'fail' || x.sev === 'warn')); return done([`${n.name}: ${say.join(' ')}`, F.length ? 'หลังเปลี่ยนมีข้อที่ต้องดู' : 'หลังเปลี่ยนผ่านเกณฑ์ของวงจรนี้'], { F, sel: n.id }); }
  }
  const d = diagnose(p0, t, ctx.sel); if (d) return { say: [`อาการ: ${d.title}`], diag: d, F: d.F, sel: d.node, safe: SAFE, actions: d.cmd && d.F.length ? [d.cmd] : [] };
  if (/ทำไม|เพราะอะไร|เท่าไร|เท่าไหร่|กี่|อธิบาย|สถานะ|ข้อมูล|ใช้สาย|ใช้เบรกเกอร์/.test(t) && target) { const S = solve(p0), n = target, r = S.R[n.id], F = check(p0, S).filter((x) => x.node === n.id); return { say: [`${n.name}: ${fmt(Math.abs(r.kW))} kW กระแส ${fmt(r.Ib)} A ${r.phases === 1 ? PH[r.ph] : '3 เฟส'}`, `เบรกเกอร์ ${n.curve}${n.In} A ${n.kA} kA ${n.rcd === 'none' ? '' : RCDS[n.rcd]} สาย ${cableText(n)} mm² รับได้ ${fmt(r.Iz)} A ยาว ${n.len} ม.`, `แรงดันตกรวม ${fmt(r.cum)}% ลัดวงจรต้นสาย ${fmt(r.ikStart / 1000)} kA ปลายสาย ${fmt(r.ikEnd / 1000)} kA`], F, sel: n.id }; }
  const L = parseLoads(t); if (L.length && /\d/.test(t)) return run(p0, 'เพิ่ม ' + t, ctx);
  return { say: ['ยังไม่เข้าใจคำสั่งนี้ ลองแบบตัวอย่างด้านล่าง หรือบอกอาการ เช่น "เบรกเกอร์แอร์ทริปบ่อย" "ไฟตกปลายสาย"'], actions: HELP };
}
