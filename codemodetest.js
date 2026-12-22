// Test Cổng MCP gọn kiểu Code Mode: hộp cát socin_code (chạy nhiều lệnh, chặn tệp/mạng/thoát context, giới hạn), quyền từng lệnh bên trong,
// máy chủ MCP khác nằm sau socin_find, bộ lệnh gọn mặc định + chuyển cấu hình cũ, model trên máy nhận ít lệnh hơn. Không cần mạng.
const fs = require('fs'); const os = require('os'); const path = require('path'); const http = require('http');
const AI = require('./public/aicore.js'); const SB = require('./socinsandbox.js');
const T = fs.mkdtempSync(path.join(os.tmpdir(), 'shubcode-')); const WS = path.join(T, 'ws'); const DIR = path.join(WS, 'socin-studio');
let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : (fail++, console.log('FAIL', m)); if (c) console.log('ok  ', m); };

(async () => {
  // ---------- hộp cát ----------
  const d = SB.detect(); ok(d && /permission/.test(d.flag), `máy này bật được hộp cát (${d && d.flag}${d && d.os ? ' + sandbox-exec' : ''})`);
  let live = 0, peak = 0;
  const call = async (name, args) => { live++; peak = Math.max(peak, live); await new Promise((r) => setTimeout(r, 20)); live--; return name === 'hong' ? { text: 'hỏng rồi', isError: true } : name === 'chu' ? { text: 'chữ thường' } : { text: JSON.stringify({ name, args }) }; };
  const run = (code, o) => SB.runCode(code, { call, ...o });
  let r = await run('const a = await socin.tin({ n: 2 }); const b = await socin.call("mcp_x__doc-tep", {}); return { n: a.args.n + 1, b: b.name, c: await socin.chu() };');
  ok(r.ok && r.value === '{"n":3,"b":"mcp_x__doc-tep","c":"chữ thường"}' && r.calls.length === 3, 'gọi nhiều lệnh nối nhau, JSON tự parse, trả kết quả cuối');
  r = await run('return (await Promise.all(Array.from({ length: 20 }, (_, i) => socin.tin({ i })))).reduce((n, x) => n + x.args.i, 0)');
  ok(r.value === '190' && peak > 1 && peak <= SB.LIMITS.parallel, `Promise.all chạy song song, tối đa ${SB.LIMITS.parallel} lệnh cùng lúc (${peak})`);
  r = await run('try { await socin.hong() } catch (e) { console.log("bắt", e.message) } return "tiếp"');
  ok(r.ok && r.value === 'tiếp' && r.logs[0] === 'bắt hỏng rồi', 'lệnh lỗi thì throw, bắt được; console trả về');
  r = await run('await socin.tin(); await socin.hong(); return 1');
  ok(!r.ok && /hỏng rồi/.test(r.error) && /tin ✓, hong ✗/.test(SB.report(r)), 'lỗi không bắt: báo lệnh nào đã chạy để không chạy lặp');
  ok((await run('```js\nreturn 5\n```')).value === '5' && (await run('async () => { return (await socin.tin({ k: 1 })).args.k; };')).value === '1' && (await run('return 1 // xong')).value === '1', 'nhận mã trong rào ``` và dạng async () => {...}');
  // các dạng Qwen thật đã viết khi thử trên Mac Studio
  ok((await run('async function run() {\n  const r = await socin.tin({ k: 7 });\n  return r.args.k;\n}\nreturn run();')).value === '7' && (await run('async function run() { return 8 }')).value === '8' && (await run('const f = async () => 9;\nreturn f();')).value === '9' && (await run('(x) => x;\nreturn 3')).value === '3', 'nhận cả "async function run() {…} return run();"');
  r = await run('const c = await socin.ci(); return { loi: (c.repos || []).length }', { call: async () => ({ text: JSON.stringify({ enabled: true, runs: [{ repo: 'a/b', state: 'failure', bi_mat: 'gia-tri' }] }) }) });
  ok(/ci → \{enabled,runs:\[\{repo,state,bi_mat\}\]\}/.test(SB.report(r)) && !/gia-tri/.test(SB.report(r)), 'kèm tên trường thật của từng lệnh để AI thấy khi đọc nhầm, không kèm giá trị');
  ok(SB.shape({ 'a@b.vn': { state: 1 }, 'c@d.vn': { state: 2 }, repo: 'x' }) === '{<khoá>:{state},repo}' && SB.shape(null) === 'null' && SB.shape({ watched: ['a/b'], cho: [] }) === '{watched:[chuỗi],cho:[rỗng]}', 'khoá là dữ liệu (email, id) không lộ ra, phân biệt mảng chữ với mảng rỗng');
  ok(/dòng 2/.test((await run('const a = 1;\nconst = 2;')).error) && (await run('1')).empty, 'lỗi cú pháp kèm số dòng; không return thì báo rõ');

  const probe = 'typeof process + typeof require + typeof fetch + typeof Buffer + typeof setTimeout + typeof WebSocket + typeof module';
  ok((await run('return ' + probe)).value === 'undefined'.repeat(7), 'không có process, require, fetch, Buffer, setTimeout, WebSocket');
  const esc = { // mỗi đoạn trả "THOAT" nếu với được tới Node
    'constructor.constructor': 'const F = socin.call.constructor; return F("return typeof process")() === "object" ? "THOAT" : "trong"',
    eval: 'return eval("typeof process") === "object" ? "THOAT" : "trong"',
    'lỗi từ tiến trình ngoài': 'try { await socin.hong() } catch (e) { return e.constructor.constructor("return process")() ? "THOAT" : "trong" }',
    'tràn ngăn xếp': 'const f = () => f(); try { f() } catch (e) { return e.constructor.constructor("return process")() ? "THOAT" : "trong" }',
    'prepareStackTrace': 'try { Error.prepareStackTrace = (e, s) => s } catch {} const s = new Error("x").stack; return typeof s === "string" ? "trong" : s.some((c) => { try { return c.getThis() || c.getFunction() } catch {} }) ? "THOAT" : "trong"',
    'this toàn cục': 'const g = (function () { return this })() || globalThis; return g.process || g.constructor.constructor("return process")() ? "THOAT" : "trong"',
    WebAssembly: 'new WebAssembly.Module(new Uint8Array([0,97,115,109,1,0,0,0])); return "THOAT"',
  };
  for (const [k, code] of Object.entries(esc)) { r = await run(code); ok(!(r.ok && r.value === 'THOAT'), `không thoát được qua ${k} (${r.ok ? r.value : r.error.slice(0, 60)})`); }
  for (const code of ['return import("fs")', 'return import/**/("fs")', 'return import\n("fs")', 'return import.meta']) ok(/import/.test((await run(code)).error), `chặn ${JSON.stringify(code.slice(7))}`);
  // giả vờ mã tráo cả JSON và Promise: chỉ hỏng chính nó, tiến trình cha vẫn đứng
  r = await run('JSON.stringify = () => "x"; Array.prototype.push = () => 0; Promise.prototype.then = null; return 1', { totalMs: 5000 }); ok(typeof r.ok === 'boolean', 'phá đối tượng dựng sẵn không làm hỏng Studio');

  let t0 = Date.now(); r = await run('while (true) {}', { cpuMs: 500 }); ok(!r.ok && /vòng lặp/.test(r.error) && Date.now() - t0 < 5000, 'vòng lặp vô tận bị cắt');
  r = await run('await socin.tin(); while (true) {}', { cpuMs: 500 }); ok(!r.ok && /vòng lặp/.test(r.error), 'vòng lặp vô tận sau khi chờ lệnh cũng bị cắt');
  r = await run('await new Promise(() => {}); return 1'); ok(/không bao giờ xong/.test(r.error), 'promise treo: báo lỗi ngay');
  r = await run('return await socin.tin()', { totalMs: 300, call: () => new Promise(() => {}) }); ok(/Quá/.test(r.error), 'lệnh treo: hết giờ thì dừng');
  r = await run('for (let i = 0; i < 50; i++) await socin.tin(); return 1', { maxCalls: 5 }); ok(/quá 5 lệnh/.test(r.error) && r.calls.length <= 5, 'giới hạn số lệnh mỗi lần');
  r = await run('const a = []; while (true) a.push({ x: "y".repeat(10) + a.length })', { cpuMs: 20000 }); ok(!r.ok && /bộ nhớ/.test(r.error), 'dùng quá bộ nhớ bị dừng');
  ok(SB.report({ ok: true, value: 'x'.repeat(9000), logs: [], calls: [] }).length < 6200, 'kết quả dài được cắt');

  // ---------- sổ lệnh + máy chủ MCP giả ----------
  const hits = []; const PORT0 = 45991;
  const srv = http.createServer((q, s) => { let b = ''; q.on('data', (x) => (b += x)); q.on('end', () => { let m; try { m = JSON.parse(b); } catch { return s.writeHead(400).end(); } if (m.id === undefined) return s.writeHead(202).end(); hits.push(m); const out = (result) => { s.setHeader('content-type', 'application/json'); s.end(JSON.stringify({ jsonrpc: '2.0', id: m.id, result })); };
    if (m.method === 'tools/list') return out({ tools: [{ name: 'doc_giong', description: 'Đọc văn bản bằng giọng tiếng Việt', inputSchema: { type: 'object', properties: { text: { type: 'string' } } }, annotations: { readOnlyHint: true } }, { name: 'xoa_giong', description: 'Xoá giọng', inputSchema: { type: 'object' }, annotations: { destructiveHint: true } }] });
    if (m.method === 'tools/call') return out({ content: [{ type: 'text', text: JSON.stringify({ file: m.params.name + '.wav' }) }] }); out({}); }); });
  await new Promise((x) => srv.listen(0, '127.0.0.1', x));
  fs.mkdirSync(DIR, { recursive: true });
  const servers = (extra = {}) => fs.writeFileSync(path.join(DIR, 'mcp-servers.json'), JSON.stringify([{ id: 'sdraw', pluginId: 'sdraw', name: 'S Draw', kind: 'mcp-http', url: 'auto', enabled: false, builtin: true }, { id: 'voice', name: 'CIT Voice', kind: 'mcp-http', url: `http://127.0.0.1:${srv.address().port}/mcp`, enabled: true, ...extra }, { id: 'minh', name: 'Chính mình', kind: 'mcp-http', url: `http://127.0.0.1:${PORT0}/mcp`, enabled: true }]));
  servers();
  const json = (res, code, obj) => { res.code = code; res.body = obj; }; const body = async (q) => q.data || {};
  const cfgT = { port: PORT0 }; const ai = require('./socinai')({ WS, cfg: cfgT, json, body, ROOT: __dirname });
  const done = [];
  const mk = (name, access, extra = {}) => ({ name, title: name, access, plugin: 'shub', description: 'Lệnh thử ' + name, inputSchema: { type: 'object', properties: {} }, async run(a) { done.push(name); return JSON.stringify({ name, ...a }); }, ...extra });
  ai.register([mk('thu_xem', 'read'), mk('thu_sua', 'edit'), mk('thu_gui', 'files', { noAlways: true }), mk('thu_lon', 'files'), mk('thu_tien', 'paid'), mk('thu_kin', 'read', { gateway: false })]);
  require('./plugins')({ WS, ROOT: __dirname, json, body, ai });
  const mcpFile = path.join(DIR, 'mcp.json');
  const gw = (mode, toolset = 'compact') => fs.writeFileSync(mcpFile, JSON.stringify({ enabled: true, token: 'x'.repeat(30), mode, toolset, v: 2 }));
  const rpc = async (method, params) => (await ai.rpc({ jsonrpc: '2.0', id: 1, method, params })).result;
  const tool = async (name, args) => { const x = await rpc('tools/call', { name, arguments: args }); return { text: x.content[0].text, isError: x.isError }; };
  const code = async (c) => { const x = await tool('socin_code', { code: c }); return { ...x, full: x.text, text: x.text.split('\n\nTrường lệnh')[0] }; };
  const tryAll = 'const out = {}; for (const n of ["thu_xem","thu_sua","thu_gui","thu_lon","thu_tien","thu_kin"]) { try { await socin.call(n); out[n] = 1 } catch { out[n] = 0 } } return out';

  // quyền của cổng áp cho từng lệnh trong mã
  gw('edit'); let x = await code(tryAll);
  ok(!x.isError && x.text === '{"thu_xem":1,"thu_sua":1,"thu_gui":0,"thu_lon":0,"thu_tien":0,"thu_kin":0}', 'quyền Xem và thao tác: chỉ chạy lệnh xem + thao tác, lệnh không mở qua cổng bị chặn');
  gw('read'); x = await code(tryAll); ok(x.text === '{"thu_xem":1,"thu_sua":0,"thu_gui":0,"thu_lon":0,"thu_tien":0,"thu_kin":0}', 'quyền Chỉ xem: chỉ chạy lệnh xem');
  ok((await tool('socin_run', { name: 'thu_sua' })).isError && !(await tool('socin_run', { name: 'thu_xem' })).isError, 'quyền Chỉ xem: socin_run cũng theo lệnh bên trong');
  const ro = (await rpc('tools/list')).tools.map((t) => t.name); ok(['socin_find', 'socin_run', 'socin_code'].every((n) => ro.includes(n)), 'quyền Chỉ xem + bộ gọn: vẫn có đường gọi lệnh');
  gw('full'); done.length = 0; x = await code(tryAll);
  ok(x.text === '{"thu_xem":1,"thu_sua":1,"thu_gui":0,"thu_lon":0,"thu_tien":0,"thu_kin":0}' && !done.some((n) => /gui|lon|tien|kin/.test(n)), 'quyền Đầy đủ: lệnh phải hỏi người dùng vẫn không chạy trong mã');
  x = await code('return await socin.thu_gui()'); ok(x.isError && /luôn hỏi người dùng/.test(x.text) && /socin_run/.test(x.text), 'báo rõ cách gọi riêng');
  ok(!(await tool('socin_run', { name: 'thu_gui' })).isError, 'gọi riêng bằng socin_run ở quyền Đầy đủ thì chạy (AI ngoài hỏi người dùng)');
  x = await code('return await socin.socin_code({ code: "return 1" })'); ok(x.isError && /lồng|quyền/.test(x.text), 'không lồng socin_code');
  x = await code('const f = await socin.socin_find({ q: "thu_xem" }); return f[0].name'); ok(x.text === 'thu_xem', 'tìm lệnh ngay trong mã');
  fs.writeFileSync(path.join(DIR, 'library.json'), JSON.stringify({ toolPolicy: { thu_lon: 'always', thu_xem: 'deny' } }));
  x = await code(tryAll); ok(/"thu_xem":0/.test(x.text) && /"thu_lon":1/.test(x.text), 'theo chính sách từng lệnh: Chặn thì chặn, Luôn cho phép thì chạy');
  fs.writeFileSync(path.join(DIR, 'library.json'), '{}');
  // luồng/agent chỉ được dùng danh sách của nó
  x = await ai.callTool('socin_code', { code: tryAll }, { mode: 'edit', ctx: { allow: ['thu_xem', 'socin_code'] } });
  ok(x.text.split('\n\nTrường lệnh')[0] === '{"thu_xem":1,"thu_sua":0,"thu_gui":0,"thu_lon":0,"thu_tien":0,"thu_kin":0}', 'agent: mã không với ra ngoài danh sách lệnh của agent');
  ok((await ai.callTool('socin_run', { name: 'thu_sua' }, { mode: 'edit', ctx: { allow: ['thu_xem', 'socin_run'] } })).isError, 'agent: socin_run cũng vậy');

  // ---------- MCP ngoài sau socin_find ----------
  gw('edit'); x = await tool('socin_find', { q: 'đọc giọng tiếng Việt' }); const f = JSON.parse(x.text);
  ok(f[0].name === 'mcp_voice__doc_giong' && f[0].plugin === 'mcp:voice' && f[0].input.properties.text, 'socin_find qua cổng thấy lệnh của máy chủ MCP khác, kèm tham số');
  ok(!f.some((h) => h.name === 'mcp_voice__xoa_giong'), 'lệnh phá huỷ của máy chủ MCP không hiện ở quyền Xem và thao tác');
  ok(!hits.some((m) => m.params && m.params.name === 'xoa_giong') && (await tool('socin_run', { name: 'mcp_voice__xoa_giong' })).isError, 'gọi thẳng cũng bị chặn');
  ok((await tool('socin_run', { name: 'mcp_voice__doc_giong', arguments: { text: 'a' } })).text === '{"file":"doc_giong.wav"}' && (await code('return (await socin.mcp_voice__doc_giong({ text: "a" })).file')).text === 'doc_giong.wav', 'chạy lệnh MCP ngoài bằng socin_run và socin_code');
  ok(/CIT Voice \(mcp:voice\)/.test((await rpc('tools/list')).tools.find((t) => t.name === 'socin_find').description), 'socin_find kể tên máy chủ MCP đang nối');
  ok(!(await rpc('tools/list')).tools.some((t) => /^mcp_/.test(t.name)), 'lệnh MCP ngoài không nằm sẵn trong tools/list');
  const list = ai.mcp.list(); ok(list.find((s) => s.id === 'voice').shared && !list.find((s) => s.id === 'minh').shared, 'không đưa chính cổng Studio ra lại (tránh vòng lặp)');
  ai.mcp.share('voice', false); ok((await tool('socin_run', { name: 'mcp_voice__doc_giong' })).isError && !/mcp_voice/.test((await tool('socin_find', { q: 'giọng' })).text), 'tắt chia sẻ: AI ngoài không thấy, không gọi được');
  ok(!(await ai.callTool('mcp_voice__doc_giong', {}, { mode: 'edit' })).isError, 'tắt chia sẻ: chat trong Studio vẫn dùng được');
  ai.mcp.save({ id: 'voice', name: 'CIT Voice 2', kind: 'mcp-http', url: `http://127.0.0.1:${srv.address().port}/mcp` }); ok(ai.mcp.list().find((s) => s.id === 'voice').shared === false, 'sửa máy chủ không tự bật lại chia sẻ');
  ai.mcp.share('voice', true); ok(ai.mcp.list().find((s) => s.id === 'voice').shared, 'bật lại chia sẻ');

  // ---------- bộ gọn mặc định ----------
  const kept = () => JSON.parse(fs.readFileSync(mcpFile, 'utf8'));
  fs.writeFileSync(mcpFile, JSON.stringify({ enabled: true, token: 'y'.repeat(30), mode: 'full', toolset: 'all' })); ai.onListen(PORT0);
  ok(kept().toolset === 'compact' && kept().mode === 'full' && kept().token === 'y'.repeat(30) && kept().enabled, 'cấu hình cũ (tự ghi "all"): đổi sang bộ gọn một lần, giữ quyền và mã khoá');
  fs.writeFileSync(mcpFile, JSON.stringify({ ...kept(), toolset: 'all' })); ai.onListen(PORT0); ok(kept().toolset === 'all', 'người dùng chọn lại "Đủ" thì giữ nguyên');
  fs.writeFileSync(mcpFile, JSON.stringify({ enabled: true, token: 'y'.repeat(30), mode: 'edit', toolset: 'lean' })); ai.onListen(PORT0); ok(kept().toolset === 'lean', 'cấu hình cũ chọn "Vừa" không bị đổi');
  const size = async (s) => { gw('edit', s); const l = (await rpc('tools/list')).tools; return [l.length, JSON.stringify(l).length]; };
  const a = await size('all'), c = await size('compact'); ok(c[1] * 4 < a[1], `bộ gọn ${c[0]} lệnh ${c[1]} ký tự, bộ đủ ${a[0]} lệnh ${a[1]} ký tự`);

  // ---------- model trên máy ----------
  const defs = (await ai.allTools(false)).filter((t) => !t.lazy).map((t) => ({ name: t.name, description: t.description, input_schema: t.inputSchema }));
  const ask = (text) => [{ role: 'user', content: [{ type: 'text', text }] }];
  const lean = AI.leanTools(defs, ask('mở app S VPS')).map((t) => t.name); const names = (o) => AI.ollamaBody('m', ask('mở app S VPS'), defs, '', undefined, { toolsMax: 80, ...o }).tools;
  ok(lean.includes('open_app') && lean.includes('socin_find') && lean.includes('socin_code') && lean.length <= 15 && lean.length < defs.length, `model trên máy: ${lean.length}/${defs.length} lệnh, có lệnh gần câu hỏi`);
  ok(names({ lean: true }).length === lean.length && names({}).length === defs.length, 'ollamaBody chỉ rút gọn khi bật lean');
  ok(AI.leanTools(defs, [...ask('xin chào'), { role: 'assistant', content: [{ type: 'tool_use', id: '1', name: 'thu_sua', input: {} }] }]).some((t) => t.name === 'thu_sua'), 'giữ lệnh đã dùng trong cuộc trò chuyện');
  const few = defs.slice(0, 5); ok(AI.leanTools(few, []) === few && AI.leanTools(defs.filter((t) => t.name !== 'socin_find'), []).length === defs.length - 1, 'ít lệnh hoặc không có Thư viện (Socin Code) thì giữ nguyên');
  console.log(`     Ollama: ${JSON.stringify(names({ lean: true })).length} so với ${JSON.stringify(names({})).length} ký tự mô tả lệnh`);

  const seenFind = [];
  const find = AI.ollamaBody('m', ask('CIT Voice có sẵn sàng không'), (await ai.allTools(false)).map((t) => ({ name: t.name, description: t.description, input_schema: t.inputSchema })), '', undefined, { toolsMax: 80, lean: true }).tools.find((t) => t.function.name === 'socin_find').function.description;
  ok(find.length <= 300 && /CIT Voice 2 \(mcp:voice\)/.test(find), 'mô tả rút ngắn cho model trên máy vẫn còn tên máy chủ MCP');
  const ci = JSON.parse((await ai.callTool('socin_find', { q: 'ci_status trạng thái ci' }, { mode: 'edit' })).text).find((t) => t.name === 'ci_status');
  ok(/failed = các lượt đỏ/.test(ci.description.slice(0, 90)) && /failure \| error/.test(ci.description.slice(0, 160)) && /failed: \[\{ id, repo/.test(ci.description), 'socin_find cắt 240 ký tự vẫn đủ giá trị state và tên trường của ci_status (Qwen từng lọc nhầm "failed")');
  const row = (id, state) => ({ id, full: 'a/' + id, kind: 'push', ref: 'main', sha: '1234567890', state, description: 'd' });
  const hubSrv = http.createServer((q, s) => { s.setHeader('content-type', 'application/json'); s.end(JSON.stringify({ enabled: true, repos: [], runs: [row('x1', 'failure'), row('x2', 'success'), row('x3', 'error'), row('x4', 'running')] })); });
  await new Promise((r) => hubSrv.listen(0, '127.0.0.1', r)); cfgT.port = hubSrv.address().port;
  const st = JSON.parse((await ai.callTool('ci_status', {}, { mode: 'read' })).text); hubSrv.close(); cfgT.port = PORT0;
  ok(st.failed.map((x) => x.repo).join() === 'a/x1,a/x3' && st.runs.length === 4, 'ci_status trả sẵn danh sách lượt đỏ (failure, error)');
  const byFind = await run('await socin.find("xem ci"); await socin.find({ q: "x", plugin: "p" }); return 1', { call: async (n, a) => { seenFind.push([n, a]); return { text: '[]' }; } });
  ok(byFind.ok && JSON.stringify(seenFind) === '[["socin_find",{"q":"xem ci"}],["socin_find",{"q":"x","plugin":"p"}]]', 'socin.find("…") trong mã là socin_find');
  const lazy = [{ name: 'ci_status', title: 'Socin CI', description: 'Socin CI: 10 lượt chạy gần nhất', lazy: true }, { name: 'vps_status', title: 'S VPS', description: 'máy chủ', lazy: true }, { name: 'ci_run', title: 'Chạy', description: 'x' }];
  const lib = AI.libraryLine(lazy, defs, ask('Repo nào có lượt CI gần nhất bị đỏ?'));
  ok(/ci_status/.test(lib) && !/vps_status|ci_run/.test(lib) && AI.libraryLine(lazy, defs, ask('xin chào')) === '' && AI.libraryLine(lazy, [{ name: 'x' }], ask('CI')) === '', 'kể lệnh đang cất trong Thư viện gần câu hỏi, không liên quan thì không kể');
  const line = AI.mcpLine([{ id: 'voice', name: 'CIT\nVoice', enabled: true }, { id: 'tat', name: 'Đã tắt', enabled: false }], defs);
  ok(/CIT Voice \(mcp:voice\)/.test(line) && !/Đã tắt/.test(line) && AI.mcpLine([{ id: 'a', name: 'A', enabled: true }], [{ name: 'web_search' }]) === '' && AI.mcpLine([], defs) === '', 'nhắc máy chủ MCP đang bật, chỉ khi có socin_find');

  srv.close(); ai.mcp.closeAll();
  console.log(`\n${pass} đạt, ${fail} lỗi`); fs.rmSync(T, { recursive: true, force: true }); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
