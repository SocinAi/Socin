#!/usr/bin/env node
// Bộ kiểm tra độ đúng của ghi giọng nói (transcribe_audio, PhoWhisper) trên máy trạm.
// Đọc stt/eval-sentences.tsv, cho máy đọc bằng lệnh `say` của macOS (xoay vòng nhiều giọng), đổi sang AAC .m4a 16 kHz mono
// giống app Android, đưa qua chính stt.js + stt/worker.py, rồi chấm: WER, câu đúng hoàn toàn, "đủ đọc lệnh" (đúng mọi số và
// từ khoá lệnh), thời gian xử lý. Âm thanh là giọng máy, không phải người thật: kết quả chỉ để so sánh giữa các bản.
// Chạy: node stt/eval.js [--workspace ~/TestHubWorkspace] [--python <venv>/bin/python] [--limit N] [--out DIR] [--keep]
// Kết quả: <out>/report.md + results.json (mặc định <workspace>/socin-studio/stt/eval-<thời điểm>). Tệp âm thanh tạm bị xoá.
const fs = require('fs');
const path = require('path');
const os = require('os');
const { execFileSync } = require('child_process');

// Câu mẫu + từ cần chờ giống máy chủ Socin (social src/station/stt.ts sttPrompt) và đặc tả TradeGlot.
const PROMPTS = {
  vi: 'múc 0.01 lot vàng cắt lỗ 4080, chốt lời 4120. vàng, XAUUSD, múc, cắt lỗ, chốt lời, lot',
  en: 'buy 0.01 lot gold, stop loss 4080, take profit 4120. gold, XAUUSD, buy, sell, stop loss, take profit, lot',
};
// Từ khoá lệnh: có trong chữ chuẩn thì bản ghi phải có mới tính "đủ đọc lệnh".
const KEYWORDS = {
  vi: ['múc', 'mua', 'bán', 'xả', 'chốt hết', 'cắt lỗ', 'chốt lời', 'đóng', 'dời', 'hủy', 'khống', 'chờ', 'nửa', 'hòa vốn', 'vàng', 'bít', 'ơ rô', 'dầu', 'yên nhật', 'bảng anh', 'lot', 'lên', 'xuống'],
  en: ['buy', 'sell', 'close', 'move', 'cancel', 'limit', 'alert', 'half', 'break even', 'gold', 'bitcoin', 'euro', 'pound', 'oil', 'stop loss', 'take profit', 'lot', 'lots'],
};
// Cách bỏ dấu kiểu cũ/mới coi như một (huỷ = hủy).
const TONE_PAIRS = [['uỷ', 'ủy'], ['uý', 'úy'], ['uỳ', 'ùy'], ['uỹ', 'ũy'], ['uỵ', 'ụy'], ['oà', 'òa'], ['oá', 'óa'], ['oả', 'ỏa'], ['oã', 'õa'], ['oạ', 'ọa'], ['oè', 'òe'], ['oé', 'óe'], ['oẻ', 'ỏe'], ['oẽ', 'õe'], ['oẹ', 'ọe']];

/** Đọc bộ câu: mỗi dòng "ngôn ngữ \t câu đọc \t chữ chuẩn", bỏ dòng # và dòng trống. Thuần, để test. */
function parseSentences(text) {
  const out = [];
  for (const line of String(text).split(/\r?\n/)) {
    if (!line.trim() || line.startsWith('#')) continue;
    const [lang, spoken, ref] = line.split('\t').map((s) => (s || '').trim());
    if ((lang !== 'vi' && lang !== 'en') || !spoken || !ref) throw new Error('Dòng sai mẫu: ' + line.slice(0, 80));
    out.push({ lang, spoken, ref });
  }
  return out;
}

/** Chuẩn hoá để chấm: chữ thường, dấu kiểu mới, "phần trăm"/"percent" → %, dấu phẩy thập phân → chấm, bỏ dấu câu. Thuần. */
function normalize(s) {
  let t = String(s || '').normalize('NFC').toLowerCase();
  for (const [a, b] of TONE_PAIRS) t = t.split(a).join(b);
  t = t.replace(/(\d)\s*,\s*(\d)/g, '$1.$2').replace(/(\d)\s+\.\s*(\d)/g, '$1.$2');
  t = t.replace(/(^|\s)ơ rô(?=\s|$)/g, '$1euro');
  t = t.replace(/\bphần trăm\b|\bpercent\b/g, '%').replace(/%/g, ' % ');
  t = t.replace(/\.(?!\d)|(?<!\d)\./g, ' ').replace(/[^\p{L}\p{N}%.\s]/gu, ' ');
  return t.replace(/\s+/g, ' ').trim();
}
const words = (s) => (s ? s.split(' ') : []);
const numbers = (s) => (normalize(s).match(/\d+(?:\.\d+)?/g) || []).map((n) => n.replace(/^0+(?=\d)/, '')).sort();

