// Đổi số đọc thành chữ số cho chữ ghi từ giọng nói (transcribe_audio). PhoWhisper luôn viết số bằng chữ
// ("không phẩy không một lốt vàng cắt lỗ bốn nghìn không trăm tám mươi") dù lời nhắc có chữ số, nên máy trạm đổi lại
// thành "0.01 lot vàng cắt lỗ 4080" trước khi trả cho Socin. Thuần, không phụ thuộc gì, để test.

const DIGIT = { 'không': 0, 'một': 1, 'hai': 2, 'ba': 3, 'bốn': 4, 'năm': 5, 'sáu': 6, 'bảy': 7, 'bẩy': 7, 'tám': 8, 'chín': 9 };
// Chỉ đúng nghĩa số khi đứng sau "mươi", "trăm", "nghìn" (hai mươi mốt, năm mươi lăm, bốn nghìn tư).
const AFTER = { 'mốt': 1, 'lăm': 5, 'nhăm': 5, 'tư': 4 };
const MUL = new Set(['mười', 'mươi', 'trăm', 'nghìn', 'ngàn', 'triệu', 'tỷ', 'tỉ', 'linh', 'lẻ', 'rưỡi']);
const DOT = new Set(['phẩy', 'chấm']);
// Nghe nhầm "lot" khi đứng ngay sau một số.
const LOT = new Set(['lốt', 'lút', 'lót', 'loót', 'lô', 'lốp', 'lot', 'lots']);
// Một chữ số đứng riêng chỉ đổi khi cạnh từ chỉ đơn vị hay vị trí, để giữ "một nửa", "hai lệnh", "năm nay".
const UNIT_AFTER = new Set([...LOT, 'giá', 'pip', 'pips', 'điểm', 'phần', 'giờ', 'phút', 'giây', 'lần', 'đô', 'usd', '%']);
// Từ sau làm "một" mất nghĩa số (một nửa, một chút).
const NOT_AFTER = new Set(['nửa', 'chút', 'ít', 'lúc', 'cái', 'người', 'mình', 'khi', 'lát']);
const UNIT_BEFORE = new Set(['số', 'khung', 'lỗ', 'lời', 'giá', 'ở', 'về', 'chạm', 'lên', 'xuống', 'tại', 'mức']);

const split = (tok) => { const m = tok.match(/^([^\p{L}\p{N}]*)(.*?)([^\p{L}\p{N}%]*)$/u); return { pre: m[1], word: m[2], post: m[3], low: m[2].toLowerCase().normalize('NFC') }; };
const isNumWord = (w, prev) => w in DIGIT || MUL.has(w) || (w in AFTER && (prev === 'mười' || prev === 'mươi' || prev === 'trăm' || prev === 'nghìn' || prev === 'ngàn'));

/** Đọc một dãy từ số nguyên. Trả null nếu không ra số hợp lệ. */
function parseInt_(ws) {
  if (!ws.length) return null;
  // Toàn chữ số đơn (đọc từng chữ số: "bốn không tám không") → ghép lại.
  if (ws.length > 1 && ws.every((w) => w in DIGIT)) return ws.length >= 3 ? ws.map((w) => DIGIT[w]).join('') : null;
  let total = 0; let cur = 0; let pend = null; let prev = ''; let before = '';
  for (const w of ws) {
    let d = w in DIGIT ? DIGIT[w] : w in AFTER ? AFTER[w] : null;
    if (d != null) { if (pend != null) return null; pend = d; before = prev; }
    else if (w === 'mười') { cur += 10; }
    else if (w === 'mươi') { if (pend == null) return null; cur += pend * 10; pend = null; }
    else if (w === 'trăm') { cur += (pend == null ? 1 : pend) * 100; pend = null; }
    else if (w === 'linh' || w === 'lẻ') { if (prev !== 'trăm') return null; }
    else if (w === 'rưỡi') { if (prev === 'nghìn' || prev === 'ngàn') total += 500; else if (prev === 'trăm') cur += 50; else return null; }
    else if (w === 'nghìn' || w === 'ngàn') { total += (cur + (pend || 0) || 1) * 1000; cur = 0; pend = null; }
    else if (w === 'triệu') { total += (cur + (pend || 0) || 1) * 1e6; cur = 0; pend = null; }
    else if (w === 'tỷ' || w === 'tỉ') { total += (cur + (pend || 0) || 1) * 1e9; cur = 0; pend = null; }
    else return null;
    prev = w;
  }
  if (pend != null) {
    // "bốn nghìn mốt" = 4100, "hai trăm mốt" = 210 (cách nói tắt); "một trăm linh một" = 101 đã qua linh.
    if (before === 'nghìn' || before === 'ngàn') pend *= 100;
    else if (before === 'trăm') pend *= 10;
    cur += pend;
  }
  return String(total + cur);
}

