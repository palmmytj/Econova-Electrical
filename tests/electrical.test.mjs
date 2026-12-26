import test from 'node:test';
import assert from 'node:assert/strict';
import * as e from '../js/electrical.js';
const near = (a, b, t = 0.01) => assert.ok(Math.abs(a - b) <= Math.abs(b) * t, `${a} != ${b}`);
test('พิกัดกระแสตรงกับจุดที่ตรวจพบของตาราง 5-20', () => {
  assert.deepEqual([e.ampacity(2.5, 2), e.ampacity(2.5, 3), e.ampacity(10, 3)], [21, 18, 44]); });
test('กระแสโหลด', () => { near(e.loadCurrent({ kW: 7.36, volts: 230 }), 32); near(e.loadCurrent({ kW: 22, volts: 400, phases: 3 }), 31.75); });
test('แรงดันตกคิดมือ 2x16x20m x 8.866', () => near(e.voltageDrop({ amps: 16, length: 20, size: 2.5, volts: 230 }).volts, 5.674));
test('16 A ได้สาย 2.5 และระยะไกลต้องใหญ่ขึ้น', () => {
  assert.equal(e.sizeCable({ amps: 16, length: 10, volts: 230 }).size, 2.5);
  assert.ok(e.sizeCable({ amps: 16, length: 100, volts: 230 }).size > 2.5); });
test('หม้อแปลง 1000 kVA 6%', () => { const r = e.transformerFault({ kVA: 1000, zPercent: 6 }); near(r.fullLoad, 1443.4); near(r.fault, 24056); });
test('กระแสลัดวงจรลดลงตามสาย', () => near(e.faultAtCableEnd({ sourceFault: 24056, length: 50, size: 35 }), 7820, 0.005));
test('adiabatic', () => near(e.minAdiabaticSize({ fault: 10000, time: 0.1 }), 27.5));
test('TT และ TN', () => { const t = e.ttFault({ RA: 5, RB: 5 }); near(t.fault, 23); near(t.touchVoltage, 115); assert.ok(t.raCheck);
  assert.equal(e.tnDisconnect({ Zs: 1, In: 32 }).instantaneous, false); assert.equal(e.tnDisconnect({ Zs: 0.5, In: 32 }).instantaneous, true); });
test('ไฟดูด', () => { assert.equal(e.bodyShock({ time: 1 }).exceedsFibrillationLimit, true); assert.equal(e.bodyShock({ time: 0.04 }).exceedsFibrillationLimit, false); });
test('PV', () => { const r = e.pvString({ voc: 50, vmp: 42, betaVoc: -0.25, betaVmp: -0.3, cellMin: 10, cellMax: 70, vdcMax: 1000, mpptMin: 200, mpptMax: 850 });
  near(r.vocCold, 51.875); assert.deepEqual([r.min, r.max], [6, 19]); });
test('EV 32 A', () => { const r = e.evCircuit({ inputAmps: 32, length: 20 }); assert.equal(r.size, 10); assert.equal(r.earth, 10); assert.ok(r.Iz >= 40); });
test('EV 16 mm² ใช้สายดิน 16', () => assert.equal(e.evCircuit({ inputAmps: 50, length: 10 }).earth, 16));
test('อินพุตผิดต้อง error', () => { assert.throws(() => e.loadCurrent({ kW: -1, volts: 230 })); assert.throws(() => e.sizeCable({ amps: 40, breaker: 32, length: 5, volts: 230 }));
  assert.throws(() => e.voltageDrop({ amps: 5, length: 5, size: 3, volts: 230 })); assert.throws(() => e.pvString({ voc: 50, vmp: 42, betaVoc: 0.2, cellMin: 10, cellMax: 70, vdcMax: 1000, mpptMin: 200, mpptMax: 850 })); });
