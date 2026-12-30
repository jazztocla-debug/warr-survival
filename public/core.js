/* 게임 규칙, 10개 맵, 물리, 방(점수·부활·아이템) 로직.
   서버(node)와 브라우저(혼자 연습)가 똑같이 이 파일을 쓴다. */
(function (root) {
const Q = typeof module !== 'undefined' && module.exports ? require('./questions.js') : root.Questions;
const G = 26, RUN = 7.4, JUMP = 10, R = .5, HT = 1.6, TAU = Math.PI * 2;
const { sin, cos, abs, max, min, hypot, floor, PI, sign, atan2, round } = Math;
const clamp = (v, a, b) => max(a, min(b, v));
/* 씨앗이 같으면 모두의 화면에서 같은 값이 나오는 난수 */
function hash(a, b = 0, c = 0) {
  let h = (a * 374761393 + b * 668265263 + c * 2147483647 + 1013904223) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177); h = Math.imul(h ^ (h >>> 16), 2246822519);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}
const angd = (a, b) => { let d = (a - b) % TAU; if (d > PI) d -= TAU; if (d < -PI) d += TAU; return d; };
function timeline(from, to, gap) { const a = []; for (let t = from; t < to; t += gap(t)) a.push(t); return a; }

/* 발판: disc(원반·고리) box(네모) hex(벌집). y는 윗면 높이 */
const disc = (id, x, y, z, r, o) => Object.assign({ k: 'disc', id, x, y, z, r, r0: 0, h: 1, w: 0, vx: 0, vz: 0, vy: 0, c: 0 }, o);
const box = (id, x, y, z, hx, hz, o) => Object.assign({ k: 'box', id, x, y, z, hx, hz, h: .8, w: 0, vx: 0, vz: 0, vy: 0, c: 0 }, o);
const gone = (t, at, warn = 2) => t >= at ? { off: true, sk: t - at } : t >= at - warn ? { warn: true } : null;
const bar = (x, y, z, ang, w, len, r0 = .8, th = .38) => ({ x, y, z, ang, w, len, r0, th });

/* 사방에서 굴러오는 공 */
function ballsAt(list, t, x0, z0, top, half) {
  const o = [];
  for (const b of list) {
    const u = t - b.t; if (u < 0 || u > b.life) continue;
    const x = b.x + b.vx * u, z = b.z + b.vz * u, out = half(x - x0, z - z0);
    o.push({ x, z, y: top + b.r + abs(sin(u * 3.2 + b.p)) * b.hop - (out > 0 ? out * out * .5 : 0), r: b.r, vx: b.vx, vz: b.vz, c: b.c, spin: u * hypot(b.vx, b.vz) / b.r });
  }
  return o;
}

const STAGES = [
{ name: '빙글빙글 막대', how: '돌아가는 막대를 점프로 넘어요', sky: ['#4a7bff', '#ffd1f0'], cols: ['#ff6fa5', '#ffd84d', '#5ee0c0'],
  env(t) {
    const a = .9 * t + .01 * t * t + (t > 60 ? .05 * (t - 60) ** 2 : 0), w = .9 + .02 * t + (t > 60 ? .1 * (t - 60) : 0);
    const b = [bar(0, .55, 0, a, w, 10.7), bar(0, .55, 0, a + PI, w, 10.7)];
    if (t > 22) { const u = t - 22, w2 = -(.5 + .022 * u); b.push(bar(0, .55, 0, a % TAU * 0 + 2 - .5 * u - .011 * u * u, w2, 10.7)); }
    return { f: [disc(1, 0, 0, 0, 11, { c: 0, h: 1.4 })], b };
  } },

{ name: '깜빡 발판', how: '깜빡이는 발판은 곧 떨어져요. 멀쩡한 곳으로!', sky: ['#7a5cff', '#8fe9ff'], cols: ['#5cc8ff', '#ffd84d', '#ff7f9f', '#7be08a'],
  init(S) {
    S.cy = timeline(2, 110, t => max(2.5, 4.6 - t * .032));
    S.set = S.cy.map((t, n) => {
      const N = 36, live = max(4, round(N * (1 - min(.88, .34 + t * .0085)))), o = [...Array(N).keys()].sort((a, b) => hash(S.seed, n, a) - hash(S.seed, n, b));
      return new Set(o.slice(live));
    });
  },
  env(t, S) {
    const f = []; let n = S.cy.length - 1; while (n >= 0 && S.cy[n] > t) n--;
    const P = n < 0 ? 9 : S.cy[n + 1] - S.cy[n], u = n < 0 ? 0 : t - S.cy[n], T = P * .5;
    for (let i = 0; i < 36; i++) {
      const s = n >= 0 && S.set[n].has(i) && u < P - .15 ? gone(u, T, T) : null;
      f.push(box(i, (i % 6 - 2.5) * 3.3, 0, (floor(i / 6) - 2.5) * 3.3, 1.58, 1.58, { c: (i + floor(i / 6)) % 4, ...s }));
    }
    return { f };
  } },

{ name: '통통볼 소나기', how: '굴러오는 공을 피해요. 바깥 바닥부터 사라져요', sky: ['#ff8a5c', '#ffe9a8'], cols: ['#ffb14d', '#ffcf6b'],
  init(S) {
    S.l = timeline(1.5, 110, t => max(.34, 1.25 - t * .014)).map((t, i) => {
      const half = t < 24 ? 11 : t < 44 ? 8 : 5, r = 1 + hash(S.seed, i, 2) * .55;
      return { t, x: (hash(S.seed, i, 1) * 2 - 1) * half, z: -24, vx: (hash(S.seed, i, 4) - .5) * 3, vz: 8.5 + t * .09 + hash(S.seed, i, 3) * 3, r, hop: hash(S.seed, i, 5) < .4 ? 1.7 : 0, p: hash(S.seed, i, 6) * 3, life: 5.5, c: i % 4 };
    });
  },
  env(t, S) {
    const f = []; for (let i = -3; i <= 3; i++) f.push(box(i + 4, i * 3.4, 0, 0, 1.69, 7.5, { c: abs(i) % 2, h: 1.2, ...gone(t, [999, 64, 45, 25][abs(i)]) }));
    return { f, o: ballsAt(S.l, t, 0, 0, 0, (x, z) => max(0, z - 7.5)) };
  } },

{ name: '달리는 징검다리', how: '점프맵! 뒤로 밀려나기 전에 앞으로 뛰어요', sky: ['#22b8a6', '#d9ffb8'], cols: ['#7be08a', '#ffd84d', '#ff8fc0', '#7cc4ff'], jump: true,
  init(S) {
    S.D = t => 1.8 * t + .0155 * t * t; S.v = t => 1.8 + .031 * t; S.row = []; let lane = 0;
    for (let k = 0; k < 130; k++) {
      lane = clamp(lane + [-1, 0, 1][floor(hash(S.seed, k, 1) * 3)], -2, 2);
      const l = [lane], e = floor(hash(S.seed, k, 2) * 5) - 2; if (k < 12 || hash(S.seed, k, 3) < .75) if (e !== lane) l.push(e);
      if (k < 8) for (const q of [-2, 0, 2]) if (!l.includes(q)) l.push(q);
      S.row.push({ z: -8 - k * (k < 15 ? 3.7 : 4.1), l, mv: k > 18 && hash(S.seed, k, 4) < .35 ? 1 : 0, p: hash(S.seed, k, 5) * 6 });
    }
  },
  env(t, S) {
    const D = S.D(t), v = S.v(t), f = [], end = z => z > 9 ? { off: true, sk: (z - 9) / v } : z > 6.5 ? { warn: true } : null;
    if (D < 26) f.push(box(1, 0, 0, D, 9, 5.5, { vz: v, c: 1, h: 1.2, ...end(D - 3) }));
    S.row.forEach((r, k) => { const z = r.z + D; if (z < -42 || z > 17) return; r.l.forEach((l, j) => { const m = r.mv ? 1.5 : 0; f.push(box(10 + k * 4 + j, l * 3.3 + m * sin(t * 1.4 + r.p), 0, z, 1.5, 1.5, { vz: v, vx: m * 1.4 * cos(t * 1.4 + r.p), c: (k + j) % 4, ...end(z) })); }); });
    return { f };
  },
  val: p => -abs(p.z + 3) * .5 - abs(p.x) * .06, ok: f => f.z > -9 && f.z < 1 },

{ name: '구멍 난 벽', how: '벽이 밀려와요. 구멍으로 쏙, 낮은 벽은 점프!', sky: ['#ff5f8f', '#ffd9a0'], cols: ['#ff9f7a', '#ffe08a'],
  init(S) {
    S.l = timeline(2, 110, t => max(1.55, 3.7 - t * .034)).map((t, i) => {
      const low = i > 1 && hash(S.seed, i, 1) < .27, g = max(2.7, 4.4 - t * .022), a = (hash(S.seed, i, 2) * 2 - 1) * 8, two = t < 40 || hash(S.seed, i, 3) < .3;
      let b = (hash(S.seed, i, 4) * 2 - 1) * 8; if (abs(b - a) < g + 1.4) b = a > 0 ? a - 8 : a + 8;
      return { t, v: 6.4 + t * .07, low, gaps: (two ? [a, b] : [a]).sort((p, q) => p - q), g };
    });
  },
  env(t, S) {
    const w = [];
    S.l.forEach((l, i) => {
      const z = -30 + (t - l.t) * l.v; if (t < l.t || z > 16) return; const y = z > 6.5 ? -((z - 6.5) ** 2) * .3 : 0, o = { y, z, hz: .45, vz: l.v, vx: 0, c: i % 4 };
      if (l.low) { w.push({ x: 0, hx: 10.4, h: 1.05, ...o }); return; }
      let x = -10.4; for (const g of [...l.gaps, 99]) { const a = min(10.4, g - l.g / 2), b = g + l.g / 2; if (a - x > .3) w.push({ x: (x + a) / 2, hx: (a - x) / 2, h: 4, ...o }); x = max(x, b); }
    });
    return { f: [box(1, 0, 0, 0, 10.4, 6, { c: 0, h: 1.4 })], w };
  }, val: p => -abs(p.z - 1) * .12 - abs(p.x) * .03 },

{ name: '와르르 벌집', how: '밟은 칸은 무너져요. 멈추지 말고 움직여요!', sky: ['#ffb200', '#fff0b0'], cols: ['#ffd23f', '#ff9f45', '#ff6f91'],
  init(S) {
    S.hex = []; const R0 = 13.6, d = 2.42;
    for (let l = 0; l < 3; l++) { let i = 0; for (let r = -7; r <= 7; r++) for (let q = -7; q <= 7; q++) { const x = (q + (r & 1) / 2) * d, z = r * d * .866; if (hypot(x, z) < R0 - l * .8) S.hex.push({ id: l * 1000 + i++, x, z, y: -l * 5.5, c: l }); } }
  },
  env(t, S) {
    return { f: S.hex.map(h => { const a = S.tiles.get(h.id), u = t - a, dead = a !== undefined && (u < 9 || a > 38); const T = t > 45 ? .6 : .85; return { k: 'hex', id: h.id, x: h.x, y: h.y, z: h.z, r: 1.39, r0: 0, h: .6, w: 0, vx: 0, vy: 0, vz: 0, c: h.c, brk: 1, ...(dead ? gone(u, T, T) : null) }; }), kill: -19 };
  }, val: p => p.y * .25 - hypot(p.x, p.z) * .03, ok: f => f.y > -1 },

{ name: '떠다니는 섬', how: '섬이 돌고 가라앉아요. 다른 섬으로 뛰어요', sky: ['#2f6bff', '#b8f4ff'], cols: ['#8be07a', '#6fd3a5', '#f7d774'],
  init(S) {
    S.pos = (i, t) => { if (!i) return [0, .3 * sin(t), 0]; const a = i * TAU / 6 + .2 * t + .0012 * t * t, r = 6.5 + (t < 8 ? 0 : 1.15 * (1 - cos((t - 8) * .42 + i % 2 * 0))); return [cos(a) * r, .35 * sin(t * .9 + i * 2), sin(a) * r * .86]; };
    S.sink = []; let i = 0;
    for (let t = 7; t < 110; t += max(3.6, 6 - t * .035), i++) { const n = t < 18 ? 1 : t < 34 ? 2 : t < 50 ? 3 : t < 62 ? 4 : 5, o = [0, 1, 2, 3, 4, 5, 6].sort((a, b) => hash(S.seed, i, a) - hash(S.seed, i, b)); S.sink.push({ t, s: new Set(o.slice(0, n)) }); }
  },
  env(t, S) {
    const cur = S.sink.filter(s => s.t <= t).pop(), nx = S.sink.find(s => s.t > t), f = [];
    for (let i = 0; i < 7; i++) {
      const [x, y, z] = S.pos(i, t), [x2, y2, z2] = S.pos(i, t + .02); let s = null;
      if (cur && cur.s.has(i)) { const u = t - cur.t, L = nx.t - cur.t; if (u < L - .5) s = gone(u, 1.9, 1.9); }
      f.push(disc(i + 1, x, y, z, 2.9, { vx: (x2 - x) / .02, vy: (y2 - y) / .02, vz: (z2 - z) / .02, c: i % 3, h: 1.3, isle: 1, ...s }));
    }
    return { f };
  } },

{ name: '용암 탈출 탑', how: '점프맵! 용암이 차올라요. 위로 위로!', sky: ['#5b1a4f', '#ff8a4a'], cols: ['#ffd84d', '#ff8f6b', '#c48bff', '#7be0c0'], jump: true,
  init(S) {
    S.L = t => -5 + .5 * t + .0047 * t * t; S.row = []; let lane = 0;
    for (let k = 0; k < 90; k++) {
      lane = clamp(lane + [-1, 0, 1][floor(hash(S.seed, k, 1) * 3)], -2, 2); const l = [lane];
      for (let j = 0; j < (k < 14 ? 2 : 1); j++) { const e = floor(hash(S.seed, k, 2 + j) * 5) - 2; if (!l.includes(e)) l.push(e); }
      S.row.push({ y: 1 + k * 1.1, z: -7.4 - k * 3.05, l, mv: k > 8 && hash(S.seed, k, 6) < .4 ? 1.4 : 0, p: hash(S.seed, k, 7) * 6 });
    }
  },
  env(t, S) {
    const L = S.L(t), f = []; if (L < 2) f.push(box(1, 0, 0, 0, 8, 6, { c: 1, h: 1.4 }));
    S.row.forEach((r, k) => { if (r.y < L - 2 || r.y > L + 12.5) return; r.l.forEach((l, j) => f.push(box(10 + k * 4 + j, l * 3.2 + r.mv * sin(t * 1.3 + r.p), r.y, r.z, 1.55, 1.5, { vx: r.mv * 1.3 * cos(t * 1.3 + r.p), c: (k + j) % 4, h: .6 }))); });
    return { f, kill: L - .3, lava: L };
  }, val: p => p.y * .5 - abs(p.x) * .05, ok: (f, e) => f.y > e.kill + 3.5 && f.y < e.kill + 9 },

{ name: '미끌미끌 얼음판', how: '미끄러워요! 눈덩이를 피하고 밀리지 않게 버텨요', sky: ['#3aa0ff', '#f2fbff'], cols: ['#d8f4ff', '#b8e4ff', '#9ad4ff', '#86c4f5'],
  init(S) {
    S.l = timeline(2.5, 110, t => max(.42, 1.9 - t * .026)).map((t, i) => { const a = hash(S.seed, i, 1) * TAU, v = 7.5 + t * .05, off = (hash(S.seed, i, 2) - .5) * (t < 30 ? 14 : 9); return { t, x: cos(a) * 22 - sin(a) * off, z: sin(a) * 22 + cos(a) * off, vx: -cos(a) * v, vz: -sin(a) * v, r: 1.15 + hash(S.seed, i, 3) * .5, hop: 0, p: 0, life: 44 / v, c: 9 }; });
  },
  env(t, S) {
    const f = [disc(1, 0, 0, 0, 4.2, { c: 0, h: 1.2 })]; [[4.2, 6.8, 63], [6.8, 9.4, 44], [9.4, 12, 24]].forEach(([a, b, at], i) => f.push(disc(i + 2, 0, 0, 0, b, { r0: a, c: i + 1, h: 1.2, ...gone(t, at) })));
    return { f, ice: 1, o: ballsAt(S.l, t, 0, 0, 0, (x, z) => max(0, hypot(x, z) - 12)) };
  } },

{ name: '왕관 결승전', how: '도는 고리, 막대, 공이 한꺼번에! 마지막까지 버텨요', sky: ['#3b1d8f', '#ff9ad5'], cols: ['#ffd84d', '#ff7fb0', '#8f8cff'],
  init(S) {
    S.l = timeline(6, 110, t => max(.7, 2.3 - t * .022)).map((t, i) => { const a = hash(S.seed, i, 1) * TAU, v = 8 + t * .05, off = (hash(S.seed, i, 2) - .5) * (t < 36 ? 14 : 8); return { t, x: cos(a) * 22 - sin(a) * off, z: sin(a) * 22 + cos(a) * off, vx: -cos(a) * v, vz: -sin(a) * v, r: 1.1, hop: hash(S.seed, i, 3) < .3 ? 1.8 : 0, p: 0, life: 44 / v, c: i % 4 }; });
  },
  env(t, S) {
    const w = .55 + .017 * t + (t > 60 ? .08 * (t - 60) : 0), a = .55 * t + .0085 * t * t + (t > 60 ? .04 * (t - 60) ** 2 : 0);
    const f = [disc(1, 0, 0, 0, 4.6, { c: 0, h: 1.4 }), disc(2, 0, 0, 0, 8.4, { r0: 4.6, c: 1, w: .4, ang: .4 * t, h: 1.2, ...gone(t, 62) }), disc(3, 0, 0, 0, 12, { r0: 8.4, c: 2, w: -.35, ang: -.35 * t, h: 1.2, ...gone(t, 32) })];
    const len = t > 62 ? 4.6 : t > 32 ? 8.2 : 11.6;
    return { f, b: [bar(0, .55, 0, a, w, len), bar(0, .55, 0, a + PI, w, len)], o: ballsAt(S.l, t, 0, 0, 0, (x, z) => max(0, hypot(x, z) - 12)) };
  } },
];

function newStage(i, seed) { const S = { i, seed, def: STAGES[i], tiles: new Map(), cache: new Map() }; S.def.init && S.def.init(S); return S; }
function env(S, t) { const e = S.def.env(t, S); e.w = e.w || []; e.b = e.b || []; e.o = e.o || []; if (e.kill === undefined) e.kill = -11; return e; }
/* 로봇이 앞일을 내다볼 때 쓰는, 시간을 잘라 저장해 둔 맵 */
function envq(S, t) { const k = round(t * 20); let e = S.cache.get(k); if (!e) { if (S.cache.size > 160) S.cache.clear(); e = env(S, k / 20); S.cache.set(k, e); } return e; }

/* ---------- 선수 물리 ---------- */
const body = () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, cx: 0, cz: 0, a: PI, g: null, coy: 0, st: 0, inv: 0, shield: 0, wing: 0, boots: 0, slow: 0, dj: 0, hit: 0 });
const on = (f, x, z, m) => { const dx = x - f.x, dz = z - f.z; if (f.k === 'box') return abs(dx) < f.hx + m && abs(dz) < f.hz + m; const d = dx * dx + dz * dz; return d < (f.r + m) ** 2 && (!f.r0 || d >= (f.r0 - m) ** 2); };
const TIMERS = ['st', 'inv', 'shield', 'wing', 'boots', 'slow', 'coy'];
function knock(p, dx, dz, pow, up) { if (p.inv > 0 || p.shield > 0) return false; const l = hypot(dx, dz) || 1; p.vx = dx / l * pow; p.vz = dz / l * pow; p.vy = max(p.vy, up); p.st = .5; p.inv = .3; p.g = null; p.hit++; return true; }

