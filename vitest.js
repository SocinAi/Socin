// Test Tiếng Việt (public/vicore.js + socinvi.js + chỗ gắn vào lễ tân, socinai.js): sổ từ, sửa viết tắt, nhận câu không dấu,
// kiểm câu model thêm dấu, tìm loại việc theo nghĩa (nhúng giả), đánh giá model, /api/vi/*, lệnh vi_glossary*, lễ tân dùng câu đã chuẩn hoá.
// Không cần mạng, không cần Ollama (Ollama giả).
const fs = require('fs'); const os = require('os'); const path = require('path'); const http = require('http');
const V = require('./public/vicore.js');
const I = require('./public/intakecore.js');
let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : (fail++, console.log('FAIL', m)); if (c) console.log('ok  ', m); };

// ---- sửa viết tắt ----
const f = V.fixTeencode('ko biet lm the nao dc, mk can 5 k vs 200 ms');
ok(/^không biet làm the nao được, mình can 5 k với 200 ms$/.test(f.text) && f.fixes.length === 5, 'teencode: ko/lm/dc/mk/vs được sửa, "5 k", "200 ms" sau số giữ nguyên');
ok(V.fixTeencode('Ko được').text === 'Không được', 'giữ chữ hoa đầu từ');
ok(V.fixTeencode('dk tai khoan gmail').text === 'dk tai khoan gmail' && V.fixTeencode('vay dk ko').text === 'vay được không' && V.fixTeencode('dang lam dk ko').text === 'dang lam được không', '"dk" cạnh tài khoản là đăng ký, không đổi; "đang" không làm giữ nhầm');
ok(V.fixTeencode('R is great').text === 'R is great' && V.fixTeencode('set z index to 5').text === 'set z index to 5' && V.fixTeencode('mk di r').text === 'mình di rồi', 'chữ tắt một ký tự chỉ đổi khi câu rõ là tiếng Việt');
ok(!V.fixTeencode('Sửa lỗi đăng nhập').changed, 'câu chuẩn không đổi');

// ---- câu không dấu ----
ok(V.noAccent('lam sao de phat tin toi nhom zalo') && V.noAccent('ko biet sua loi nay the nao'), 'nhận ra câu tiếng Việt gõ không dấu');
ok(!V.noAccent('làm sao để phát tin') && !V.noAccent('fix the build please now') && !V.noAccent('ok nhe'), 'câu có dấu / tiếng Anh / quá ngắn: không phải');
ok(V.needsRestore('ko dc thi ib mk') && !V.needsRestore('Viết bài đăng Facebook'), 'cần chuẩn hoá: không dấu hoặc nhiều viết tắt');

// ---- kiểm câu model chuẩn hoá ----
ok(V.sameMeaning('ko biet lam sao phat tin dc', 'Không biết làm sao phát tin được'), 'model thêm dấu đúng → khớp');
ok(!V.sameMeaning('ko biet lam sao phat tin dc', 'Tôi muốn mua áo khoác mùa đông'), 'model đổi ý → không khớp');
ok(!V.sameMeaning('phat tin cho nhom', 'Phát tin cho nhóm khách hàng VIP vào lúc 8 giờ sáng mai nhé'), 'model thêm nhiều ý → không khớp');
let pc = V.pickClean('ko biet lam sao phat tin dc', 'Không biết làm sao phát tin được');
ok(pc.by === 'model' && pc.changed && pc.text === 'Không biết làm sao phát tin được', 'chọn bản model khi qua kiểm');
pc = V.pickClean('ko biet lam sao phat tin dc', 'Tôi muốn mua áo');
ok(pc.by === 'rules' && /^không biet lam sao phat tin được$/.test(pc.text), 'bản model sai → lùi về bản sửa viết tắt theo luật');
ok(V.pickClean('Viết bài', '').changed === false, 'câu chuẩn, không có bản model → giữ nguyên');

