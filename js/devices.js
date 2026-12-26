// อุปกรณ์จากคลังโมเดลของ ECO NOVA Build -> โหลดไฟฟ้าในวงจร
import { KINDS, WIRES } from './model.js';
import { ENC, WAYS, PLACE, gears } from './gear.js';
const HEAT = /^(heater|wheat|hwt|stove|oveni|oven|boiler|steamh|dishw|dryer2|hdry)$/, OUT = /^(outlet|cee|exout|al_drcs316)$/;
const AIR = /^(ac\w*|exac|fcu|spotac|crac|rtu|vrf|heatp)$/, PLUG = /^(fridge2?|tv|micro|hood|cooler|copier|proj|frzc|showc|icem|vend|airp|sfan|pc|scale|desklt|floorl|shoe|clrack|ioniz|pcnt|hbed|bed|esd|tapem|rackit|cctvb?|wifi|access|speaker|excam)$/;
const MOTOR = /^(pump|comp|dryer|boost|sump|blow|vac|motor|exmot|machine|mixer|conveyor|inclc|crane|hoist|jib|gantry|glift|lift|liftt|ctower|chiller|chsm|ahu|cenf|wallfan|jetf|hvls|dustc|scrub|fpress|clar|jockey|cnc|lathe|mill|drillp|press|inject|grind|fillm|condr|exfanx|washer|ro|sgate|wrapm|evapc|pfan|exfan|inlf|cdr|erv|cfan|airc|dehum)$/;
export function kindOf(k, i) {
  if (i.kd) return i.kd; if (k === 'ev') return 'ev'; if (i.lm || /exit|emlight|insect|dmg203/.test(k)) return 'light'; if (OUT.test(k)) return 'outlet';
  if (/^(heater|wheat)$/.test(k)) return 'heater'; if (AIR.test(k)) return 'air'; if (MOTOR.test(k)) return 'motor'; return 'other';
}
const GROUPS = { light: 'แสงสว่าง', outlet: 'เต้ารับและ EV', ev: 'เต้ารับและ EV', heater: 'เครื่องใช้ไฟฟ้า', app: 'เครื่องใช้ไฟฟ้า', air: 'ปรับอากาศและพัดลม', hvac: 'ปรับอากาศและพัดลม', motor: 'มอเตอร์ ปั๊ม และเครื่องจักร', util: 'มอเตอร์ ปั๊ม และเครื่องจักร', fac: 'ลิฟต์ เครน และคลังสินค้า', ex: 'กันระเบิด', clean: 'คลีนรูม', sys: 'สื่อสารและความปลอดภัย', src: 'โซลาร์และคุณภาพไฟฟ้า' };
let cache = null;
export function devices() {
  if (cache) return cache; const L = globalThis.BLIB?.items; if (!L) return []; cache = [];
  for (const [k, i] of Object.entries(L)) {
    if (!(i.load > 0) || ['str', 'san'].includes(i.cat) && !/hdry/.test(k)) continue;
    const kind = kindOf(k, i), g = i.cat === 'ex' ? 'ex' : kind === 'light' || kind === 'outlet' || kind === 'ev' ? kind : i.cat === 'ele' || i.cat === 'fire' ? 'sys' : GROUPS[i.cat] ? i.cat : kind === 'heater' ? 'heater' : 'app';
    // ค่าในคลังเป็นกำลังไฟฟ้าเข้า จึงใช้ eff = 1
    cache.push({ key: k, name: i.name, kind, kW: i.load, eff: 1, phases: i.ph ? i.ph : i.kd ? 1 : k === 'ev' ? 1 : k === 'cee' || i.load >= 3.7 && !['light', 'ev', 'heater'].includes(kind) && i.cat !== 'app' ? 3 : 1, group: i.gp ?? GROUPS[g], alias: i.al });
  }
  cache.push({ key: 'solar', name: 'โซลาร์เซลล์พร้อม Inverter 5 kW', kind: 'pv', kW: 5, eff: 1, phases: 1, group: GROUPS.src }, { key: 'solar', name: 'โซลาร์เซลล์พร้อม Inverter 50 kW 3 เฟส', kind: 'pv', kW: 50, eff: 1, phases: 3, group: GROUPS.src },
    { key: 'capb', name: 'ตู้ Capacitor bank 50 kvar', kind: 'cap', kW: 50, eff: 1, phases: 3, group: GROUPS.src }, { key: 'ups', name: 'UPS 10 kVA', kind: 'other', kW: 9, eff: 0.95, phases: 3, group: GROUPS.src });
  return cache;
}
// แบบตู้ ชนิดสาย และวิธีเดินสาย เลือกจากคลังได้เหมือนอุปกรณ์
export const enclosures = () => Object.entries(ENC).map(([k, e]) => ({ key: 'c_' + k, enc: k, name: e.name, sub: e.use, group: e.out ? 'ตู้ไฟฟ้าภายนอกอาคาร' : 'ตู้ไฟฟ้าภายในอาคาร', alias: 'ตู้ไฟ db mdb cabinet enclosure ' + (e.out ? 'ภายนอก outdoor กันน้ำ กันฝน' : 'ภายใน indoor') }));
export const cables = () => Object.entries(WIRES).map(([k, w]) => ({ key: 'w_' + k, wire: k, name: w.name, sub: w.use, group: 'สายไฟ', alias: 'สายไฟ cable wire thw nyy xlpe ' + k })), ways = () => Object.entries(WAYS).map(([k, w]) => ({ key: 'y_' + k, way: k, name: w.name, sub: w.use, group: 'ท่อและรางเดินสาย', alias: 'ท่อ ราง รางไฟ conduit tray trunking ' + k }));
export const gearItems = () => gears().map((g) => ({ ...g, gear: 1, sub: PLACE[g.pl] }));
export const DEFAULT_MODEL = { light: 'panel', outlet: 'outlet', air: 'acwall', heater: 'heater', motor: 'motor', ev: 'ev', pv: 'solar', cap: 'capb', other: 'machine' };
export const modelOf = (n) => { const L = globalThis.BLIB?.items ?? {}; return L[n.model] ? n.model : DEFAULT_MODEL[n.kind] ?? 'machine'; };
export const toNode = (d) => ({ type: 'load', kind: d.kind, model: d.key, name: d.name, kW: d.kW, eff: d.eff, pf: d.kind === 'light' ? 0.95 : KINDS[d.kind].pf, phases: d.phases, qty: 1 });

