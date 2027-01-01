// Ghi giọng nói ra chữ (PhoWhisper) cho công cụ MCP `transcribe_audio` của Socin (cổng API AI, TradeGlot).
// Socin gửi âm thanh xuống qua kết nối Máy trạm (lệnh ai, op "stt"); máy này đổi sang WAV 16 kHz mono bằng ffmpeg trong thư mục tạm,
// đưa cho một tiến trình Python luôn mở (stt/worker.py: transformers + MPS, beam 5 lấy 5 cách nghe) rồi xoá thư mục tạm ngay.
// Riêng tư: không lưu âm thanh, không ghi chữ nghe được vào nhật ký; chỉ đếm số lượt, độ dài và thời gian xử lý.
const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawn } = require('child_process');
const { fixNumbers } = require('./sttnum');

const MAX_BYTES = 1024 * 1024; // 1 MB âm thanh gốc
const MAX_SEC = 30;
const MAX_INFLIGHT = 3;
const JOB_TIMEOUT_MS = 60000;
const DEFAULT_MODEL = 'vinai/PhoWhisper-large';
const DEFAULT_EN_MODEL = 'openai/whisper-large-v3-turbo';
const MODEL_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,59}\/[A-Za-z0-9][A-Za-z0-9._-]{0,79}$/; // tên model Hugging Face: chủ/tên
const MIMES = { 'audio/mp4': 'm4a', 'audio/m4a': 'm4a', 'audio/x-m4a': 'm4a', 'audio/aac': 'aac', 'audio/webm': 'webm', 'audio/ogg': 'ogg', 'audio/wav': 'wav', 'audio/x-wav': 'wav', 'audio/wave': 'wav' };

const err = (message, code) => Object.assign(new Error(message), { code });