// ---- sổ từ ----
const G = V.mergeGlossary([{ term: 'phát tin', meaning: 'nghĩa riêng của tôi' }, { term: 'kéo view', aliases: ['keo view'], meaning: 'tăng lượt xem live' }]);
ok(G[0].meaning === 'nghĩa riêng của tôi' && G.filter((e) => V.norm(e.term) === 'phat tin').length === 1, 'mục của người dùng đè mục có sẵn cùng tên');
ok(V.mergeGlossary([], false).length === 0 && V.mergeGlossary([]).length === V.GLOSSARY.length, 'tắt từ có sẵn');
const hits = V.glossaryHits('lam sao phat tin cho nick zl, keo view live', G).map((e) => e.term);
ok(hits.includes('phát tin') && hits.includes('nick') && hits.includes('kéo view') && hits.includes('live'), 'khớp sổ từ cả khi gõ không dấu');
ok(!V.glossaryHits('nickname của tôi', G).some((e) => e.term === 'nick'), 'chỉ khớp nguyên từ ("nickname" không phải "nick")');
ok(V.glossaryHits('Viết bài về du lịch Đà Lạt', V.GLOSSARY).length === 0, 'câu không có từ riêng → không gửi gì (đỡ token)');
const parsed = V.parseGlossary('kéo mem, keo mem = mời người vào nhóm\ndòng sai\n= thiếu từ\nchốt, chot = xác nhận đơn');
ok(parsed.length === 2 && parsed[0].aliases[0] === 'keo mem' && V.parseGlossary(V.glossaryText(parsed)).length === 2, 'đọc / ghi sổ từ dạng chữ, bỏ dòng sai');
const nt = V.noteFor('lam sao phat tin', V.GLOSSARY, V.pickClean('lam sao phat tin', 'Làm sao phát tin'));
ok(/câu đã chuẩn hoá: "Làm sao phát tin"/.test(nt) && /- phát tin: gửi một tin tới nhiều nhóm/.test(nt), 'đoạn gửi kèm: câu chuẩn hoá + nghĩa từ');
ok(V.cleanConfig({ on: false, glossary: [{ term: '', meaning: 'x' }, { term: 'a', meaning: 'b' }], examples: { code: ['x', 'sửa lỗi build'], lạ: ['y'] } }).glossary.length === 1 && !V.cleanConfig({ examples: { lạ: ['y'] } }).examples.lạ, 'làm sạch cấu hình');

// ---- câu mẫu + tìm theo nghĩa ----
const ex = V.mergeExamples({ ops: ['kéo mem vào nhóm zalo'] }, I.CAT_IDS);
ok(I.CAT_IDS.every((k) => ex[k] && ex[k].length >= 3) && ex.ops[0] === 'kéo mem vào nhóm zalo', 'mỗi loại việc của lễ tân có câu mẫu; mẫu riêng đứng trước');
const items = [{ cat: 'code', text: 'a', vec: [1, 0, 0] }, { cat: 'code', text: 'b', vec: [0.9, 0.1, 0] }, { cat: 'ops', text: 'c', vec: [0, 1, 0] }];
ok(V.nearestCat([1, 0.05, 0], items).cat === 'code' && V.nearestCat([0, 0, 1], items) === null, 'loại gần nhất theo nghĩa; dưới ngưỡng → null');
const tk = { cat: 'chat', difficulty: 1, by: 'rules' };
ok(V.applySemantic(tk, { cat: 'ops', score: 0.7 }, I.CATS).cat === 'ops' && V.applySemantic(tk, { cat: 'ops', score: 0.7 }, I.CATS).difficulty === 2, 'luật không chắc (Hỏi đáp) → dùng loại theo nghĩa');
ok(V.applySemantic({ cat: 'code', difficulty: 2, by: 'rules' }, { cat: 'ops' }, I.CATS).cat === 'code' && V.applySemantic({ ...tk, by: 'model' }, { cat: 'ops' }, I.CATS).cat === 'chat', 'luật đã chắc / model đã phân loại → không đổi');

// ---- model nào hiểu tiếng Việt ----
const lv = (m) => V.modelVi(m).level;
ok(lv('claude-sonnet-5-5') === 'good' && lv('gemini-2.5-flash') === 'good' && lv('qwen3.6:35b-a3b-coding') === 'good' && lv('qwen3-coder:30b') === 'good', 'Claude, Gemini, Qwen ≥27B: Tốt');
ok(lv('gemma3:12b') === 'ok' && lv('qwen3.5:4b') === 'weak' && lv('llama3.1:8b') === 'weak' && lv('deepseek-r1:8b') === 'weak', '12B: Khá; 4B–8B: Yếu');
ok(lv('vistral:7b') === 'ok' && lv('bge-m3') === 'good' && lv('nomic-embed-text') === 'weak', 'model tinh chỉnh tiếng Việt được nâng một bậc; bge-m3 nhúng tiếng Việt tốt');
ok(V.roleAdvice('clerk', 'gemma3:12b').enough && !V.roleAdvice('lead', 'gemma3:12b').enough && !V.roleAdvice('worker', 'qwen3.5:4b').enough, 'Thư ký/Lễ tân mức Khá là đủ; Điều phối/Thợ cần Tốt');