/** So từng từ (Levenshtein), trả số lỗi và các cặp thay thế/thiếu/thừa. Thuần, để test. */
function align(refWords, hypWords) {
  const n = refWords.length; const m = hypWords.length;
  const d = Array.from({ length: n + 1 }, (_, i) => Array.from({ length: m + 1 }, (__, j) => (i === 0 ? j : j === 0 ? i : 0)));
  for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (refWords[i - 1] === hypWords[j - 1] ? 0 : 1));
  const ops = []; let i = n; let j = m;
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && d[i][j] === d[i - 1][j - 1] + (refWords[i - 1] === hypWords[j - 1] ? 0 : 1)) { if (refWords[i - 1] !== hypWords[j - 1]) ops.push([refWords[i - 1], hypWords[j - 1]]); i--; j--; }
    else if (i > 0 && d[i][j] === d[i - 1][j] + 1) { ops.push([refWords[i - 1], '∅']); i--; }
    else { ops.push(['∅', hypWords[j - 1]]); j--; }
  }
  return { errors: d[n][m], ops: ops.reverse() };
}

/** Bản ghi có "đủ đọc lệnh" không: đúng đủ các số (không thừa không thiếu) và có mọi từ khoá lệnh của chữ chuẩn. Thuần. */
function commandOk(ref, hyp, lang) {
  const r = normalize(ref); const h = normalize(hyp);
  if (numbers(r).join(' ') !== numbers(h).join(' ')) return false;
  const has = (t, k) => (' ' + t + ' ').includes(' ' + k + ' ');
  return (KEYWORDS[lang] || []).every((k) => !has(r, k) || has(h, k));
}

/** Chấm một câu. Thuần, để test. */
function scoreOne(item, result) {
  const r = words(normalize(item.ref)); const hyp = result && result.text ? result.text : '';
  const { errors, ops } = align(r, words(normalize(hyp)));
  const alts = result && Array.isArray(result.alternatives) && result.alternatives.length ? result.alternatives : [hyp];
  return { errors, refWords: r.length, exact: errors === 0, cmdOk: commandOk(item.ref, hyp, item.lang), anyCmdOk: alts.some((a) => commandOk(item.ref, a, item.lang)), ops };
}

const pct = (a, b) => (b ? Math.round((a / b) * 1000) / 10 : 0);
const median = (xs) => { if (!xs.length) return 0; const s = [...xs].sort((a, b) => a - b); const k = s.length >> 1; return s.length % 2 ? s[k] : Math.round((s[k - 1] + s[k]) / 2); };

/** Gộp kết quả theo nhóm. Thuần, để test. */
function summarize(rows) {
  const ok = rows.filter((x) => !x.error);
  const err = ok.reduce((a, x) => a + x.errors, 0); const tot = ok.reduce((a, x) => a + x.refWords, 0);
  return {
    sentences: rows.length, failed: rows.length - ok.length,
    wer: pct(err, tot), exact: pct(ok.filter((x) => x.exact).length, rows.length),
    cmdOk: pct(ok.filter((x) => x.cmdOk).length, rows.length), anyCmdOk: pct(ok.filter((x) => x.anyCmdOk).length, rows.length),
    msMedian: median(ok.map((x) => x.ms)), msMax: ok.reduce((a, x) => Math.max(a, x.ms), 0),
    secMedian: Math.round(median(ok.map((x) => Math.round(x.seconds * 10))) ) / 10,
    confMedian: Math.round(median(ok.map((x) => Math.round(x.confidence * 1000)))) / 1000,
  };
}

/** Các lỗi hay gặp nhất (chữ chuẩn → bản ghi). Thuần, để test. */
function topErrors(rows, k = 15) {
  const c = new Map();
  for (const x of rows) for (const [a, b] of x.ops || []) { const key = a + ' → ' + b; c.set(key, (c.get(key) || 0) + 1); }
  return [...c.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, k);
}

