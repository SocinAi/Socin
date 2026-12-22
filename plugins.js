// Socin Studio: Thư viện plugin.
// Mỗi plugin là một thư mục có socin-plugin.json (plugins/<id>/ đi kèm Socin Studio, <workspace>/socin-studio/plugins/<id>/ do người dùng cài):
//   { id, name, icon, version, category, description, tools: [tên lệnh], skills, run: { lazy, idleMinutes }, needs, permissions, ui }
// - Tắt plugin: lệnh của nó không đưa cho AI, gọi cũng bị từ chối.
// - Plugin "lazy": lệnh không nằm sẵn trong danh sách gửi cho model (bớt token mỗi lượt). AI tìm bằng socin_find, gọi bằng socin_run;
//   gọi rồi thì plugin "đang dùng" và lệnh hiện thẳng cho model; rảnh quá idleMinutes (mặc định 10 phút) thì cất lại vào thư viện.
// - Máy chủ MCP nối vào Studio (CIT Voice, TradeGlot, S Prime, S Draw…) cũng nằm sau socin_find như một plugin lazy (id "mcp:<máy chủ>").
// - socin_code: AI viết một đoạn JS gọi nhiều lệnh trong hộp cát (socinsandbox.js), chỉ kết quả cuối vào ngữ cảnh.
// Trạng thái bật/tắt lưu ở <workspace>/socin-studio/plugins.json.
const fs = require('fs');
const path = require('path');
const AI = require('./public/aicore.js');
const Sandbox = require('./socinsandbox.js');

const ID_RE = /^[a-z0-9][a-z0-9-]{0,39}$/;
const TOOL_RE = /^[a-z][a-z0-9_]{1,63}$/;
const CATS = { socin: 'Socin', system: 'Hệ thống', dev: 'Lập trình', content: 'Nội dung', design: 'Thiết kế & 3D', data: 'Dữ liệu' };
const strs = (a, n = 40, len = 200) => (Array.isArray(a) ? a : []).map((x) => String(x || '').trim().slice(0, len)).filter(Boolean).slice(0, n);

/** Kiểm tra và chuẩn hoá socin-plugin.json; sai thì trả null. */
function cleanManifest(m, source) {
  if (!m || typeof m !== 'object' || !ID_RE.test(String(m.id || ''))) return null;
  const run = m.run && typeof m.run === 'object' ? m.run : {};
  return {
    id: m.id, name: String(m.name || m.id).slice(0, 60), icon: String(m.icon || '🧩').slice(0, 8), version: String(m.version || '0.0.0').slice(0, 20),
    category: CATS[m.category] ? m.category : 'system', description: String(m.description || '').slice(0, 400),
    tools: strs(m.tools, 60, 64).filter((t) => TOOL_RE.test(t)), skills: strs(m.skills, 30), needs: strs(m.needs, 10), permissions: strs(m.permissions, 10, 30),
    run: { lazy: run.lazy !== false, idleMinutes: Math.min(240, Math.max(1, Number(run.idleMinutes) || 10)) },
    ui: typeof m.ui === 'string' && /^\/[a-z0-9._\/-]{1,80}$/i.test(m.ui) ? m.ui : '', source,
  };
}

