/* 와르르 서바이벌 교실 서버. 따로 설치할 것 없이 `node server.js`로 켠다. */
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto'), os = require('os');
const { Room } = require('./public/core.js');
const PORT = process.env.PORT || 3000, PUB = path.join(__dirname, 'public');
const TYPE = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png' };
const rooms = new Map();
const lan = () => Object.values(os.networkInterfaces()).flat().filter(l => l.family === 'IPv4' && !l.internal).map(l => l.address + ':' + PORT);

const server = http.createServer((req, res) => {
  let p; try { p = decodeURIComponent(req.url.split('?')[0]); } catch { res.writeHead(400); return res.end(); }
  if (p === '/api/ping') { res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }); return res.end(JSON.stringify({ warr: 1, lan: /^(localhost|127\.)/.test(req.headers.host || '') ? lan() : [] })); }
  const f = path.normalize(path.join(PUB, p === '/' ? 'index.html' : p));
  if (!f.startsWith(PUB + path.sep)) { res.writeHead(403); return res.end(); }
  fs.readFile(f, (e, d) => { if (e) { res.writeHead(404); return res.end('not found'); } res.writeHead(200, { 'content-type': TYPE[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-cache' }); res.end(d); });
});

/* ---- 웹소켓: 작은 글 메시지만 주고받는다 ---- */
function frame(op, data) { const n = data.length, h = n < 126 ? Buffer.from([0x80 | op, n]) : n < 65536 ? Buffer.from([0x80 | op, 126, n >> 8, n & 255]) : (() => { const b = Buffer.alloc(10); b[0] = 0x80 | op; b[1] = 127; b.writeBigUInt64BE(BigInt(n), 2); return b; })(); return Buffer.concat([h, data]); }
class Conn {
  constructor(s) {
    this.s = s; this.buf = Buffer.alloc(0); this.parts = []; this.alive = true; this.budget = 120; s.setNoDelay(true);
    s.on('data', d => { try { this.data(d); } catch (e) { console.error(e); this.close(); } }); s.on('close', () => this.gone()); s.on('error', () => this.gone());
  }
  data(d) {
    this.buf = this.buf.length ? Buffer.concat([this.buf, d]) : d;
    for (;;) {
      const b = this.buf; if (b.length < 2) return; let n = b[1] & 127, o = 2; if (!(b[1] & 128)) return this.close();
      if (n === 126) { if (b.length < 4) return; n = b.readUInt16BE(2); o = 4; } else if (n === 127) return this.close(); if (n > 40000) return this.close(); if (b.length < o + 4 + n) return;
      const k = b.subarray(o, o + 4), x = Buffer.from(b.subarray(o + 4, o + 4 + n)); for (let i = 0; i < n; i++) x[i] ^= k[i & 3]; this.buf = b.subarray(o + 4 + n); const op = b[0] & 15; this.alive = true;
      if (op === 8) return this.close(); if (op === 9) { this.s.write(frame(10, x)); continue; } if (op === 10) continue;
      this.parts.push(x); if (this.parts.reduce((a, q) => a + q.length, 0) > 40000) return this.close();
      if (b[0] & 128) { const t = Buffer.concat(this.parts).toString(); this.parts = []; if (--this.budget < 0) continue; let m; try { m = JSON.parse(t); } catch { continue; } if (m && typeof m === 'object') onMsg(this, m); }
    }
  }
  send(m) { if (this.s.destroyed || this.s.writableLength > 400000) return; this.s.write(frame(1, Buffer.from(JSON.stringify(m)))); }
  close() { this.s.end(); this.s.destroy(); }
  gone() { if (this.dead) return; this.dead = true; conns.delete(this); const r = this.room; if (!r) return; if (this.id === 0) { if (r.hostConn === this) r.hostConn = null; } else if (r.conns.get(this.id) === this) { r.conns.delete(this.id); r.drop(this.id); } }
}
const conns = new Set();
server.on('upgrade', (req, s) => {
  const key = req.headers['sec-websocket-key']; if (!key || req.url.split('?')[0] !== '/ws') return s.destroy();
  s.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + crypto.createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64') + '\r\n\r\n'); conns.add(new Conn(s));
});
setInterval(() => { for (const c of conns) { if (!c.alive) { c.close(); continue; } c.alive = false; c.s.write(frame(9, Buffer.alloc(0))); } }, 15000);
setInterval(() => { for (const c of conns) c.budget = Math.min(120, c.budget + 40); }, 1000);

function make(opt) {
  if (rooms.size >= 50) return null; let code; do code = String(crypto.randomInt(1000, 10000)); while (rooms.has(code));
  const r = new Room(code, opt, (id, m) => { const c = id === 0 ? r.hostConn : r.conns.get(id); if (c) c.send(m); }); r.conns = new Map(); r.hostConn = null; r.hostTok = crypto.randomBytes(12).toString('hex'); r.seen = Date.now(); rooms.set(code, r); return r;
}
function attach(c, r, p) { const old = r.conns.get(p.id); if (old && old !== c) { old.room = null; old.close(); } c.room = r; c.id = p.id; p.net = true; r.conns.set(p.id, c); c.send({ t: 'me', id: p.id, tok: p.tok, code: r.code }); r.sync(p.id); }
function onMsg(c, m) {
  if (c.room) { c.room.seen = Date.now(); if (c.id === 0) c.room.host(m); else c.room.msg(c.id, m); return; }
  const code = String(m.code || ''), r = rooms.get(code);
  if (m.t === 'create') { const r = make(m.o); if (!r) return c.send({ t: 'err', m: '방이 너무 많아요. 잠시 뒤에 다시 해 주세요.' }); r.hostConn = c; c.room = r; c.id = 0; c.send({ t: 'host', code: r.code, tok: r.hostTok }); r.roster(); }
  else if (m.t === 'rehost') { if (!r || r.hostTok !== m.tok) return c.send({ t: 'err', m: '방이 이미 닫혔어요.', gone: 1 }); if (r.hostConn && r.hostConn !== c) { r.hostConn.room = null; r.hostConn.close(); } r.hostConn = c; c.room = r; c.id = 0; c.send({ t: 'host', code: r.code, tok: r.hostTok }); r.sync(0); }
  else if (m.t === 'join') {
    if (!r) return c.send({ t: 'err', m: '그런 방이 없어요. 방 번호를 다시 확인해요.', gone: 1 });
    if (m.tok) { const p = [...r.P.values()].find(p => p.tok === m.tok); if (p) return attach(c, r, p); if (m.re) return c.send({ t: 'err', m: '방에 다시 들어와 주세요.', gone: 1 }); }
    if (r.P.size >= 30) return c.send({ t: 'err', m: '방이 가득 찼어요.' }); attach(c, r, r.add(m.name, m.c, m.hat, false));
  }
}
let last = Date.now();
setInterval(() => { const n = Date.now(), dt = Math.min(.1, (n - last) / 1000); last = n; for (const [code, r] of rooms) { try { r.tick(dt); } catch (e) { console.error('방 오류', code, e); } if (!r.hostConn && !r.conns.size && n - r.seen > 600000) rooms.delete(code); } }, 50);
server.listen(PORT, () => {
  console.log('\n  와르르 서바이벌 서버가 켜졌어요. 이 창을 닫으면 꺼집니다.\n'); console.log('  선생님:  http://localhost:' + PORT);
  for (const a of lan()) console.log('  학생들:  http://' + a); console.log('');
});
