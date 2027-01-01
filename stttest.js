// Test ghi giọng nói ra chữ (stt.js): kiểm đầu vào, đọc WAV, chuẩn hoá kết quả, tiến trình Python luôn mở (giả bằng Node),
// ffmpeg (giả; có ffmpeg thật thì thử thêm một tệp webm thật), xoá thư mục tạm, quá 30 giây, bận, model lỗi. Không cần mạng hay GPU.
const fs = require('fs'); const os = require('os'); const path = require('path'); const { spawn, spawnSync } = require('child_process');
const STT = require('./stt.js');
const T = fs.mkdtempSync(path.join(os.tmpdir(), 'shubstt-')); const TMP = path.join(T, 'tmp'); fs.mkdirSync(TMP);
let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : (fail++, console.log('FAIL', m)); if (c) console.log('ok  ', m); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (fn, ms = 5000) => { for (let i = 0; i < ms / 25; i++) { const v = fn(); if (v) return v; await sleep(25); } return fn(); };
const rejects = async (p) => { try { await p; return null; } catch (e) { return e; } };

/** WAV PCM 16 kHz mono 16-bit dài `sec` giây. */
function wav(sec) {
  const n = Math.round(sec * 16000) * 2; const b = Buffer.alloc(44 + n);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n, 4); b.write('WAVE', 8); b.write('fmt ', 12); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(16000, 24); b.writeUInt32LE(32000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n, 40); return b;
}

