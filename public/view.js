/* 3D 화면: 맵, 젤리 선수, 효과. 규칙은 core.js에 있고 여기서는 그리기만 한다. */
(function () {
const T = THREE, C = Core, { sin, cos, min, max, PI } = Math, TAU = PI * 2;
T.ColorManagement.enabled = true;
const cv = document.getElementById('gl');
const ren = new T.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: 'high-performance' });
ren.outputEncoding = T.sRGBEncoding;
const scene = new T.Scene(), cam = new T.PerspectiveCamera(52, 1, .1, 260);
scene.add(new T.HemisphereLight(0xffffff, 0xa79be0, .95)); const sun = new T.DirectionalLight(0xffffff, .5); sun.position.set(-6, 14, 9); scene.add(sun);
let ratio = min(1.6, devicePixelRatio || 1);
function fit() { ren.setPixelRatio(ratio); ren.setSize(innerWidth, innerHeight, false); cam.aspect = innerWidth / innerHeight; cam.fov = cam.aspect < 1 ? 74 : 52; cam.updateProjectionMatrix(); }
addEventListener('resize', fit); fit();

/* 하늘 */
const skyU = { a: { value: new T.Color('#4a7bff') }, b: { value: new T.Color('#ffd1f0') } };
const sky = new T.Mesh(new T.SphereGeometry(200, 20, 12), new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, fog: false, uniforms: skyU, vertexShader: 'varying float h;void main(){h=normalize(position).y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying float h;uniform vec3 a,b;void main(){gl_FragColor=vec4(mix(b,a,smoothstep(-.55,.35,h)),1.);\n#include <encodings_fragment>\n}' }));
scene.add(sky); scene.fog = new T.Fog('#ffd1f0', 55, 150);
const mat = (c, o) => new T.MeshLambertMaterial({ color: c, ...o });
const puffG = new T.SphereGeometry(1, 10, 8), cloudM = mat('#ffffff', { transparent: true, opacity: .85 });
const clouds = new T.InstancedMesh(puffG, cloudM, 84), cd = []; for (let i = 0; i < 28; i++) { const far = i % 3; cd.push([Math.random() * 200 - 100, far ? -14 + Math.random() * 30 : -34 + Math.random() * 8, far ? -48 - Math.random() * 55 : -45 + Math.random() * 50, 2.5 + Math.random() * 3.5]); } scene.add(clouds); clouds.frustumCulled = false;
const M = new T.Matrix4(), Qt = new T.Quaternion(), V = new T.Vector3(), S3 = new T.Vector3(), Col = new T.Color(), UP = new T.Vector3(0, 1, 0);
const put = (m, i, x, y, z, sx, sy, sz, q) => { M.compose(V.set(x, y, z), q || Qt.identity(), S3.set(sx, sy, sz)); m.setMatrixAt(i, M); };

