// ตัวเขียน Single Line Diagram ด้วย SVG: เลือก ลากย้ายวงจร ซูม และส่งออก
import { coresOf, wireShort, idle, polesText, KINDS, PH, kidsOf, rootOf, treeOf, powerText, fmt } from './model.js';
import { gearOf } from './gear.js';
import { layout, dropAt, DROP } from './layout.js';
const sigCount = (p, id) => { const s = new Set((p.sig?.eq ?? []).filter((e) => e.board === id).map((e) => e.id)); return (p.sig?.cab ?? []).filter((c) => s.has(c.eq)).length; };
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
const INK = '#0b1a14', MUT = '#52625b', EM = '#007a4d', RED = '#c81e2b', AMB = '#9a5b00', OFF = '#a9b5af', FONT = '"Noto Sans Thai","Schibsted Grotesk",Tahoma,sans-serif';
const T = (x, y, s, o = {}) => `<text x="${x}" y="${y}" fill="${o.c ?? INK}" font-size="${o.s ?? 12}" font-weight="${o.w ?? 400}" text-anchor="${o.a ?? 'start'}">${esc(s)}</text>`;
const clip = (s, n) => { const g = [...new Intl.Segmenter('th').segment(s)]; return g.length > n ? g.slice(0, n - 1).map((x) => x.segment).join('') + '…' : s; };
const ln = (a, b, c, d, col, w = 1.6, x = '') => `<path d="M${a} ${b}L${c} ${d}" stroke="${col}" stroke-width="${w}" fill="none" ${x}/>`;
// สัญลักษณ์ตามแนว IEC 60617
function breaker(x, y, open, col, rcd) { return ln(x, y, x, y + 8, col) + `<path d="M${x - 4} ${y + 4}l8 8m0 -8l-8 8" stroke="${col}" stroke-width="1.6"/>` + ln(x, y + 34, open ? x - 15 : x - 9, y + 11, col, 2) + ln(x, y + 34, x, y + 40, col) + (rcd ? `<ellipse cx="${x}" cy="${y + 47}" rx="11" ry="4.5" fill="none" stroke="${col}" stroke-width="1.4"/>` + ln(x, y + 40, x, y + 56, col) : ln(x, y + 40, x, y + 56, col)); }
function glyph(kind, x, y, c) {
  const o = `<circle cx="${x}" cy="${y}" r="17" fill="#fff" stroke="${c}" stroke-width="1.8"/>`, box = `<rect x="${x - 17}" y="${y - 15}" width="34" height="30" rx="3" fill="#fff" stroke="${c}" stroke-width="1.8"/>`, t = (s, z = 13) => `<text x="${x}" y="${y + z * 0.36}" text-anchor="middle" font-size="${z}" font-weight="700" fill="${c}">${s}</text>`;
  switch (kind) {
    case 'light': return o + `<path d="M${x - 12} ${y - 12}l24 24m0 -24l-24 24" stroke="${c}" stroke-width="1.6"/>`;
    case 'outlet': return `<path d="M${x - 16} ${y + 8}a16 16 0 0 1 32 0z" fill="#fff" stroke="${c}" stroke-width="1.8"/>` + ln(x, y - 8, x, y - 17, c) + ln(x - 9, y - 8, x + 9, y - 8, c);
    case 'motor': return o + t('M', 14) + `<text x="${x}" y="${y + 14}" text-anchor="middle" font-size="8" fill="${c}">~</text>`; case 'air': return box + t('AC'); case 'ev': return box + t('EV');
    case 'heater': return box + `<path d="M${x - 11} ${y}l3 -7l5 14l5 -14l5 14l3 -7" fill="none" stroke="${c}" stroke-width="1.5"/>`;
    case 'pv': return box + `<path d="M${x - 17} ${y + 15}L${x + 17} ${y - 15}" stroke="${c}" stroke-width="1.3"/><text x="${x - 9}" y="${y - 2}" text-anchor="middle" font-size="11" font-weight="700" fill="${c}">=</text><text x="${x + 9}" y="${y + 11}" text-anchor="middle" font-size="12" font-weight="700" fill="${c}">~</text>`;
    case 'spare': return `<circle cx="${x}" cy="${y - 13}" r="4" fill="#fff" stroke="${c}" stroke-width="1.8"/>`; case 'spd': return box + `<path d="M${x} ${y - 11}v8m-4 -3l4 5l4 -5M${x} ${y + 11}v-8m-4 3l4 -5l4 5" stroke="${c}" stroke-width="1.5" fill="none"/>`;
    case 'cap': return ln(x, y - 17, x, y - 4, c) + ln(x - 13, y - 4, x + 13, y - 4, c, 2.4) + ln(x - 13, y + 3, x + 13, y + 3, c, 2.4) + ln(x, y + 3, x, y + 13, c); default: return box + t('▶', 11);
  }
}
// ป้ายรหัสอุปกรณ์ประกอบตามแนว IEC 81346 เช่น KM คอนแทคเตอร์ QS สวิตช์ตัดตอน
function chips(acc, x, y, c, max = 4) { const m = new Map(); for (const [k, q] of acc ?? []) { const s = gearOf(k)?.sy; if (s) m.set(s, (m.get(s) ?? 0) + q); } const L = [...m].map(([s, q]) => s + (q > 1 ? '×' + q : '')), o = L.length > max ? [...L.slice(0, max - 1), `+${L.length - max + 1}`] : L; return o.map((s, i) => `<rect x="${x}" y="${y + i * 16}" width="38" height="14" rx="2" fill="#fff" stroke="${c}" stroke-width="1.1"/><text x="${x + 19}" y="${y + i * 16 + 10.5}" text-anchor="middle" font-size="10" font-weight="600" fill="${c}">${esc(s)}</text>`).join(''); }
export function draw(p, S, F, { sel, sim, L = layout(p), grid = true } = {}) {
  const sev = {}; for (const f of F) if (f.node && (f.sev === 'fail' || f.sev === 'warn') && sev[f.node] !== 'fail') sev[f.node] = f.sev;
  const dead = new Set(sim?.dead ?? []), tripped = new Set([sim?.trip?.id]), hot = new Set(sim && !sim.gen ? sim.path : []), root = rootOf(p), o = [], src = p.src, a0 = L.at[root.id];
  const X = a0.x, sc = sim?.type === 'outage' ? OFF : INK;
  if (src.kind === 'transformer') o.push(`<g data-id="src" class="n"><rect x="${X - 85}" y="-46" width="250" height="140" fill="transparent"/>` + ln(X, -34, X, 6, sc) + `<circle cx="${X}" cy="22" r="16" fill="none" stroke="${sc}" stroke-width="1.8"/><circle cx="${X}" cy="44" r="16" fill="none" stroke="${sc}" stroke-width="1.8"/>` + ln(X, 60, X, 96, sc) + T(X + 26, 16, `หม้อแปลง ${fmt(src.kVA)} kVA`, { w: 700, s: 13 }) + T(X + 26, 33, `${src.volts} V 3 เฟส %Z ${src.z}`, { c: MUT }) + T(X + 26, 50, `Isc ${fmt(S.srcFault / 1000)} kA · ${src.earth}`, { c: MUT }) + '</g>');
  else o.push(`<g data-id="src" class="n"><rect x="${X - 85}" y="-46" width="250" height="140" fill="transparent"/><rect x="${X - 17}" y="10" width="34" height="34" fill="#fff" stroke="${sc}" stroke-width="1.8"/><text x="${X}" y="32" text-anchor="middle" font-size="11" font-weight="700" fill="${sc}">kWh</text>` + ln(X, -34, X, 10, sc) + ln(X, 44, X, 96, sc) + T(X + 26, 16, 'การไฟฟ้า', { w: 700, s: 13 }) + T(X + 26, 33, `${src.volts} V ${src.phases} เฟส${src.meter !== 'none' ? ' มิเตอร์ ' + src.meter : ''}`, { c: MUT }) + T(X + 26, 50, `Isc ${fmt(src.kA)} kA · ${src.earth}`, { c: MUT }) + '</g>');
  if (src.gen) { const g = sim?.gen ? EM : INK; o.push(`<g data-id="src" class="n">` + ln(X - 90, 40, X - 90, 78, g) + ln(X - 90, 78, X - 14, 78, g) + `<circle cx="${X - 90}" cy="22" r="18" fill="#fff" stroke="${g}" stroke-width="1.8"/><text x="${X - 90}" y="27" text-anchor="middle" font-size="14" font-weight="700" fill="${g}">G</text><rect x="${X - 16}" y="68" width="32" height="20" rx="3" fill="#fff" stroke="${INK}" stroke-width="1.6"/><text x="${X}" y="82" text-anchor="middle" font-size="10" font-weight="700">ATS</text>` + T(X - 114, 18, `${fmt(src.gen)} kVA`, { a: 'end', w: 700 }) + T(X - 114, 34, 'เครื่องปั่นไฟ', { a: 'end', c: MUT }) + '</g>'); }
  if (src.acc?.length) o.push(`<g data-id="src" class="n">${chips(src.acc, X + 26, 60, sc, 2)}</g>`);
  for (const n of p.nodes) {
    const a = L.at[n.id], r = S.R[n.id], off = dead.has(n.id), tr = tripped.has(n.id), col = off && !tr ? OFF : tr ? RED : hot.has(n.id) ? RED : INK, st = sev[n.id], y = a.y, x = a.x, end = a.end, board = n.type === 'board';
    let g = `<g data-id="${n.id}" class="n${sel === n.id ? ' on' : ''}" role="button" aria-label="${esc(n.name)}"><rect class="hit" x="${x - 56}" y="${y + 2}" width="112" height="${board ? DROP - 20 : DROP + 74}" rx="8"/>`;
    g += breaker(x, y, tr, col, n.rcd !== 'none') + ln(x, y + 56, x, board ? end : y + 176, col) + `<path d="M${x - 5} ${y + 112}l10 -7" stroke="${col}" stroke-width="1.3"/>${r.phases === 3 ? `<path d="M${x - 5} ${y + 108}l10 -7M${x - 5} ${y + 116}l10 -7" stroke="${col}" stroke-width="1.3"/>` : ''}`;
    const tx = x + 14, tc = off ? OFF : INK;
    g += T(tx, y + 17, `${n.curve}${n.In} A`, { w: 700, c: tc }) + T(tx, y + 31, `${polesText(S, n)} ${n.kA} kA`, { s: 10.5, c: MUT }) + (n.rcd !== 'none' ? T(tx, y + 50, { AC30: 'AC 30mA', A30: 'A 30mA', A30DC: 'A+6mA DC', B30: 'B 30mA', A300S: '300mA S' }[n.rcd], { s: 10, c: off ? OFF : EM, w: 600 }) : '');
    if (idle(n)) g += T(tx, y + 110, n.kind === 'spd' ? 'SPD' : 'สำรอง', { s: 11, c: MUT }); else g += T(tx, y + 81, `สาย ${wireShort(n)}`, { w: 700, s: 11.5, c: tc }) + T(tx, y + 96, `${n.runs > 1 ? n.runs + '×(' : ''}${coresOf(n, r.phases)}×${n.size}${n.runs > 1 ? ')' : ''} mm²`, { w: 700, s: 11.5, c: tc }) + T(tx, y + 110, `กราวด์ ${n.pe} · ${n.len} ม.`, { s: 10.5, c: MUT }) + T(tx, y + 130, off ? '0 A' : `${fmt(r.Ib)} A`, { w: 700, s: 12.5, c: off ? OFF : r.Ib > n.In ? RED : EM }) + T(tx, y + 145, off ? '' : `ตก ${fmt(r.cum)}%`, { s: 10.5, c: r.cum > 5 ? RED : MUT });
    g += chips(n.acc, x - 52, y + 98, off ? OFF : INK);
    if (st) g += `<g transform="translate(${x - 26} ${y + 22})"><path d="M0 -11L12 10H-12Z" fill="${st === 'fail' ? RED : '#f2b705'}"/><text x="0" y="8" text-anchor="middle" font-size="13" font-weight="700" fill="${st === 'fail' ? '#fff' : INK}">!</text></g>`;
    if (tr) g += `<g transform="translate(${x - 38} ${y + 48})"><rect x="-20" y="-10" width="40" height="18" rx="4" fill="${RED}"/><text x="0" y="4" text-anchor="middle" font-size="11" font-weight="700" fill="#fff">TRIP</text></g>`;
    if (board) { const c = off ? OFF : INK; g += ln(a.b0, end, a.b1, end, c, 6) + `<rect x="${a.b0 - 4}" y="${end - 27}" width="${Math.min(x - a.b0 - 6, 150)}" height="22" fill="transparent"/>` + T(a.b0, end - 24, clip(n.name, 24), { w: 700, s: 14, c }) + T(a.b0, end - 9, `${r.phases === 3 ? r.A.map(fmt).join(' / ') : fmt(r.Ib)} A${n.df < 1 ? ` · DF ${n.df}` : ''}`, { s: 11, c: MUT }); }
    else { const c = off ? OFF : st === 'fail' ? RED : INK; g += glyph(n.model === 'e_ducth' ? 'heater' : n.kind, x, y + 193, c) + T(x, y + 228, clip(n.name, 16), { a: 'middle', w: 600, c: tc }) + T(x, y + 244, `${powerText(n)} · ${r.phases === 3 ? '3φ' : PH[r.ph]}`, { a: 'middle', s: 11, c: MUT }); }
    if (sim && sim.node === n.id && sim.type !== 'outage') g += `<path d="M${x - 30} ${y + 150}l11 2l-6 9l13 3l-20 17l5 -12l-11 -3z" fill="${RED}"/>`;
    o.push(g + '</g>');
    const sn = board ? sigCount(p, n.id) : 0; if (sn) o.push(`<g data-id="sig" class="n" role="button"><rect class="hit" x="${a.b1 - 134}" y="${end - 38}" width="136" height="32" rx="6"/>` + T(a.b1 - 4, end - 24, `สายสัญญาณ ${sn} เส้น`, { a: 'end', w: 700, s: 11.5, c: EM }) + T(a.b1 - 4, end - 10, 'กดดูไดอะแกรมต่อขั้ว', { a: 'end', s: 10.5, c: MUT }) + '</g>');
  }
  return { body: o.join(''), box: [-30, -60, L.w + 60, L.h + 90], L };
}
const CSS = `.n{cursor:pointer}.n .hit{fill:transparent}.n:hover .hit{fill:#007a4d10}.n.on .hit{fill:#007a4d1c;stroke:#007a4d;stroke-width:1.5}`;
export const svgText = (d) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${d.box.join(' ')}" width="${d.box[2]}" height="${d.box[3]}" font-family='${FONT}'><rect x="${d.box[0]}" y="${d.box[1]}" width="${d.box[2]}" height="${d.box[3]}" fill="#fff"/>${d.body}</svg>`.replace(/fill="transparent"/g, 'fill="none"').replace(/class="hit"/g, 'fill="none"');
export async function toPng(d, max = 6000) { const k = Math.min(2, max / d.box[2], max / d.box[3]), im = new Image(); im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgText(d)); await im.decode(); const c = document.createElement('canvas'); c.width = d.box[2] * k; c.height = d.box[3] * k; c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); return new Promise((r) => c.toBlob(r, 'image/png')); }

