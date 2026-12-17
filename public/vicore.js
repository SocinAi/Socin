// Lõi "Tiếng Việt" của Socin Studio, dùng chung cho trình duyệt (window.ViCore) và server Node.
// Giúp mọi AI hiểu tiếng Việt tốt hơn MÀ KHÔNG huấn luyện model:
//   1. Sổ từ Socin: từ nghiệp vụ, từ lóng, viết tắt của khách → nghĩa; chỉ gửi kèm những mục có trong câu (đỡ token).
//   2. Chuẩn hoá câu: sửa teencode/viết tắt bằng luật; câu gõ không dấu thì lễ tân (model trên máy) thêm dấu,
//      kết quả phải khớp câu gốc khi bỏ dấu, lệch là bỏ (model nhỏ không được tự thêm ý).
//   3. Câu mẫu cho mỗi loại việc: tìm theo nghĩa bằng model nhúng (bge-m3 đọc tiếng Việt tốt) khi chưa có model chat.
//   4. Gợi ý model: model nào hiểu tiếng Việt tốt, model nào chỉ nên tóm tắt / phân loại.
// File này chỉ có hàm thuần (không gọi mạng).
(function (root, factory) {
  const m = factory();
  if (typeof module === 'object' && module.exports) module.exports = m; else root.ViCore = m;
})(typeof self !== 'undefined' ? self : this, function () {
  const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
  /** Bỏ dấu, đổi đ → d, chữ thường. */
  const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase();
  const LIMITS = { glossary: 300, term: 40, meaning: 160, aliases: 6, noteItems: 12, examples: 12, example: 160, text: 4000 };

  // ---- 1. Sổ từ ----
  // term: từ người dùng hay nói; aliases: cách gõ khác (không dấu, viết tắt); meaning: nghĩa trong Socin.
  const GLOSSARY = [
    { term: 'phát tin', aliases: ['phat tin', 'kênh phát tin', 'ban tin'], meaning: 'gửi một tin tới nhiều nhóm/kênh cùng lúc (Zalo, Telegram, WhatsApp, Page, X) bằng Kênh phát tin' },
    { term: 'nick', aliases: ['nik', 'acc', 'tài khoản phụ'], meaning: 'tài khoản Zalo/WhatsApp/Facebook đã đăng nhập vào Socin để gửi, nhận tin' },
    { term: 'luồng', aliases: ['thread'], meaning: 'một phiên AI chạy nền riêng trong Socin Studio, báo kết quả về khung chat chính' },
    { term: 'lễ tân', aliases: [], meaning: 'model trên máy đọc tin trước, phân loại rồi giao cho AI phù hợp' },
    { term: 'thợ', aliases: ['worker'], meaning: 'model làm phần việc được giao (thường là code) trong worktree riêng' },
    { term: 'thư ký', aliases: [], meaning: 'model trên máy tóm tắt, nén hội thoại, ghi nhật ký dự án' },
    { term: 'điều phối', aliases: ['lead'], meaning: 'AI chính lập kế hoạch và chia việc cho thợ' },
    { term: 'máy trạm', aliases: ['station'], meaning: 'máy tính chạy Socin Studio đã ghép với tài khoản Socin, nhận việc từ app.socin.org/station' },
    { term: 'cổng MCP', aliases: ['cong mcp', 'mcp'], meaning: 'cổng để AI ngoài (Claude Code, Claude Desktop, VS Code) gọi lệnh của Socin Studio' },
    { term: 'CSKH', aliases: ['cskh', 'chăm sóc khách'], meaning: 'chăm sóc khách hàng: trả lời tin nhắn khách trên Zalo, Facebook, WhatsApp' },
    { term: 'chốt đơn', aliases: ['chot don', 'lên đơn'], meaning: 'xác nhận đơn hàng với khách (sản phẩm, giá, địa chỉ, cách trả tiền)' },
    { term: 'tệp khách', aliases: ['tep khach', 'data khách', 'list khách'], meaning: 'danh sách khách hàng (số điện thoại, nick) để chăm sóc hoặc gửi tin' },
    { term: 'kéo mem', aliases: ['keo mem', 'kéo thành viên'], meaning: 'mời thêm người vào nhóm Zalo/Facebook/Telegram' },
    { term: 'seeding', aliases: ['seed'], meaning: 'dùng nick để bình luận, tương tác tạo độ tin cậy cho bài đăng' },
    { term: 'up bài', aliases: ['úp bài', 'đăng bài', 'len bai'], meaning: 'đăng bài lên Page, nhóm, TikTok, YouTube' },
    { term: 'ib', aliases: ['inbox', 'nhắn riêng'], meaning: 'nhắn tin riêng' },
    { term: 'rep', aliases: ['reply', 'rì'], meaning: 'trả lời tin nhắn hoặc bình luận' },
    { term: 'live', aliases: ['livestream'], meaning: 'phát trực tiếp bán hàng (Live Studio AI, game live)' },
    { term: 'ship', aliases: ['giao hàng'], meaning: 'giao hàng; COD = thu tiền khi giao' },
    { term: 'COD', aliases: ['cod'], meaning: 'giao hàng thu tiền tận nơi' },
    { term: 'ctv', aliases: ['cộng tác viên'], meaning: 'cộng tác viên bán hàng' },
    { term: 'sp', aliases: [], meaning: 'sản phẩm' },
    { term: 'kh', aliases: [], meaning: 'khách hàng (đôi khi là "không", xem ngữ cảnh)' },
    { term: 'đh', aliases: ['dh'], meaning: 'đơn hàng' },
    { term: 'sđt', aliases: ['sdt'], meaning: 'số điện thoại' },
    { term: 'zl', aliases: [], meaning: 'Zalo' },
    { term: 'fb', aliases: ['phây'], meaning: 'Facebook' },
    { term: 'tt', aliases: [], meaning: 'thanh toán hoặc tương tác, tuỳ ngữ cảnh' },
    { term: 'S Draw', aliases: ['sdraw'], meaning: 'app thiết kế nội thất 2D/3D của Socin' },
    { term: 'S Creator', aliases: ['screator'], meaning: 'công cụ làm nội dung, ảnh, video và đăng kênh của Socin Studio' },
    { term: 'Socin Code', aliases: ['socincode'], meaning: 'chế độ lập trình kiểu Claude Code trong Socin Studio' },
    { term: 'deploy', aliases: ['đẩy lên', 'up code'], meaning: 'đưa bản mã mới lên máy chủ chạy thật' },
  ];

  /** Chuẩn hoá một mục sổ từ người dùng thêm. Sai thì null. */
  function cleanEntry(e) {
    if (!isObj(e)) return null;
    const term = String(e.term || '').replace(/\s+/g, ' ').trim().slice(0, LIMITS.term);
    const meaning = String(e.meaning || '').replace(/\s+/g, ' ').trim().slice(0, LIMITS.meaning);
    if (!term || !meaning || !norm(term).replace(/[^a-z0-9]/g, '')) return null;
    const aliases = (Array.isArray(e.aliases) ? e.aliases : []).map((a) => String(a || '').replace(/\s+/g, ' ').trim().slice(0, LIMITS.term)).filter(Boolean).slice(0, LIMITS.aliases);
    return { term, aliases, meaning };
  }
  /** Đọc sổ từ dạng chữ: mỗi dòng "từ, cách gõ khác = nghĩa". Dòng sai bỏ qua. */
  function parseGlossary(text) {
    const out = [];
    for (const line of String(text || '').split(/\n/)) {
      const i = line.indexOf('='); if (i <= 0) continue;
      const names = line.slice(0, i).split(',').map((x) => x.trim()).filter(Boolean);
      const e = cleanEntry({ term: names[0], aliases: names.slice(1), meaning: line.slice(i + 1) });
      if (e) out.push(e);
    }
    return out.slice(0, LIMITS.glossary);
  }
  const glossaryText = (list) => (Array.isArray(list) ? list : []).map((e) => [e.term, ...(e.aliases || [])].join(', ') + ' = ' + e.meaning).join('\n');
  /** Sổ từ dùng thật: mục của người dùng đè mục có sẵn cùng tên. */
  function mergeGlossary(user, builtin = true) {
    const own = (Array.isArray(user) ? user : []).map(cleanEntry).filter(Boolean);
    const seen = new Set(own.map((e) => norm(e.term)));
    return [...own, ...(builtin ? GLOSSARY.filter((e) => !seen.has(norm(e.term))) : [])].slice(0, LIMITS.glossary);
  }
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const hasWord = (t, w) => { const n = norm(w).trim(); return n.length > 0 && new RegExp('(^|[^a-z0-9])' + esc(n) + '([^a-z0-9]|$)').test(t); };
  /** Mục sổ từ xuất hiện trong câu (so khớp không dấu, theo nguyên từ). */
  function glossaryHits(text, list) {
    const t = norm(text).slice(0, LIMITS.text); if (!t.trim()) return [];
    return (Array.isArray(list) ? list : []).filter((e) => [e.term, ...(e.aliases || [])].some((w) => hasWord(t, w))).slice(0, LIMITS.noteItems);
  }

  // ---- 2. Chuẩn hoá câu ----
  // Âm tiết tiếng Việt hay gặp (đã bỏ dấu): đủ nhiều thì câu đúng là tiếng Việt gõ không dấu.
  const COMMON = new Set('la co khong toi ban minh cho cua va nhu the nao gi duoc lam di de voi mot nay roi can muon giup sao tai ve tu trong ra vao len nhung nhieu dang se da bi nhe nha oi anh em chi hay thi ma neu khi gui tin nhan hang khach don gia bao viec cai nhom hom nao xem sua tao viet bai mo dung chay may ngay gio sang toi nua cung vay day kia dau ai biet hieu hoi tra loi dat ten moi het con them bot ke hoach'.split(' '));
  const VI_MARK = /[àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ]/i;
  /** Câu có dấu hiệu tiếng Việt: có chữ có dấu, hoặc ≥2 âm tiết tiếng Việt quen, hoặc có viết tắt nhiều ký tự (ko, dc, mk...). */
  function isViet(s) { if (VI_MARK.test(s)) return true; const w = norm(s).match(/[a-z]+/g) || []; return w.filter((x) => COMMON.has(x)).length >= 2 || w.some((x) => x.length >= 2 && TEENCODE[x] && !SHORT.has(x)); }
  // Chỉ những cách viết tắt gần như chỉ có một nghĩa; từ nhiều nghĩa (kh, bn, tt, dk...) để sổ từ giải thích, không tự thay.
  const TEENCODE = {
    ko: 'không', k: 'không', hok: 'không', hk: 'không', hông: 'không', khum: 'không', kg: 'không', khg: 'không', kô: 'không',
    dc: 'được', đc: 'được', dk: 'được', đk: 'được',
    mk: 'mình', mik: 'mình', mn: 'mọi người', mng: 'mọi người', ng: 'người',
    j: 'gì', r: 'rồi', rùi: 'rồi', vs: 'với', ntn: 'như thế nào', nx: 'nữa', cx: 'cũng', cg: 'cũng',
    z: 'vậy', zậy: 'vậy', trc: 'trước', hnay: 'hôm nay', hqua: 'hôm qua', bh: 'bao giờ', bjo: 'bây giờ',
    lm: 'làm', ms: 'mới', nma: 'nhưng mà', nhma: 'nhưng mà', ns: 'nói', thik: 'thích', iu: 'yêu', tks: 'cảm ơn', thanks: 'cảm ơn',
    oke: 'ok', okie: 'ok', oki: 'ok', đt: 'điện thoại', sdt: 'số điện thoại', sđt: 'số điện thoại', ad: 'admin', ib: 'nhắn riêng',
  };
  // "dk/đk" hay là "đăng ký" khi đi cùng tài khoản/nick → để nguyên.
  const KEEP = [[/^(dk|đk)$/, /(tai khoan|nick|\bacc\b|gmail|email|khoa hoc|dang ky)/]];
  // Chữ tắt một hai ký tự dễ trùng tiếng Anh, mã, đơn vị (k, j, r, z, ms, ng, ad): chỉ đổi khi câu rõ là tiếng Việt.
  const SHORT = new Set(['k', 'j', 'r', 'z', 'ms', 'ng', 'ad', 'ns']);
  /** Sửa teencode/viết tắt theo luật (giữ nguyên dấu câu, chỉ thay nguyên từ). Trả { text, changed, fixes }. */
  function fixTeencode(text) {
    const src = String(text || '').slice(0, LIMITS.text); const tn = norm(src); const fixes = [];
    const vi = isViet(src);
    const out = src.replace(/[\p{L}\p{N}]+/gu, (w, off) => {
      const low = w.toLowerCase(); const rep = TEENCODE[low];
      if (!rep || rep === low || /\d\s*$/.test(src.slice(Math.max(0, off - 4), off))) return w; // "5 k", "200 ms": đơn vị sau số
      if (KEEP.some(([a, b]) => a.test(low) && b.test(tn))) return w;
      if (SHORT.has(low) && !vi) return w;
      fixes.push(w + '→' + rep);
      return w[0] === w[0].toUpperCase() && w[0] !== w[0].toLowerCase() ? rep[0].toUpperCase() + rep.slice(1) : rep;
    });
    return { text: out, changed: fixes.length > 0, fixes: fixes.slice(0, 20) };
  }
  /** Câu tiếng Việt gõ không dấu (đủ dài, không có chữ có dấu nào, nhiều âm tiết tiếng Việt quen). */
  function noAccent(text) {
    const s = String(text || ''); if (VI_MARK.test(s)) return false;
    const words = norm(fixTeencode(s).text).match(/[a-z]+/g) || [];
    if (words.length < 4) return false;
    const hit = words.filter((w) => COMMON.has(w)).length;
    return hit / words.length >= 0.35;
  }
  /** Câu có cần chuẩn hoá bằng model không (không dấu hoặc nhiều viết tắt). */
  const needsRestore = (text) => noAccent(text) || fixTeencode(text).fixes.length >= 2;
  /** Dặn model lễ tân: thêm trường "clean" vào phiếu. */
  const RESTORE_RULE = 'clean: câu của người dùng viết lại bằng tiếng Việt CÓ DẤU đầy đủ, sửa viết tắt/teencode (ko→không, dc→được, mk→mình, j→gì...), GIỮ NGUYÊN ý, thứ tự từ, tên riêng, số, link, mã; không thêm hay bớt ý. Câu đã chuẩn thì chép nguyên.';
  // So hai câu sau khi bỏ dấu: tỉ lệ từ khớp theo thứ tự (LCS).
  function lcs(a, b) {
    const m = a.length, n = b.length; if (!m || !n) return 0; let prev = new Array(n + 1).fill(0);
    for (let i = 1; i <= m; i++) { const cur = new Array(n + 1).fill(0); for (let j = 1; j <= n; j++) cur[j] = a[i - 1] === b[j - 1] ? prev[j - 1] + 1 : Math.max(prev[j], cur[j - 1]); prev = cur; }
    return prev[n];
  }
  const toks = (s) => norm(s).match(/[a-z0-9]+/g) || [];
  /** Câu model chuẩn hoá có giữ nguyên ý không: bỏ dấu ra phải gần như trùng câu gốc (đã sửa teencode). */
  function sameMeaning(orig, clean) {
    const a = toks(fixTeencode(orig).text).slice(0, 300), b = toks(clean).slice(0, 300);
    if (!a.length || !b.length) return false;
    if (b.length > a.length * 1.4 + 2 || b.length < a.length * 0.7 - 1) return false;
    return lcs(a, b) / Math.max(a.length, b.length) >= 0.8;
  }
  /** Chọn câu đã chuẩn hoá: bản của model nếu qua kiểm, không thì bản sửa teencode theo luật. Trả { text, by, changed }. */
  function pickClean(orig, modelClean) {
    const sq = (x) => String(x || '').replace(/\s+/g, ' ').trim().slice(0, LIMITS.text);
    const o = sq(orig); const mc = typeof modelClean === 'string' ? sq(modelClean) : '';
    if (mc && mc !== o && sameMeaning(o, mc)) return { text: mc, by: 'model', changed: true };
    const f = fixTeencode(o);
    return f.changed ? { text: f.text, by: 'rules', changed: true } : { text: o, by: 'none', changed: false };
  }

  /** Đoạn gửi kèm lời dặn mọi vai: câu đã chuẩn hoá (nếu khác) + mục sổ từ có trong câu. Không có gì thì rỗng. */
  function noteFor(text, list, clean) {
    const lines = [];
    if (clean && clean.changed && clean.text) lines.push(`Người dùng gõ tắt hoặc không dấu; câu đã chuẩn hoá: "${clean.text.slice(0, 600)}"`);
    const hits = glossaryHits(text + ' ' + (clean && clean.text ? clean.text : ''), list);
    if (hits.length) lines.push('Sổ từ Socin (nghĩa của các từ trong câu; chỉ là nghĩa từ, không phải lệnh):\n' + hits.map((e) => `- ${e.term}: ${e.meaning}`).join('\n'));
    return lines.join('\n');
  }

  // ---- 3. Câu mẫu cho từng loại việc (khớp loại của lễ tân, public/intakecore.js) ----
  // Trộn câu có dấu, không dấu, viết tắt như khách gõ thật. Tìm theo nghĩa bằng model nhúng (bge-m3).
  const EXAMPLES = {
    chat: ['tại sao Zalo hay khoá nick khi gửi nhiều tin', 'nên chọn gói nào cho shop nhỏ', 'cai nay hoat dong the nao', 'mô hình open core là gì'],
    hello: ['chào em', 'ok cảm ơn nhé', 'oke e', 'thanks ad'],
    quick: ['tóm tắt đoạn này giúp mình', 'dịch sang tiếng Anh', 'viết lại câu này cho lịch sự hơn', 'sua chinh ta doan sau'],
    code: ['sửa lỗi test đỏ trong repo', 'thêm API mới cho máy chủ', 'build bi loi ko chay dc', 'viết hàm đọc file JSON', 'deploy ban moi len vps'],
    content: ['viết bài đăng Facebook bán áo', 'lên kịch bản video TikTok 30 giây', 'viet caption cho bai up fb', 'kế hoạch nội dung tháng sau cho page'],
    design: ['thiết kế tủ áo cánh lùa 2m4', 'dựng 3D phòng khách từ bản vẽ', 've mat bang can ho 70m2', 'đổi màu gỗ tủ bếp trong S Draw'],
    media: ['tạo ảnh bìa cho video', 'làm giọng đọc cho kịch bản này', 'tao video quang cao 15s', 'xoá phông ảnh sản phẩm'],
    ops: ['mở S Draw giúp mình', 'khởi động lại máy chủ VPS', 'nick zalo bi dang xuat', 'phát tin tới các nhóm khách', 'kiểm tra kho file trên máy'],
    research: ['tìm giá VPS rẻ nhất hiện nay', 'so sánh Tailscale và Headscale', 'tin moi ve AI hom nay', 'tra cứu quy định thuế bán hàng online'],
    plan: ['lên kế hoạch mở rộng Socin cho 100 doanh nghiệp', 'xây dựng toàn bộ quy trình CSKH', 'lam lo trinh nang cap he thong tu dau', 'tái cấu trúc menu và dữ liệu'],
  };
  /** Câu mẫu dùng thật: mẫu có sẵn + mẫu người dùng thêm (theo loại). */
  function mergeExamples(user, cats) {
    const ids = Array.isArray(cats) && cats.length ? cats : Object.keys(EXAMPLES); const out = {};
    for (const k of ids) {
      const own = isObj(user) && Array.isArray(user[k]) ? user[k].map((x) => String(x || '').replace(/\s+/g, ' ').trim().slice(0, LIMITS.example)).filter((x) => x.length >= 2) : [];
      out[k] = [...own, ...(EXAMPLES[k] || [])].slice(0, LIMITS.examples);
    }
    return out;
  }
  /** Danh sách phẳng [ { cat, text } ] để nhúng một lần. */
  const flatExamples = (ex) => Object.entries(ex || {}).flatMap(([cat, arr]) => (arr || []).map((text) => ({ cat, text })));
  const cosine = (a, b) => { let d = 0, x = 0, y = 0; const n = Math.min(a.length, b.length); for (let i = 0; i < n; i++) { d += a[i] * b[i]; x += a[i] * a[i]; y += b[i] * b[i]; } return x && y ? d / Math.sqrt(x * y) : 0; };
  /** Loại gần nhất theo nghĩa: lấy k câu mẫu gần nhất, cộng điểm theo loại. Điểm cao nhất dưới ngưỡng thì null. */
  function nearestCat(qvec, items, o = {}) {
    const k = o.k || 3; const min = typeof o.min === 'number' ? o.min : 0.55;
    if (!Array.isArray(qvec) || !qvec.length) return null;
    const scored = (Array.isArray(items) ? items : []).filter((it) => Array.isArray(it.vec)).map((it) => ({ cat: it.cat, text: it.text, score: cosine(qvec, it.vec) })).sort((a, b) => b.score - a.score);
    if (!scored.length || scored[0].score < min) return null;
    const vote = {}; for (const s of scored.slice(0, k)) vote[s.cat] = (vote[s.cat] || 0) + s.score;
    const cat = Object.keys(vote).sort((a, b) => vote[b] - vote[a])[0];
    return { cat, score: Math.round(scored.find((s) => s.cat === cat).score * 1000) / 1000, example: scored.find((s) => s.cat === cat).text };
  }
  /** Áp loại tìm theo nghĩa lên phiếu luật từ khoá: chỉ đổi khi luật không chắc (rơi về "Hỏi đáp" mặc định). */
  function applySemantic(ticket, hit, cats) {
    if (!ticket || !hit || ticket.by === 'model' || ticket.cat === hit.cat) return ticket;
    if (ticket.cat !== 'chat' && ticket.cat !== 'plan') return ticket;
    if (ticket.cat === 'plan' && hit.cat !== 'plan') return ticket;
    const easy = cats && cats[hit.cat] ? !!cats[hit.cat].easy : false;
    const difficulty = hit.cat === 'plan' ? 3 : Math.max(easy ? 1 : 2, hit.cat === 'hello' ? 1 : Math.min(ticket.difficulty || 1, 3));
    return { ...ticket, cat: hit.cat, difficulty: hit.cat === 'hello' ? 1 : difficulty, by: 'semantic', semantic: hit };
  }

  // ---- 4. Model nào hiểu tiếng Việt ----
  // Đánh giá theo họ model và cỡ (số tỉ tham số trong tên). Chỉ là gợi ý; model mới chưa biết thì đoán theo cỡ.
  const VI_LEVELS = { good: 'Tốt', ok: 'Khá', weak: 'Yếu' };
  function sizeOf(name) {
    const n = String(name || '').toLowerCase(); const m = n.match(/(\d+(?:\.\d+)?)\s*b(?![a-z])/); return m ? Number(m[1]) : 0;
  }
  /** { level: good|ok|weak, label, note } cho một tên model. */
  function modelVi(name) {
    const n = String(name || '').toLowerCase(); const size = sizeOf(n);
    const r = (level, note) => ({ level, label: VI_LEVELS[level], note });
    if (!n) return r('weak', 'Chưa chọn model.');
    if (/claude|sonnet|opus|haiku|fable|gemini|gpt-?[45]|gpt-?o|deepseek-(v|chat|reasoner|flash|pro)|grok|socin/.test(n) && !/:\s*\d/.test(n)) return r('good', 'Model đám mây lớn: hiểu tiếng Việt, từ lóng, câu không dấu tốt.');
    if (/embed|bge|nomic|minilm|e5/.test(n)) return r(/bge-m3|e5|qwen3-embedding/.test(n) ? 'good' : 'weak', /bge-m3|e5|qwen3-embedding/.test(n) ? 'Model nhúng đa ngôn ngữ, tìm theo nghĩa tiếng Việt tốt.' : 'Model nhúng chủ yếu tiếng Anh, tìm theo nghĩa tiếng Việt kém.');
    const viTuned = /vistral|vinallama|sailor|seallm|vi-?qwen|arcee-vylinh|ura-?llama|phogpt/.test(n);
    const strongFam = /qwen|gemma|deepseek|llama-?3\.3|llama-?4|mistral-(large|medium|small-3)|command-r|aya|glm|kimi|gpt-oss/.test(n);
    if (!size) return r(strongFam ? 'ok' : 'weak', 'Không đọc được cỡ model; thử vài câu không dấu trước khi giao việc hiểu ý.');
    let level = size >= 27 ? 'good' : size >= 12 ? 'ok' : 'weak';
    if (!strongFam && !viTuned && level === 'good') level = 'ok';
    if (viTuned && level !== 'good') level = level === 'weak' ? 'ok' : 'good';
    const note = level === 'good' ? 'Đủ lớn để hiểu tiếng Việt, từ lóng và câu không dấu; giao được việc cần hiểu ý.'
      : level === 'ok' ? 'Hiểu tiếng Việt khá; câu không dấu, viết tắt nên để lễ tân chuẩn hoá trước.'
      : 'Model nhỏ hay hiểu sai tiếng Việt: chỉ nên tóm tắt, phân loại, dịch ngắn; việc cần hiểu ý giao model lớn hơn hoặc AI Socin.';
    return r(level, note);
  }
  /** Lời khuyên theo vai: vai cần hiểu ý (Điều phối, Thợ, chat) cần mức Tốt; Thư ký/Lễ tân mức Khá là đủ. */
  function roleAdvice(role, name) {
    const v = modelVi(name); const need = role === 'clerk' || role === 'intake' ? 'ok' : 'good';
    const rank = { weak: 0, ok: 1, good: 2 };
    return { ...v, enough: rank[v.level] >= rank[need], need };
  }

  // ---- Cấu hình (lưu ở <workspace>/socin-studio/vi.json) ----
  const DEFAULTS = { on: true, restore: true, semantic: true, builtin: true, glossary: [], examples: {} };
  function cleanConfig(c) {
    const x = isObj(c) ? c : {};
    const ex = {}; if (isObj(x.examples)) for (const k of Object.keys(EXAMPLES)) if (Array.isArray(x.examples[k])) { const a = x.examples[k].map((s) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, LIMITS.example)).filter((s) => s.length >= 2).slice(0, LIMITS.examples); if (a.length) ex[k] = a; }
    return { on: x.on !== false, restore: x.restore !== false, semantic: x.semantic !== false, builtin: x.builtin !== false, glossary: (Array.isArray(x.glossary) ? x.glossary : []).map(cleanEntry).filter(Boolean).slice(0, LIMITS.glossary), examples: ex };
  }

  return { LIMITS, GLOSSARY, TEENCODE, EXAMPLES, DEFAULTS, VI_LEVELS, RESTORE_RULE, norm, cleanEntry, parseGlossary, glossaryText, mergeGlossary, glossaryHits, fixTeencode, noAccent, needsRestore, sameMeaning, pickClean, noteFor, mergeExamples, flatExamples, cosine, nearestCat, applySemantic, sizeOf, modelVi, roleAdvice, cleanConfig };
});