/* 발판: 크기가 같은 것끼리 묶어서 한 번에 그린다 */
const pools = new Map(), white = mat('#ffffff');
function roundBox(hx, h, hz) { const r = min(.32, hx * .5, hz * .5), s = new T.Shape(), x = hx - .08, z = hz - .08; s.moveTo(-x + r, -z); s.lineTo(x - r, -z); s.quadraticCurveTo(x, -z, x, -z + r); s.lineTo(x, z - r); s.quadraticCurveTo(x, z, x - r, z); s.lineTo(-x + r, z); s.quadraticCurveTo(-x, z, -x, z - r); s.lineTo(-x, -z + r); s.quadraticCurveTo(-x, -z, -x + r, -z); const g = new T.ExtrudeGeometry(s, { depth: h - .16, bevelEnabled: true, bevelThickness: .08, bevelSize: .08, bevelSegments: 2, curveSegments: 3 }); g.rotateX(PI / 2); g.translate(0, -.08, 0); return g; }
function ringGeo(r, r0, h) { const s = new T.Shape(); s.absarc(0, 0, r - .1, 0, TAU); if (r0) { const p = new T.Path(); p.absarc(0, 0, r0 + .1, 0, TAU, true); s.holes.push(p); } const g = new T.ExtrudeGeometry(s, { depth: h - .2, bevelEnabled: true, bevelThickness: .1, bevelSize: .1, bevelSegments: 2, curveSegments: 40 }); g.rotateX(PI / 2); g.translate(0, -.1, 0); return g; }
function pool(k, make, cap) { let p = pools.get(k); if (!p) { const m = new T.InstancedMesh(make(), white, cap); m.frustumCulled = false; for (let i = 0; i < cap; i++) m.setColorAt(i, Col.set('#fff')); m.count = 0; world.add(m); p = { m, n: 0, cap }; pools.set(k, p); } return p; }
const world = new T.Group(); scene.add(world);
function clearWorld() { for (const p of pools.values()) { world.remove(p.m); p.m.geometry.dispose(); p.m.dispose(); } pools.clear(); }
/* 원반 위 무늬: 돌고 있는지 보이게 한다 */
const markG = new T.CylinderGeometry(1, 1, .06, 18);
const ballG = new T.SphereGeometry(1, 18, 14), bcv = document.createElement('canvas'); bcv.width = 128; bcv.height = 64; { const x = bcv.getContext('2d'); for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? '#fff' : '#ff5d8f'; x.fillRect(i * 16, 0, 16, 64); } } const btx = new T.CanvasTexture(bcv); btx.encoding = T.sRGBEncoding; const ballM = new T.MeshLambertMaterial({ map: btx }), snowM = mat('#ffffff');
const balls = []; const barG = new T.CylinderGeometry(1, 1, 1, 14), knobG = new T.CylinderGeometry(.75, .9, 1.2, 18);
const lava = new T.Mesh(new T.PlaneGeometry(240, 240, 40, 40), new T.MeshBasicMaterial({ color: '#ff5a1f' })); lava.rotation.x = -PI / 2; lava.visible = false; scene.add(lava);
const WARN = new T.Color('#ff2f55'), WHT = new T.Color('#ffffff'), WC = ['#7c5cff', '#22b8a6', '#ff6fa5', '#3f9bf2'];
let shadowTops = [];
function drawMap(S, t, now) {
  const e = C.env(S, t), cols = S.def.cols; for (const p of pools.values()) p.n = 0; shadowTops = e.f;
  const add = (p, x, y, z, c, q, sx = 1, sy = 1, sz = 1) => { if (p.n >= p.cap) return; put(p.m, p.n, x, y, z, sx, sy, sz, q); p.m.setColorAt(p.n, c); p.n++; };
  for (const f of e.f) {
    let y = f.y, c = Col.set(cols[f.c % cols.length]); const c2 = c.clone();
    if (f.off) { if (f.sk > 1.3) continue; y -= f.sk * f.sk * 13; } else if (f.warn) { const b = sin(now * (f.brk ? 26 : 15)) > 0; c2.lerp(b ? WARN : WHT, b ? .75 : .45); y += (Math.random() - .5) * .07; }
    if (f.k === 'box') add(pool('b' + f.hx + ',' + f.hz + ',' + f.h, () => roundBox(f.hx, f.h, f.hz), 170), f.x, y, f.z, c2);
    else if (f.k === 'hex') add(pool('h', () => { const g = new T.CylinderGeometry(1.36, 1.22, .55, 6); g.translate(0, -.275, 0); return g; }, 420), f.x, y, f.z, c2);
    else {
      const q = f.w ? new T.Quaternion().setFromAxisAngle(UP, -(f.ang || 0)) : null; add(pool('d' + f.r + ',' + f.r0 + ',' + f.h, () => ringGeo(f.r, f.r0, f.h), 8), f.x, y, f.z, c2, q);
      const mk = pool('mark', () => markG.clone(), 200), wh = c2.clone().lerp(WHT, .4);
      if (f.isle) { add(pool('isle', () => { const g = new T.ConeGeometry(2.5, 3.4, 12); g.rotateX(PI); g.translate(0, -2.9, 0); return g; }, 8), f.x, y, f.z, Col.set('#a9744f').clone()); add(mk, f.x, y + .01, f.z, wh, null, 1.1, 1, 1.1); }
      else if (f.r0) { const n = Math.round((f.r + f.r0) * .9), rm = (f.r + f.r0) / 2; for (let i = 0; i < n; i++) { const a = i / n * TAU + (f.ang || 0); add(mk, cos(a) * rm, y + .01, sin(a) * rm, wh, null, .55, 1, .55); } }
      else for (let i = 0; i < 24; i++) { const r = i < 8 ? f.r * .42 : f.r * .8, a = i < 8 ? i / 8 * TAU : i / 16 * TAU; if (f.r < 6 && i >= 8) break; add(mk, cos(a) * r, y + .01, sin(a) * r, wh, null, .6, 1, .6); }
    }
  }
  for (const w of e.w) { const c = Col.set(WC[w.c % 4]).clone(); add(pool('w' + w.h, () => { const g = new T.BoxGeometry(1, w.h, .9); g.translate(0, w.h / 2, 0); return g; }, 40), w.x, w.y, w.z, c, null, w.hx * 2, 1, 1); add(pool('wt', () => new T.BoxGeometry(1, .3, 1.06), 40), w.x, w.y + w.h - .15, w.z, WHT, null, w.hx * 2, 1, 1); }
  const hub = pool('hub', () => knobG.clone(), 4), seg = pool('seg', () => barG.clone(), 120);
  for (const b of e.b) { const n = 7, L = (b.len - b.r0) / n, q = new T.Quaternion().setFromUnitVectors(UP, V.set(cos(b.ang), 0, sin(b.ang)).clone()); for (let i = 0; i < n; i++) { const r = b.r0 + (i + .5) * L; add(seg, b.x + cos(b.ang) * r, b.y, b.z + sin(b.ang) * r, Col.set(i % 2 ? '#ffffff' : b.w < 0 ? '#7c5cff' : '#ff3f6e').clone(), q, b.th, L, b.th); } } if (e.b.length) add(hub, e.b[0].x, .6, e.b[0].z, Col.set('#ffd23f').clone());
  for (const p of pools.values()) { p.m.count = p.n; p.m.instanceMatrix.needsUpdate = true; if (p.m.instanceColor) p.m.instanceColor.needsUpdate = true; }
  e.o.forEach((o, i) => { let m = balls[i]; if (!m) { m = new T.Mesh(ballG, ballM); scene.add(m); balls.push(m); } m.visible = true; m.material = o.c === 9 ? snowM : ballM; m.scale.setScalar(o.r); m.position.set(o.x, o.y, o.z); m.quaternion.setFromAxisAngle(V.set(o.vz, 0, -o.vx).normalize(), o.spin); }); for (let i = e.o.length; i < balls.length; i++) balls[i].visible = false;
  lava.visible = e.lava !== undefined; if (lava.visible) { lava.position.set(0, e.lava - .1 + sin(now * 2) * .08, cam.position.z - 30); lava.material.color.set('#ff5a1f').lerp(Col.set('#ffb02e'), .3 + .25 * sin(now * 3)); }
  return e;
}
function setStage(S) { clearWorld(); skyU.a.value.set(S.def.sky[0]); skyU.b.value.set(S.def.sky[1]); scene.fog.color.set(S.def.sky[1]); }

