// แกนคำนวณไฟฟ้า ใช้ได้ทั้ง Node และเบราว์เซอร์ หน่วย: V, A, kW, kVA, m, mm², s, Ω
const pos = (o) => { for (const [k, v] of Object.entries(o))
  if (!Number.isFinite(v) || v <= 0) throw new RangeError(`${k} ต้องเป็นตัวเลขมากกว่า 0`); };
const ph = (p) => { if (p !== 1 && p !== 3) throw new RangeError('phases ต้องเป็น 1 หรือ 3'); };
const ratio = (o) => { pos(o); for (const [k, v] of Object.entries(o))
  if (v > 1) throw new RangeError(`${k} ต้องไม่เกิน 1`); };

export const SIZES = [1.5, 2.5, 4, 6, 10, 16, 25, 35, 50, 70, 95, 120, 150, 185, 240, 300];
// IEC 60228 ทองแดงตีเกลียว ที่ 20°C (Ω/km)
const R20 = [12.1, 7.41, 4.61, 3.08, 1.83, 1.15, 0.727, 0.524, 0.387, 0.268, 0.193, 0.153, 0.124, 0.0991, 0.0754, 0.0601];
// IEC 60364-5-52 วิธี B1 PVC 70°C ที่อากาศ 30°C; แปลงเป็นฐาน 40°C ด้วย 0.87
// เป็นค่าประมาณของ วสท. ตาราง 5-20 ต้องเทียบเล่มจริงก่อนใช้งาน
const B1 = { 2: [17.5, 24, 32, 41, 57, 76, 101, 125, 151, 192, 232, 269, 300, 341, 400, 458],
             3: [15.5, 21, 28, 36, 50, 68, 89, 110, 134, 171, 207, 239, 262, 296, 346, 394] };
// IEC 60364-5-52 วิธี B2 PVC หลายแกน และวิธี B1 XLPE 90°C (อากาศ 30°C)
const B2 = { 2: [16.5, 23, 30, 38, 52, 69, 90, 111, 133, 168, 201, 232, 258, 294, 344, 394], 3: [15, 20, 27, 34, 46, 62, 80, 99, 118, 149, 179, 206, 225, 255, 297, 339] };
const X1 = { 2: [23, 31, 42, 54, 75, 100, 133, 164, 198, 253, 306, 354, 393, 449, 528, 603], 3: [20, 28, 37, 48, 66, 88, 117, 144, 175, 222, 269, 312, 342, 384, 450, 514] };
// ชนิดสาย: t = อุณหภูมิตัวนำ, k = ค่าคงที่ลัดวงจร, f = ตัวคูณแปลงฐาน 30 เป็น 40°C
export const WIRES = {
  IEC01: { name: 'IEC 01 (THW)', use: 'ร้อยท่อในอาคาร', tab: B1, t: 70, k: 115, f: 0.87, ref: '5-20' },
  NYY: { name: 'NYY', use: 'ภายนอกอาคาร มีเปลือกหนา', tab: B1, t: 70, k: 115, f: 0.87, ref: '5-20' },
  VCT: { name: 'VCT', use: 'สายอ่อนหลายแกน เครื่องที่เคลื่อนหรือสั่น', tab: B2, t: 70, k: 115, f: 0.87, ref: '5-20' },
  CV: { name: 'CV (XLPE)', use: 'สายป้อนกระแสสูง', tab: X1, t: 90, k: 143, f: 0.91, ref: '5-27' },
  FRC: { name: 'FRC สายทนไฟ', use: 'วงจรช่วยชีวิต', tab: X1, t: 90, k: 143, f: 0.91, ref: '5-27', col: 0xe8641c },
  NYYG: { name: 'NYY-G (มีสายดินในตัว)', use: 'ภายนอกหรือฝังดิน หลายแกน', tab: B2, t: 70, k: 115, f: 0.87, ref: '5-20' },
  IEC10: { name: 'IEC 10 หลายแกนกลม', use: 'เดินลอยหรือร้อยท่อในอาคาร', tab: B2, t: 70, k: 115, f: 0.87, ref: '5-20', col: 0xf4f4f2 },
  VAF: { name: 'VAF สายแบน', use: 'เดินลอยเกาะผนังในบ้าน', tab: B2, t: 70, k: 115, f: 0.87, ref: '5-20', col: 0xf4f4f2, max: 16 },
  H07: { name: 'H07RN-F สายยางอ่อน', use: 'หน้างาน เวที เครื่องย้ายได้', tab: B2, t: 60, k: 115, f: 0.71, ref: '5-20', flex: 1 },
  CVSWA: { name: 'CV/SWA เสริมเกราะลวดเหล็ก', use: 'ฝังดินโดยตรง รับแรงกระแทก', tab: X1, t: 90, k: 143, f: 0.91, ref: '5-27' },
  CVLS: { name: 'CV-LSHF ควันน้อยไร้ฮาโลเจน', use: 'อาคารสูง ที่สาธารณะ', tab: X1, t: 90, k: 143, f: 0.91, ref: '5-27', col: 0x8d9499 },
  MI: { name: 'MI สายหุ้มแร่ (ทนไฟ)', use: 'วงจรช่วยชีวิตสำคัญ', tab: X1, t: 90, k: 115, f: 0.91, ref: '5-27', col: 0xc77a3a },
  VFD: { name: 'สาย VFD ชีลด์ทองแดง', use: 'จากอินเวอร์เตอร์ไปมอเตอร์', tab: B2, t: 70, k: 115, f: 0.87, ref: '5-20', col: 0xe07b2c },
  THWA: { name: 'THW-A อะลูมิเนียม', use: 'สายป้อนหรือเดินอากาศ ขนาด 10 mm² ขึ้นไป', tab: B1, t: 70, k: 76, f: 0.87 * 0.78, ref: '5-20', al: 1.64, min: 10 },
};
const GROUP = [1, 0.8, 0.7, 0.65, 0.6, 0.57, 0.54, 0.52, 0.5];
export const BREAKERS = [6, 10, 16, 20, 25, 32, 40, 50, 63, 80, 100, 125, 160, 200, 250, 315, 400, 500, 630, 800, 1000, 1250, 1600, 2000, 2500];

