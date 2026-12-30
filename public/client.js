/* 접속, 조작, 화면 글자. 혼자 연습할 때는 방을 브라우저 안에서 직접 돌린다. */
(function () {
const C = Core, Q = Questions, V = View, $ = i => document.getElementById(i), { hypot, min, max } = Math;
const el = (tag, txt, cls) => { const e = document.createElement(tag); if (txt !== undefined) e.textContent = txt; if (cls) e.className = cls; return e; };
const store = { get(k) { try { return JSON.parse(localStorage.getItem('warr.' + k)); } catch { return null; } }, set(k, v) { try { v === null ? localStorage.removeItem('warr.' + k) : localStorage.setItem('warr.' + k, JSON.stringify(v)); } catch { } } };
const sess = { get(k) { try { return JSON.parse(sessionStorage.getItem('warr.' + k)); } catch { return null; } }, set(k, v) { try { v === null ? sessionStorage.removeItem('warr.' + k) : sessionStorage.setItem('warr.' + k, JSON.stringify(v)); } catch { } } };
let look = store.get('look') || { c: Math.floor(Math.random() * 10), hat: Math.floor(Math.random() * 8), name: '' };
let mode = 'home', me = null, isHost = false, solo = null, ws = null, link = null, code = '', opt = null, lan = [];
let S = null, ph = 'home', k = 0, left = 0, phm = null, paused = false, sudden = false, stat = new Map(), who = new Map(), others = new Map(), jel = new Map(), P = C.body(), act = false, dead = false, items = [], acc = 0, sendT = 0, cdS = 0, now = 0, warnB = 0;

/* ---------- 소리 ---------- */
let ac, mute = !!store.get('mute'); const wake = () => { try { ac = ac || new (window.AudioContext || webkitAudioContext)(); ac.resume(); } catch { } };
function snd(f, t = .12, type = 'triangle', v = .1, to, dl = 0) { if (mute || !ac) return; try { const o = ac.createOscillator(), g = ac.createGain(), n = ac.currentTime + dl; o.type = type; o.frequency.setValueAtTime(f, n); if (to) o.frequency.exponentialRampToValueAtTime(to, n + t); g.gain.setValueAtTime(v, n); g.gain.exponentialRampToValueAtTime(.0001, n + t); o.connect(g).connect(ac.destination); o.start(n); o.stop(n + t); } catch { } }
const tune = [523, 0, 659, 784, 0, 659, 880, 784, 587, 0, 698, 880, 0, 698, 784, 0]; let beatI = 0, beatT = 0;
function music(dt) { if (mute || !ac || !(isHost || solo) || ph !== 'act' || paused) return; beatT -= dt; if (beatT > 0) return; beatT = sudden ? .13 : .19; const f = tune[beatI % 16] * (Math.floor(beatI / 16) % 2 ? 1.122 : 1); if (f) snd(f, .16, 'triangle', .035); if (beatI % 4 === 0) snd(beatI % 8 ? 98 : 131, .18, 'sine', .09); beatI++; }
$('snd').textContent = mute ? '소리 끔' : '소리 켬'; $('snd').onclick = () => { mute = !mute; store.set('mute', mute); $('snd').textContent = mute ? '소리 끔' : '소리 켬'; }; addEventListener('pointerdown', wake); addEventListener('keydown', wake);

/* ---------- 접속 ---------- */
const send = m => { if (solo) isHostMsg(m) ? solo.host(m) : solo.msg(1, m); else if (ws && ws.readyState === 1) ws.send(JSON.stringify(m)); };
const isHostMsg = m => ['opt', 'start', 'kick', 'pause', 'lobby', 'skip'].includes(m.t);
let retry = 0, bye = false;
function connect(first) {
  bye = false; const w = ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws'); w.onopen = () => { retry = 0; w.send(JSON.stringify(first)); }; w.onmessage = e => { if (ws === w) on(JSON.parse(e.data)); };
  w.onclose = () => { if (ws !== w || bye || !link) return; note('연결이 끊겼어요. 다시 들어가는 중…'); if (++retry > 40) { note('연결할 수 없어요. 새로고침해 주세요.'); return; } setTimeout(() => { if (ws === w) connect(link); }, min(4000, 500 * retry)); };
}
function note(t) { $('bar').hidden = !t; $('bar').textContent = t || ''; }
function leave() { bye = true; link = null; sess.set('link', null); if (ws) { const w = ws; ws = null; w.close(); } solo = null; me = null; isHost = false; note(''); show('home'); title(); }
function show(m) { mode = m; $('home').hidden = m !== 'home'; $('lobby').hidden = m !== 'lobby'; $('hud').hidden = m !== 'game'; if (m !== 'game') { $('quiz').hidden = $('res').hidden = true; } }

/* 받은 소식 처리 */
function on(m) {
  switch (m.t) {
    case 'err': note(''); toastBar(m.m); if (m.gone) { link = null; sess.set('link', null); show('home'); title(); } break;
    case 'host': note(''); isHost = true; me = null; code = m.code; link = { t: 'rehost', code: m.code, tok: m.tok }; sess.set('link', link); if (mode === 'home') show('lobby'); break;
    case 'me': note(''); me = m.id; code = m.code; if (!solo) { link = { t: 'join', code: m.code, tok: m.tok, re: 1 }; sess.set('link', link); } if (mode === 'home') show('lobby'); break;
    case 'kicked': leave(); toastBar('방에서 나왔어요.'); break;
    case 'room': who = new Map(m.list.map(p => [p.id, p])); opt = m.opt; for (const [id, j] of jel) if (!who.has(id)) { j.kill(); jel.delete(id); } if (m.ph === 'lobby') { if (mode !== 'lobby') { ph = 'lobby'; show('lobby'); title(); } } lobby(); break;
    case 'ph': phase(m); break;
    case 'pos': Object.assign(P, C.body(), { x: m.x, y: m.y, z: m.z, inv: 1 }); break;
    case 'ps': if (ph === 'act') { const d = m.k - k; k += Math.abs(d) > .3 ? d : d * .1; } if (S) got(m.l); break;
    case 'st': stat = new Map(m.l.map(a => [a[0], a])); hud(); break;
    case 'it': if (String(items) !== String(m.l)) { items = m.l; drawItems(); } break;
    case 'q': ask(m); break;
    case 'ver': verdict(m); break;
    case 'resp': if (!S) break; C.place(P, S, k, false); act = true; dead = false; if (m.h !== undefined) toast('하트로 다시 살아났어요!', 1.4); snd(500, .2, 'sine', .1, 900); break;
    case 'out': act = false; dead = true; toast(phm && phm.last ? '탈락! 친구들을 응원해요' : '탈락! 다음 문제를 맞히면 부활해요', 2.6); snd(400, .5, 'sawtooth', .07, 90); break;
    case 'push': if (act && C.knock(P, m.dx, m.dz, 9, 5)) { snd(200, .15, 'square', .08, 80); V.shake(.5); } break;
    case 'tile': if (S && S.tiles.get(m.id) !== undefined ? k - S.tiles.get(m.id) > 9 : S) S.tiles.set(m.id, m.k); break;
    case 'tiles': if (S) S.tiles = new Map(m.l); break;
    case 'ev': event(m); break;
    case 'use': used(m); break;
    case 'pause': paused = m.on; note(paused ? (isHost ? '일시정지 중' : '선생님이 잠깐 멈췄어요') : ''); $('pz').textContent = paused ? '계속하기' : '일시정지'; break;
    case 'final': final(m); break;
    case 'rev': review(m); break;
    case 'rep': report(m); break;
  }
}
function got(l) { const seen = new Set(); for (const [id, x, y, z, a, f] of l) { seen.add(id); let o = others.get(id); const n = { x: x / 100, y: y / 100, z: z / 100, a: a / 50, f }; if (!o || hypot(o.X - n.x, o.Z - n.z) > 7 || !o.on) { o = { x: n.x, y: n.y, z: n.z }; others.set(id, o); } o.on = true; o.vx = o.X === undefined ? 0 : (n.x - o.X) / .1; o.vz = o.X === undefined ? 0 : (n.z - o.Z) / .1; o.X = n.x; o.Y = n.y; o.Z = n.z; o.a = n.a; o.f = f; } for (const [id, o] of others) if (!seen.has(id)) o.on = false; }
function stageSet(m) { if (S && S.seed === m.seed && S.i === m.stage) return; S = C.newStage(m.stage, m.seed); V.setStage(S); others.clear(); k = m.k; dead = false; act = false; sudden = false; $('sname').textContent = `${m.si + 1}/${m.sn} ${S.def.name}`; }
function phase(m) {
  phm = m; if (mode !== 'game') { show('game'); } $('pad').hidden = me === null; $('ctl').hidden = !isHost && !solo; $('sk').hidden = !isHost; $('board').hidden = me !== null && !solo; $('res').hidden = true; stageSet(m); ph = m.ph; left = m.sec; k = m.k;
  if (ph === 'intro') { $('quiz').hidden = true; toast(`스테이지 ${m.si + 1}\n${S.def.name}\n${S.def.how}`, 5); [392, 523, 659].forEach((f, i) => snd(f, .2, 'triangle', .1, 0, i * .13)); }
  if (ph === 'quiz') { act = false; toast('', 0); $('quiz').hidden = false; if (me === null) hostQuiz(m); else waitQ(); }
  if (ph === 'exp') { left = m.sec; if (me === null) hostQuiz(m, 1); }
  if (ph === 'act') { $('quiz').hidden = true; if (me !== null && !dead && !m.late) { act = true; P.inv = max(P.inv, 1); } toast(m.last ? '마지막 구간!' : '출발!', 1); snd(660, .1); snd(990, .22, 'triangle', .1, 0, .1); }
  if (ph === 'res') { act = false; result(m); } hud();
}
function event(m) {
  const w = who.get(m.id); if (m.e === 'out') { const o = m.id === me ? P : others.get(m.id); if (w) feed(`${w.name} 탈락 · ${m.left}명 남음`); if (o && w && o.y > -50) V.burst(o.x, max(o.y, -6), o.z, [C.COLORS[w.c], '#fff'], 14); if (m.id !== me) snd(300, .25, 'sine', .05, 120); }
  if (m.e === 'shove') { const j = jel.get(m.id); if (j) j.pu = .25; for (const h of m.hit) { const o = h === me ? P : others.get(h); if (o) V.burst(o.x, o.y + 1, o.z, '#fff', 7, 4); } if (m.hit.length) snd(240, .1, 'square', .05, 110); }
  if (m.e === 'sudden') { sudden = true; left = m.sec; k = max(k, 60); toast('서든데스!\n이제 떨어지면 하트가 있어도 탈락', 2.6);[0, 1, 2].forEach(i => snd(740, .12, 'square', .07, 0, i * .18)); }
}
function used(m) { const w = who.get(m.id), it = C.ITEMS[m.it]; if (m.it === 'bomb' || m.it === 'ice') { V.ring(m.x, m.y, m.z, it.c, m.it === 'bomb' ? 6 : 8); V.burst(m.x, m.y + 1, m.z, [it.c, '#fff'], 20, 9); snd(m.it === 'bomb' ? 160 : 1200, .3, m.it === 'bomb' ? 'square' : 'sine', .09, m.it === 'bomb' ? 50 : 500); if (m.id !== me && act) { if (C.hitItem(P, m.it, m.x, m.z, m.y)) { toast(m.it === 'ice' ? '얼음! 잠깐 느려졌어요' : '뿅!', 1); V.shake(.8); } } } if (m.id === me) C.selfItem(P, m.it); else if (w) feed(`${w.name}: ${it.n}`); }

/* ---------- 글자 화면 ---------- */
let toT = 0; function toast(t, s) { const e = $('toast'); e.textContent = ''; t.split('\n').forEach((l, i) => { const d = el('div', l); if (i > 1) d.style.fontSize = '.6em'; e.append(d); }); e.classList.toggle('on', !!t); toT = s; }
let tbT; function toastBar(t) { note(t); clearTimeout(tbT); tbT = setTimeout(() => { if ($('bar').textContent === t) note(''); }, 2600); }
function feed(t) { const f = $('feed'), d = el('div', t); f.append(d); while (f.children.length > 4) f.firstChild.remove(); setTimeout(() => d.remove(), 3500); }
const ranks = () => [...stat.values()].sort((a, b) => b[3] - a[3]);
function hud() {
  if (mode !== 'game') return; const a = stat.get(me), L = [...stat.values()]; $('left').textContent = `남은 ${L.filter(s => s[1]).length}명`; $('hp').hidden = $('my').hidden = !a;
  if (a) { $('hp').textContent = ''; if (a[1]) { $('hp').append('♥'.repeat(a[2])); if (a[2] < 3) $('hp').append(el('i', '♥'.repeat(3 - a[2]))); } else $('hp').append('탈락'); $('my').textContent = `${a[3]}점 · ${ranks().findIndex(s => s[0] === me) + 1}등`; }
  if (!$('board').hidden) { const b = $('board'); b.textContent = ''; ranks().slice(0, me === null ? 20 : 5).forEach((s, i) => { const w = who.get(s[0]); if (!w) return; const d = el('div', undefined, s[1] ? '' : 'd'), o = el('i', undefined, 'dot'); o.style.background = C.COLORS[w.c]; d.append(String(i + 1), o, el('span', w.name), String(s[3])); b.append(d); }); }
  if (me === null && (ph === 'quiz')) { const n = $('qn2'); if (n) n.textContent = `${L.filter(s => s[6]).length} / ${L.length}명이 답했어요`; }
}
function drawItems() { const b = $('it'); b.textContent = ''; for (let i = 0; i < 2; i++) { const it = C.ITEMS[items[i]], q = el('button', it ? it.n : '', it ? '' : 'e'); if (it) { q.style.background = it.c; q.setAttribute('aria-label', it.n + ' 쓰기'); const key = items[i]; q.onpointerdown = e => { e.preventDefault(); use(key); }; } else { q.disabled = true; q.setAttribute('aria-hidden', 'true'); } b.append(q); } }
let q = null; const head = (...a) => { $('qh').textContent = ''; for (const x of a) if (x) $('qh').append(x); };
function waitQ() { q = null; head(); $('qq').textContent = '문제를 가져오는 중…'; $('qo').textContent = ''; $('qv').hidden = true; }
function ask(m) { q = m; left = m.sec; q.max = m.sec; head(el('b', m.s), el('b', `문제 ${m.i}/${m.n}`), m.rev && el('b', '다시 도전! 맞히면 하트 하나 더', 'rv')); $('qq').textContent = m.q; const o = $('qo'); o.className = ''; o.textContent = ''; $('qv').hidden = true; m.o.forEach((t, i) => { const b = el('button', t); b.onclick = () => pick(i); o.append(b); }); $('quiz').hidden = false; snd(784, .12); }
function pick(i) { if (!q || q.p !== undefined || ph !== 'quiz' || i >= q.o.length) return; q.p = i; [...$('qo').children].forEach((b, j) => { if (j !== i) b.style.opacity = .45; }); send({ t: 'ans', i }); }
function verdict(m) {
  if (!q) return; q.p = m.pick; const o = $('qo'); o.className = 'done';[...o.children].forEach((b, j) => { b.style.opacity = ''; b.disabled = true; if (q.o[j] === m.a) b.classList.add('a'); else if (j === m.pick) b.classList.add('x'); });
  const v = $('qv'); v.hidden = false; v.className = m.ok ? 'ok' : 'no'; v.textContent = ''; v.append(el('strong', m.ok ? '정답!' : m.pick < 0 ? `시간 끝! 정답은 ${m.a}` : `아쉬워요! 정답은 ${m.a}`), el('div', m.e)); if (m.ok) m.gain.forEach(g => v.append(el('span', g, 'g'))); else v.append(el('div', '이 문제는 곧 다시 나와요. 기억해 두면 하트를 더 받아요!'));
  if (m.ok) { if (m.gain.includes('부활!')) dead = false;[659, 880, 1175].forEach((f, i) => snd(f, .18, 'triangle', .11, 0, i * .09)); } else snd(260, .3, 'sine', .1, 150); v.scrollIntoView({ block: 'nearest' });
}
function hostQuiz(m, ex) { head(el('b', `스테이지 ${m.si + 1} · 문제 ${m.qi}/${m.qn}`)); $('qq').textContent = ex ? '정답과 설명을 확인하는 중' : '학생마다 다른 문제를 풀고 있어요'; $('qo').textContent = ''; const v = $('qv'); v.hidden = false; v.className = 'ok'; v.textContent = ''; const s = el('strong', ex ? '곧 다시 시작해요' : ''); s.id = ex ? '' : 'qn2'; v.append(s, el('div', '맞히면 하트와 아이템! 탈락한 친구는 부활해요')); q = { max: m.sec }; }
const rankRows = (L, n, f) => { const g = el('div', undefined, 'rk'); L.slice(0, n).forEach((r, i) => { const w = who.get(r.id) || r, d = el('div', undefined, r.id === me ? 'me' : ''), o = el('i', undefined, 'dot'); o.style.background = C.COLORS[w.c || 0]; d.append(String(r.rk || i + 1), o, el('span', w.name), f(r)); g.append(d); }); return g; };
const card = (...a) => { const c = el('div', undefined, 'card'); c.append(...a); return c; };
function result(m) {
  $('quiz').hidden = true; toast('', 0); const c = $('rc'); c.textContent = ''; $('res').hidden = false; const w = who.get(m.rank[0].id), i = m.rank.findIndex(r => r.id === me); c.append(el('h1', `${S.def.name}\n승리자 ${w ? w.name : ''}!`)); c.firstChild.style.whiteSpace = 'pre-line';
  if (m.tie) c.append(el('p', '여럿이 끝까지 버텨서 이 스테이지에서 문제를 더 많이 맞힌 선수가 이겼어요.', 'sub')); if (i >= 0) c.append(el('p', `나는 ${i + 1}등! 생존 점수 +${m.rank[i].pt}`, 'sub')); const T = m.rank.slice().sort((a, b) => b.score - a.score); T.forEach((r, j) => r.rk = j + 1); let show = T.slice(0, 10); const mine = T.find(r => r.id === me); if (mine && !show.includes(mine)) show.push(mine);
  c.append(card(el('div', m.si + 1 < m.sn ? '지금까지 합계' : '최종 합계', 'lab'), rankRows(show, 11, r => `${r.score}점`))); if (i === 0) [523, 659, 784, 1047].forEach((f, j) => snd(f, .25, 'triangle', .13, 0, j * .12)); V.burst(0, 8, 0, C.COLORS, 60, 12, .22);
}
function final(m) {
  ph = 'final'; if (mode !== 'game') show('game'); act = false; $('quiz').hidden = true; $('res').hidden = false; $('board').hidden = true; $('ctl').hidden = $('pad').hidden = true; const c = $('rc'); c.textContent = ''; const w = m.rank[0], i = m.rank.findIndex(r => r.id === me); c.append(el('h1', `최종 우승 ${w.name}!`)); if (i >= 0) c.append(el('p', `나는 ${i + 1}등, ${m.rank[i].score}점. ${m.rank[i].n}문제 중 ${m.rank[i].ok}문제를 맞혔어요.`, 'sub'));
  c.append(card(rankRows(m.rank, 30, r => `${r.score}점 · 승리 ${r.wins}번`))); const r = el('div', undefined, 'row'); r.id = 'fb'; if (isHost || solo) { const a = el('button', '한 판 더', 'big p'); a.onclick = () => send({ t: solo ? 'start' : 'lobby' }); r.append(a); } const b = el('button', '처음으로', 'big w'); b.onclick = leave; r.append(b); c.append(r);[523, 659, 784, 1047, 1319].forEach((f, j) => snd(f, .3, 'triangle', .13, 0, j * .13));
}
const wrongList = (L, f) => L.map(w => { const d = el('div', undefined, 'wr'); d.append(el('div', w.q), el('em', '정답: ' + w.a), el('div', w.e)); if (f) d.append(el('div', f(w))); return d; });
function review(m) { if (ph !== 'final') return; const c = card(el('div', m.wrong.length ? '다시 볼 문제' : '틀린 문제가 하나도 없어요!', 'lab'), ...wrongList(m.wrong)); $('rc').insertBefore(c, $('fb')); }
function report(m) {
  if (ph !== 'final' || me !== null) return; const t = el('table'), h = el('tr');['이름', '맞힌 문제', '점수', '승리'].forEach(x => h.append(el('th', x))); t.append(h); for (const r of m.rows) { const tr = el('tr');[r.name, `${r.ok} / ${r.n}`, r.score, r.wins].forEach(x => tr.append(el('td', x))); t.append(tr); }
  const cp = el('button', '결과 복사 (엑셀에 붙여넣기)'); cp.onclick = () => { const x = ['이름\t맞힌 문제\t푼 문제\t점수\t승리\t틀린 문제', ...m.rows.map(r => [r.name, r.ok, r.n, r.score, r.wins, r.wrong.join(' / ')].map(v => String(v).replace(/^[=+@-]/, "'$&")).join('\t'))].join('\n'); const done = () => { cp.textContent = '복사했어요'; }; if (navigator.clipboard) navigator.clipboard.writeText(x).then(done, () => old(x, done)); else old(x, done); };
  $('rc').insertBefore(card(el('div', '학생별 결과', 'lab'), t, cp), $('fb')); if (m.hard.length) $('rc').insertBefore(card(el('div', '우리 반이 많이 틀린 문제', 'lab'), ...wrongList(m.hard, w => `${w.c}번 틀림`)), $('fb'));
}
function old(x, done) { const t = el('textarea'); t.value = x; document.body.append(t); t.select(); try { document.execCommand('copy') && done(); } finally { t.remove(); } }

/* ---------- 대기실 ---------- */
let subs = new Set(Q.SUBJECTS);
function lobby() {
  if (mode !== 'lobby') return; const L = [...who.values()]; $('code').textContent = solo ? '혼자 연습' : code; $('lh').textContent = solo ? '로봇 선수들과 겨뤄요' : isHost ? '학생들은 아래 주소로 들어와 방 번호와 별명을 써요' : '방 번호'; $('lu').textContent = solo ? '' : lan.length && /^(localhost|127\.)/.test(location.host) ? lan.join('  또는  ') : location.host; $('lu').style.fontSize = isHost ? '30px' : ''; $('cnt').textContent = `들어온 선수 ${L.length}명`; const n = $('names'); n.textContent = '';
  for (const p of L) { const d = el('div'), o = el('i', undefined, 'dot'); o.style.background = C.COLORS[p.c]; d.append(o, el('span', p.name)); if (isHost) { const b = el('button', '×'); b.title = p.name + ' 내보내기'; b.setAttribute('aria-label', b.title); b.onclick = () => send({ t: 'kick', id: p.id }); d.append(b); } n.append(d); } n.parentNode.hidden = !!solo; $('opts').hidden = $('go').hidden = !(isHost || solo); $('wait').hidden = isHost || !!solo; $('go').disabled = !L.length; if (opt) $('ocn').textContent = opt.custom ? `우리 반 문제 ${opt.custom}개를 넣었어요.` : ''; title();
}
function chips() { const b = $('os'); b.textContent = ''; for (const s of Q.SUBJECTS) { const c = el('button', s, 'chip' + (subs.has(s) ? ' on' : '')); c.setAttribute('aria-pressed', subs.has(s)); c.onclick = () => { subs.has(s) ? subs.delete(s) : subs.add(s); if (!subs.size && !(opt && opt.custom)) subs.add(s); chips(); sendOpt(); }; b.append(c); } }
const readOpt = () => ({ subjects: [...subs], stages: +$('on').value, sec: +$('ot').value, hearts: +$('oh').value, bots: +$('ob').value, custom: $('oc').value }); const sendOpt = () => { store.set('opt', readOpt()); send({ t: 'opt', o: readOpt() }); };
{ const o = store.get('opt'); if (o) { subs = new Set((o.subjects || []).filter(s => Q.SUBJECTS.includes(s))); if (!subs.size && !o.custom) subs = new Set(Q.SUBJECTS); $('on').value = o.stages || 10; $('ot').value = o.sec || 15; $('oh').value = o.hearts ?? 1; $('oc').value = o.custom || ''; } } chips(); for (const i of ['on', 'ot', 'oh', 'ob', 'oc']) $(i).onchange = sendOpt;
C.COLORS.forEach((c, i) => { const b = el('button', undefined, 'sw'); b.style.background = c; b.setAttribute('aria-label', '색 ' + (i + 1)); b.onclick = () => { look.c = i; saveLook(); }; $('cols').append(b); });
function saveLook() { look.name = $('jn').value.trim(); store.set('look', look);[...$('cols').children].forEach((b, i) => b.classList.toggle('on', i === look.c)); title(); }
$('jn').value = look.name || ''; $('hat').onclick = () => { look.hat = (look.hat + 1) % C.HATS; saveLook(); };
const clean = () => { for (const j of jel.values()) j.kill(); jel.clear(); others.clear(); S = null; stat.clear(); items = []; drawItems(); };
$('jb').onclick = () => { const c = $('jc').value.trim(), n = $('jn').value.trim(); if (!/^\d{4}$/.test(c)) return toastBar('방 번호 네 자리를 써 주세요.'); if (!n) return toastBar('별명을 써 주세요.'); saveLook(); clean(); solo = null; isHost = false; link = null; note('들어가는 중…'); connect({ t: 'join', code: c, name: n, c: look.c, hat: look.hat }); };
$('jc').onkeydown = $('jn').onkeydown = e => { if (e.key === 'Enter') $('jb').click(); };
$('mk').onclick = () => { clean(); solo = null; $('ob').value = 0; note('방을 만드는 중…'); connect({ t: 'create', o: readOpt() }); };
$('solo').onclick = () => { saveLook(); clean(); isHost = false; $('ob').value = 11; const r = new C.Room('0', readOpt(), (id, m) => { if (solo === r && (id === 1 || (id === 0 && m.t === 'err'))) on(m.t === 'ps' || m.t === 'st' || m.t === 'it' ? m : JSON.parse(JSON.stringify(m))); }); solo = r; const p = r.add($('jn').value || '나', look.c, look.hat, false); me = p.id; show('lobby'); r.sync(1); };
$('go').onclick = () => { wake(); sendOpt(); send({ t: 'start' }); }; $('lv').onclick = leave; $('pz').onclick = () => send({ t: 'pause' }); $('sk').onclick = () => send({ t: 'skip' }); $('qt').onclick = () => { const b = $('qt'); if (b.dataset.s) { delete b.dataset.s; b.textContent = '나가기'; leave(); } else { b.dataset.s = 1; b.textContent = '정말 나갈까요?'; setTimeout(() => { delete b.dataset.s; b.textContent = '나가기'; }, 2500); } };

/* ---------- 조작 ---------- */
const keys = {}, joy = { id: null, x: 0, y: 0, dx: 0, dz: 0 }; let jb = 0;
const typing = e => /INPUT|TEXTAREA|SELECT/.test(e.target.tagName);
addEventListener('keydown', e => { if (typing(e) || mode !== 'game') return; if (/^Arrow|Space/.test(e.code)) e.preventDefault(); if (e.repeat) return; keys[e.code] = 1; if (ph === 'quiz' && /^(Digit|Numpad)[1-4]$/.test(e.code)) pick(+e.code.slice(-1) - 1); if (e.code === 'Space') jb = .13; if (e.code === 'KeyF' || e.code === 'ShiftLeft') shove(); if (e.code === 'KeyE') use(items[0]); if (e.code === 'KeyQ') use(items[1]); });
addEventListener('keyup', e => keys[e.code] = 0); addEventListener('blur', () => { for (const c in keys) keys[c] = 0; });
const gl = $('gl'), st = $('stick'), kn = st.firstElementChild;
gl.addEventListener('pointerdown', e => { if (mode !== 'game' || me === null || joy.id !== null) return; joy.id = e.pointerId; joy.x = e.clientX; joy.y = e.clientY; try { gl.setPointerCapture(e.pointerId); } catch { } if (e.pointerType !== 'mouse' || e.clientX < innerWidth / 2) { st.style.left = e.clientX - st.offsetWidth / 2 + 'px'; st.style.bottom = 'auto'; st.style.top = e.clientY - st.offsetHeight / 2 + 'px'; } });
gl.addEventListener('pointermove', e => { if (e.pointerId !== joy.id) return; let x = e.clientX - joy.x, y = e.clientY - joy.y; const l = hypot(x, y) || 1, m = 56, c = min(1, l / m); joy.dx = x / l * c; joy.dz = y / l * c; if (l < 9) joy.dx = joy.dz = 0; kn.style.transform = `translate(${joy.dx * 44}px,${joy.dz * 44}px)`; });
for (const n of ['pointerup', 'pointercancel']) gl.addEventListener(n, e => { if (e.pointerId !== joy.id) return; joy.id = null; joy.dx = joy.dz = 0; kn.style.transform = ''; st.style.left = st.style.top = st.style.bottom = ''; });
$('bj').onpointerdown = e => { e.preventDefault(); jb = .13; }; $('bs').onpointerdown = e => { e.preventDefault(); shove(); }; addEventListener('contextmenu', e => { if (mode === 'game') e.preventDefault(); });
function input() { let x = (keys.ArrowRight || keys.KeyD ? 1 : 0) - (keys.ArrowLeft || keys.KeyA ? 1 : 0), z = (keys.ArrowDown || keys.KeyS ? 1 : 0) - (keys.ArrowUp || keys.KeyW ? 1 : 0); if (!x && !z) { x = joy.dx; z = joy.dz; } const l = hypot(x, z); return l > 1 ? { x: x / l, z: z / l } : { x, z }; }
function shove() { if (!act || cdS > 0 || P.st > 0) return; cdS = 1; const h = [], ax = Math.sin(P.a), az = Math.cos(P.a); for (const [id, o] of others) if (id !== me && o.on && Math.abs(o.y - P.y) < 1.6) { const dx = o.x - P.x, dz = o.z - P.z, d = hypot(dx, dz); if (d < 2.1 && (dx * ax + dz * az) / (d || 1) > .15) h.push(id); } const j = jel.get(me); if (j) j.pu = .25; P.vx += ax * 3; P.vz += az * 3; snd(320, .1, 'square', .05, 180); send({ t: 'shove', h }); }
function use(it) { if (!it || !act || ph !== 'act') return; send({ t: 'use', it }); }

/* ---------- 매 순간 ---------- */
const flags = p => (p.st > 0 ? 1 : 0) | (p.shield > 0 ? 2 : 0) | (p.wing > 0 ? 4 : 0) | (p.boots > 0 ? 8 : 0) | (p.slow > 0 ? 16 : 0) | (p.g === null ? 32 : 0) | (ph === 'act' && p.inv > .4 ? 64 : 0);
function mine(dt) {
  acc = min(acc + dt, .1); const i = input(); jb -= dt; while (acc >= 1 / 60) {
    acc -= 1 / 60; const e = C.env(S, k - acc), st0 = P.st, jump = jb > 0 && (P.g !== null || P.coy > 0 || (P.wing > 0 && P.dj)); const r = C.step(P, { x: i.x, z: i.z, j: jump }, 1 / 60, e); if (r) { jb = 0; snd(380, .14, 'sine', .09, 760); } if (P.st > st0) { V.shake(.7); V.burst(P.x, P.y + 1, P.z, '#fff', 8); snd(190, .2, 'square', .09, 70); }
    if (P.g !== null && S.hex) { const a = S.tiles.get(P.g); if (a === undefined || (k - a >= 9 && a <= 38)) { S.tiles.set(P.g, k); send({ t: 'tile', id: P.g }); } }
    if (P.y < e.kill) { act = false; P.y = -99; send({ t: 'fall' }); snd(500, .5, 'sine', .1, 110); V.shake(1); return; }
  }
  C.bump(P, [...others].filter(([id, o]) => id !== me && o.on).map(a => a[1])); sendT -= dt; if (sendT <= 0) { sendT = .085; send({ t: 'p', x: +P.x.toFixed(2), y: +P.y.toFixed(2), z: +P.z.toFixed(2), a: +P.a.toFixed(2), f: flags(P) }); }
}
function jelly(id) { let j = jel.get(id); const w = who.get(id); if (!j && w) { j = new V.Jelly(w, id === me); jel.set(id, j); } return j; }
/* 첫 화면 뒤에서 도는 장면 */
let deco = [], decoKey = ''; function title() { if (mode === 'game') return; const s = [...who.values()].slice(0, 20), use = mode === 'lobby' ? s : [{ id: 900, name: '', c: look.c, hat: look.hat }]; const key = JSON.stringify(use.map(p => [p.id, p.c, p.hat, p.name])); if (key === decoKey) return; decoKey = key; deco.forEach(j => j.kill()); deco = use.map(p => new V.Jelly(p, false)); }
const T0 = C.newStage(0, 7); let t0on = false;
let last = performance.now();
function frame(n) {
  requestAnimationFrame(frame); const dt = min(.1, (n - last) / 1000); last = n; now += dt; if (solo) { let r = dt; while (r > 0) { const d = min(.05, r); solo && solo.tick(d); r -= d; } }
  if (mode !== 'game' || !S) { if (!t0on) { V.setStage(T0); t0on = true; S = null; } V.drawMap(T0, 0, now); title(); deco.forEach((j, i) => { const m = deco.length, a = m > 1 ? i / m * 6.283 : 0, r = m > 1 ? 4 + (i % 2) * 2.6 : 0, y = Math.abs(Math.sin(now * 3 + i)) * .7; j.set(m > 1 ? Math.cos(a) * r : innerWidth > 850 ? 9 : 0, y, Math.sin(a) * r, Math.sin(now + i) * .5, y > .1 ? 32 : 0, 0, dt, now); }); V.camera('title', {}, dt, now); V.fx(dt, now); V.render(); return; }
  if (t0on) { t0on = false; deco.forEach(j => j.kill()); deco = []; decoKey = ''; V.setStage(S); }
  if (!paused && ph !== 'final') { left = max(0, left - dt); if (ph === 'act') k += dt; cdS -= dt; if (toT > 0 && (toT -= dt) <= 0) $('toast').classList.remove('on'); } music(dt); if (ph === 'act' && act && !paused) mine(dt);
  const e = V.drawMap(S, k, now); for (const id of who.keys()) { const j = jelly(id), a = stat.get(id); if (!j) continue; if (id === me) { if (!dead && P.y > -60 && (!a || a[1] || act)) j.set(P.x, P.y, P.z, P.a, flags(P), act ? hypot(P.vx, P.vz) : 0, dt, now); else j.show(false); continue; } const o = others.get(id); if (!o || !o.on) { j.show(false); continue; } const q = 1 - Math.exp(-dt * 13), go = ph === 'act' && !paused ? .08 : 0; o.x += (o.X + o.vx * go - o.x) * q; o.y += (o.Y - o.y) * q; o.z += (o.Z + o.vz * go - o.z) * q; j.set(o.x, o.y, o.z, o.a, ph === 'act' ? o.f : o.f & ~96, go ? hypot(o.vx, o.vz) : 0, dt, now); }
  let f = P, m = 'me'; if (me === null || dead || P.y < -60 || ph === 'intro' || ph === 'res') { m = 'all'; const L = [...others.values()].filter(o => o.on); f = S.def.jump && L.length ? { x: 0, y: L.reduce((s, o) => s + o.y, 0) / L.length, z: L.reduce((s, o) => s + o.z, 0) / L.length } : { x: 0, y: S.i === 5 ? -4 : 0, z: 0 }; } if (m === 'me' && P.y < -60) f = { x: 0, y: 0, z: 0 }; V.camera(m, f, dt, now, S.def.jump);
  const c = $('clock'), s = Math.ceil(left); if (c.textContent !== String(s)) { c.textContent = s; if ((ph === 'quiz' && s <= 3 && s > 0 && q && q.p === undefined)) snd(880, .08, 'square', .05); } c.classList.toggle('hot', sudden || (ph === 'quiz' && s <= 5)); if (q && !$('quiz').hidden) { const i = $('qb').firstElementChild; i.style.width = (ph === 'quiz' ? left / q.max * 100 : 0) + '%'; i.style.background = left / q.max > .35 ? '#45c78b' : '#ff5d8f'; }
  V.fx(dt, now); V.perf(dt); V.render();
}
window.__g = { get s() { return { ph, k, left, P, act, dead, items, mode, me, stat, S, others, solo }; }, on };
/* 서버가 있는지 살펴보고, 없으면 혼자 연습만 연다 */
saveLook(); drawItems(); $('jc').value = (location.hash.match(/\d{4}/) || [''])[0];
const none = () => { $('joinrow').hidden = true; $('joinno').hidden = false; $('mk').hidden = true; };
(location.protocol.startsWith('http') ? fetch('api/ping').then(r => r.json()).then(j => { if (!j.warr) throw 0; lan = j.lan || []; const l = sess.get('link'); if (l) { link = l; note('다시 들어가는 중…'); connect(l); } }) : Promise.reject()).catch(none);
document.fonts && document.fonts.load && document.fonts.load('30px Jua', '와').catch(() => { }).finally(() => { decoKey = ''; for (const [id, j] of jel) { j.kill(); jel.delete(id); } }); requestAnimationFrame(frame);
})();