// ---- hàm thuần ----
{
  const j = STT.cleanSttJob({ audio_base64: Buffer.from('xin chào').toString('base64'), mime: 'audio/webm;codecs=opus', language: 'en', prompt: 'vàng,\n XAUUSD' });
  ok(j.ext === 'webm' && j.language === 'en' && j.bytes.toString() === 'xin chào' && j.prompt === 'vàng, XAUUSD', 'đầu vào: bỏ tham số mime, ngôn ngữ, lời nhắc một dòng');
  ok(STT.cleanSttJob({ audio_base64: 'data:audio/mp4;base64,' + Buffer.from('a').toString('base64'), mime: 'audio/mp4' }).language === 'vi', 'nhận cả dạng data: URL, mặc định tiếng Việt');
  const code = (raw) => { try { STT.cleanSttJob(raw); return 0; } catch (e) { return e.code; } };
  ok(code({ mime: 'audio/mp4' }) === 400 && code({ audio_base64: '!!!', mime: 'audio/mp4' }) === 400, 'thiếu hoặc sai base64');
  ok(code({ audio_base64: Buffer.alloc(STT.MAX_BYTES + 1).toString('base64'), mime: 'audio/mp4' }) === 413, 'quá 1 MB bị từ chối');
  ok(code({ audio_base64: 'AAAA', mime: 'video/mp4' }) === 415 && code({ audio_base64: 'AAAA', mime: 'audio/ogg' }) === 0 && code({ audio_base64: 'AAAA', mime: 'audio/wav' }) === 0, 'chỉ nhận mp4, webm, ogg, wav');
  ok(STT.wavSeconds(wav(2.5)) === 2.5 && STT.wavSeconds(Buffer.from('không phải wav')) === -1, 'đọc số giây WAV');
  ok(JSON.stringify(STT.cleanResult({ text: ' múc  vàng ', alternatives: ['múc vàng', 'Múc Vàng', 'mua vàng', '', 'a', 'b', 'c', 'd'], confidence: 1.7 })) === JSON.stringify({ text: 'múc vàng', alternatives: ['múc vàng', 'mua vàng', 'a', 'b', 'c'], confidence: 1 }),
    'kết quả: cách tốt nhất đứng đầu, bỏ trùng, tối đa 5, độ tin 0..1');
  ok(JSON.stringify(STT.cleanResult({ text: '', alternatives: ['x'], confidence: 0.4 })) === JSON.stringify({ text: '', alternatives: [], confidence: 0 }), 'không có tiếng nói: text rỗng');
  {
    const N = require('./sttnum.js'); const V = N.viNumbers;
    ok(V('múc không phẩy không một loót vàng cắt lỗ bốn nghìn không trăm tám mươi.') === 'múc 0.01 lot vàng cắt lỗ 4080.', 'số đọc → chữ số, "loót" sau số → lot');
    ok(V('bán khống bít ở chín mươi hai nghìn') === 'bán khống bít ở 92000' && V('cắt lỗ tám mươi tám nghìn năm trăm') === 'cắt lỗ 88500', 'nghìn, trăm, mươi');
    ok(V('bán euro cắt lỗ một phẩy không chín năm') === 'bán euro cắt lỗ 1.095' && V('không phẩy năm lút') === '0.5 lot', 'số thập phân đọc từng chữ số');
    ok(V('bốn nghìn mốt') === '4100' && V('hai trăm mốt') === '210' && V('hai trăm linh năm') === '205' && V('bốn nghìn rưỡi') === '4500' && V('chín mươi lăm') === '95' && V('mười lăm') === '15' && V('bốn không tám không') === '4080', 'cách nói tắt: mốt, linh, rưỡi, lăm, đọc từng chữ số');
    ok(V('rủi ro một phần trăm') === 'rủi ro 1%' && V('mua một lốt bít') === 'mua 1 lot bít' && V('khung bốn giờ') === 'khung 4 giờ' && V('đóng lệnh số hai.') === 'đóng lệnh số 2.' && V('cắt lỗ năm giá chốt lời mười giá') === 'cắt lỗ 5 giá chốt lời 10 giá', 'một chữ số cạnh đơn vị hay vị trí');
    ok(V('xả một nửa bít') === 'xả một nửa bít' && V('chốt lời một nửa ở bốn nghìn một trăm mười') === 'chốt lời một nửa ở 4110' && V('năm nay vàng tăng') === 'năm nay vàng tăng' && V('hai lệnh') === 'hai lệnh' && V('không một ai') === 'không một ai' && V('phần trăm lãi') === 'phần trăm lãi' && V('có không') === 'có không', 'giữ nguyên chữ không phải số');
    ok(V('múc dầu một lúc') === 'múc dầu một lúc' && V('') === '' && V('Bốn nghìn, hai trăm') === '4000, 200', 'dấu câu chia số, chữ hoa');
    ok(N.enNumbers('sell bitcoin at 92,000 and 1,234,567 or 0.5, 3') === 'sell bitcoin at 92000 and 1234567 or 0.5, 3', 'tiếng Anh: bỏ dấu phẩy ngăn nghìn');
    const r = STT.cleanResult({ text: 'múc không phẩy không một lốt vàng', alternatives: ['múc không phẩy không một lót vàng', 'múc không phẩy không một lot vàng', 'mút vàng'], confidence: 0.9 });
    ok(JSON.stringify(r.alternatives) === JSON.stringify(['múc 0.01 lot vàng', 'mút vàng']) && r.text === 'múc 0.01 lot vàng', 'kết quả: đổi số rồi mới bỏ trùng');
    ok(STT.cleanResult({ text: 'buy at 92,000' }, 'en').text === 'buy at 92000', 'kết quả tiếng Anh');
  }
  ok(STT.findFfmpeg((p) => p === '/opt/homebrew/bin/ffmpeg') === '/opt/homebrew/bin/ffmpeg' && STT.findFfmpeg(() => false) === 'ffmpeg', 'tìm ffmpeg của Homebrew khi app không có PATH');
  ok(STT.MODEL_RE.test('vinai/PhoWhisper-large') && !STT.MODEL_RE.test('../x') && !STT.MODEL_RE.test('a b/c'), 'tên model Hugging Face');
}