function step(p, i, dt, e) {
  for (const k of TIMERS) if (p[k] > 0) p[k] = max(0, p[k] - dt);
  const free = p.st <= 0, sp = RUN * (p.boots > 0 ? 1.35 : 1) * (p.slow > 0 ? .45 : 1), air = p.g === null;
  const tx = free ? i.x * sp : 0, tz = free ? i.z * sp : 0, acc = (free ? air ? 26 : e.ice ? 8.5 : 75 : 7) * dt;
  let dx = tx - p.vx, dz = tz - p.vz, l = hypot(dx, dz); if (l > acc) { dx *= acc / l; dz *= acc / l; } p.vx += dx; p.vz += dz;
  if (free && hypot(i.x, i.z) > .15) p.a = atan2(i.x, i.z);
  let jumped = 0;
  if (i.j && free) { if (!air || p.coy > 0) { p.vy = JUMP; p.g = null; p.coy = 0; p.dj = 1; jumped = 1; } else if (p.wing > 0 && p.dj) { p.vy = JUMP; p.dj = 0; jumped = 2; } }
  p.vy = max(p.wing > 0 && p.vy < 0 ? -5 : -26, p.vy - G * dt * (p.wing > 0 && p.vy < 0 ? .45 : 1));
  const y0 = p.y, was = p.g; p.x += (p.vx + p.cx) * dt; p.z += (p.vz + p.cz) * dt; p.y += p.vy * dt;
  let best = null;
  if (!jumped) for (const f of e.f) {
    if (f.off || !on(f, p.x, p.z, .18)) continue;
    const stick = was === f.id; if (!stick && p.vy > f.vy + .01) continue;
    if (p.y <= f.y + (stick ? .5 : .02) && y0 >= f.y - .55 - f.vy * dt && (!best || f.y > best.y)) best = f;
  }
  if (best) {
    if (was === null) p.land = -p.vy; p.y = best.y; p.vy = 0; p.g = best.id; p.dj = 1; p.coy = .1;
    p.cx = best.vx - best.w * (p.z - best.z); p.cz = best.vz + best.w * (p.x - best.x);
  } else p.g = null;
  for (const w of e.w) {
    const ax = w.hx + R - abs(p.x - w.x), az = w.hz + R - abs(p.z - w.z); if (ax <= 0 || az <= 0 || p.y > w.y + w.h - .25 || p.y + HT < w.y || p.inv > 1) continue;
    if (ax < az * .9) p.x += (p.x > w.x ? 1 : -1) * ax; else { p.z += (p.z > w.z ? 1 : -1) * az; if (p.z > w.z) p.vz = max(p.vz, w.vz * .3); }
  }
  for (const b of e.b) {
    const x = p.x - b.x, z = p.z - b.z, r = hypot(x, z); if (r > b.len + .3 || r < b.r0) continue; const d = angd(atan2(z, x), b.ang); if (abs(d) > 1.2) continue;
    if (abs(sin(d)) * r < b.th + .38 + abs(b.w) * r * dt * .5 && p.y < b.y + b.th * .7 && p.y + HT > b.y - b.th) { const s = sign(b.w); knock(p, -sin(b.ang) * s + x / r * .35, cos(b.ang) * s + z / r * .35, 6.5 + min(6, abs(b.w) * r * .3), 6.5); }
  }
  for (const o of e.o) { const x = p.x - o.x, z = p.z - o.z, y = p.y + .8 - o.y; if (x * x + y * y + z * z < (o.r + .5) ** 2) { const v = hypot(o.vx, o.vz), n = hypot(x, z) || 1; knock(p, o.vx / v + x / n * .6, o.vz / v + z / n * .6, 9, 6); } }
  return jumped;
}
/* 선수끼리 부딪히면 살짝 비켜난다 */
function bump(p, others) { for (const o of others) { if (abs(o.y - p.y) > 1.2) continue; const dx = p.x - o.x, dz = p.z - o.z, d = hypot(dx, dz); if (d < .85 && d > .001) { const k = (.85 - d) * .35 / d; p.x += dx * k; p.z += dz * k; } } }