/** Kiểm một yêu cầu ghi giọng nói (Socin đã kiểm một lần, máy trạm kiểm lại). Thuần, để test. */
function cleanSttJob(raw) {
  const o = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const b64 = typeof o.audio_base64 === 'string' ? o.audio_base64.replace(/^data:[^,]*,/, '').replace(/\s+/g, '') : '';
  if (!b64) throw err('Thiếu audio_base64', 400);
  if (!/^[A-Za-z0-9+/_-]+={0,2}$/.test(b64)) throw err('audio_base64 không phải base64', 400);
  if (b64.length > Math.ceil(MAX_BYTES / 3) * 4 + 4) throw err('Âm thanh quá 1 MB', 413);
  const bytes = Buffer.from(b64, 'base64');
  if (!bytes.length) throw err('Âm thanh rỗng', 400);
  if (bytes.length > MAX_BYTES) throw err('Âm thanh quá 1 MB', 413);
  const mime = String(o.mime || '').toLowerCase().split(';')[0].trim();
  if (!MIMES[mime]) throw err('Định dạng âm thanh chưa hỗ trợ (mp4, webm, ogg, wav)', 415);
  const language = o.language === 'en' ? 'en' : 'vi';
  const prompt = typeof o.prompt === 'string' ? o.prompt.replace(/[\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 1000) : '';
  return { bytes, ext: MIMES[mime], language, prompt };
}

/** Số giây của một tệp WAV PCM theo đầu tệp (chỉ cần vài KB đầu). Không đọc được thì trả -1. Thuần, để test. */
function wavSeconds(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 44 || buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WAVE') return -1;
  let byteRate = 0; let i = 12;
  while (i + 8 <= buf.length) {
    const id = buf.toString('ascii', i, i + 4); const size = buf.readUInt32LE(i + 4);
    if (id === 'fmt ') byteRate = buf.readUInt32LE(i + 16);
    if (id === 'data') return byteRate ? size / byteRate : -1; // cỡ khai trong đầu tệp; nơi gọi kẹp lại bằng cỡ tệp thật
    i += 8 + size + (size % 2);
  }
  return -1;
}

/** Chuẩn hoá kết quả từ tiến trình Python: chữ tốt nhất đứng đầu, tối đa 5 cách nghe khác nhau, độ tin 0..1,
 *  số đọc đổi thành chữ số (sttnum.js: PhoWhisper luôn viết "bốn nghìn không trăm tám mươi"). Thuần, để test. */
function cleanResult(r, language = 'vi') {
  const one = (s) => fixNumbers(String(s == null ? '' : s).replace(/\s+/g, ' ').trim(), language).slice(0, 1000);
  const text = one(r && r.text);
  const seen = new Set(); const alternatives = [];
  for (const a of [text, ...((r && Array.isArray(r.alternatives)) ? r.alternatives : [])].map(one)) {
    const k = a.toLowerCase(); if (!a || seen.has(k)) continue; seen.add(k); alternatives.push(a); if (alternatives.length >= 5) break;
  }
  const c = Number(r && r.confidence);
  return { text, alternatives: text ? alternatives : [], confidence: text && Number.isFinite(c) ? Math.round(Math.max(0, Math.min(1, c)) * 1000) / 1000 : 0 };
}

/** Tìm ffmpeg: app mở từ Dock trên Mac thường không có /opt/homebrew/bin trong PATH. */
function findFfmpeg(exists = fs.existsSync) {
  for (const p of ['/opt/homebrew/bin/ffmpeg', '/usr/local/bin/ffmpeg', '/usr/bin/ffmpeg']) if (exists(p)) return p;
  return 'ffmpeg';
}

/**
 * Bộ ghi giọng nói. opts() trả { model, enModel, python } theo cấu hình hiện tại.
 * Trạng thái: off (chưa bật) → loading (đang nạp model, lần đầu có thể tải vài GB) → ready | error.
 */
function createStt({ opts, script = path.join(__dirname, 'stt', 'worker.py'), ffmpeg, spawnImpl = spawn, onState = () => {}, tmpRoot = os.tmpdir() }) {
  let proc = null; let state = 'off'; let error = ''; let info = {}; let buf = ''; let tail = ''; let seq = 0; let stopping = false;
  const jobs = new Map();
  const set = (s, e = '') => { const changed = s !== state || e !== error; state = s; error = e; if (changed) try { onState(state); } catch {} };
  const dropJobs = (why) => { for (const [id, j] of jobs) { clearTimeout(j.timer); jobs.delete(id); j.reject(err(why, 503)); } };

  function onLine(line) {
    let m; try { m = JSON.parse(line); } catch { return; }
    if (!m || typeof m !== 'object') return;
    if (m.ready) { info = { device: String(m.device || ''), model: String(m.model || ''), vad: m.vad !== false }; set('ready'); return; }
    if (m.fatal) { set('error', String(m.fatal).slice(0, 400)); return; }
    const j = jobs.get(String(m.id)); if (!j) return;
    clearTimeout(j.timer); jobs.delete(String(m.id));
    if (m.ok) j.resolve(m); else j.reject(err('Mô hình lỗi: ' + String(m.error || 'không rõ').slice(0, 200), 500));
  }

  function start() {
    if (proc) return;
    const o = opts(); stopping = false; buf = ''; tail = ''; info = {};
    set('loading');
    let p;
    try {
      p = spawnImpl(o.python || 'python3', [script], { stdio: ['pipe', 'pipe', 'pipe'],
        env: { ...process.env, SOCIN_STT_MODEL: o.model || DEFAULT_MODEL, SOCIN_STT_EN_MODEL: o.enModel || '', PYTORCH_ENABLE_MPS_FALLBACK: '1', TRANSFORMERS_VERBOSITY: 'error', HF_HUB_DISABLE_TELEMETRY: '1', TOKENIZERS_PARALLELISM: 'false', PYTHONUNBUFFERED: '1' } });
    } catch (e) { set('error', 'Không chạy được Python: ' + (e.message || e)); return; }
    proc = p;
    p.stdout.setEncoding('utf8');
    p.stdout.on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { const line = buf.slice(0, i); buf = buf.slice(i + 1); if (line.trim()) onLine(line); } });
    p.stderr.on('data', (d) => { tail = (tail + d).slice(-1200); });
    p.on('error', (e) => { if (proc === p) proc = null; dropJobs('Bộ ghi giọng nói đã dừng'); set('error', e.code === 'ENOENT' ? `Không thấy Python (${o.python || 'python3'}). Chạy stt/setup.sh để cài.` : 'Không chạy được Python: ' + e.message); });
    p.on('exit', (code) => {
      if (proc === p) proc = null;
      dropJobs('Bộ ghi giọng nói đã dừng');
      if (stopping) { set('off'); return; }
      if (state !== 'error') set('error', `Tiến trình Python dừng (mã ${code})` + (tail.trim() ? ': ' + tail.trim().split('\n').pop().slice(0, 300) : ''));
    });
  }
  function stop() { stopping = true; dropJobs('Đã tắt ghi giọng nói'); if (proc) { try { proc.kill(); } catch {} } else set('off'); }
  function restart() { if (proc) { const p = proc; stopping = true; p.once('exit', () => start()); try { p.kill(); } catch {} } else start(); }

  /** ffmpeg đổi mọi định dạng sang WAV 16 kHz mono, cắt ở 31 giây để còn biết tệp có dài hơn 30 giây không. */
  function convert(input, output) {
    return new Promise((resolve, reject) => {
      let e = ''; const bin = ffmpeg || findFfmpeg();
      let p; try { p = spawnImpl(bin, ['-nostdin', '-hide_banner', '-loglevel', 'error', '-y', '-i', input, '-t', String(MAX_SEC + 1), '-vn', '-ac', '1', '-ar', '16000', '-c:a', 'pcm_s16le', output], { stdio: ['ignore', 'ignore', 'pipe'] }); } catch (x) { return reject(err('Không chạy được ffmpeg', 500)); }
      const t = setTimeout(() => { try { p.kill('SIGKILL'); } catch {} reject(err('ffmpeg quá thời gian', 504)); }, 20000);
      p.stderr.on('data', (d) => { e = (e + d).slice(-400); });
      p.on('error', (x) => { clearTimeout(t); reject(err(x.code === 'ENOENT' ? 'Máy trạm chưa có ffmpeg (brew install ffmpeg)' : 'Không chạy được ffmpeg', 500)); });
      p.on('close', (c) => { clearTimeout(t); c === 0 ? resolve() : reject(err('Không đọc được âm thanh (tệp hỏng hoặc sai định dạng)', 422)); });
    });
  }

  async function transcribe(raw) {
    if (state !== 'ready' || !proc) throw err(state === 'loading' ? 'Mô hình đang nạp, thử lại sau ít phút' : 'Ghi giọng nói chưa sẵn sàng' + (error ? ': ' + error : ''), 503);
    if (jobs.size >= MAX_INFLIGHT) throw err('Máy trạm đang bận ghi giọng nói', 429);
    const job = cleanSttJob(raw);
    const t0 = Date.now();
    const dir = fs.mkdtempSync(path.join(tmpRoot, 'socin-stt-'));
    try {
      try { fs.chmodSync(dir, 0o700); } catch {}
      const input = path.join(dir, 'in.' + job.ext); const wav = path.join(dir, 'out.wav');
      fs.writeFileSync(input, job.bytes, { mode: 0o600 });
      await convert(input, wav);
      const head = Buffer.alloc(4096); const fd = fs.openSync(wav, 'r'); let n = 0; try { n = fs.readSync(fd, head, 0, head.length, 0); } finally { fs.closeSync(fd); }
      const size = fs.statSync(wav).size;
      let seconds = wavSeconds(head.subarray(0, n)); if (seconds < 0) seconds = Math.max(0, (size - 44) / 32000);
      else seconds = Math.min(seconds, Math.max(0, (size - 44) / 32000)); // ffmpeg ghi cỡ data thật khi xong
      if (seconds > MAX_SEC + 0.5) throw err('Âm thanh dài hơn 30 giây', 413);
      const id = 'j' + (++seq);
      const r = await new Promise((resolve, reject) => {
        const timer = setTimeout(() => { jobs.delete(id); reject(err('Mô hình quá thời gian', 504)); }, JOB_TIMEOUT_MS);
        jobs.set(id, { resolve, reject, timer });
        try { proc.stdin.write(JSON.stringify({ id, wav, language: job.language, prompt: job.prompt }) + '\n'); } catch { clearTimeout(timer); jobs.delete(id); reject(err('Bộ ghi giọng nói đã dừng', 503)); }
      });
      return { ...cleanResult(r, job.language), model: String(r.model || info.model || ''), seconds: Math.round(seconds * 10) / 10, ms: Date.now() - t0 };
    } finally {
      try { fs.rmSync(dir, { recursive: true, force: true }); } catch {}
    }
  }

  return { start, stop, restart, transcribe, state: () => state, error: () => error, info: () => info, busy: () => jobs.size };
}

module.exports = { createStt, cleanSttJob, wavSeconds, cleanResult, findFfmpeg, DEFAULT_MODEL, DEFAULT_EN_MODEL, MODEL_RE, MAX_BYTES, MAX_SEC };
