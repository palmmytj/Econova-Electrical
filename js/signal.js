// ระบบควบคุม: เครื่องปลายทาง (AHU, OAU, ห้อง) และสายสัญญาณทีละแกน ไม่มี DOM และ THREE จึงทดสอบด้วย Node ได้
export const EQ = { ahu: 'AHU', oau: 'OAU', room: 'ห้องควบคุมอากาศ', other: 'อุปกรณ์อื่น' };
const CC = ['#ffffff', '#8a5a2b', '#2f9e4f', '#f2cf1d', '#8d9096', '#e58fb0', '#3aa0e8', '#d3182c'];
// n = จำนวนแกน, k = ประเภทสาย, s = ขนาดต่อแกน
export const STYPE = {
  v2: { k: 'LIYCY มีชีลด์', n: 2, s: '0.75' }, v3: { k: 'LIYCY มีชีลด์', n: 3, s: '0.75' }, v4: { k: 'LIYCY มีชีลด์', n: 4, s: '0.75' }, v7: { k: 'LIYCY มีชีลด์', n: 7, s: '0.75' },
  h2: { k: 'สายทนความร้อน', n: 2, s: '0.75' }, r2: { k: 'RS485 คู่บิดเกลียวมีชีลด์', n: 2, s: '0.75' }, r4: { k: 'RS485 คู่บิดเกลียวมีชีลด์', n: 4, s: '0.75' },
  p3: { k: 'THW (IEC01) L N PE', n: 3, s: '2.5' },
};
export const coreColor = (t, i) => (t === 'p3' ? ['#8a5a2b', '#3aa0e8', '#4caf50'][i] : CC[i % 8]);
export const sigText = (t) => `${STYPE[t].k} ${STYPE[t].n}C × ${STYPE[t].s} mm²`;
// อุปกรณ์ปลายสาย: สีเส้นและจุดติดตั้งบนเครื่อง
export const DEV = {
  vsd: ['VSD สั่งเดินและ Fault', '#6b3fa0', 1], spd: ['VSD ความถี่ 4–20 mA', '#9a6bd0', 1], mcv: ['วาล์วน้ำเย็น', '#1f6fd6', 1], aft: ['Air flow', '#12894a', -1], dps: ['DPS พัดลม', '#4b2a87', -1], tms: ['Thermostat 90 °C', '#d3182c', -1],
  pti: ['PT100 ลมเข้า Heater', '#94521a', -1], pto: ['PT100 ลมออก Heater', '#c47a35', -1], nth: ['NTC ขั้ว Heater', '#0f8f92', -1], ntm: ['NTC มอเตอร์', '#d6308f', -1], nto: ['NTC ลมหลังคอยล์', '#0f8f92', -1], th: ['T&H', '#e87a00', -1], dpt: ['DPT แรงดันห้อง', '#12894a', -1], led: ['จอ LED สัญญาณ', '#1f6fd6', 1], ledp: ['จอ LED ไฟ 220 V', '#c8371e', 1], oth: ['อุปกรณ์อื่น', '#52625b', -1],
};
const str = (v, d, n) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, n) : d), idOk = (v) => typeof v === 'string' && /^[\w-]{1,40}$/.test(v), L = (v, n) => (Array.isArray(v) ? v : []).slice(0, n);
export function cleanSig(raw, nodes) {
  const board = (id) => (nodes.find((n) => n.id === id && n.type === 'board') ?? nodes.find((n) => !n.parent)).id, seen = new Set(), used = new Set(), eq = [], cab = [];
  for (const e of L(raw?.eq, 16)) { if (!e || !idOk(e.id) || seen.has(e.id)) continue; seen.add(e.id); const heat = e.kind === 'ahu' && nodes.some((n) => n.id === e.heat && n.type === 'load') && !used.has(e.heat) ? e.heat : ''; if (heat) used.add(heat); const kind = Object.hasOwn(EQ, e.kind) ? e.kind : 'other'; eq.push({ id: e.id, kind, name: str(e.name, EQ[kind], 40), board: board(e.board), heat }); }
  if (!eq.length) return null; const ids = new Set(eq.map((e) => e.id)), cid = new Set();
  for (const c of L(raw.cab, 200)) { if (!c || !idOk(c.id) || cid.has(c.id) || !ids.has(c.eq)) continue; cid.add(c.id); const t = Object.hasOwn(STYPE, c.t) ? c.t : 'v2', dev = Object.hasOwn(DEV, c.dev) ? c.dev : 'oth', core = (a) => Array.from({ length: STYPE[t].n }, (_, i) => str(a?.[i], '', 16)); cab.push({ id: c.id, eq: c.eq, dev, name: str(c.name, DEV[dev][0], 60), t, a: core(L(c.a, 8)), b: core(L(c.b, 8)), hold: Math.max(0, Math.min(STYPE[t].n, Math.round(Number(c.hold)) || 0)), len: Math.max(0, Math.min(2000, Number(c.len) || 0)), note: str(c.note, '', 200), via: [...new Set(L(c.via, 8))].filter((v) => ids.has(v) && v !== c.eq) }); }
  return { eq, cab };
}
export const cabsOf = (p, id) => (p.sig?.cab ?? []).filter((c) => c.eq === id), viaOf = (p, id) => (p.sig?.cab ?? []).filter((c) => c.via.includes(id));
export const boardOf = (p, c) => p.sig.eq.find((e) => e.id === c.eq).board;
// ชุดสายมาตรฐานตามผังขั้ว X2 ของตู้ CP-EH
export const STD = [['ahu', 'AHU-01'], ['ahu', 'AHU-02'], ['oau', 'OAU'], ['room', 'ห้อง']];
export function standard(i, board, heat = '') {
  const [kind, name] = STD[i], id = ['ahu1', 'ahu2', 'oau', 'room'][i], cab = [], add = (dev, t, a, b, o = {}) => cab.push({ id: `${id}_${dev}`, eq: id, dev, name: DEV[dev][0], t, a: a.split(' '), b: b.split(' '), ...o });
  if (i < 2) { const [AI, PI, PO] = [['AI1+', 'PA', 'PB'], ['AI2+', 'PC', 'PD']][i], n = i + 1;
    add('vsd', 'v4', `12-K${n} 08-K${n} X0${i}-2 N24`, 'DCM MI1 RA RC', { note: 'ยืนยันชื่อขั้วกับ VSD ตัวจริง' }); add('spd', 'v2', `AO${n} N24`, 'ACI ACM'); add('mcv', 'v4', `P24 N24 AO${n + 3} AI${n + 3}+`, 'SP SN Y X', { hold: 1, note: 'พักแกนตำแหน่งวาล์วไว้ เพราะวาล์วส่ง 0–10 V แต่ช่องรับเป็น 4–20 mA' });
    add('aft', 'v2', `P24 ${AI}`, '+ −'); add('dps', 'v2', `X0${i + 5}-2 N24`, 'NO COM'); add('tms', 'h2', `X0${i + 3}-2 N24`, '1 2', { note: 'หน้าสัมผัส NC ควรต่ออนุกรมกับคอยล์แมกเนติกด้วย ไม่พึ่ง PLC อย่างเดียว' }); add('pti', 'v3', `${PI}0 ${PI}1 ${PI}G`, 'A B b', { note: 'ยืนยันขั้ว 0/1 บนโมดูลก่อนต่อ' }); add('pto', 'v3', `${PO}0 ${PO}1 ${PO}G`, 'A B b', { note: 'ห่าง Heater อย่างน้อย 0.5 ม.' }); add('nth', 'h2', `NTC${n}+ NTC${n}−`, '1 2'); add('ntm', 'v2', `NTC${n + 2}+ NTC${n + 2}−`, '1 2');
    if (!i) add('th', 'r4', 'P24 N24 A2 B2', 'V+ GND A B', { via: ['ahu2', 'oau'], note: 'ต่อพ่วงเส้นเดียว ใส่ 120 Ω คร่อม A–B ที่ตัวสุดท้าย' }); }
  if (i === 2) { add('vsd', 'v4', '12-K5 08-K5 X02-2 N24', '+24V DI1 RO RO', { note: 'ขั้วขึ้นกับ Macro ของ VSD เช็กจัมเปอร์ GND–DCOM' }); add('spd', 'v2', 'AO3 N24', 'AI2 AGND'); add('mcv', 'v4', 'P24 N24 AO6 AI6+', '24V 0V IN FB', { hold: 4, note: 'ยังไม่ทราบรุ่นวาล์ว ห้ามต่อจนกว่าจะเช็ก' }); add('dps', 'v2', 'X07-2 N24', 'NO COM'); add('ntm', 'v2', 'NTC5+ NTC5−', '1 2'); add('nto', 'v2', 'NTC6+ NTC6−', '1 2'); }
  if (i === 3) { add('th', 'r4', 'P24 N24 A1 B1', 'V+ GND A B', { name: 'T&H TH1 ถึง TH8 ต่อพ่วง', note: 'เข้าออกทุกตัว ห้ามแตกกิ่ง ใส่ 120 Ω ที่ TH8' }); add('dpt', 'v2', 'P24 AI3+', '+ −'); add('led', 'r2', 'A3 B3', 'A B'); add('ledp', 'p3', 'L N PE', 'L N PE', { note: 'แบบยังไม่ระบุขั้วและเบรกเกอร์ที่จ่าย แยกท่อจากสายสัญญาณ' }); }
  return { eq: { id, kind, name, board, heat }, cab };
}
export function addStandard(p, i, board, heat) { const s = standard(i, board, heat), g = p.sig ??= { eq: [], cab: [] }; if (g.eq.some((e) => e.id === s.eq.id)) return; g.eq.push(s.eq); g.cab.push(...s.cab); const a = g.cab.find((c) => c.id === 'ahu1_th'); if (a) a.via = ['ahu2', 'oau'].filter((v) => g.eq.some((e) => e.id === v)); }
// ขั้วเดียวกันถูกใช้ซ้ำในตู้เดียวกัน ยกเว้นขั้วจ่ายไฟร่วม
export function sigIssues(p) {
  if (!p.sig) return []; const m = new Map(), o = []; for (const c of p.sig.cab) for (const t of c.a) { if (!t || /^(P24|N24|L|N|PE|0V|GND|COM)$/i.test(t)) continue; const k = `${boardOf(p, c)}|${t}`; (m.get(k) ?? m.set(k, []).get(k)).push(c); }
  for (const [k, l] of m) if (l.length > 1) o.push({ id: 'dup:' + k, term: k.split('|')[1], board: k.split('|')[0], cabs: l }); return o;
}
// ไดอะแกรมต่อขั้ว: ซ้ายคือตู้ ขวาคืออุปกรณ์ ระบุประเภทและขนาดสายทุกเส้น
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
export function sigSvg(p, id, sel, powerRow) {
  const e = p.sig.eq.find((q) => q.id === id), rows = [...cabsOf(p, id).map((c) => [c, 0]), ...viaOf(p, id).map((c) => [c, 1])], INK = '#0b1a14', o = []; let y = 44, no = 0; const tx = (x, Y, s, a = 'start', z = 13, w = 400, c = INK) => `<text x="${x}" y="${Y}" text-anchor="${a}" font-size="${z}" font-weight="${w}" fill="${c}">${esc(s)}</text>`;
  o.push(tx(112, 26, `ตู้ ${p.nodes.find((n) => n.id === e.board).name.slice(0, 26)}`, 'middle', 14, 700), tx(362, 26, 'ประเภทและขนาดสาย', 'middle', 14, 700), tx(650, 26, e.name, 'start', 14, 700));
  const row = (key, A, B, cols, title, sub, label, l2, col, hold, on, num) => { const n = A.length, h = Math.max(n * 24, 48) + 16, k = (h - n * 24) / 2; let g = `<g data-id="${key}" class="n${on ? ' on' : ''}"><rect class="hit" x="6" y="${y}" width="888" height="${h - 4}" rx="4"/>`;
    A.forEach((a, i) => { const Y = y + k + i * 24 + 10, d = i >= n - hold ? ' stroke-dasharray="7 5"' : ''; g += `<path d="M164 ${Y}H560" stroke="${INK}" stroke-width="5"${d}/><path d="M164 ${Y}H560" stroke="${cols(i)}" stroke-width="3"${d}/><rect x="60" y="${Y - 10}" width="104" height="20" rx="2" fill="${INK}"/><rect x="560" y="${Y - 10}" width="76" height="20" rx="2" fill="${INK}"/>${tx(112, Y + 4.5, a || '–', 'middle', 13, 400, '#fff')}${tx(598, Y + 4.5, B[i] || '–', 'middle', 13, 400, '#fff')}`; });
    const m = y + h / 2 - 2; g += `<rect x="214" y="${y + k - 3}" width="296" height="${n * 24 - 2}" rx="8" fill="${col}"/>${tx(362, m - 3, label, 'middle', 13, 700, '#fff')}${tx(362, m + 14, l2, 'middle', 13, 600, '#fff')}<circle cx="32" cy="${m}" r="14" fill="${col}"/>${tx(32, m + 5, num, 'middle', 13, 700, '#fff')}${tx(650, m - 3, title, 'start', 14, 700)}${tx(650, m + 15, sub, 'start', 12.5, 400, '#52625b')}</g>`; o.push(g); y += h; };
  if (powerRow) row(powerRow.id, powerRow.a, powerRow.b, (i) => (i === powerRow.a.length - 1 ? '#4caf50' : ['#8a5a2b', '#1b1e21', '#8d9096', '#3aa0e8'][i]), powerRow.title, powerRow.sub, powerRow.type, powerRow.size, '#c8371e', 0, sel === powerRow.id, 'ไฟ');
  for (const [c, via] of rows) { const s = STYPE[c.t], chain = [c.eq, ...c.via], j = chain.indexOf(id), nm = (v) => p.sig.eq.find((q) => q.id === v)?.name ?? ''; row('s:' + c.id, via ? c.b : c.a, c.b, (i) => coreColor(c.t, i), c.name, via ? `ต่อพ่วงมาจาก ${nm(chain[j - 1])}` : c.hold ? (c.hold >= s.n ? 'เส้นประ: ห้ามต่อจนกว่าจะเช็ก' : 'เส้นประ: พักแกนไว้ ยังไม่ต่อ') : c.via.length ? `ต่อพ่วงไป ${c.via.map(nm).join(' → ')}` : c.len ? `ยาว ${c.len} ม.` : '', s.k, `${s.n} แกน × ${s.s} mm²`, DEV[c.dev][1], c.hold, sel === 's:' + c.id, via ? '+' : ++no); }
  return { body: o.join(''), box: [0, 0, 900, y + 12] };
}