/* 지금도 잠시 뒤에도 남아 있는 발판을 골라 세운다 */
function spawn(S, t, ground) {
  const e = env(S, t), e1 = env(S, t + 1.4), e2 = env(S, t + 2.6), alive = (x, id) => { const f = x.f.find(f => f.id === id); return f && !f.off; };
  const good = e.f.filter(f => !f.off && (!S.def.ok || S.def.ok(f, e)));
  let c = good.filter(f => !f.warn && alive(e1, f.id) && alive(e2, f.id)); if (!c.length) c = good.length ? good : e.f.filter(f => !f.off);
  const area = f => f.k === 'box' ? f.hx * f.hz * 4 : PI * (f.r ** 2 - f.r0 ** 2); let r = Math.random() * c.reduce((s, f) => s + area(f), 0), f = c[0]; for (const q of c) { f = q; if ((r -= area(q)) <= 0) break; }
  const p = {}; let lead = ground ? 0 : .5;
  if (f.k === 'box') { p.x = f.x + (Math.random() * 2 - 1) * f.hx * .75; p.z = f.z + (Math.random() * 2 - 1) * f.hz * .7; }
  else { const a = Math.random() * TAU, lo = f.r0 ? f.r0 + .6 : (S.def.name.includes('막대') || S.i === 9) && !f.r0 ? 2.2 : 0, q = lo + Math.sqrt(Math.random()) * (f.r - .9 - lo); p.x = f.x + cos(a) * q; p.z = f.z + sin(a) * q; }
  p.x += f.vx * lead; p.z += f.vz * lead; p.y = f.y + (ground ? 0 : 3.6); return p;
}
function place(p, S, t, ground) { Object.assign(p, body(), { boots: p.boots, wing: p.wing, shield: p.shield }, spawn(S, t, ground), { inv: ground ? 1.2 : 2.6 }); }

