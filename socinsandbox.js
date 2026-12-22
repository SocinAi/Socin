// Hộp cát chạy mã cho lệnh socin_code (kiểu Code Mode): AI viết một đoạn JavaScript ngắn, đoạn đó gọi nhiều lệnh Socin rồi trả kết quả cuối.
// Không thư viện ngoài. Các lớp chặn, từ trong ra ngoài:
//   1. vm context trống, không có đối tượng nào của Node, cấm eval/Function/import() (sandboxchild.js).
//   2. Tiến trình con riêng, biến môi trường rỗng, quyền Node (--permission): không đọc/ghi tệp, không mở tiến trình, không worker; gỡ hàm mạng.
//   3. macOS: thêm sandbox-exec của hệ điều hành chặn mạng và ghi tệp.
//   4. Tiến trình cha (hàm call) kiểm quyền TỪNG lệnh; hộp cát chỉ gửi được tên lệnh và tham số.
// Máy không bật được lớp 2 (Node quá cũ) thì từ chối chạy, không hạ chuẩn.
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { spawn, spawnSync } = require('child_process');

const LIMITS = { code: 20000, calls: 100, parallel: 6, totalMs: 120000, cpuMs: 5000, memMb: 128, resultChars: 400000, running: 4 };
const MAC_PROFILE = '(version 1)(allow default)(deny network*)(deny file-write*)(deny process-fork)';
const CHILD = fs.readFileSync(path.join(__dirname, 'sandboxchild.js'), 'utf8');

const childEnv = () => ({ ...(process.versions.electron ? { ELECTRON_RUN_AS_NODE: '1' } : {}), ...(process.platform === 'win32' && process.env.SystemRoot ? { SystemRoot: process.env.SystemRoot } : {}) });
const nodeArgs = (flag, src) => [flag, '--no-warnings', '--disallow-code-generation-from-strings', `--max-old-space-size=${LIMITS.memMb}`, '-e', src];
// Bài thử: chỉ đạt khi đọc tệp bị chặn thật.
const PROBE = "let r='open';try{require('fs').readFileSync(process.execPath)}catch(e){r=e.code}process.stdout.write('sb:'+r)";

let found; // { cmd, pre, flag, os } hoặc null, dò một lần
function detect() {
  if (found !== undefined) return found;
  found = null;
  const mac = process.platform === 'darwin' && fs.existsSync('/usr/bin/sandbox-exec');
  for (const os of mac ? [true, false] : [false]) for (const flag of ['--permission', '--experimental-permission']) {
    if (found) break;
    const pre = os ? ['-p', MAC_PROFILE, process.execPath] : []; const cmd = os ? '/usr/bin/sandbox-exec' : process.execPath;
    const r = spawnSync(cmd, [...pre, ...nodeArgs(flag, PROBE)], { encoding: 'utf8', env: childEnv(), timeout: 10000, windowsHide: true });
    if (r.status === 0 && r.stdout === 'sb:ERR_ACCESS_DENIED') found = { cmd, pre, flag, os };
  }
  return found;
}