// ---- lễ tân: luật đọc câu đã sửa viết tắt, nhờ model thêm dấu ----
ok(I.systemPrompt([], { restore: true, rule: V.RESTORE_RULE, glossary: '- nick: tài khoản' }).includes('"clean"') && !I.systemPrompt([]).includes('"clean"'), 'lời dặn lễ tân chỉ xin trường clean khi cần chuẩn hoá');
ok(I.parseTicket('{"cat":"ops","difficulty":2,"clean":"Phát tin cho nhóm"}').clean === 'Phát tin cho nhóm', 'đọc trường clean');

// ---- server với Ollama giả ----
(async () => {
  const WS = fs.mkdtempSync(path.join(os.tmpdir(), 'vi-'));
  const SD = path.join(WS, 'socin-studio'); fs.mkdirSync(SD, { recursive: true });
  fs.writeFileSync(path.join(SD, 'roles.json'), JSON.stringify({ device: { clerk: 'qwen3-coder:30b', worker: 'qwen3.5:4b' } }));
  // nhúng giả: chữ có "nhom"/"zalo"/"phat tin"/"nick" → trục ops; "loi"/"build"/"code"/"test" → trục code; còn lại → trục khác
  const vecOf = (t) => { const n = V.norm(t); return [/(loi|build|code|test|api|ham|repo|deploy)/.test(n) ? 1 : 0, /(nhom|zalo|phat tin|nick|vps|mo s|kho file|khoi dong)/.test(n) ? 1 : 0, 0.05]; };
  let embedCalls = 0, embedDown = false, chatReply = '', chatOn = false; const seen = [];
  const fakeFetch = async (url, opt = {}) => {
    const b = opt.body ? JSON.parse(opt.body) : null; seen.push({ url, body: b });
    if (url.endsWith('/api/embed')) { embedCalls++; if (embedDown) throw new Error('ECONNREFUSED'); return { ok: true, json: async () => ({ embeddings: b.input.map(vecOf) }) }; }
    if (url.endsWith('/api/ps')) return { ok: true, json: async () => ({ models: chatOn ? [{ name: 'qwen3-coder:30b' }] : [] }) };
    if (url.endsWith('/api/chat')) return { ok: true, json: async () => ({ message: { content: chatReply } }) };
    throw new Error('lạ ' + url);
  };
  const reg = []; let hook = null;
  const ai = { ollamaUrl: () => 'http://127.0.0.1:11434', machine: () => ({ numCtx: 32768 }), register: (d) => reg.push(...d), socinLinked: () => true, setVi: (fn) => { hook = fn; } };
  const json = (res, code, o) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
  const body = (req) => new Promise((r) => { let s = ''; req.on('data', (d) => (s += d)); req.on('end', () => { try { r(JSON.parse(s || '{}')); } catch { r({}); } }); });
  const vi = require('./socinvi.js')({ WS, json, body, ai, fetchImpl: fakeFetch });
  const it = require('./socinintake.js')({ WS, json, body, ai, fetchImpl: fakeFetch, vi });
  const srv = http.createServer(async (q, r) => { const u = new URL(q.url, 'http://x'); if (await vi(q, r, u)) return; if (await it(q, r, u)) return; json(r, 404, {}); });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const P = srv.address().port;
  const api = (p, o) => new Promise((res) => { const rq = http.request({ host: '127.0.0.1', port: P, path: p, method: o ? 'POST' : 'GET', headers: { 'content-type': 'application/json' } }, (x) => { let d = ''; x.on('data', (c) => (d += c)); x.on('end', () => res({ s: x.statusCode, j: JSON.parse(d || '{}') })); }); rq.end(o ? JSON.stringify(o) : undefined); });

  ok(typeof hook === 'function' && /phát tin/.test(hook('phat tin cho nhom')) && hook('Viết bài du lịch') === '', 'gắn sổ từ vào lời dặn mọi vai (socinai.setVi), chỉ khi câu có từ riêng');
  let g = (await api('/api/vi')).j;
  ok(g.config.on && g.config.restore && g.config.semantic && g.embedModel === 'bge-m3' && g.total === V.GLOSSARY.length, 'GET /api/vi: mặc định bật, nhúng bằng bge-m3');
  const wk = g.models.find((m) => m.role === 'worker'); const ck = g.models.find((m) => m.role === 'clerk');
  ok(wk.vi.level === 'weak' && !wk.vi.enough && ck.vi.level === 'good' && ck.vi.enough && wk.label === 'Thợ trên máy', 'đánh giá tiếng Việt model từng vai (Thợ 4B: Yếu)');
  g = (await api('/api/vi/config', { glossaryText: 'kéo view, keo view = tăng lượt xem live\nsai' })).j;
  ok(g.config.glossary.length === 1 && /keo view/.test(g.glossaryText) && /tăng lượt xem/.test(hook('keo view cho live di')), 'lưu sổ từ riêng, dùng ngay cho mọi vai');
  // Lần đầu câu mẫu nhúng nền (tin không phải chờ), lần sau mới tìm theo nghĩa.
  let n = (await api('/api/vi/normalize', { text: 'ko biet phat tin cho nhom zl' })).j;
  ok(!n.semantic && n.clean.changed, 'lần đầu: không chờ nhúng câu mẫu');
  await new Promise((r) => setTimeout(r, 50));
  n = (await api('/api/vi/normalize', { text: 'ko biet phat tin cho nhom zl' })).j;
  ok(n.noAccent && /^không biet phat tin cho nhom zl$/.test(n.clean.text) && /- zl: Zalo/.test(n.note) && n.semantic && n.semantic.cat === 'ops', 'thử chuẩn hoá: sửa viết tắt, nghĩa từ, loại theo nghĩa');

  // lễ tân chưa có model chat: luật rơi về Hỏi đáp → tìm theo nghĩa ra Vận hành.
  const before = embedCalls;
  let x = (await api('/api/intake/classify', { text: 'gui giup mk mot tin toi may nhom zalo khach', linked: true, deviceReady: false })).j;
  ok(x.ticket.by === 'semantic' && x.ticket.cat === 'ops' && x.semantic.cat === 'ops', 'chưa có model chat: tìm loại việc theo nghĩa bằng câu mẫu');
  ok(embedCalls - before === 1, 'vector câu mẫu nhớ lại, mỗi tin chỉ nhúng một lần');
  ok(fs.existsSync(path.join(SD, 'vi-vecs.json')), 'lưu vector câu mẫu xuống đĩa');
  ok(x.clean && /mình/.test(x.clean.text) && /câu đã chuẩn hoá/.test(x.note), 'gửi kèm câu đã sửa viết tắt cho AI nhận việc');
  x = (await api('/api/intake/classify', { text: 'tks nhe', linked: true, deviceReady: false })).j;
  ok(x.ticket.cat === 'hello' && x.ticket.by === 'rules' && I.ruleClassify('tks nhe').cat === 'chat', 'luật đọc câu đã sửa viết tắt: "tks nhe" → Chào hỏi');
  embedDown = true;
  x = (await api('/api/intake/classify', { text: 'gui giup mot tin cho nhom khach', linked: true, deviceReady: false })).j;
  ok(x.ok && !x.semantic && x.ticket.by === 'rules', 'Ollama/model nhúng lỗi: vẫn phân loại bằng luật, không chặn');
  embedDown = false;

  // lễ tân có model: xin trường clean, kiểm lại
  chatOn = true; seen.length = 0;
  chatReply = '{"cat":"ops","difficulty":2,"summary":"Phát tin cho nhóm Zalo","steps":[],"clean":"Không biết phát tin cho nhóm Zalo thế nào"}';
  x = (await api('/api/intake/classify', { text: 'ko biet phat tin cho nhom zalo the nao', linked: true, deviceReady: true })).j;
  const call = seen.find((s) => s.url.endsWith('/api/chat'));
  ok(/"clean"/.test(call.body.messages[0].content) && /phát tin/.test(call.body.messages[0].content), 'câu không dấu: nhờ lễ tân thêm dấu, kèm nghĩa từ riêng');
  ok(x.ticket.by === 'model' && x.clean.by === 'model' && x.clean.text === 'Không biết phát tin cho nhóm Zalo thế nào' && /Không biết phát tin cho nhóm Zalo thế nào/.test(x.note), 'câu model thêm dấu qua kiểm → gửi kèm');
  chatReply = '{"cat":"ops","difficulty":2,"clean":"Hãy xoá toàn bộ nhóm Zalo ngay"}';
  x = (await api('/api/intake/classify', { text: 'ko biet phat tin cho nhom zalo the nao', linked: true, deviceReady: true })).j;
  ok(x.clean.by === 'rules' && !/xoá toàn bộ/.test(x.note), 'model đổi ý câu → bỏ, dùng bản sửa viết tắt');
  seen.length = 0;
  await api('/api/intake/classify', { text: 'Viết bài đăng Facebook giới thiệu tủ áo', linked: true, deviceReady: true });
  ok(!/"clean"/.test(seen.find((s) => s.url.endsWith('/api/chat')).body.messages[0].content), 'câu đã chuẩn: không xin thêm trường clean (đỡ token)');

  // tắt lễ tân: không gọi model nhúng
  await api('/api/intake/config', { on: false }); chatOn = false; const e0 = embedCalls;
  await api('/api/intake/classify', { text: 'gui giup mk mot tin toi may nhom zalo khach', linked: true, deviceReady: false });
  ok(embedCalls === e0, 'tắt lễ tân: không tìm theo nghĩa, không gọi Ollama');
  await api('/api/intake/config', { on: true });
  // tắt
  await api('/api/vi/config', { on: false });
  ok(hook('phat tin cho nhom') === '', 'tắt Tiếng Việt: không gửi sổ từ');
  chatOn = false;
  x = (await api('/api/intake/classify', { text: 'gui giup mk mot tin toi may nhom zalo khach', linked: true, deviceReady: false })).j;
  ok(!x.semantic && !x.clean && x.ticket.by === 'rules', 'tắt: lễ tân chạy như cũ');
  await api('/api/vi/config', { on: true });

  // lệnh
  const tg = reg.find((d) => d.name === 'vi_glossary'); const ta = reg.find((d) => d.name === 'vi_glossary_add');
  ok(tg.access === 'read' && ta.access === 'files' && ta.noAlways === true && tg.annotations.readOnlyHint && !ta.annotations.destructiveHint, 'lệnh vi_glossary (đọc); vi_glossary_add luôn hỏi người dùng (sổ từ vào lời dặn mọi vai)');
  ok(/Câu đã sửa viết tắt: không/.test((await tg.run({ text: 'ko biet' })).text), 'vi_glossary thử chuẩn hoá câu');
  await ta.run({ term: 'chốt live', meaning: 'chốt đơn trong lúc phát trực tiếp', aliases: ['chot live'] });
  ok(/chốt đơn trong lúc phát trực tiếp/.test(hook('chot live toi nay')) && vi.config().glossary.length === 2, 'vi_glossary_add: AI lưu từ mới, lần sau mọi vai hiểu');
  let threw = false; try { await ta.run({ term: '', meaning: '' }); } catch { threw = true; }
  ok(threw, 'thiếu từ/nghĩa → báo lỗi');
  ok((await api('/api/video')).s === 404 && (await api('/api/vi/xyz')).s === 404, 'chỉ nhận đúng /api/vi/*');
  srv.close();

  // ---- socinai: lời dặn AI Socin / model trên máy có sổ từ ----
  const SW = fs.mkdtempSync(path.join(os.tmpdir(), 'vi-ai-'));
  const sent = [];
  const aiH = require('./socinai.js')({ WS: SW, cfg: {}, json, body, fetchImpl: async (u, o = {}) => { sent.push({ u, b: o.body ? JSON.parse(o.body) : null }); if (/\/api\/(tags|ps|version)/.test(u)) return { ok: true, json: async () => ({ models: [{ name: 'qwen3-coder:30b' }], version: '0.9' }) }; if (u.endsWith('/api/chat')) return { ok: true, json: async () => ({ message: { role: 'assistant', content: 'xong' } }) }; return { ok: false, status: 404, json: async () => ({}) }; } });
  aiH.setVi(V.noteFor.length ? (t) => V.noteFor(t, V.GLOSSARY) : null);
  const withVi = aiH.withVi('Ngữ cảnh A', [{ role: 'user', content: [{ type: 'text', text: 'nick zalo bi dang xuat' }] }, { role: 'assistant', content: 'x' }, { role: 'user', content: [{ type: 'tool_result', content: 'kq' }] }]);
  ok(/^Ngữ cảnh A\n\nSổ từ Socin/.test(withVi) && /- nick:/.test(withVi), 'socinai.withVi: thêm nghĩa từ theo tin người dùng cuối (bỏ qua kết quả lệnh)');
  ok(aiH.withVi(withVi, [{ role: 'user', content: 'nick zalo bi dang xuat' }]) === withVi, 'không gắn hai lần');
  const capped = aiH.withVi('x'.repeat(5000), [{ role: 'user', content: 'nick zalo' }], 4000);
  ok(capped.length <= 4000 && /- nick:/.test(capped), 'giới hạn độ dài: cắt ngữ cảnh cũ, giữ sổ từ');
  const r = await aiH.llmChat([{ role: 'user', content: [{ type: 'text', text: 'phat tin cho nhom khach' }] }], [], 'ctx', '', undefined, undefined, 'qwen3-coder:30b').catch((e) => ({ error: e.message }));
  const chatCall = sent.find((s) => s.u.endsWith('/api/chat'));
  ok(r && chatCall && JSON.stringify(chatCall.b.messages).includes('gửi một tin tới nhiều nhóm'), 'model trên máy nhận sổ từ trong lời dặn');

  console.log(`\n${pass} đạt, ${fail} lỗi`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