// ---- nhận biết tiếng người (stt/vad.py), phần thuần: không cần numpy hay onnxruntime ----
{
  const py = spawnSync('python3', ['-B', '-c', `
import sys, json
sys.path.insert(0, sys.argv[1])
from vad import enough_speech as f
def stop():
    for _ in range(4): yield 0.9
    raise RuntimeError('đọc quá mức cần')
print(json.dumps([f([0.9] * 4), f([0.9] * 3), f([0.9, 0.9, 0.1] * 10), f([]), f([0.1] * 90 + [0.5] * 4), f([0.49] * 90), f(stop())]))`, path.join(__dirname, 'stt')], { encoding: 'utf8' });
  if (py.error) console.log('bỏ qua: máy không có python3');
  else ok(py.status === 0 && py.stdout.trim() === '[true, false, false, false, true, false, true]', 'tiếng người: cần 4 khung liền nhau, tiếng động lẻ tẻ không tính, đủ thì dừng ngay ' + py.stderr.slice(-200));
  // Chạy mạng thật khi Python có torch + silero-vad (máy trạm: SOCIN_STT_TEST_PYTHON=<venv>/bin/python node stttest.js).
  const real = py.error ? null : spawnSync(process.env.SOCIN_STT_TEST_PYTHON || 'python3', ['-B', '-c', `
import sys, json
sys.path.insert(0, sys.argv[1])
try:
    import numpy as np, torch, safetensors
    from vad import SpeechGate, model_path
    model_path()
except (ImportError, FileNotFoundError) as e:
    print('thiếu: ' + str(e)); sys.exit(0)
g = SpeechGate(); t = np.arange(48000) / 16000; rng = np.random.default_rng(1)
# giả giọng nói: chuỗi xung 120 Hz qua ba cộng hưởng nguyên âm "a", ngắt theo âm tiết
x = np.zeros(48000); x[::133] = 1
for f, bw in ((730, 90), (1090, 110), (2440, 160)):
    k = np.arange(800) / 16000; x = np.convolve(x, np.exp(-np.pi * bw * k) * np.sin(2 * np.pi * f * k))[:48000]
x = x * np.clip(np.sin(2 * np.pi * 2 * t), 0, 1); x = 0.3 * x / np.abs(x).max()
f32 = lambda a: a.astype(np.float32)
print(json.dumps([len(g.probs(f32(x))), g.has_speech(f32(x)), g.has_speech(f32(rng.standard_normal(48000) * 0.1)), g.has_speech(f32(0.3 * np.sin(2 * np.pi * 120 * t)))]))`, path.join(__dirname, 'stt')], { encoding: 'utf8' });
  if (!real || real.error || /^thiếu/.test(real.stdout)) console.log('bỏ qua: Python chưa có torch/silero-vad để chạy mạng nhận biết tiếng người');
  else ok(real.status === 0 && real.stdout.trim() === '[94, true, false, false]', 'mạng nhận biết tiếng người chạy thật: giọng giả có, ồn trắng và tiếng ù không ' + real.stdout.trim() + real.stderr.slice(-300));
}

// ---- tiến trình giả ----
const W = path.join(T, 'worker.js'); const F = path.join(T, 'ffmpeg.js'); const SEEN = path.join(T, 'seen.json');
fs.writeFileSync(W, `
const fs = require('fs'); const out = (o) => process.stdout.write(JSON.stringify(o) + '\\n');
if (process.env.SOCIN_STT_MODEL === 'bad/model') { out({ fatal: 'Chưa tải được bad/model: cần đồng ý điều khoản' }); process.exit(0); }
setTimeout(() => out({ ready: true, device: 'mps', model: process.env.SOCIN_STT_MODEL, vad: process.env.SOCIN_STT_MODEL !== 'vinai/PhoWhisper-medium' }), 30);
let buf = ''; process.stdin.on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\\n')) >= 0) { const line = buf.slice(0, i); buf = buf.slice(i + 1); handle(JSON.parse(line)); } });
function handle(r) {
  const b = fs.readFileSync(r.wav); const seen = fs.existsSync(${JSON.stringify(SEEN)}) ? JSON.parse(fs.readFileSync(${JSON.stringify(SEEN)}, 'utf8')) : [];
  seen.push({ wav: r.wav, rate: b.readUInt32LE(24), ch: b.readUInt16LE(22), language: r.language, prompt: r.prompt, en: process.env.SOCIN_STT_EN_MODEL }); fs.writeFileSync(${JSON.stringify(SEEN)}, JSON.stringify(seen));
  if (r.prompt === 'crash') process.exit(3);
  if (r.prompt === 'error') return out({ id: r.id, ok: false, error: 'RuntimeError: MPS hết bộ nhớ' });
  setTimeout(() => out({ id: r.id, ok: true, text: 'múc 0.01 lot vàng cắt lỗ 4080', alternatives: ['múc 0.01 lot vàng cắt lỗ 4080', 'mua 0.01 lot vàng cắt lỗ 4080'], confidence: 0.912, model: process.env.SOCIN_STT_MODEL }), r.prompt === 'slow' ? 300 : 5);
}`);
// ffmpeg giả: thân tệp vào là số giây; ghi WAV đúng số giây (cắt ở giá trị -t như ffmpeg thật). Thân "hỏng" thì lỗi.
fs.writeFileSync(F, `
const fs = require('fs'); const a = process.argv.slice(2); const inp = a[a.indexOf('-i') + 1]; const t = Number(a[a.indexOf('-t') + 1]); const outp = a.at(-1);
const s = fs.readFileSync(inp, 'utf8'); if (s === 'hỏng') { process.stderr.write('Invalid data'); process.exit(1); }
if (a[a.indexOf('-ar') + 1] !== '16000' || a[a.indexOf('-ac') + 1] !== '1') process.exit(2);
const sec = Math.min(Number(s), t); const n = Math.round(sec * 16000) * 2; const b = Buffer.alloc(44 + n);
b.write('RIFF', 0); b.writeUInt32LE(36 + n, 4); b.write('WAVE', 8); b.write('fmt ', 12); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
b.writeUInt32LE(16000, 24); b.writeUInt32LE(32000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n, 40); fs.writeFileSync(outp, b);`);
const spawnImpl = (cmd, args, o) => cmd === 'PY' ? spawn(process.execPath, [W], o) : cmd === 'FAKEFF' ? spawn(process.execPath, [F, ...args], o) : spawn(cmd, args, o);
const b64 = (s) => Buffer.from(String(s)).toString('base64');