/** Bỏ rào ```js, chấp nhận cả dạng "async () => {...}" (kiểu Code Mode của Cloudflare). */
function cleanCode(v) {
  let s = String(v || '').trim(); const m = /^```[a-z]*\s*\n([\s\S]*?)\n?```$/i.exec(s); if (m) s = m[1].trim();
  // Chỉ bọc khi CẢ đoạn là một hàm. Qwen hay viết "async function run() {…} return run();": đoạn đó để nguyên (new vm.Script chỉ phân tích cú pháp, không chạy).
  const one = s.replace(/;\s*$/, '');
  if (one.length <= LIMITS.code && (/^(async\s+)?(\([^)]*\)|\w+)\s*=>/.test(one) || /^(async\s+)?function\b(?!\s*\*)/.test(one))) { try { new vm.Script(`(${one}\n)`); s = `return await (${one}\n)();`; } catch { /* không phải một biểu thức */ } }
  return s;
}
/** Lý do từ chối trước khi chạy ('' = được). import() là đường duy nhất vm trả lỗi của Node vào context nên cấm hẳn. */
function refuse(code) {
  if (!code) return 'Thiếu code';
  if (code.length > LIMITS.code) return `Mã dài quá ${LIMITS.code} ký tự`;
  if (/\bimport\s*(\(|\.|\/[/*])/.test(code)) return 'Hộp cát không có import(). Chỉ dùng JavaScript thuần và socin.<lệnh>(tham số).';
  return '';
}

/** Khung dữ liệu JSON (tên trường, không có giá trị; khoá không giống tên biến như email, id, tên máy thì là dữ liệu nên chỉ ghi "<khoá>") để AI thấy ngay khi đọc nhầm trường: {runs:[{repo,state}]}. */
function shape(v, depth = 0) {
  if (Array.isArray(v)) return v.length ? `[${shape(v[0], depth + 1)}]` : '[rỗng]';
  if (v === null) return 'null'; if (typeof v !== 'object') return typeof v === 'string' ? 'chuỗi' : typeof v === 'number' ? 'số' : typeof v;
  if (depth > 2) return '{…}';
  const ks = Object.keys(v); const name = (k) => (/^[A-Za-z_$][A-Za-z_$]{0,39}\d{0,2}$/.test(k) ? k : '<khoá>');
  const out = [...new Set(ks.slice(0, 14).map((k) => { const x = v[k]; return name(k) + (x && typeof x === 'object' ? ':' + shape(x, depth + 1) : ''); }))];
  return `{${out.join(',')}${ks.length > 14 ? ',…' : ''}}`;
}
const shapeOf = (text) => { let v; try { v = JSON.parse(text); } catch { return 'chuỗi'; } return shape(v).slice(0, 240); };

let running = 0;
/** Chạy mã. call(name, args) → { text, isError }: nơi gọi tự kiểm quyền. Trả { ok, value, empty, error, logs, calls: [{ name, ok }] }. */
async function runCode(raw, { call, totalMs = LIMITS.totalMs, cpuMs = LIMITS.cpuMs, maxCalls = LIMITS.calls } = {}) {
  const code = cleanCode(raw); const no = refuse(code); const calls = [];
  if (no) return { ok: false, error: no, logs: [], calls };
  const d = detect(); if (!d) return { ok: false, error: 'Máy này chưa chạy được hộp cát (cần Node 20 trở lên). Dùng socin_run gọi từng lệnh.', logs: [], calls };
  if (running >= LIMITS.running) return { ok: false, error: `Đang có ${running} đoạn mã chạy, thử lại sau.`, logs: [], calls };
  running++;
  try {
    return await new Promise((resolve) => {
      const p = spawn(d.cmd, [...d.pre, ...nodeArgs(d.flag, CHILD)], { stdio: ['pipe', 'pipe', 'pipe'], env: childEnv(), windowsHide: true });
      let over = false, oom = false, buf = '', err = '', active = 0, chars = 0; const wait = [];
      const end = (r) => { if (over) return; over = true; clearTimeout(timer); try { p.kill('SIGKILL'); } catch {} resolve({ logs: [], ...r, calls }); };
      const timer = setTimeout(() => end({ ok: false, error: `Quá ${Math.round(totalMs / 1000)} giây nên đã dừng` }), totalMs);
      const send = (m) => { if (!over) p.stdin.write(JSON.stringify(m) + '\n'); };
      const next = () => {
        while (!over && active < LIMITS.parallel && wait.length) {
          const c = wait.shift(); active++;
          const log = { name: c.name.slice(0, 80), ok: null }; calls.push(log);
          Promise.resolve().then(() => call(c.name, c.args)).catch((e) => ({ text: String((e && e.message) || e), isError: true })).then((r) => {
            active--; log.ok = !r.isError; const text = String(r.text ?? ''); if (log.ok) log.shape = shapeOf(text); chars += text.length;
            if (chars > LIMITS.resultChars * 5) return end({ ok: false, error: 'Dữ liệu các lệnh trả về quá lớn, lọc bớt bằng tham số lệnh' });
            send({ t: 'result', id: c.id, ok: !r.isError, text: text.slice(0, LIMITS.resultChars) }); next();
          });
        }
      };
      let seen = 0;
      const onLine = (l) => {
        let m; try { m = JSON.parse(l); } catch { return; }
        if (m.t === 'done') return end({ ok: m.ok === true, value: typeof m.value === 'string' ? m.value : '', empty: !!m.empty, error: String(m.error || ''), logs: Array.isArray(m.logs) ? m.logs.map(String) : [] });
        if (m.t !== 'call') return;
        let c; try { c = JSON.parse(m.call); } catch { return; }
        if (++seen > maxCalls) return end({ ok: false, error: `Mã gọi quá ${maxCalls} lệnh trong một lần nên đã dừng` });
        wait.push({ id: c.id, name: String(c.name), args: c.args && typeof c.args === 'object' && !Array.isArray(c.args) ? c.args : {} });
      };
      p.stdout.setEncoding('utf8');
      p.stdout.on('data', (x) => { if (over) return; buf += x; if (buf.length > 8e6) return end({ ok: false, error: 'Kết quả quá lớn' }); let i; while ((i = buf.indexOf('\n')) >= 0) { const l = buf.slice(0, i); buf = buf.slice(i + 1); onLine(l); } next(); });
      p.stderr.on('data', (x) => { err += x; if (/heap out of memory|Allocation failed/i.test(err)) oom = true; err = err.slice(-4000); }); // nhớ ngay: stack trace phía sau có thể dài hơn phần giữ lại
      p.stdin.on('error', () => {});
      p.on('error', (e) => end({ ok: false, error: 'Không mở được hộp cát: ' + e.message }));
      p.on('close', () => end({ ok: false, error: oom ? `Mã dùng quá ${LIMITS.memMb} MB bộ nhớ` : 'Hộp cát dừng đột ngột' }));
      send({ t: 'start', code, cpuMs });
    });
  } finally { running--; }
}

/** Chữ trả cho AI: kết quả, console, và khi lỗi thì liệt kê lệnh đã chạy (để không chạy lặp việc đã xong). */
function report(r, max = 6000) {
  const cut = (s, n) => (s.length > n ? s.slice(0, n) + `\n…(còn ${s.length - n} ký tự, hãy lọc trong mã rồi trả ít hơn)` : s);
  const logs = r.logs.length ? '\n\nconsole:\n' + cut(r.logs.join('\n'), 1500) : '';
  const seen = new Map(r.calls.filter((c) => c.shape && c.name !== 'socin_find').map((c) => [c.name, c.shape]));
  const shapes = seen.size ? '\n\nTrường lệnh trả về (đối chiếu xem mã có đọc nhầm trường không): ' + cut([...seen].slice(0, 6).map(([n, s]) => `${n} → ${s}`).join('; '), 900) : '';
  if (r.ok) return cut(r.empty ? '(mã chạy xong nhưng không return gì)' : r.value, max) + logs + shapes;
  const ran = r.calls.map((c) => `${c.name} ${c.ok === null ? '(chưa rõ kết quả)' : c.ok ? '✓' : '✗'}`);
  return `Lỗi: ${cut(r.error || 'không rõ', 2000)}${ran.length ? `\nLệnh đã gọi trước khi lỗi: ${ran.slice(0, 40).join(', ')}. Đừng chạy lại lệnh ✓ có thay đổi dữ liệu.` : ''}${logs}${shapes}`;
}

module.exports = { runCode, report, shape, cleanCode, refuse, detect, LIMITS };