/* ---------- 아이템 ---------- */
const ITEMS = {
  shield: { n: '방패', d: '8초 동안 부딪혀도 안 밀려요', c: '#4aa8ff' }, wing: { n: '날개', d: '8초 동안 두 번 점프!', c: '#b58bff' },
  boots: { n: '번개신', d: '8초 동안 빨라져요', c: '#ffc02e' }, bomb: { n: '뿅망치', d: '가까운 친구를 튕겨 내요', c: '#ff6b81' },
  ice: { n: '얼음', d: '가까운 친구를 느리게 해요', c: '#5fd6e8' }, rocket: { n: '로켓', d: '떨어지는 중에도 솟아올라요', c: '#ff8f3f' },
};
const IK = Object.keys(ITEMS);
function selfItem(p, it) { if (it === 'shield') p.shield = 8; if (it === 'wing') { p.wing = 8; p.dj = 1; } if (it === 'boots') p.boots = 8; if (it === 'rocket') { p.vy = 17; p.g = null; p.coy = 0; p.st = 0; p.wing = max(p.wing, 2.5); p.dj = 1; } }
/* 다른 사람이 쓴 아이템에 맞았을 때 */
function hitItem(p, it, x, z, y) { const dx = p.x - x, dz = p.z - z, d = hypot(dx, dz); if (abs(p.y - y) > 4) return false; if (it === 'bomb' && d < 6) return knock(p, dx, dz, 12 - d * .7, 7.5); if (it === 'ice' && d < 8 && p.shield <= 0) { p.slow = 3.5; return true; } return false; }