(async () => {
  const states = []; let conf = { model: 'vinai/PhoWhisper-large', enModel: 'openai/whisper-large-v3-turbo', python: 'PY' };
  const s = STT.createStt({ opts: () => conf, ffmpeg: 'FAKEFF', spawnImpl, tmpRoot: TMP, onState: (x) => states.push(x) });
  ok(s.state() === 'off' && (await rejects(s.transcribe({ audio_base64: b64(2), mime: 'audio/mp4' }))).code === 503, 'chưa bật: báo chưa sẵn sàng');
  s.start(); ok(s.state() === 'loading', 'đang nạp mô hình');
  await until(() => s.state() === 'ready');
  ok(s.state() === 'ready' && s.info().device === 'mps' && s.info().vad === true && states.join(',') === 'loading,ready', 'nạp xong: sẵn sàng');

  const r = await s.transcribe({ audio_base64: b64(4.2), mime: 'audio/mp4', language: 'vi', prompt: 'vàng, múc' });
  ok(r.text === 'múc 0.01 lot vàng cắt lỗ 4080' && r.alternatives.length === 2 && r.confidence === 0.912 && r.seconds === 4.2 && r.model === 'vinai/PhoWhisper-large', 'ghi ra chữ, các cách nghe, độ tin, số giây');
  const seen = JSON.parse(fs.readFileSync(SEEN, 'utf8'));
  ok(seen[0].rate === 16000 && seen[0].ch === 1 && seen[0].prompt === 'vàng, múc' && seen[0].language === 'vi', 'mô hình nhận WAV 16 kHz mono + lời nhắc');
  ok(fs.readdirSync(TMP).length === 0 && !fs.existsSync(seen[0].wav), 'xoá thư mục tạm ngay sau khi xong (không lưu âm thanh)');

  ok((await rejects(s.transcribe({ audio_base64: b64(31), mime: 'audio/webm' }))).code === 413 && fs.readdirSync(TMP).length === 0, 'dài hơn 30 giây: từ chối, vẫn xoá tệp tạm');
  ok((await rejects(s.transcribe({ audio_base64: b64('hỏng'), mime: 'audio/ogg' }))).code === 422 && fs.readdirSync(TMP).length === 0, 'tệp hỏng: báo không đọc được');
  const e1 = await rejects(s.transcribe({ audio_base64: b64(2), mime: 'audio/wav', prompt: 'error' }));
  ok(e1 && e1.code === 500 && /hết bộ nhớ/.test(e1.message) && s.state() === 'ready', 'mô hình lỗi một câu: báo lỗi, vẫn sẵn sàng');

  const many = [1, 2, 3].map(() => s.transcribe({ audio_base64: b64(1), mime: 'audio/wav', prompt: 'slow' }));
  await sleep(150); // ba câu đã tới mô hình
  ok((await rejects(s.transcribe({ audio_base64: b64(1), mime: 'audio/wav' }))).code === 429, 'quá 3 câu cùng lúc: báo bận');
  ok((await Promise.all(many)).every((x) => x.text), 'các câu đang chạy vẫn xong');

  conf = { ...conf, model: 'vinai/PhoWhisper-medium', enModel: '' }; s.restart();
  await until(() => s.state() === 'ready' && s.info().model === 'vinai/PhoWhisper-medium');
  ok(s.info().model === 'vinai/PhoWhisper-medium', 'đổi model: khởi động lại tiến trình');
  ok(s.info().vad === false && s.state() === 'ready', 'chưa cài bộ nhận biết tiếng người: báo ra, vẫn ghi chữ được');
  await s.transcribe({ audio_base64: b64(1), mime: 'audio/wav', language: 'en' });
  ok(JSON.parse(fs.readFileSync(SEEN, 'utf8')).at(-1).en === '' && JSON.parse(fs.readFileSync(SEEN, 'utf8')).at(-1).language === 'en', 'tiếng Anh: để trống model riêng thì dùng chung model tiếng Việt');

  const e2 = await rejects(s.transcribe({ audio_base64: b64(1), mime: 'audio/wav', prompt: 'crash' }));
  ok(e2 && e2.code === 503, 'tiến trình Python chết giữa chừng: câu đang chờ báo lỗi ngay');
  await until(() => s.state() === 'error');
  ok(s.state() === 'error' && /mã 3/.test(s.error()), 'tiến trình chết: trạng thái lỗi kèm lý do');
  s.start(); await until(() => s.state() === 'ready'); ok(s.state() === 'ready', 'bật lại được sau lỗi');
  s.stop(); await until(() => s.state() === 'off'); ok(s.state() === 'off', 'tắt: dừng tiến trình');

  const bad = STT.createStt({ opts: () => ({ model: 'bad/model', python: 'PY' }), ffmpeg: 'FAKEFF', spawnImpl, tmpRoot: TMP });
  bad.start(); await until(() => bad.state() === 'error');
  ok(bad.state() === 'error' && /điều khoản/.test(bad.error()), 'không nạp được model (chưa đồng ý điều khoản/token): báo rõ');
  const nopy = STT.createStt({ opts: () => ({ python: path.join(T, 'khong-co-python') }), spawnImpl, tmpRoot: TMP });
  nopy.start(); await until(() => nopy.state() === 'error'); ok(/Không thấy Python/.test(nopy.error()), 'chưa cài Python: chỉ cách cài');

  // ffmpeg thật (nếu máy có): tệp webm Opus như trình duyệt gửi → WAV 16 kHz mono
  const ff = STT.findFfmpeg();
  if (spawnSync(ff, ['-version']).status === 0) {
    const src = path.join(T, 'a.webm');
    const g = spawnSync(ff, ['-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=2', '-ac', '1', '-ar', '48000', '-c:a', 'libopus', src]);
    if (g.status === 0) {
      fs.rmSync(SEEN, { force: true });
      const real = STT.createStt({ opts: () => ({ model: 'vinai/PhoWhisper-large', python: 'PY' }), spawnImpl, tmpRoot: TMP });
      real.start(); await until(() => real.state() === 'ready');
      const rr = await real.transcribe({ audio_base64: fs.readFileSync(src).toString('base64'), mime: 'audio/webm;codecs=opus' });
      const sn = JSON.parse(fs.readFileSync(SEEN, 'utf8'))[0];
      ok(rr.text && Math.abs(rr.seconds - 2) < 0.2 && sn.rate === 16000 && sn.ch === 1 && fs.readdirSync(TMP).length === 0, 'ffmpeg thật: webm Opus → WAV 16 kHz mono, 2 giây, xoá tệp tạm');
      real.stop();
    } else console.log('bỏ qua: ffmpeg không có libopus');
  } else console.log('bỏ qua: máy không có ffmpeg');

  fs.rmSync(T, { recursive: true, force: true });
  console.log(`${pass} đạt, ${fail} lỗi`); process.exit(fail ? 1 : 0);
})().catch((e) => { console.log('FAIL', e); process.exit(1); });
