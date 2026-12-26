// อุปกรณ์จากคลังโมเดลของ ECO NOVA Build -> โหลดไฟฟ้าในวงจร
import { KINDS } from './model.js';
const HEAT = /^(heater|wheat|hwt|stove|oveni|oven|boiler|steamh|dishw|dryer2|hdry)$/, OUT = /^(outlet|cee|exout|al_drcs316)$/;
const AIR = /^(ac\w*|exac|fcu|spotac|crac|rtu|vrf|heatp)$/, PLUG = /^(fridge2?|tv|micro|hood|cooler|copier|proj|frzc|showc|icem|vend|airp|sfan|pc|scale|desklt|floorl|shoe|clrack|ioniz|pcnt|hbed|bed|esd|tapem|rackit|cctvb?|wifi|access|speaker|excam)$/;
const MOTOR = /^(pump|comp|dryer|boost|sump|blow|vac|motor|exmot|machine|mixer|conveyor|inclc|crane|hoist|jib|gantry|glift|lift|liftt|ctower|chiller|chsm|ahu|cenf|wallfan|jetf|hvls|dustc|scrub|fpress|clar|jockey|cnc|lathe|mill|drillp|press|inject|grind|fillm|condr|exfanx|washer|ro|sgate|wrapm|evapc|pfan|exfan|inlf|cdr|erv|cfan|airc|dehum)$/;
export function kindOf(k, i) {
  if (k === 'ev') return 'ev'; if (i.lm || /exit|emlight|insect|dmg203/.test(k)) return 'light'; if (OUT.test(k)) return 'outlet';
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
    cache.push({ key: k, name: i.name, kind, kW: i.load, eff: 1, phases: k === 'ev' ? 1 : k === 'cee' || i.load >= 3.7 && !['light', 'ev', 'heater'].includes(kind) && i.cat !== 'app' ? 3 : 1, group: GROUPS[g] });
  }
  cache.push({ key: 'solar', name: 'โซลาร์เซลล์พร้อม Inverter 5 kW', kind: 'pv', kW: 5, eff: 1, phases: 1, group: GROUPS.src }, { key: 'solar', name: 'โซลาร์เซลล์พร้อม Inverter 50 kW 3 เฟส', kind: 'pv', kW: 50, eff: 1, phases: 3, group: GROUPS.src },
    { key: 'capb', name: 'ตู้ Capacitor bank 50 kvar', kind: 'cap', kW: 50, eff: 1, phases: 3, group: GROUPS.src }, { key: 'ups', name: 'UPS 10 kVA', kind: 'other', kW: 9, eff: 0.95, phases: 3, group: GROUPS.src });
  return cache;
}
export const DEFAULT_MODEL = { light: 'panel', outlet: 'outlet', air: 'acwall', heater: 'heater', motor: 'motor', ev: 'ev', pv: 'solar', cap: 'capb', other: 'machine' };
export const modelOf = (n) => { const L = globalThis.BLIB?.items ?? {}; return L[n.model] ? n.model : DEFAULT_MODEL[n.kind] ?? 'machine'; };
export const toNode = (d) => ({ type: 'load', kind: d.kind, model: d.key, name: d.name, kW: d.kW, eff: d.eff, pf: d.kind === 'light' ? 0.95 : KINDS[d.kind].pf, phases: d.phases, qty: 1 });