// เบรกเกอร์และอุปกรณ์ในตู้: ใส่ไว้ก่อนแล้วค่อยเลือกโหลดภายหลังได้
export const PANEL_GROUP = 'เบรกเกอร์และอุปกรณ์ในตู้';
export function breakers(phases) {
  const o = [], add = (name, x, alias) => o.push({ group: PANEL_GROUP, name, alias, brk: { type: 'load', kind: 'spare', name: 'สำรอง', kW: 0, qty: 1, curve: 'C', kA: 6, rcd: 'none', phases: 1, aB: false, ...x } });
  const P = phases === 1 ? [1] : [1, 3];
  for (const p of P) for (const In of [16, 20, 32, 40, 63]) add(`เบรกเกอร์ MCB ${p + 1}P ${In} A`, { In, phases: p, np: true }, 'ลูกย่อย breaker mcb ตัดนิวทรัล');
  for (const p of P) for (const In of [10, 16, 20, 25, 32, 40, 50, 63]) add(`เบรกเกอร์ MCB ${p}P ${In} A`, { In, phases: p }, 'ลูกย่อย breaker mcb miniature');
  for (const In of [16, 20, 32]) add(`เบรกเกอร์กันดูด RCBO ${In} A 30 mA`, { In, rcd: 'A30' }, 'ลูกย่อย breaker rcbo rccb rcd ไฟรั่ว กันดูด');
  if (phases === 3) for (const In of [80, 100, 125, 160, 200, 250, 315, 400, 630]) add(`เบรกเกอร์ MCCB 3P ${In} A`, { In, phases: 3, kA: 25 }, 'breaker mccb molded case');
  add(`กันไฟกระชาก SPD Type 2 ${phases === 3 ? '3 เฟส' : '1 เฟส'}`, { kind: 'spd', name: 'SPD', In: 32, phases }, 'surge ฟ้าผ่า เสิร์จ กันฟ้า');
  o.push({ group: PANEL_GROUP, name: 'ตู้ไฟย่อย (DB / Load center)', alias: 'ตู้ db mdb ldb consumer unit คอนซูมเมอร์', act: 'board' }, { group: PANEL_GROUP, name: 'หม้อแปลงไฟฟ้า', alias: 'transformer แปลงไฟ', act: 'tr' }, { group: PANEL_GROUP, name: 'เครื่องปั่นไฟพร้อม ATS', alias: 'generator gen ไฟสำรอง ats', act: 'gen' });
  return o;
}
