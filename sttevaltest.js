// Test phần chấm của bộ kiểm tra ghi giọng nói (stt/eval.js): đọc bộ câu, chuẩn hoá, WER, "đủ đọc lệnh", gộp, báo cáo.
// Không chạy mô hình, không cần mạng hay macOS.
const fs = require('fs'); const path = require('path');
const E = require('./stt/eval.js');
let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : (fail++, console.log('FAIL', m)); if (c) console.log('ok  ', m); };

const items = E.parseSentences(fs.readFileSync(path.join(__dirname, 'stt', 'eval-sentences.tsv'), 'utf8'));
ok(items.filter((x) => x.lang === 'vi').length === 50 && items.filter((x) => x.lang === 'en').length === 20, 'bộ câu có 50 câu Việt + 20 câu Anh');
ok(items.every((x) => !/\d/.test(x.spoken)), 'câu đọc viết số bằng chữ (máy đọc không tự đoán)');
let threw = false; try { E.parseSentences('fr\ta\tb'); } catch { threw = true; }
ok(threw, 'dòng sai ngôn ngữ bị báo lỗi');

ok(E.normalize('Múc 0,01 Lot vàng, cắt lỗ 4080.') === 'múc 0.01 lot vàng cắt lỗ 4080', 'chuẩn hoá: chữ thường, phẩy thập phân, bỏ dấu câu');
ok(E.normalize('huỷ lệnh hoà vốn') === 'hủy lệnh hòa vốn', 'dấu kiểu cũ/mới coi như một');
ok(E.normalize('rủi ro 1%') === 'rủi ro 1 %' && E.normalize('rủi ro 1 phần trăm') === 'rủi ro 1 %' && E.normalize('1 percent') === '1 %', 'phần trăm');
ok(E.normalize('bán ơ rô') === E.normalize('bán Euro'), 'ơ rô = euro');
ok(E.numbers('bán 0.5 lot cắt lỗ 4080').join(',') === '0.5,4080', 'tách số');

const a = E.align(['múc', '0.01', 'lot', 'vàng'], ['múc', '0.01', 'lót', 'vàng', 'nhé']);
ok(a.errors === 2 && a.ops.some(([x, y]) => x === 'lot' && y === 'lót') && a.ops.some(([x, y]) => x === '∅' && y === 'nhé'), 'WER: một thay, một thừa');
ok(E.align([], []).errors === 0 && E.align(['a'], []).errors === 1, 'WER: câu rỗng');

ok(E.commandOk('múc 0.01 lot vàng cắt lỗ 4080', 'Múc 0,01 lot vàng, cắt lỗ 4080.', 'vi'), 'đủ đọc lệnh khi chỉ khác dấu câu');
ok(!E.commandOk('múc 0.01 lot vàng cắt lỗ 4080', 'múc 0.01 lot vàng cắt lỗ 4800', 'vi'), 'sai số thì không đủ');
ok(!E.commandOk('múc 0.01 lot vàng', 'mút 0.01 lot vàng', 'vi'), 'sai từ hành động thì không đủ');
ok(!E.commandOk('chốt hết bít', 'suốt hết bít', 'vi'), '"chốt hết" nghe thành "suốt hết" thì không đủ');
ok(E.commandOk('xem lệnh đang mở', 'xem lệnh đang mở ạ', 'vi'), 'từ thừa không phải từ khoá vẫn đủ');
ok(!E.commandOk('buy 1 lot bitcoin', 'buy 1 lot bitcoin 2', 'en'), 'thừa số thì không đủ');

const it = { lang: 'vi', ref: 'múc 0.01 lot vàng' };
const s1 = E.scoreOne(it, { text: 'múc 0.01 lót vàng', alternatives: ['múc 0.01 lót vàng', 'múc 0.01 lot vàng'] });
ok(!s1.exact && !s1.cmdOk && s1.anyCmdOk && s1.errors === 1 && s1.refWords === 4, 'bản đầu sai, có bản đúng trong 5 cách nghe');
const s2 = E.scoreOne(it, { text: '', alternatives: [] });
ok(s2.errors === 4 && !s2.cmdOk && !s2.anyCmdOk, 'không nghe được gì = sai hết');

const rows = [
  { lang: 'vi', voice: 'Linh', ref: 'múc 0.01 lot vàng', text: 'múc 0.01 lót vàng', ms: 300, seconds: 2, confidence: 0.8, ...s1 },
  { lang: 'vi', voice: 'Linh', ref: 'xả hết vàng', text: 'xả hết vàng', ms: 500, seconds: 1.4, confidence: 0.9, ...E.scoreOne({ lang: 'vi', ref: 'xả hết vàng' }, { text: 'xả hết vàng' }) },
  { lang: 'vi', voice: 'Linh', ref: 'chốt hết bít', error: 'Mô hình quá thời gian', errors: 0, refWords: 0, ops: [] },
];
const sum = E.summarize(rows);
ok(sum.sentences === 3 && sum.failed === 1 && sum.wer === 14.3 && sum.exact === 33.3 && sum.cmdOk === 33.3 && sum.anyCmdOk === 66.7, 'gộp: WER, đúng hoàn toàn, đủ đọc lệnh, câu lỗi tính là không đạt');
ok(sum.msMedian === 400 && sum.msMax === 500, 'gộp: thời gian xử lý');
ok(E.topErrors(rows)[0][0] === 'lot → lót', 'lỗi hay gặp');
const md = E.report(rows, [{ name: 'Im lặng', pass: true, detail: 'chữ rỗng' }], { at: 'x', host: 'h', models: { vi: 'vinai/PhoWhisper-large', en: 'openai/whisper-large-v3-turbo' }, voices: ['Linh'] });
ok(md.includes('| **Tiếng Việt** | 3 (1 lỗi) | 14.3% |') && md.includes('LỖI: Mô hình quá thời gian') && md.includes('có bản đúng trong 5 cách nghe') && md.includes('Im lặng: đạt'), 'báo cáo markdown');

const listing = 'Alex                en_US    # Hello\nLinh                vi_VN    # Xin chào\nEddy (Vietnamese (Vietnam)) vi_VN    # Xin chào\nSamantha            en_US    # Hello\n';
ok(E.pickVoices(listing, 'vi_VN', ['Linh'], 3).join('|') === 'Linh|Eddy (Vietnamese (Vietnam))', 'chọn giọng vi_VN, tên có dấu cách');
ok(E.pickVoices(listing, 'en_US', ['Samantha'], 1).join('|') === 'Samantha', 'ưu tiên giọng chọn sẵn');
ok(E.PROMPTS.vi.startsWith('múc 0.01 lot vàng cắt lỗ 4080') && E.PROMPTS.en.startsWith('buy 0.01 lot gold'), 'lời nhắc giống máy chủ Socin');

console.log(`${pass} đạt, ${fail} lỗi`); process.exit(fail ? 1 : 0);