/* ---------- 로봇 선수: 1초 앞을 여러 방향으로 그려 보고 고른다 ---------- */
const DIRS = [...Array(8).keys()].map(i => [sin(i * PI / 4), cos(i * PI / 4)]);
function think(p, S, t, skill) {
  let best = null, bs = -1e9; const val = S.def.val || (q => -hypot(q.x, q.z) * .05);
  const run = (dx, dz, dur, j) => {
    const q = Object.assign({}, p), h0 = q.hit; let s = 0;
    for (let n = 0; n < 11; n++) { const go = n * .1 < dur; const e = envq(S, t + (n + 1) * .1); step(q, { x: go ? dx : 0, z: go ? dz : 0, j: j && !n }, .1, e); if (q.y < e.kill || q.y < p.y - 6.5) { s -= 60 - n * 2; break; } }
    const e = envq(S, t + 1.1), f = q.g !== null && e.f.find(f => f.id === q.g); s += val(q) - (q.hit - h0) * 14 + (f ? (f.warn && !f.brk ? -2.5 : 2) : -1.5) - (j ? .15 : 0) + Math.random() * (1.6 - skill); if (f && f.brk) s += f.warn ? -1 : .4;
    if (s > bs) { bs = s; best = { x: dx, z: dz, dur, j }; }
  };
  const gr = p.g !== null || p.coy > 0; run(0, 0, 0, false); if (gr) run(0, 0, 0, true);
  for (const [x, z] of DIRS) for (const d of [.3, .85]) { run(x, z, d, false); if (gr) run(x, z, d, true); }
  return best;
}

/* ---------- 방 ---------- */
const COLORS = ['#ff6b81', '#4aa8ff', '#ffc02e', '#5fd08a', '#b58bff', '#ff8f3f', '#5fd6e8', '#ff8fd0', '#a7d84a', '#8f9bff'];
const HATS = 8;
const BOTN = ['말랑이', '통통이', '젤리곰', '콩콩이', '몽글이', '반짝이', '도넛', '푸딩', '마시멜로', '캔디', '솜사탕', '쿠키', '찰떡이', '방울이', '꿀떡', '뽀송이', '초코', '팝콘', '와플', '코코'];
const NQ = [3, 3, 4, 3, 4, 3, 4, 3, 4, 4];
const PLAN = { 10: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], 5: [0, 3, 4, 5, 9], 3: [1, 7, 9] };
const T_INTRO = 5.5, T_EXP = 5, T_RES = 8, SUDDEN = 25, LEN = 60;