export class Sld {
  constructor(host, { onSelect, onMove }) {
    this.host = host; this.on = { onSelect, onMove }; this.v = null; this.pt = new Map(); this.drag = null;
    host.innerHTML = `<svg tabindex="0" aria-label="Single Line Diagram" font-family='${FONT}'><style>${CSS}</style><g class="body"></g><g class="over"></g></svg>`; this.svg = host.firstChild; this.body = this.svg.querySelector('.body'); this.over = this.svg.querySelector('.over');
    const s = this.svg; s.addEventListener('pointerdown', (e) => this.down(e)); s.addEventListener('pointermove', (e) => this.move(e)); for (const k of ['pointerup', 'pointercancel']) s.addEventListener(k, (e) => this.up(e));
    s.addEventListener('wheel', (e) => { e.preventDefault(); this.zoom(Math.exp(e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)), e.clientX, e.clientY); }, { passive: false });
    new ResizeObserver(() => this.v && host.clientWidth && this.view()).observe(host);
  }
  update(p, S, F, o) { this.p = p; this.d = draw(p, S, F, o); this.body.innerHTML = this.d.body; if (!this.v && this.host.clientWidth) this.fit(); }
  view() { const w = this.host.clientWidth, h = this.host.clientHeight; this.svg.setAttribute('viewBox', `${this.v.x} ${this.v.y} ${w * this.v.k} ${h * this.v.k}`); }
  fit(whole) { const [x, y, w, h] = this.d.box, W = this.host.clientWidth, H = this.host.clientHeight; if (!W) { this.v = null; return; } const f = Math.max(w / W, h / H), k = Math.max(0.6, whole || f <= 1.7 ? f : 1.25), root = this.d.L.at[rootOf(this.p).id].x; this.v = { k, x: w > W * k ? Math.min(Math.max(x, root - W * k / 2), x + w - W * k) : x + (w - W * k) / 2, y: h > H * k ? y : y + (h - H * k) / 2 }; this.view(); }
  show(id) { const a = this.d?.L.at[id]; if (!a || !this.v) return; const w = this.host.clientWidth * this.v.k, h = this.host.clientHeight * this.v.k; if (a.x < this.v.x + 60 || a.x > this.v.x + w - 60 || a.y < this.v.y || a.end > this.v.y + h) { this.v.x = a.x - w / 2; this.v.y = (a.y + a.end) / 2 - h / 2; this.view(); } }
  at(cx, cy) { const r = this.host.getBoundingClientRect(); return [this.v.x + (cx - r.left) * this.v.k, this.v.y + (cy - r.top) * this.v.k]; }
  zoom(f, cx, cy) { const r = this.host.getBoundingClientRect(); cx ??= r.left + r.width / 2; cy ??= r.top + r.height / 2; const [x, y] = this.at(cx, cy), k = Math.min(6, Math.max(0.25, this.v.k * f)); this.v = { k, x: x - (cx - r.left) * k, y: y - (cy - r.top) * k }; this.view(); }
  down(e) { if (!this.v || e.button > 0) return; this.svg.setPointerCapture(e.pointerId); this.pt.set(e.pointerId, [e.clientX, e.clientY]); if (this.pt.size === 1) this.drag = { id: e.target.closest('[data-id]')?.dataset.id ?? null, x: e.clientX, y: e.clientY, v: { ...this.v }, go: false }; else { this.drag = null; this.over.innerHTML = ''; } }
  move(e) {
    const old = this.pt.get(e.pointerId); if (!old) return; const now = [e.clientX, e.clientY];
    if (this.pt.size === 2) { const o = [...this.pt].find(([k]) => k !== e.pointerId)[1], a = Math.hypot(old[0] - o[0], old[1] - o[1]), b = Math.hypot(now[0] - o[0], now[1] - o[1]); this.pt.set(e.pointerId, now); if (a > 5 && b > 5) this.zoom(a / b, (now[0] + o[0]) / 2, (now[1] + o[1]) / 2); return; }
    this.pt.set(e.pointerId, now); const D = this.drag; if (!D) return; const dx = now[0] - D.x, dy = now[1] - D.y; if (!D.go && Math.hypot(dx, dy) < 7) return; D.go = true; const n = !this.locked && this.p.nodes.find((q) => q.id === D.id && q.parent);
    if (!n || e.pointerType === 'touch' && !this.touchMove) { this.v = { ...D.v, x: D.v.x - dx * D.v.k, y: D.v.y - dy * D.v.k }; this.view(); return; }
    const [x, y] = this.at(...now), t = D.to = dropAt(this.p, this.d.L, n.id, x, y, new Set(treeOf(this.p, n.id))); let m = `<g opacity=".9"><rect x="${x - 60}" y="${y - 16}" width="120" height="32" rx="6" fill="#fff" stroke="${EM}" stroke-width="2"/>${T(x, y + 5, clip(n.name, 16), { a: 'middle', w: 600 })}</g>`;
    if (t) { const b = this.d.L.at[t.parent], ks = kidsOf(this.p, t.parent).filter((k) => k.id !== n.id), bx = t.before ? this.d.L.at[t.before].x0 : ks.length ? this.d.L.at[ks.at(-1).id].x0 + this.d.L.at[ks.at(-1).id].w : b.x; m = ln(b.b0, b.end, b.b1, b.end, EM, 9) + ln(bx, b.end, bx, b.end + 60, EM, 4) + m; } this.over.innerHTML = m;
  }
  up(e) { if (!this.pt.delete(e.pointerId)) return; const D = this.drag; this.over.innerHTML = ''; if (!D || this.pt.size) return; this.drag = null; if (e.type === 'pointercancel') return; if (!D.go) this.on.onSelect(D.id); else if (D.to) this.on.onMove(D.id, D.to); }
}