/** Phần sau dấu phẩy: đọc từng chữ số ("không chín năm" → 095) hoặc một số ("mười lăm" → 15). */
function parseFrac(ws) {
  if (!ws.length) return null;
  if (ws.every((w) => w in DIGIT)) return ws.map((w) => DIGIT[w]).join('');
  return parseInt_(ws);
}

/** Đổi số đọc tiếng Việt trong câu thành chữ số, "N phần trăm" → "N%", "lốt/lút/lót" sau số → "lot". */
function viNumbers(text) {
  const toks = String(text || '').split(/\s+/).filter(Boolean);
  const out = [];
  let i = 0;
  while (i < toks.length) {
    // Gom dãy từ số dài nhất bắt đầu ở i (dấu câu giữa dãy thì dừng).
    let j = i; const ws = []; let prevW = '';
    while (j < toks.length) {
      const t = split(toks[j]);
      if (j > i && split(toks[j - 1]).post) break;
      if (t.pre && j > i) break;
      if (isNumWord(t.low, prevW)) { ws.push(t.low); prevW = t.low; j++; continue; }
      if (DOT.has(t.low) && ws.length && j + 1 < toks.length && split(toks[j + 1]).low in DIGIT && !t.post) { ws.push('.'); prevW = '.'; j++; continue; }
      break;
    }
    while (ws.length && (ws[ws.length - 1] === '.' || ws[ws.length - 1] === 'linh' || ws[ws.length - 1] === 'lẻ')) { ws.pop(); j--; }
    let num = null;
    if (ws.length && (ws[0] in DIGIT || ws[0] === 'mười')) {
      const k = ws.indexOf('.');
      const a = k < 0 ? parseInt_(ws) : parseInt_(ws.slice(0, k)); const b = k < 0 ? '' : parseFrac(ws.slice(k + 1));
      if (a != null && (k < 0 || (b != null && !ws.slice(k + 1).includes('.')))) num = k < 0 ? a : a + '.' + b;
    }
    if (num != null && ws.length === 1 && ws[0] in DIGIT) {
      // Một chữ số đứng riêng: chỉ đổi khi cạnh từ đơn vị hay vị trí.
      const nx = j < toks.length ? split(toks[j]).low : ''; const pv = out.length ? split(out[out.length - 1]).low : '';
      const pvPunct = out.length ? split(out[out.length - 1]).post : '';
      if (!UNIT_AFTER.has(nx) && !(UNIT_BEFORE.has(pv) && !pvPunct && !NOT_AFTER.has(nx))) num = null;
    }
    if (num == null) { out.push(toks[i]); i++; continue; }
    const first = split(toks[i]); const last = split(toks[j - 1]);
    let piece = first.pre + num; let post = last.post;
    // "N phần trăm" → "N%".
    if (!post && j + 1 < toks.length && split(toks[j]).low === 'phần' && split(toks[j + 1]).low === 'trăm' && !split(toks[j]).post) { piece += '%'; post = split(toks[j + 1]).post; j += 2; }
    else if (!post && j < toks.length && LOT.has(split(toks[j]).low) && !split(toks[j]).pre) { const l = split(toks[j]); out.push(piece); out.push('lot' + l.post); i = j + 1; continue; }
    out.push(piece + post);
    i = j;
  }
  return out.join(' ');
}

/** Tiếng Anh: Whisper đã viết chữ số, chỉ bỏ dấu phẩy ngăn nghìn ("92,000" → "92000") cho dễ đọc lệnh. */
function enNumbers(text) {
  return String(text || '').replace(/\b(\d{1,3})((?:,\d{3})+)(?![\d,])/g, (m, a, b) => a + b.replace(/,/g, ''));
}

const fixNumbers = (text, language) => (language === 'en' ? enNumbers(text) : viNumbers(text));

module.exports = { viNumbers, enNumbers, fixNumbers, parseInt_ };
