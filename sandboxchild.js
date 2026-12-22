// Tiến trình con của hộp cát socin_code (chạy bằng `node --permission -e`, xem socinsandbox.js). Không nạp tệp này trực tiếp.
// Mã AI chạy trong một vm context trống. Nguyên tắc: KHÔNG đưa đối tượng nào của Node vào context (kể cả hàm), chỉ trao đổi
// chuỗi JSON bằng cách chạy thêm script nhỏ trong context. Nhờ vậy mã AI không có đường lần ra process, require, fetch.
// Mọi lời gọi lệnh đi ra ngoài qua stdout dạng JSON; tiến trình cha mới là nơi kiểm quyền.
'use strict';
const vm = require('vm');
const net = require('net');
const dgram = require('dgram');
const { stdin, stdout } = process;
const exit = process.exit.bind(process);

// Lớp phụ: kể cả khi có lỗi thoát khỏi context thì tiến trình này cũng không còn đường ra mạng.
const denied = () => { throw new Error('Hộp cát không có mạng'); };
net.Socket.prototype.connect = denied; net.Server.prototype.listen = denied; dgram.Socket.prototype.bind = denied; dgram.Socket.prototype.send = denied; dgram.Socket.prototype.connect = denied;
for (const k of ['fetch', 'WebSocket', 'EventSource', 'XMLHttpRequest', 'require', 'module', 'exports', 'process', 'Buffer']) { try { delete globalThis[k]; } catch {} }

const send = (o) => stdout.write(JSON.stringify(o) + '\n');

// Chạy TRONG context: hàng đợi lời gọi, promise chờ kết quả, console, đối tượng socin.
const BOOT = `(() => {
  'use strict';
  Object.defineProperty(Error, 'prepareStackTrace', { value: undefined, writable: false, configurable: false });
  const { stringify, parse } = JSON; const queue = []; const waits = new Map(); const logs = []; let n = 0, size = 0, done = null;
  const show = (v) => { if (typeof v === 'string') return v; if (v instanceof Error) return v.name + ': ' + v.message; try { const s = stringify(v); return s === undefined ? String(v) : s; } catch { return String(v); } };
  const call = (name, args) => new Promise((ok, no) => { const id = ++n; const text = stringify({ id, name: String(name), args: args === undefined || args === null ? {} : args }); waits.set(id, { ok, no }); queue.push(text); });
  const log = (...a) => { const s = a.map(show).join(' '); if (size < 20000) { logs.push(s.slice(0, 2000)); size += s.length; } };
  const socin = new Proxy(Object.freeze({ call }), { get: (t, k) => (k === 'call' ? call : k === 'find' ? (a) => call('socin_find', typeof a === 'string' ? { q: a } : a) : typeof k === 'string' && k !== 'then' ? (args) => call(k, args) : undefined) });
  const fix = (k, v) => Object.defineProperty(globalThis, k, { value: v, writable: false, configurable: false, enumerable: false });
  fix('socin', socin); fix('console', Object.freeze({ log, info: log, warn: log, error: log, debug: log }));
  fix('__start', (fn) => { fn().then((v) => { done = { ok: true, value: v === undefined ? null : show(v), empty: v === undefined }; }, (e) => { done = { ok: false, error: show(e) }; }); });
  fix('__give', (text) => { const r = parse(text); const w = waits.get(r.id); if (!w) return; waits.delete(r.id); if (r.ok) { let v = r.text; try { v = parse(r.text); } catch {} w.ok(v); } else w.no(new Error(r.text)); });
  fix('__take', () => stringify({ calls: queue.splice(0), done, waiting: waits.size, logs: done ? logs : [] }));
})()`;

const ctx = vm.createContext(Object.create(null), { codeGeneration: { strings: false, wasm: false }, microtaskMode: 'afterEvaluate' });
let cpuMs = 5000; let ended = false;
const run = (src, name) => vm.runInContext(src, ctx, { filename: name || 'socin', timeout: cpuMs });
const finish = (o) => { if (ended) return; ended = true; stdout.write(JSON.stringify({ t: 'done', ...o }) + '\n', () => exit(0)); };
const why = (e) => {
  let code = '', msg = '';
  try { code = String(e.code || ''); msg = `${e.name}: ${e.message}`; const at = /socin_code:(\d+)/.exec(String(e.stack || '')); if (at && e.name === 'SyntaxError') msg += ` (dòng ${Math.max(1, Number(at[1]) - 1)})`; } catch { msg = 'Lỗi không đọc được'; }
  return code === 'ERR_SCRIPT_EXECUTION_TIMEOUT' ? `Mã tính toán liên tục quá ${cpuMs / 1000} giây (vòng lặp vô tận?)` : msg;
};

/** Lấy lời gọi mới và trạng thái ra khỏi context (chỉ nhận chuỗi). */
function pump() {
  const raw = run('__take()'); if (typeof raw !== 'string') return finish({ ok: false, error: 'Hộp cát trả dữ liệu lạ' });
  const s = JSON.parse(raw);
  if (s.done) return finish({ ...s.done, logs: s.logs });
  for (const c of s.calls) send({ t: 'call', call: c });
  if (!s.waiting) finish({ ok: false, error: 'Mã đang chờ một promise không bao giờ xong (chỉ chờ được lệnh socin.*)' });
}
function onMsg(m) {
  if (ended) return;
  try {
    if (m.t === 'start') { cpuMs = m.cpuMs || cpuMs; run(BOOT); run(`__start(async () => {\n${m.code}\n})`, 'socin_code'); } else if (m.t === 'result') run(`__give(${JSON.stringify(JSON.stringify({ id: m.id, ok: m.ok, text: m.text }))})`);
    pump();
  } catch (e) { finish({ ok: false, error: why(e) }); }
}
let buf = '';
stdin.setEncoding('utf8');
stdin.on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { const l = buf.slice(0, i); buf = buf.slice(i + 1); if (l) onMsg(JSON.parse(l)); } });
stdin.on('end', () => exit(0));