export const resistance20 = (size) => { const i = SIZES.indexOf(size); if (i < 0) throw new RangeError('ไม่มีขนาดสายนี้'); return R20[i]; };
export const ampacity = (size, loaded, wire = 'IEC01') => {
  const w = WIRES[wire];
  const i = SIZES.indexOf(size);
  if (i < 0 || !w?.tab[loaded]) throw new RangeError('ไม่มีขนาดสายหรือจำนวนตัวนำนี้');
  return Math.round(w.tab[loaded][i] * w.f);
};
export const tempFactor = (ambient, t = 70) => { // เทียบฐาน 40°C
  if (!(ambient >= 10 && ambient <= 60)) throw new RangeError('ambient ต้องอยู่ระหว่าง 10 ถึง 60°C');
  return Math.sqrt((t - ambient) / (t - 40));
};
export const groupFactor = (n) => {
  if (!Number.isInteger(n) || n < 1 || n > 9) throw new RangeError('circuits ต้องเป็น 1 ถึง 9');
  return GROUP[n - 1];
};
export const loadCurrent = ({ kW, volts, phases = 1, pf = 1 }) => {
  pos({ kW, volts }); ratio({ pf }); ph(phases);
  return kW * 1000 / ((phases === 3 ? Math.sqrt(3) : 1) * volts * pf);
};
export const motorCurrent = ({ kW, volts = 400, phases = 3, pf = 0.85, efficiency = 0.9 }) => {
  ratio({ efficiency }); return loadCurrent({ kW: kW / efficiency, volts, phases, pf });
};
// volts: 1 เฟส = L-N, 3 เฟส = L-L; ความต้านทานที่ 70°C
export const voltageDrop = ({ amps, length, size, volts, phases = 1, pf = 1, x = 0.08 }) => {
  pos({ amps, length, volts }); ratio({ pf }); ph(phases);
  const i = SIZES.indexOf(size); if (i < 0) throw new RangeError('ไม่มีขนาดสายนี้');
  const r = R20[i] * (1 + 0.00393 * 50);
  const v = (phases === 3 ? Math.sqrt(3) : 2) * amps * length / 1000 * (r * pf + x * Math.sqrt(1 - pf * pf));
  return { volts: v, percent: v / volts * 100 };
};
export const sizeCable = ({ amps, length, volts, phases = 1, pf = 1, ambient = 40, circuits = 1,
                            maxDropPercent = 5, breaker, minAmpacity = 0 }) => {
  pos({ amps, length, volts, maxDropPercent }); ph(phases);
  const In = breaker ?? BREAKERS.find((b) => b >= amps);
  if (!In) throw new RangeError('กระแสเกินช่วงที่รองรับ');
  if (In < amps) throw new RangeError('พิกัดเบรกเกอร์ต่ำกว่ากระแสโหลด');
  const f = tempFactor(ambient) * groupFactor(circuits);
  for (const size of SIZES) {
    const Iz = ampacity(size, phases === 3 ? 3 : 2) * f;
    const drop = voltageDrop({ amps, length, size, volts, phases, pf });
    if (Iz >= Math.max(In, minAmpacity) && drop.percent <= maxDropPercent)
      return { size, breaker: In, Ib: amps, Iz, drop };
  }
  throw new RangeError('ไม่มีขนาดสายถึง 300 mm² ที่ผ่าน ต้องเดินขนานหรือเปลี่ยนวิธีติดตั้ง');
};
// ลัดวงจร 3 เฟสที่ขั้วทุติยภูมิ ต้นทางไม่จำกัด (ค่าอนุรักษ์)
export const transformerFault = ({ kVA, volts = 400, zPercent }) => {
  pos({ kVA, volts, zPercent });
  const full = kVA * 1000 / (Math.sqrt(3) * volts);
  return { fullLoad: full, fault: full * 100 / zPercent };
};
// ถือว่าอิมพีแดนซ์หม้อแปลงเป็นรีแอกแตนซ์ล้วน, R สายที่ 20°C เพื่อหาค่ากระแสสูงสุด
export const faultAtCableEnd = ({ sourceFault, volts = 400, length, size, x = 0.08 }) => {
  pos({ sourceFault, volts, length });
  const i = SIZES.indexOf(size); if (i < 0) throw new RangeError('ไม่มีขนาดสายนี้');
  const xs = volts / (Math.sqrt(3) * sourceFault), km = length / 1000;
  return volts / (Math.sqrt(3) * Math.hypot(R20[i] * km, xs + x * km));
};
export const minAdiabaticSize = ({ fault, time, k = 115 }) => { // ทองแดง/PVC=115, ทองแดง/XLPE=143
  pos({ fault, time, k }); if (time > 5) throw new RangeError('สูตรใช้ได้ไม่เกิน 5 วินาที');
  return fault * Math.sqrt(time) / k;
};
export const ttFault = ({ U0 = 230, RA, RB, rcdMA = 30 }) => {
  pos({ U0, RA, RB, rcdMA });
  const fault = U0 / (RA + RB);
  return { fault, touchVoltage: fault * RA, rcdOperates: fault >= rcdMA / 1000, raCheck: RA * rcdMA / 1000 <= 50 };
};
export const tnDisconnect = ({ U0 = 230, Zs, In, curve = 'C' }) => {
  pos({ U0, Zs, In });
  const m = { B: 5, C: 10, D: 20 }[curve]; if (!m) throw new RangeError('curve ต้องเป็น B, C หรือ D');
  return { fault: U0 / Zs, required: m * In, maxZs: U0 / (m * In), instantaneous: U0 / Zs >= m * In };
};
// แบบจำลองเพื่อสอน: IEEE 80 น้ำหนัก 50 kg ไม่ใช่เกณฑ์ว่าปลอดภัย
export const bodyShock = ({ volts = 230, bodyOhms = 1000, time }) => {
  pos({ volts, bodyOhms, time });
  if (time < 0.03 || time > 3) throw new RangeError('time ต้องอยู่ระหว่าง 0.03 ถึง 3 วินาที');
  const mA = volts / bodyOhms * 1000, limitMA = 116 / Math.sqrt(time);
  return { mA, limitMA, exceedsFibrillationLimit: mA > limitMA };
};
// betaVoc/betaVmp หน่วย %/°C เป็นค่าลบ
export const pvString = ({ voc, vmp, betaVoc, betaVmp = betaVoc, cellMin, cellMax, vdcMax, mpptMin, mpptMax }) => {
  pos({ voc, vmp, vdcMax, mpptMin, mpptMax });
  if (!(betaVoc < 0 && betaVmp < 0)) throw new RangeError('beta ต้องเป็นค่าลบ (%/°C)');
  if (!(cellMin < cellMax)) throw new RangeError('cellMin ต้องน้อยกว่า cellMax');
  if (!(mpptMin < mpptMax)) throw new RangeError('mpptMin ต้องน้อยกว่า mpptMax');
  const vocCold = voc * (1 + betaVoc / 100 * (cellMin - 25));
  const vmpHot = vmp * (1 + betaVmp / 100 * (cellMax - 25));
  const vmpCold = vmp * (1 + betaVmp / 100 * (cellMin - 25));
  pos({ vocCold, vmpHot });
  const min = Math.ceil(mpptMin / vmpHot);
  const max = Math.min(Math.floor(vdcMax / vocCold), Math.floor(mpptMax / vmpCold));
  return { vocCold, vmpHot, min, max, feasible: min <= max };
};
// MPESTD-001:2563 ข้อ 3.4, 3.6, 4.4
export const evCircuit = ({ inputAmps, length, phases = 1, volts = phases === 3 ? 400 : 230, ...rest }) => {
  const c = sizeCable({ amps: inputAmps, length, volts, phases, minAmpacity: 1.25 * inputAmps, ...rest });
  const earth = c.size <= 10 ? c.size : c.size <= 35 ? 16 : SIZES.find((s) => s >= c.size / 2);
  return { ...c, earth, emergencySwitch: inputAmps > 60 };
};