function report(rows, extra, meta) {
  const L = [];
  L.push('# Kiểm tra ghi giọng nói ra chữ (transcribe_audio)', '');
  L.push(`Thời điểm: ${meta.at}. Máy: ${meta.host}. Mô hình: ${meta.models.vi} (vi), ${meta.models.en} (en). Âm thanh: giọng máy macOS \`say\` (${meta.voices.join(', ')}), AAC .m4a 16 kHz mono.`, '');
  L.push('Giọng máy đọc rõ hơn người thật, nên số dưới đây là mức trần; cần thêm giọng người thật và so với bộ nhận giọng Google trên điện thoại.', '');
  L.push('| Nhóm | Số câu | WER | Đúng hoàn toàn | Đủ đọc lệnh (bản đầu) | Đủ đọc lệnh (1 trong 5) | Xử lý trung vị / lớn nhất | Độ dài trung vị | Độ tin trung vị |', '|---|---|---|---|---|---|---|---|---|');
  const line = (name, rs) => { const s = summarize(rs); L.push(`| ${name} | ${s.sentences}${s.failed ? ` (${s.failed} lỗi)` : ''} | ${s.wer}% | ${s.exact}% | ${s.cmdOk}% | ${s.anyCmdOk}% | ${s.msMedian} / ${s.msMax} ms | ${s.secMedian} s | ${s.confMedian} |`); };
  for (const lang of ['vi', 'en']) {
    const rs = rows.filter((x) => x.lang === lang); if (!rs.length) continue;
    line(lang === 'vi' ? '**Tiếng Việt**' : '**Tiếng Anh**', rs);
    for (const v of [...new Set(rs.map((x) => x.voice))]) line(`  giọng ${v}`, rs.filter((x) => x.voice === v));
  }
  L.push('', '## Lỗi hay gặp (chữ chuẩn → bản ghi, ∅ = thiếu/thừa)', '');
  for (const [k, n] of topErrors(rows)) L.push(`- ${k} (${n} lần)`);
  L.push('', '## Câu chưa đủ đọc lệnh (bản đầu)', '');
  for (const x of rows.filter((r) => r.error || !r.cmdOk)) L.push(`- [${x.lang}, ${x.voice}] ${x.ref} → ${x.error ? 'LỖI: ' + x.error : '"' + x.text + '"'}${!x.error && x.anyCmdOk ? ' (có bản đúng trong 5 cách nghe)' : ''}`);
  L.push('', '## Kiểm phụ', '');
  for (const e of extra) L.push(`- ${e.name}: ${e.pass ? 'đạt' : 'KHÔNG ĐẠT'} (${e.detail})`);
  return L.join('\n') + '\n';
}

function arg(name, def) { const i = process.argv.indexOf('--' + name); return i > 0 && process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : def; }
const expandHome = (p) => (p && p.startsWith('~') ? path.join(os.homedir(), p.slice(1)) : p);