class Room {
  constructor(code, opt, send) {
    this.code = code; this.send = send; this.P = new Map(); this.nid = 1; this.hostTok = ''; this.ph = 'lobby'; this.stage = -1; this.paused = false; this.dirty = true; this.k = 0; this.acc = 0; this.beat = 0;
    this.opt = { subjects: Q.SUBJECTS.slice(), sec: 15, stages: 10, hearts: 1, bots: 0, custom: [] }; this.setOpt(opt || {});
  }
  setOpt(o) {
    const t = this.opt; if (Array.isArray(o.subjects)) { const s = Q.SUBJECTS.filter(x => o.subjects.includes(x)); t.subjects = s; }
    if ([10, 15, 20, 30].includes(+o.sec)) t.sec = +o.sec; if (PLAN[o.stages]) t.stages = +o.stages; if ([0, 1, 2].includes(+o.hearts)) t.hearts = +o.hearts; if (o.bots !== undefined) t.bots = clamp(+o.bots | 0, 0, 19);
    if (typeof o.custom === 'string') t.custom = Q.parse(o.custom.slice(0, 20000), '우리 반 문제').slice(0, 200);
    if (!t.subjects.length && !t.custom.length) t.subjects = Q.SUBJECTS.slice();
  }
  all(m) { for (const p of this.P.values()) if (p.net) this.send(p.id, m); this.send(0, m); }
  list() { return [...this.P.values()]; }
  add(name, c, hat, bot) {
    const id = this.nid++, p = Object.assign(body(), { id, name: String(name || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 8) || '선수' + id, c: clamp(c | 0, 0, COLORS.length - 1), hat: clamp(hat | 0, 0, HATS - 1), bot: !!bot, net: !bot, tok: Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2), score: 0, ok: 0, n: 0, wins: 0, streak: 0, hearts: 0, alive: false, items: [], deck: null, again: [], wrong: [], cur: null, skill: .45 + Math.random() * .5, sok: 0, falls: 0, atm: 0, outk: 0, need: true, cd: 0, use: 0 });
    let n = p.name, i = 2; while (this.list().some(q => q.name === p.name)) p.name = n.slice(0, 7) + i++;
    this.P.set(id, p); this.dirty = true; this.roster(); return p;
  }
  roster() { this.all({ t: 'room', code: this.code, ph: this.ph, opt: { ...this.opt, custom: this.opt.custom.length }, list: this.list().map(p => ({ id: p.id, name: p.name, c: p.c, hat: p.hat, bot: p.bot, on: p.bot || p.net })) }); }
  sync(id) { this.roster(); this.dirty = true; if (this.phm) { this.send(id, { ...this.phm, sec: this.left, k: this.k, late: 1 }); if (this.S && this.S.tiles.size) this.send(id, { t: 'tiles', l: [...this.S.tiles] }); const p = this.P.get(id); if (p && p.cur && this.ph === 'quiz' && !p.cur.done) this.ask(p); } this.send(id, { t: 'pause', on: this.paused }); }
  drop(id) { const p = this.P.get(id); if (!p) return; if (this.ph === 'lobby') this.P.delete(id); else { p.net = false; this.out(p); } this.roster(); }
  kick(id) { const p = this.P.get(id); if (!p) return; this.send(id, { t: 'kicked' }); this.P.delete(id); this.roster(); }
  phase(ph, sec, more) { this.ph = ph; this.left = sec; this.phm = { t: 'ph', ph, sec, k: this.k, stage: this.stage, si: this.si, sn: this.plan.length, seed: this.S.seed, qi: this.qi, qn: this.qn, ...more }; this.all(this.phm); this.dirty = true; }
  start() {
    if (this.ph !== 'lobby' && this.ph !== 'final') return; for (const p of this.list()) if (p.bot) this.P.delete(p.id); else if (!p.net) this.P.delete(p.id);
    const names = Q.shuffle(BOTN.slice()); for (let i = 0; i < this.opt.bots && this.P.size < 30; i++) this.add(names[i % 20], Math.random() * 10, Math.random() * HATS, true);
    if (!this.P.size) { this.send(0, { t: 'err', m: '아직 들어온 학생이 없어요.' }); return; }
    this.plan = PLAN[this.opt.stages]; this.si = -1; this.miss = new Map(); this.paused = false;
    for (const p of this.P.values()) Object.assign(p, { score: 0, ok: 0, n: 0, wins: 0, streak: 0, items: [], again: [], wrong: [], deck: Q.deck(this.opt.subjects, this.opt.custom, 60), cur: null });
    this.nextStage();
  }
  nextStage() {
    this.si++; if (this.si >= this.plan.length) return this.final(); this.stage = this.plan[this.si]; this.qn = NQ[this.stage]; this.qi = 0; this.k = 0; this.sud = false; this.S = newStage(this.stage, 1 + floor(Math.random() * 1e6));
    for (const p of this.P.values()) { Object.assign(p, { hearts: this.opt.hearts, alive: p.bot || p.net, sok: 0, falls: 0, atm: 0, outk: 0, need: false, x: 0, y: 0, z: 0 }); place(p, this.S, 0, true); if (p.net) this.send(p.id, { t: 'pos', x: p.x, y: p.y, z: p.z }); }
    this.phase('intro', T_INTRO); this.positions();
  }
  /* 학생마다 다른 문제를 낸다. 틀렸던 문제는 세 문제 뒤에 다시 나온다 */
  quiz() {
    this.qi++; const sec = this.opt.sec; this.phase('quiz', sec); this.qt = 0;
    for (const p of this.P.values()) {
      p.cur = null; if (!p.bot && !p.net) continue; if (!p.deck) p.deck = Q.deck(this.opt.subjects, this.opt.custom, 60); if (!p.deck.length) p.deck = Q.deck(this.opt.subjects, this.opt.custom, 60);
      const i = p.again.findIndex(a => a.at <= p.n), rev = i >= 0, q = rev ? p.again.splice(i, 1)[0].q : p.deck.pop();
      p.cur = { q, rev, o: Q.shuffle([q.a, ...q.w]), done: false, bt: 2 + Math.random() * min(8, sec - 4) }; if (p.net) this.ask(p);
    }
  }
  ask(p) { const c = p.cur; this.send(p.id, { t: 'q', s: c.q.s, q: c.q.q, o: c.o, rev: c.rev, sec: this.left, i: this.qi, n: this.qn }); }
  answer(p, i) {
    const c = p.cur; if (!c || c.done || this.ph !== 'quiz') return; c.done = true; const ok = i >= 0 && c.o[i] === c.q.a; p.n++; p.atm += this.qt; const m = { t: 'ver', ok, pick: i, a: c.q.a, e: c.q.e, rev: c.rev, gain: [] };
    if (ok) {
      p.ok++; p.sok++; p.streak++; p.score += 15; m.gain.push('+15점');
      if (!p.alive) { p.alive = true; p.need = true; p.hearts = 0; m.gain.push('부활!'); } else if (p.hearts < 3) { p.hearts++; m.gain.push('하트 +1'); }
      if (c.rev && p.hearts < 3) { p.hearts++; m.gain.push('복습 성공 하트 +1'); }
      for (let n = p.streak % 3 === 0 ? 2 : 1; n--;) if (p.items.length < 2) { const it = IK[floor(Math.random() * IK.length)]; p.items.push(it); m.gain.push(ITEMS[it].n); }
      if (p.streak % 3 === 0) m.gain.push(p.streak + '연속 정답!');
    } else { p.streak = 0; p.again.push({ q: c.q, at: p.n + 3 }); if (!p.wrong.some(w => w.q === c.q.q)) p.wrong.push({ s: c.q.s, q: c.q.q, a: c.q.a, e: c.q.e }); if (!p.bot) { const r = this.miss.get(c.q.q) || { s: c.q.s, q: c.q.q, a: c.q.a, e: c.q.e, c: 0 }; r.c++; this.miss.set(c.q.q, r); } }
    if (p.net) this.send(p.id, m); this.dirty = true;
  }
  act() { this.at = 0; this.segL = LEN / this.qn; for (const p of this.P.values()) { p.cur = null; if (p.alive && p.need) { p.need = false; place(p, this.S, this.k, false); if (p.net) this.send(p.id, { t: 'resp' }); } p.inv = max(p.inv, 1); } this.phase('act', this.segL, { last: this.qi >= this.qn }); }
  live() { return this.list().filter(p => p.alive); }
  out(p) { if (!p.alive) return; p.alive = false; p.outk = ++this.outc || (this.outc = 1); p.y = -99; if (this.ph !== 'lobby') this.all({ t: 'ev', e: 'out', id: p.id, left: this.live().length }); this.dirty = true; }
  fall(p) {
    if (!p.alive || this.ph !== 'act' || p.need) return; p.falls++;
    if (p.hearts > 0 && !this.sud) { p.hearts--; if (p.bot) place(p, this.S, this.k, false); else { p.y = -99; this.send(p.id, { t: 'resp', h: p.hearts }); } this.dirty = true; } else { this.out(p); if (p.net) this.send(p.id, { t: 'out' }); }
  }
  touch(id) { const S = this.S, a = S.tiles.get(id); if (a !== undefined && (this.k - a < 9 || a > 38)) return; S.tiles.set(id, this.k); S.cache.clear(); this.all({ t: 'tile', id, k: this.k }); }
  shove(p, ids) {
    if (p.cd > 0 || !p.alive || this.ph !== 'act') return; p.cd = 1; const hit = []; for (const id of ids.slice(0, 6)) { const o = this.P.get(id); if (!o || o === p || !o.alive) continue; const dx = o.x - p.x, dz = o.z - p.z; if (hypot(dx, dz) > 3.6 || abs(o.y - p.y) > 2.5) continue; hit.push(id); if (o.bot) knock(o, dx || .1, dz, 9, 5); else this.send(id, { t: 'push', dx: dx || .1, dz }); }
    this.all({ t: 'ev', e: 'shove', id: p.id, hit });
  }
  item(p, k) {
    if (this.ph !== 'act' || !p.alive) return; const i = p.items.indexOf(k); if (i < 0) return; p.items.splice(i, 1); if (p.bot) selfItem(p, k); this.dirty = true;
    this.all({ t: 'use', id: p.id, it: k, x: p.x, y: p.y, z: p.z }); if (k === 'bomb' || k === 'ice') for (const o of this.P.values()) if (o.bot && o !== p && o.alive) hitItem(o, k, p.x, p.z, p.y);
  }
  bots(dt) {
    const L = this.live(); for (const p of L) if (p.bot && !p.need) {
      p.th = (p.th || 0) - dt; if (p.th <= 0) { p.th = .16 + (1 - p.skill) * .3 + Math.random() * .08; p.pl = think(p, this.S, this.k, p.skill); p.pt = 0; if (Math.random() < .5 && p.skill < .7) p.pl.j = false; }
      p.pt += dt; const g = p.pl, go = p.pt <= g.dur + .1; let j = g.j; g.j = false;
      for (let n = 0; n < 2; n++) { const e = env(this.S, this.k - dt + (n + 1) * dt / 2); step(p, { x: go ? g.x : 0, z: go ? g.z : 0, j }, dt / 2, e); j = false; if (p.y < e.kill) { if (p.items.includes('rocket') && this.S.i !== 7 && Math.random() < .5) { this.item(p, 'rocket'); } this.fall(p); break; } if (p.g !== null && this.S.hex && !this.S.tiles.has(p.g)) this.touch(p.g); else if (p.g !== null && this.S.hex) this.touch(p.g); }
      if (!p.alive) continue; bump(p, L.filter(o => o !== p)); p.use -= dt; if (p.items.length && p.use <= 0) { p.use = 3 + Math.random() * 5; const k = p.items[0], near = L.some(o => o !== p && hypot(o.x - p.x, o.z - p.z) < 5); if (k === 'rocket' ? p.y < -1.5 && this.S.i !== 7 : k === 'bomb' || k === 'ice' ? near : true) this.item(p, k); else p.use = .3; }
      if (p.cd <= 0 && Math.random() < dt * .25) { const o = L.find(o => o !== p && hypot(o.x - p.x, o.z - p.z) < 1.9 && abs(o.y - p.y) < 1.5); if (o) { p.a = atan2(o.x - p.x, o.z - p.z); this.shove(p, [o.id]); } }
    }
  }
  tick(dt) {
    if (this.paused || this.ph === 'lobby' || this.ph === 'final') { this.status(dt); return; }
    this.left -= dt; for (const p of this.P.values()) p.cd -= dt;
    if (this.ph === 'intro') { if (this.left <= 0) this.quiz(); }
    else if (this.ph === 'quiz') { this.qt += dt; let wait = 0; for (const p of this.P.values()) if (p.cur && !p.cur.done) { if (p.bot) { if (this.qt > p.cur.bt) this.answer(p, Math.random() < p.skill ? p.cur.o.indexOf(p.cur.q.a) : -1); } if (p.cur && !p.cur.done && (p.bot || p.net)) wait++; }
      if (!wait || this.left < -.7) { for (const p of this.P.values()) if (p.cur && !p.cur.done) this.answer(p, -1); this.phase('exp', T_EXP); } }
    else if (this.ph === 'exp') { if (this.left <= 0) this.act(); }
    else if (this.ph === 'act') {
      this.k += dt; this.at += dt; this.bots(dt); const n = this.live().length, few = n <= (this.P.size > 1 ? 1 : 0), last = this.qi >= this.qn;
      if (!last) { if ((few && this.at > 1.5) || this.at >= this.segL) this.quiz(); }
      else if (few && this.at > 1.5) this.end();
      else if (this.at >= this.segL && !this.sud) { this.sud = true; this.left = SUDDEN; this.k = max(this.k, LEN); this.all({ t: 'ev', e: 'sudden', sec: SUDDEN }); }
      else if (this.sud && this.at >= this.segL + SUDDEN) this.end();
    } else if (this.ph === 'res') { if (this.left <= 0) this.nextStage(); }
    this.acc += dt; if (this.acc >= .09) { this.acc = 0; if (this.ph === 'act') this.positions(); } this.status(dt);
  }
  positions() { const l = []; for (const p of this.P.values()) if (p.alive && p.y > -60) l.push([p.id, round(p.x * 100), round(p.y * 100), round(p.z * 100), round(p.a * 50), (p.st > 0 ? 1 : 0) | (p.shield > 0 ? 2 : 0) | (p.wing > 0 ? 4 : 0) | (p.boots > 0 ? 8 : 0) | (p.slow > 0 ? 16 : 0) | (p.g === null ? 32 : 0) | (p.inv > .4 ? 64 : 0)]); this.all({ t: 'ps', k: this.k, l }); }
  status(dt) { this.beat += dt; if (!this.dirty || this.beat < .2) return; this.beat = 0; this.dirty = false; this.all({ t: 'st', l: this.list().map(p => [p.id, p.alive ? 1 : 0, p.hearts, p.score, p.ok, p.n, p.cur && p.cur.done ? 1 : 0, p.wins]) }); for (const p of this.P.values()) if (p.net) this.send(p.id, { t: 'it', l: p.items }); }
  end() {
    /* 남은 사람이 여럿이면: 이 스테이지 정답 수 → 덜 떨어진 순 → 빨리 답한 순 */
    const L = this.list().filter(p => p.bot || p.net), al = L.filter(p => p.alive).sort((a, b) => b.sok - a.sok || a.falls - b.falls || a.atm - b.atm), de = L.filter(p => !p.alive).sort((a, b) => b.outk - a.outk), O = al.concat(de), n = O.length;
    const rank = O.map((p, i) => { const pt = (n > 1 ? round(50 * (n - 1 - i) / (n - 1)) : 50) + (i ? 0 : 30); p.score += pt; if (!i) p.wins++; return { id: p.id, pt, sok: p.sok, score: p.score }; });
    this.phase('res', T_RES, { rank, tie: al.length > 1 }); 
  }
  final() {
    const O = this.list().sort((a, b) => b.score - a.score || b.wins - a.wins || b.ok - a.ok); this.ph = 'final'; this.phm = null; this.dirty = true;
    const m = this.phm = { t: 'final', rank: O.map(p => ({ id: p.id, name: p.name, score: p.score, ok: p.ok, n: p.n, wins: p.wins, bot: p.bot })) }; this.all(m);
    for (const p of O) if (p.net) this.send(p.id, { t: 'rev', wrong: p.wrong.slice(-12) });
    this.send(0, { t: 'rep', hard: [...this.miss.values()].sort((a, b) => b.c - a.c).slice(0, 12), rows: O.filter(p => !p.bot).map(p => ({ name: p.name, ok: p.ok, n: p.n, score: p.score, wins: p.wins, wrong: p.wrong.map(w => w.q + ' → ' + w.a) })) });
  }
  /* 학생이 보낸 것 */
  msg(id, m) {
    const p = this.P.get(id); if (!p) return; const F = Number.isFinite;
    if (m.t === 'p' && p.alive && !p.need && this.ph === 'act' && F(m.x) && F(m.y) && F(m.z)) { p.x = clamp(m.x, -80, 80); p.y = clamp(m.y, -80, 200); p.z = clamp(m.z, -400, 80); p.a = +m.a || 0; const f = m.f | 0; p.st = f & 1; p.shield = f & 2; p.wing = f & 4; p.boots = f & 8; p.slow = f & 16; p.g = f & 32 ? null : 0; p.inv = f & 64; }
    else if (m.t === 'ans') this.answer(p, m.i | 0); else if (m.t === 'fall') this.fall(p); else if (m.t === 'tile' && this.ph === 'act' && p.alive) { if (this.S.hex && this.S.hex.some(h => h.id === m.id)) this.touch(m.id); }
    else if (m.t === 'shove' && Array.isArray(m.h)) this.shove(p, m.h); else if (m.t === 'use') this.item(p, m.it);
  }
  /* 선생님이 보낸 것 */
  host(m) {
    if (m.t === 'opt') { if (this.ph === 'lobby' || this.ph === 'final') { this.setOpt(m.o || {}); this.roster(); } } else if (m.t === 'start') this.start(); else if (m.t === 'kick') this.kick(m.id | 0);
    else if (m.t === 'pause') { this.paused = !this.paused; this.all({ t: 'pause', on: this.paused }); } else if (m.t === 'lobby') { this.ph = 'lobby'; this.phm = null; this.paused = false; for (const p of this.list()) if (p.bot || !p.net) this.P.delete(p.id); this.all({ t: 'pause', on: false }); this.roster(); }
    else if (m.t === 'skip' && this.ph === 'act') { this.end(); }
  }
}
const api = { STAGES, ITEMS, COLORS, HATS, Room, newStage, env, step, body, knock, bump, place, spawn, selfItem, hitItem, think, RUN, HT };
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Core = api;
})(typeof self !== 'undefined' ? self : this);