/* 젤리 선수 */
const bodyG = new T.CapsuleGeometry(.46, .55, 5, 16), sph = new T.SphereGeometry(1, 12, 10), darkM = mat('#2b1d5c'), whiteM = mat('#ffffff'), goldM = mat('#ffd23f'), pinkM = mat('#ff5d8f'), greenM = mat('#4fc06a'), blueM = mat('#3f9bf2');
const cm = C.COLORS.map(c => mat(c)), cl = C.COLORS.map(c => mat(new T.Color(c).lerp(new T.Color('#fff'), .45)));
const add = (g, geo, m, x, y, z, sx = 1, sy = sx, sz = sx) => { const o = new T.Mesh(geo, m); o.position.set(x, y, z); o.scale.set(sx, sy, sz); g.add(o); return o; };
const cone = new T.ConeGeometry(1, 1, 14), cyl = new T.CylinderGeometry(1, 1, 1, 16), tor = new T.TorusGeometry(1, .28, 8, 18);
function hat(g, h) {
  if (h === 1) { add(g, cone, pinkM, 0, 1.86, 0, .3, .62, .3); add(g, sph, whiteM, 0, 2.2, 0, .11); }
  if (h === 2) { add(g, cyl, goldM, 0, 1.62, 0, .34, .16, .34); for (let i = 0; i < 6; i++) add(g, cone, goldM, cos(i / 6 * TAU) * .28, 1.8, sin(i / 6 * TAU) * .28, .1, .26, .1); }
  if (h === 3) { add(g, sph, greenM, -.17, 1.74, 0, .2, .08, .13); add(g, sph, greenM, .17, 1.74, 0, .2, .08, .13); add(g, cyl, greenM, 0, 1.62, 0, .03, .2, .03); }
  if (h === 4) { add(g, sph, whiteM, -.18, 1.84, 0, .11, .34, .08); add(g, sph, whiteM, .18, 1.84, 0, .11, .34, .08); }
  if (h === 5) { add(g, cyl, darkM, 0, 1.54, 0, .52, .05, .52); add(g, cyl, darkM, 0, 1.78, 0, .32, .46, .32); add(g, cyl, pinkM, 0, 1.63, 0, .33, .1, .33); }
  if (h === 6) { add(g, sph, blueM, 0, 1.42, 0, .47, .3, .47); add(g, cyl, blueM, 0, 1.46, .42, .28, .05, .26); }
  if (h === 7) { const o = add(g, tor, goldM, 0, 1.92, 0, .25); o.rotation.x = PI / 2; }
}
function nameTag(txt, me, col) { const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = 256; c.height = 64; x.font = '38px Jua,sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round'; x.lineWidth = 10; x.strokeStyle = me ? '#ff3f6e' : '#2b1d5c'; x.strokeText(txt, 128, 34); x.fillStyle = '#fff'; x.fillText(txt, 128, 34); const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; const s = new T.Sprite(new T.SpriteMaterial({ map: t, depthTest: false, transparent: true, fog: false })); s.scale.set(2.7, .68, 1); s.position.y = 2.7; s.renderOrder = 5; return s; }
const shG = new T.CircleGeometry(.55, 18), shM = new T.MeshBasicMaterial({ color: '#2b1d5c', transparent: true, opacity: .3, depthWrite: false }), bubG = new T.SphereGeometry(1.25, 18, 14), bubM = new T.MeshBasicMaterial({ color: '#8fd4ff', transparent: true, opacity: .3, depthWrite: false });
class Jelly {
  constructor(o, me) {
    this.o = o; this.g = new T.Group(); const b = this.b = new T.Group(); this.g.add(b); const c = cm[o.c] || cm[0], l = cl[o.c] || cl[0];
    add(b, bodyG, c, 0, .86, 0); add(b, sph, l, 0, .68, .13, .36, .36, .36); add(b, sph, whiteM, 0, 1.12, .23, .33, .24, .27);
    this.ey = [-.12, .12].map(x => add(b, sph, darkM, x, 1.13, .475, .062, .11, .05)); this.ft = [-.2, .2].map(x => add(b, sph, darkM, x, .12, .05, .17, .13, .23)); this.hd = [-.55, .55].map(x => add(b, sph, c, x, .8, 0, .15)); hat(b, o.hat);
    this.wg = [-1, 1].map(s => { const w = add(b, sph, whiteM, s * .55, 1.05, -.35, .42, .2, .07); w.rotation.z = s * .5; w.visible = false; return w; });
    this.bub = add(this.g, bubG, bubM, 0, .9, 0); this.bub.visible = false; this.tag = nameTag(o.name, me); this.g.add(this.tag); this.sh = new T.Mesh(shG, shM); this.sh.rotation.x = -PI / 2; scene.add(this.sh); if (me) { this.ar = add(this.g, cone, pinkM, 0, 3.45, 0, .24, .4, .24); this.ar.rotation.x = PI; }
    this.ph = 0; this.sq = 0; this.an = 0; scene.add(this.g); this.show(false);
  }
  show(v) { this.g.visible = v; this.sh.visible = v; }
  set(x, y, z, a, f, sp, dt, now) {
    this.show(true); this.g.position.set(x, y, z); let d = (a - this.an) % TAU; if (d > PI) d -= TAU; if (d < -PI) d += TAU; this.an += d * min(1, dt * 14); const b = this.b; b.rotation.set(0, this.an, 0);
    const air = f & 32, st = f & 1; if (this.wa && !air) this.sq = .3; this.wa = air; this.sq *= Math.exp(-dt * 9); this.ph += dt * (4 + sp * 2); const m = min(1, sp / 5), s = sin(this.ph), sq = this.sq + (m < .1 ? sin(now * 3 + this.o.id) * .018 : 0);
    b.scale.set(1 + sq * .7, 1 - sq + (air ? .07 : 0), 1 + sq * .7); if (st) { b.rotation.z = sin(now * 24) * .45; b.rotation.x = -.6; } else if (!air) { b.rotation.x = .16 * m; b.rotation.z = s * .1 * m; }
    this.ft.forEach((q, i) => { const k = i ? 1 : -1; q.position.z = .05 + s * k * .3 * m; q.position.y = .12 + max(0, cos(this.ph) * k) * .18 * m; }); const push = this.pu > 0; if (push) this.pu -= dt; this.hd.forEach((q, i) => { const k = i ? 1 : -1; q.position.set(push ? k * .25 : k * .55, air ? 1.35 : .8 + (push ? .1 : 0), push ? .85 : -s * k * .28 * m); });
    this.bub.visible = !!(f & 2); this.wg.forEach((w, i) => { w.visible = !!(f & 4); w.rotation.z = (i ? 1 : -1) * (.5 + sin(now * 18) * .35); }); b.visible = !((f & 64) && sin(now * 26) > .35); if (f & 16) b.rotation.z += .15; if (this.ar) this.ar.position.y = 3.45 + sin(now * 5) * .12;
    let top = -1e9; for (const q of shadowTops) if (!q.off && q.y <= y + .4 && q.y > top) { const dx = x - q.x, dz = z - q.z; if (q.k === 'box' ? Math.abs(dx) < q.hx && Math.abs(dz) < q.hz : dx * dx + dz * dz < q.r * q.r && dx * dx + dz * dz >= q.r0 * q.r0) top = q.y; } this.sh.visible = top > -1e8; if (this.sh.visible) { this.sh.position.set(x, top + .06, z); this.sh.scale.setScalar(max(.4, 1 - (y - top) * .1)); }
  }
  kill() { scene.remove(this.g, this.sh); this.tag.material.map.dispose(); this.tag.material.dispose(); }
}
/* 조각 효과 */
const PN = 260, parts = [], pm = new T.InstancedMesh(new T.SphereGeometry(1, 6, 5), white, PN); pm.frustumCulled = false; for (let i = 0; i < PN; i++) pm.setColorAt(i, Col.set('#fff')); scene.add(pm);
function burst(x, y, z, cs, n = 12, s = 5, r = .16) { for (let i = 0; i < n; i++) { if (parts.length >= PN) parts.shift(); const a = Math.random() * TAU; parts.push({ x, y, z, vx: cos(a) * s * Math.random(), vy: Math.random() * s, vz: sin(a) * s * Math.random(), l: .5 + Math.random() * .6, r: r * (.5 + Math.random()), c: Array.isArray(cs) ? cs[i % cs.length] : cs }); } }
const rings = [], rgG = new T.TorusGeometry(1, .07, 6, 40);
function ring(x, y, z, c, R) { const m = new T.Mesh(rgG, new T.MeshBasicMaterial({ color: c, transparent: true })); m.rotation.x = -PI / 2; m.position.set(x, y + .5, z); scene.add(m); rings.push({ m, l: 0, R }); }
function fx(dt, now) {
  let n = 0; for (let i = parts.length; i--;) { const p = parts[i]; p.l -= dt; if (p.l <= 0) { parts.splice(i, 1); continue; } p.vy -= 14 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; const s = p.r * min(1, p.l * 3); put(pm, n, p.x, p.y, p.z, s, s, s); pm.setColorAt(n, Col.set(p.c)); n++; } pm.count = n; pm.instanceMatrix.needsUpdate = true; pm.instanceColor.needsUpdate = true;
  for (let i = rings.length; i--;) { const r = rings[i]; r.l += dt * 2.4; r.m.scale.setScalar(.3 + r.R * Math.sqrt(r.l)); r.m.material.opacity = 1 - r.l; if (r.l >= 1) { scene.remove(r.m); r.m.material.dispose(); rings.splice(i, 1); } }
  cd.forEach(([x, y, z, s], i) => { const X = ((x + now * .7 + 100) % 200) - 100, Z = z + cam.position.z - 22; y += max(0, cam.position.y - 16); put(clouds, i * 3, X, y, Z, s, s * .55, s * .7); put(clouds, i * 3 + 1, X + s, y - s * .1, Z, s * .7, s * .42, s * .6); put(clouds, i * 3 + 2, X - s, y - s * .1, Z, s * .75, s * .4, s * .6); }); clouds.instanceMatrix.needsUpdate = true;
}
/* 카메라 */
const tgt = new T.Vector3(), eye = new T.Vector3(0, 14, 20); let shakeV = 0, gy = 0;
function camera(mode, p, dt, now, jump) {
  let ex, ey, ez, lx, ly, lz; const tall = cam.aspect < 1 ? 1.25 : 1;
  if (mode === 'me') { const lead = jump ? 4 : 1.5; if (p.g !== null) gy = p.y; const py = p.y < gy - 1 ? gy - 1 : p.y; ex = p.x * .75; ey = py + 11 * tall; ez = p.z + 13.5 * tall; lx = p.x * .85; ly = py + (jump ? 1.6 : .8); lz = p.z - lead; }
  else if (mode === 'title') { ex = sin(now * .12) * 5; ey = 9; ez = 24; lx = 0; ly = 3; lz = 0; }
  else { ex = p.x + sin(now * .1) * 3; ey = p.y + 19 * tall; ez = p.z + 21 * tall; lx = p.x; ly = p.y; lz = p.z - 1; }
  const k = dt > 5 ? 1 : 1 - Math.exp(-dt * (mode === 'me' ? 7 : 2.5)); eye.lerp(V.set(ex, ey, ez), k); tgt.lerp(V.set(lx, ly, lz), k); shakeV *= Math.exp(-dt * 6); cam.position.copy(eye); cam.position.x += (Math.random() - .5) * shakeV; cam.position.y += (Math.random() - .5) * shakeV; cam.lookAt(tgt); sky.position.copy(cam.position);
}
/* 느린 기기에서는 선명도를 자동으로 낮춘다 */
let slow = 0, ft = 0; function perf(dt) { ft += (dt - ft) * .05; if (ft > .036) { if (++slow > 90 && ratio > .7) { ratio = max(.7, ratio - .25); slow = 0; fit(); } } else slow = 0; }
window.View = { drawMap, setStage, Jelly, burst, ring, fx, camera, shake: v => shakeV = v, render: () => ren.render(scene, cam), perf, ren };
})();