module.exports = function socinPlugins({ WS, ROOT, json, body, ai, now = () => Date.now() }) {
  const DIRS = [{ dir: path.join(ROOT, 'plugins'), source: 'builtin' }, { dir: path.join(WS, 'socin-studio', 'plugins'), source: 'user' }];
  const PREFS = path.join(WS, 'socin-studio', 'plugins.json');
  const rj = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
  const bad = (m, code = 400) => { const e = new Error(m); e.code = code; throw e; };
  let plugins = new Map(); let byTool = new Map();
  const lastUse = new Map();

  function load() {
    const next = new Map();
    for (const { dir, source } of DIRS) {
      let names = []; try { names = fs.readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name); } catch {}
      for (const n of names.sort()) {
        const m = cleanManifest(rj(path.join(dir, n, 'socin-plugin.json'), null), source);
        if (m && m.id === n && !(source === 'user' && next.has(m.id))) next.set(m.id, m); // người dùng không ghi đè plugin đi kèm
      }
    }
    plugins = next; byTool = new Map();
    for (const p of plugins.values()) for (const t of p.tools) if (!byTool.has(t)) byTool.set(t, p.id);
    return plugins;
  }
  load();
  const off = () => new Set(strs(rj(PREFS, {}).off, 200, 40));
  const setOff = (set) => { fs.mkdirSync(path.dirname(PREFS), { recursive: true }); fs.writeFileSync(PREFS, JSON.stringify({ ...rj(PREFS, {}), off: [...set] })); };
  const active = (p) => !p.run.lazy || now() - (lastUse.get(p.id) || 0) < p.run.idleMinutes * 60000;
  const pluginOf = (name) => plugins.get(byTool.get(name)) || null;

  const mcpKey = (name) => { const m = /^mcp_([a-z0-9_-]+?)__/.exec(name); return m ? 'mcp:' + m[1] : ''; };

  /** Cổng cho sổ lệnh (socinai): lệnh nào bị tắt, lệnh nào đang cất trong thư viện, ghi nhận lần dùng. */
  const gate = {
    disabled: (name) => { const p = pluginOf(name); return !!p && off().has(p.id); },
    lazy: (name) => { const k = mcpKey(name); if (k) return now() - (lastUse.get(k) || 0) >= 10 * 60000; const p = pluginOf(name); return !!p && !active(p); },
    touch: (name) => { const k = mcpKey(name); if (k) return void lastUse.set(k, now()); const p = pluginOf(name); if (p) lastUse.set(p.id, now()); },
    plugin: (name) => { const p = pluginOf(name); return p ? p.id : ''; },
  };
  if (ai && ai.setGate) ai.setGate(gate);

  async function list() {
    const defs = ai ? await ai.allTools(false, { includeOff: true }).catch(() => []) : [];
    const have = new Set(defs.map((d) => d.name)); const o = off();
    return [...plugins.values()].map((p) => ({ ...p, enabled: !o.has(p.id), active: !o.has(p.id) && active(p), lastUse: lastUse.get(p.id) || 0, available: p.tools.filter((t) => have.has(t)).length, missing: p.tools.filter((t) => !have.has(t)) }));
  }

  // ---------- lệnh gốc: tìm và gọi lệnh trong thư viện ----------
  const score = (q, d, p) => {
    const words = AI.norm(q).split(/[^a-z0-9_]+/).filter((w) => w.length > 1); if (!words.length) return 0;
    const hay = AI.norm(`${d.name} ${d.title || ''} ${d.description || ''} ${p ? p.name + ' ' + p.description : d.serverName || ''}`);
    return words.reduce((s, w) => s + (AI.norm(d.name).includes(w) ? 3 : 0) + (hay.includes(w) ? 1 : 0), 0);
  };
  const summary = () => { const o = off(); return [...plugins.values()].filter((p) => !o.has(p.id)).map((p) => `${p.name} (${p.id})`).join(', '); };
  const mcpNames = () => (ai.mcp ? ai.mcp.list() : []).filter((s) => s.enabled).map((s) => `${s.name} (mcp:${s.id})`).join(', ');
  const SHELL = new Set(['socin_find', 'socin_run', 'socin_code']);
  /** Lệnh mà nơi gọi được dùng: qua cổng MCP thì theo quyền cổng, trong luồng/agent thì theo danh sách của nó (ctx.allow). */
  const usable = async (ctx, { wait, mcp = true } = {}) => (ctx.via === 'mcp' ? await ai.gatewayDefs(ctx.gateway || 'read', { wait, mcp }) : (await ai.allTools(mcp, { wait })).filter((d) => !Array.isArray(ctx.allow) || ctx.allow.includes(d.name))).filter((d) => !SHELL.has(d.name));
  /** Lệnh theo tên; lệnh của Studio thì không phải chờ các máy chủ MCP. */
  const usableDef = async (name, ctx) => (await usable(ctx, { mcp: !!mcpKey(name) })).find((d) => d.name === name);
  const callInner = async (name, input, ctx) => {
    if (SHELL.has(name)) return { text: 'Không gọi lồng ' + name, isError: true };
    if (!(await usableDef(name, ctx))) return { text: `Không có lệnh "${name}" hoặc quyền hiện tại chưa cho phép.`, isError: true };
    return ai.callTool(name, input, { confirmed: false, mode: ctx.mode, via: ctx.via, ctx });
  };
  ai.register([
    { name: 'socin_find', title: 'Tìm lệnh trong thư viện', access: 'read', annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false }, plugin: 'studio', root: true,
      // tên máy chủ MCP đứng trước: model trên máy chỉ nhận 300 ký tự đầu của mô tả (aicore localTools)
      get description() { return `Tìm lệnh trong Thư viện Socin theo việc cần làm, trả tên lệnh, mô tả và tham số để gọi bằng socin_run. ${mcpNames() ? `Máy chủ MCP: ${mcpNames()}. ` : ''}Plugin có trong thư viện: ${summary() || 'chưa có'}. Lệnh của plugin không nằm sẵn trong danh sách, hãy tìm ở đây trước khi nói là không làm được.`; },
      inputSchema: { type: 'object', properties: { q: { type: 'string', description: 'việc cần làm, ví dụ "xem log vps", "chạy test repo"' }, plugin: { type: 'string', description: 'tuỳ chọn: chỉ tìm trong một plugin (id) hoặc máy chủ MCP (mcp:id)' } } },
      async run(a, ctx = {}) {
        const o = off(); const defs = await usable(ctx, { wait: 5000 });
        const pid = String(a.plugin || '').trim();
        let hits = defs.map((d) => ({ d, p: pluginOf(d.name) })).filter((x) => !pid || (x.p && x.p.id === pid) || mcpKey(x.d.name) === pid);
        if (a.q) hits = hits.map((x) => ({ ...x, s: score(a.q, x.d, x.p) })).filter((x) => x.s > 0).sort((x, y) => y.s - x.s);
        hits = hits.slice(0, pid && !a.q ? 30 : 8);
        if (!hits.length) return `Không thấy lệnh khớp "${a.q || pid}". Plugin đang bật: ${summary() || 'không có'}.${[...o].length ? ` Plugin đang tắt: ${[...o].join(', ')} (bật ở Thư viện).` : ''}`;
        for (const x of hits.slice(0, 3)) gate.touch(x.d.name); // chỉ mở plugin của vài kết quả đầu
        const rows = hits.map(({ d, p }) => ({ name: d.name, title: d.title, plugin: p ? p.id : mcpKey(d.name) || 'lõi', access: d.access, description: String(d.description || '').slice(0, 240), input: d.inputSchema }));
        while (rows.length > 1 && JSON.stringify(rows).length > 12000) rows.pop(); // luôn trả JSON trọn vẹn
        return JSON.stringify(rows, null, 1).slice(0, 20000);
      } },
    { name: 'socin_run', title: 'Gọi lệnh trong thư viện', access: 'edit', inner: true, annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: true }, plugin: 'studio', root: true,
      description: 'Gọi một lệnh trong Thư viện Socin theo tên (lấy từ socin_find), arguments là tham số JSON của lệnh đó. Lệnh lớn vẫn hỏi người dùng như gọi thẳng. Kết quả dài được cắt 4.000 ký tự; đọc tiếp bằng offset.',
      inputSchema: { type: 'object', properties: { name: { type: 'string' }, arguments: { type: 'object' }, offset: { type: 'number', description: 'đọc tiếp kết quả từ ký tự này' } }, required: ['name'] },
      async run(a, ctx) {
        const w = AI.unwrapRun('socin_run', a);
        if (!w.name || w.name === 'socin_run') return { text: 'Thiếu tên lệnh (lấy từ socin_find)', isError: true };
        const r = await callInner(w.name, w.input, ctx);
        return { ...r, text: AI.capText(r.text, w.offset) };
      } },
    { name: 'socin_code', title: 'Chạy mã gọi nhiều lệnh', access: 'edit', inner: true, annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: true }, plugin: 'studio', root: true,
      description: 'Chạy một đoạn JavaScript ngắn trong hộp cát để gọi nhiều lệnh Socin nối nhau, lọc và gộp dữ liệu, rồi chỉ trả kết quả cuối (đỡ token hơn gọi từng lệnh). Trong mã: const r = await socin.ten_lenh({tham_so}) (hoặc socin.call("ten-lenh", {...})), kết quả JSON đã được parse, còn lại là chuỗi; lệnh lỗi thì throw; Promise.all chạy song song; kết thúc bằng return giá trị gọn. Tên lệnh và tham số lấy từ socin_find (trong mã: socin.find("việc cần làm")). Không có mạng, tệp, import, setTimeout. Lệnh cần hỏi người dùng (gửi, xoá, triển khai, tốn phí) không chạy trong này: gọi riêng bằng socin_run. Chưa rõ lệnh trả trường nào thì return thử một mẫu trước, đừng đoán. Ví dụ: const s = await socin.ci_status({}); return s.runs.filter(x => ["failure", "error"].includes(x.state)).map(x => x.repo);',
      inputSchema: { type: 'object', properties: { code: { type: 'string', description: 'thân hàm async JavaScript, kết thúc bằng return' } }, required: ['code'] },
      async run(a, ctx) {
        const extra = {}; const policies = ai.policies();
        const r = await Sandbox.runCode(a.code, { call: async (name, input) => {
          const w = AI.unwrapRun(name, input); if (w) { name = w.name; input = w.input; }
          if (name === 'socin_find') return ai.callTool(name, input, { confirmed: false, mode: ctx.mode, via: ctx.via, ctx });
          const def = await usableDef(name, ctx);
          // Một lần đồng ý cho đoạn mã không thay được lần hỏi của từng lệnh lớn, nên lệnh phải hỏi thì không chạy ở đây.
          if (def && AI.decide(def, policies) === 'ask') return { text: `Lệnh ${name} luôn hỏi người dùng nên không chạy trong socin_code. Gọi riêng bằng socin_run.`, isError: true };
          const x = await callInner(name, input, ctx);
          if (!x.isError) for (const k of ['open', 'meta', 'artifact']) if (x[k]) extra[k] = x[k];
          return x;
        } });
        return { text: Sandbox.report(r), isError: !r.ok, ...extra };
      } },
  ]);

  // ---------- HTTP /api/plugins ----------
  const handler = async (req, res, u) => {
    if (u.pathname !== '/api/plugins' && !u.pathname.startsWith('/api/plugins/')) return false;
    const r = u.pathname.slice(13); const post = req.method === 'POST';
    try {
      if (r === '' && !post) return json(res, 200, { plugins: await list(), cats: CATS }), true;
      if (r === 'toggle' && post) {
        const b = await body(req); const p = plugins.get(String(b.id || '')) || bad('Không thấy plugin', 404);
        const set = off(); if (b.enabled) set.delete(p.id); else { set.add(p.id); lastUse.delete(p.id); } setOff(set);
        return json(res, 200, { ok: true, plugins: await list() }), true;
      }
      if (r === 'reload' && post) { load(); return json(res, 200, { ok: true, plugins: await list() }), true; }
      return json(res, 404, { error: 'not found' }), true;
    } catch (e) { return json(res, e.code === 404 ? 404 : 400, { error: String(e.message || e) }), true; }
  };
  Object.assign(handler, { gate, list, load, plugins: () => plugins, lastUse });
  return handler;
};
module.exports.cleanManifest = cleanManifest;