/** Giọng `say` theo vùng (vi_VN, en_US): ưu tiên giọng ghi sẵn, tối đa n giọng. */
function pickVoices(listing, locale, prefer, n) {
  const all = [];
  for (const l of String(listing).split('\n')) { const m = l.match(/^(.+?)\s+([a-z]{2}_[A-Z]{2})\s+#/); if (m && m[2] === locale) all.push(m[1].trim()); }
  const out = [...prefer.filter((p) => all.includes(p)), ...all.filter((v) => !prefer.includes(v))];
  return out.slice(0, n);
}

async function main() {
  const STT = require('../stt');
  const ws = path.resolve(expandHome(arg('workspace', path.join(os.homedir(), 'TestHubWorkspace'))));
  const venv = path.join(ws, 'socin-studio', 'stt', 'venv', 'bin', 'python');
  const python = expandHome(arg('python', fs.existsSync(venv) ? venv : 'python3'));
  const limit = Number(arg('limit', 0)) || 0; const keep = process.argv.includes('--keep');
  const at = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const outDir = path.resolve(expandHome(arg('out', path.join(ws, 'socin-studio', 'stt', 'eval-' + at))));
  const ffmpeg = STT.findFfmpeg();
  let items = parseSentences(fs.readFileSync(path.join(__dirname, 'eval-sentences.tsv'), 'utf8'));
  if (limit) items = [...items.filter((x) => x.lang === 'vi').slice(0, limit), ...items.filter((x) => x.lang === 'en').slice(0, limit)];

  let listing = ''; try { listing = execFileSync('say', ['-v', '?'], { encoding: 'utf8' }); } catch { throw new Error('Cần lệnh `say` của macOS để tạo âm thanh'); }
  const voices = { vi: pickVoices(listing, 'vi_VN', ['Linh'], 3), en: pickVoices(listing, 'en_US', ['Samantha', 'Alex', 'Fred'], 2) };
  for (const l of ['vi', 'en']) if (items.some((x) => x.lang === l) && !voices[l].length) throw new Error(`Máy chưa có giọng ${l === 'vi' ? 'vi_VN (Cài đặt hệ thống → Trợ năng → Nội dung được đọc → Giọng hệ thống → thêm Linh)' : 'en_US'}`);

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'socin-stt-eval-'));
  const toM4a = (input, out) => execFileSync(ffmpeg, ['-nostdin', '-hide_banner', '-loglevel', 'error', '-y', ...input, '-ac', '1', '-ar', '16000', '-c:a', 'aac', '-b:a', '32k', out]);
  const stt = STT.createStt({ opts: () => ({ model: arg('model', STT.DEFAULT_MODEL), enModel: arg('en-model', STT.DEFAULT_EN_MODEL), python }) });
  const rows = []; const extra = [];
  try {
    process.stderr.write(`Nạp mô hình bằng ${python} …\n`);
    stt.start();
    const t0 = Date.now();
    while (stt.state() === 'loading' && Date.now() - t0 < 20 * 60000) await new Promise((r) => setTimeout(r, 1000));
    if (stt.state() !== 'ready') throw new Error('Mô hình không sẵn sàng: ' + stt.error());
    const run = (file, language, prompt = PROMPTS[language]) => stt.transcribe({ audio_base64: fs.readFileSync(file).toString('base64'), mime: 'audio/mp4', language, prompt });
    const counter = { vi: 0, en: 0 };
    for (const [i, it] of items.entries()) {
      const vs = voices[it.lang]; const voice = vs[counter[it.lang]++ % vs.length];
      const aiff = path.join(tmp, `s${i}.aiff`); const m4a = path.join(tmp, `s${i}.m4a`);
      execFileSync('say', ['-v', voice, '-o', aiff, it.spoken]); toM4a(['-i', aiff], m4a);
      // Câu đầu của mỗi ngôn ngữ chạy một lượt khởi động (nạp model tiếng Anh lần đầu), không tính giờ.
      if (counter[it.lang] === 1) { try { await run(m4a, it.lang); } catch {} }
      let row;
      try { const r = await run(m4a, it.lang); row = { ...it, voice, text: r.text, alternatives: r.alternatives, confidence: r.confidence, seconds: r.seconds, ms: r.ms, ...scoreOne(it, r) }; }
      catch (e) { row = { ...it, voice, error: e.message, errors: 0, refWords: 0, ops: [] }; }
      rows.push(row);
      process.stderr.write(`${rows.length}/${items.length} ${row.error ? 'LỖI' : row.cmdOk ? 'đạt' : 'chưa'}\n`);
      fs.rmSync(aiff, { force: true }); fs.rmSync(m4a, { force: true });
    }
    // Kiểm phụ: im lặng, tiếng ồn nhỏ và lớn, tiếng ù → chữ rỗng; dài 35 giây → bị từ chối.
    for (const [name, src, secs] of [['Im lặng 3 giây trả chữ rỗng', 'anullsrc=r=16000:cl=mono', 3], ['Tiếng ồn nhỏ 3 giây trả chữ rỗng', 'anoisesrc=r=16000:a=0.003:c=pink', 3], ['Tiếng ồn lớn 3 giây trả chữ rỗng', 'anoisesrc=r=16000:a=0.3:c=pink', 3], ['Tiếng ù 3 giây trả chữ rỗng', 'sine=frequency=120:r=16000', 3]]) {
      const f = path.join(tmp, 'x.m4a'); toM4a(['-f', 'lavfi', '-t', String(secs), '-i', src], f);
      try { const r = await run(f, 'vi'); extra.push({ name, pass: r.text === '', detail: r.text ? `nghe ra "${r.text}"` : 'chữ rỗng' }); } catch (e) { extra.push({ name, pass: false, detail: e.message }); }
      fs.rmSync(f, { force: true });
    }
    { const f = path.join(tmp, 'long.m4a'); toM4a(['-f', 'lavfi', '-t', '35', '-i', 'anoisesrc=r=16000:a=0.003'], f);
      try { await run(f, 'vi'); extra.push({ name: 'Âm thanh 35 giây bị từ chối', pass: false, detail: 'vẫn nhận' }); } catch (e) { extra.push({ name: 'Âm thanh 35 giây bị từ chối', pass: e.code === 413, detail: e.message }); }
      fs.rmSync(f, { force: true }); }
  } finally {
    stt.stop();
    if (!keep) fs.rmSync(tmp, { recursive: true, force: true });
  }
  fs.mkdirSync(outDir, { recursive: true });
  const meta = { at: new Date().toISOString(), host: os.hostname(), models: { vi: arg('model', STT.DEFAULT_MODEL), en: arg('en-model', STT.DEFAULT_EN_MODEL) }, voices: [...voices.vi, ...voices.en] };
  const md = report(rows, extra, meta);
  fs.writeFileSync(path.join(outDir, 'report.md'), md);
  fs.writeFileSync(path.join(outDir, 'results.json'), JSON.stringify({ meta, summary: { vi: summarize(rows.filter((x) => x.lang === 'vi')), en: summarize(rows.filter((x) => x.lang === 'en')) }, extra, rows }, null, 2));
  process.stdout.write(md + `\nĐã ghi ${path.join(outDir, 'report.md')}\n`);
}

module.exports = { parseSentences, normalize, numbers, align, commandOk, scoreOne, summarize, topErrors, report, pickVoices, PROMPTS, KEYWORDS };
if (require.main === module) main().catch((e) => { process.stderr.write('Lỗi: ' + (e.message || e) + '\n'); process.exit(1); });
