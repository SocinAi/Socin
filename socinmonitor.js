// Bảng "AI tại máy" (Công cụ → AI tại máy, trang /monitor.html): theo dõi model Ollama trên máy đang cài Socin Studio.
// - Trạng thái model (đang trả lời / đã nạp / chưa nạp), tốc độ đọc prompt và sinh chữ (token/giây), GPU, bộ nhớ GPU, CPU, RAM, độ đầy ngữ cảnh.
// - Model đang nạp (/api/ps), model đã tải (/api/tags), lượt gần nhất của Studio; nạp sẵn hoặc gỡ model khỏi bộ nhớ.
// - Số đo máy: Apple Silicon đọc ioreg (không cần sudo), NVIDIA đọc nvidia-smi; không có thì để trống. Lấy mẫu 2 giây một lần,
//   chỉ khi có người đang mở trang (hoặc vừa hỏi qua lệnh local_ai_status) trong 30 giây gần nhất, để máy nghỉ khi không ai xem.
// Học từ màn Monitor của Strata (MIT) và các công cụ macmon/nvtop; mã tự viết, chỉ dùng module có sẵn của Node.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFile } = require('child_process');
const M = require('./public/monitorcore.js');
const AI = require('./public/aicore.js');

const doFetch = (...a) => fetch(...a);
const run = (bin, args, ms = 3000) => new Promise((resolve) => {
  try { execFile(bin, args, { timeout: ms, maxBuffer: 4 * 1024 * 1024, windowsHide: true }, (e, out) => resolve(e ? '' : String(out || ''))); } catch { resolve(''); }
});

module.exports = function socinMonitor({ WS, json, body, ai, exec, platform }) {
  const sh = exec || run; const PLAT = platform || process.platform;
  const ROLES_F = path.join(WS, 'socin-studio', 'roles.json');
  const url = () => (ai && typeof ai.ollamaUrl === 'function' ? ai.ollamaUrl() : 'http://127.0.0.1:11434');
  const remote = () => !AI.isLocalUrl(url());
  let history = []; let prevCpu = M.cpuTimes(os.cpus()); let lastSys = null; let lastWanted = 0; let timer = null; let gpuTool = null;

  async function ojson(p, ms = 2500, init) {
    try { const r = await doFetch(url() + p, { signal: AbortSignal.timeout(ms), ...(init || {}) }); if (!r.ok) return null; return await r.json(); } catch { return null; }
  }

  /** GPU: Apple qua ioreg, máy khác thử nvidia-smi. Không dò lại công cụ không có. */
  async function gpu() {
    if (PLAT === 'darwin') return M.parseIoreg(await sh('ioreg', ['-r', '-d', '1', '-w', '0', '-c', 'IOAccelerator']));
    if (gpuTool === false) return null;
    const g = M.parseNvidiaSmi(await sh('nvidia-smi', ['--query-gpu=name,utilization.gpu,memory.used,memory.total', '--format=csv,noheader,nounits']));
    gpuTool = !!g; return g;
  }
  async function ram() {
    const total = os.totalmem();
    if (PLAT === 'darwin') { const v = M.parseVmStat(await sh('vm_stat', []), total); if (v) return v; }
    if (PLAT === 'linux') { try { const v = M.parseMeminfo(fs.readFileSync('/proc/meminfo', 'utf8')); if (v) return v; } catch {} }
    return { used: total - os.freemem(), total };
  }
  async function sample() {
    const cur = M.cpuTimes(os.cpus()); const cpu = M.cpuPercent(prevCpu, cur); prevCpu = cur;
    const [g, r] = await Promise.all([gpu(), ram()]);
    if (g && g.unified && !g.memTotal) g.memTotal = r.total; // Apple: bộ nhớ chung, GPU dùng chung RAM
    const act = ai && ai.llmActivity ? ai.llmActivity() : { live: [], runs: [] };
    const liveTps = act.live.map((l) => l.decodeTps).filter((x) => x);
    lastSys = { at: Date.now(), cpu, gpu: g, ram: r };
    history = M.pushSample(history, { t: lastSys.at, cpu, gpu: g ? g.util : null, gpuMem: g ? g.memUsed : null, ram: r.used, tps: liveTps.length ? Math.max(...liveTps) : 0 });
    return lastSys;
  }
  /** Lấy mẫu đều khi có người xem; 30 giây không ai hỏi thì dừng. */
  function want() {
    lastWanted = Date.now();
    if (timer) return;
    timer = setInterval(() => { if (Date.now() - lastWanted > 30000) { clearInterval(timer); timer = null; return; } sample().catch(() => {}); }, 2000);
    if (timer.unref) timer.unref();
  }

  async function state() {
    want();
    const sys = lastSys && Date.now() - lastSys.at < 2500 ? lastSys : await sample();
    const [ver, ps, tags] = await Promise.all([ojson('/api/version'), ojson('/api/ps'), ojson('/api/tags')]);
    const running = !!(ver || ps || tags);
    const loaded = M.psModels(ps); const installed = M.tagModels(tags);
    let device = {}; try { device = (JSON.parse(fs.readFileSync(ROLES_F, 'utf8')) || {}).device || {}; } catch {}
    const act = ai && ai.llmActivity ? ai.llmActivity() : { live: [], runs: [] };
    for (const m of loaded) {
      m.roles = M.rolesOf(m.name, device);
      const r = act.runs.find((x) => M.same(x.model, m.name) && x.ok);
      m.fill = M.contextFill(r, m.ctx);
    }
    for (const m of installed) { m.roles = M.rolesOf(m.name, device); m.loaded = loaded.some((x) => M.same(x.name, m.name)); }
    const machine = ai && ai.machine ? ai.machine() : null;
    const cpus = os.cpus();
    return {
      at: Date.now(), state: M.modelState({ running, loaded, live: act.live }),
      ollama: { url: url(), remote: remote(), running, version: ver && ver.version ? String(ver.version) : '' },
      machine: { host: os.hostname().replace(/\.local$/i, ''), platform: PLAT, arch: os.arch(), cpuName: (cpus[0] && cpus[0].model || '').trim(), cores: cpus.length, ...(machine || {}) },
      sys, history, loaded, installed, live: act.live, runs: act.runs,
      roles: Object.fromEntries(Object.entries(device).filter(([k]) => M.ROLE_LABEL[k])),
    };
  }

  /** Nạp sẵn (keep_alive) hoặc gỡ model khỏi bộ nhớ (keep_alive 0). Ollama chỉ trên máy này hoặc địa chỉ đã chỉnh trong nút Model. */
  async function keep(model, keepAlive) {
    if (!M.okModel(model)) { const e = new Error('Tên model không hợp lệ'); e.code = 400; throw e; }
    const r = await doFetch(url() + '/api/generate', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ model, keep_alive: keepAlive, stream: false }), signal: AbortSignal.timeout(keepAlive === 0 ? 15000 : 600000) }).catch((e) => ({ ok: false, status: 0, json: async () => ({ error: e.message }) }));
    if (!r.ok) { const d = await r.json().catch(() => ({})); const e = new Error(d.error || `Ollama trả về ${r.status || 'lỗi kết nối'}`); e.code = 502; throw e; }
    return { ok: true };
  }

  if (ai && typeof ai.register === 'function') ai.register([
    { name: 'local_ai_status', title: 'Trạng thái AI tại máy', access: 'read', annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false }, plugin: 'shub',
      description: 'Xem AI chạy tại máy (Ollama): model nào đang nạp, vai (Thợ/Thư ký), phần nằm trong bộ nhớ GPU, ngữ cảnh, tốc độ token/giây các lượt gần nhất, GPU/CPU/RAM đang dùng. Dùng khi người dùng hỏi máy có chạy nổi model không, vì sao chậm, model nào đang chiếm bộ nhớ.',
      inputSchema: { type: 'object', properties: {}, additionalProperties: false },
      async run() {
        const s = await state(); const g = s.sys.gpu;
        return { text: JSON.stringify({
          trangThai: s.state.label, ollama: s.ollama.running ? `chạy ${s.ollama.version || ''} ở ${s.ollama.url}` : `chưa chạy (${s.ollama.url})`,
          may: `${s.machine.host} · ${s.machine.cpuName} · ${s.machine.cores} lõi · RAM ${M.fmtGb(s.sys.ram.used)}/${M.fmtGb(s.sys.ram.total)}`,
          gpu: g ? `${g.name}: ${g.util ?? '?'}% · bộ nhớ ${M.fmtGb(g.memUsed)}${g.memTotal ? '/' + M.fmtGb(g.memTotal) : ''}${g.unified ? ' (bộ nhớ chung)' : ''}` : 'không đọc được',
          cpu: s.sys.cpu === null ? '?' : s.sys.cpu + '%',
          dangNap: s.loaded.map((m) => ({ model: m.name, vai: m.roles.join(', ') || undefined, dungLuong: M.fmtGb(m.size), trongGpu: m.gpuPct === null ? '?' : m.gpuPct + '%', ngucanh: m.ctx || undefined, conLai: M.fmtSec(m.expiresIn) })),
          dangTraLoi: s.live.map((l) => ({ model: l.model, tu: l.source, token: l.tokens, tokS: l.decodeTps })),
          luotGanDay: s.runs.slice(0, 8).map((r) => ({ model: r.model, tu: r.source, docPrompt: r.promptTokens, sinh: r.outTokens, prefillTokS: r.prefillTps, decodeTokS: r.decodeTps, giay: r.totalSec })),
          daTai: s.installed.map((m) => `${m.name} (${M.fmtGb(m.size)})`).slice(0, 30),
        }, null, 1), open: { id: 'monitor', name: 'AI tại máy', type: 'internal' } };
      } },
  ]);

  const handler = async (req, res, u) => {
    if (!u.pathname.startsWith('/api/monitor/')) return false;
    const r = u.pathname.slice(13); const post = req.method === 'POST';
    try {
      if (r === 'state' && !post) return json(res, 200, await state()), true;
      if ((r === 'unload' || r === 'load') && post) {
        const b = await body(req); await keep(String(b.model || ''), r === 'unload' ? 0 : '30m');
        return json(res, 200, await state()), true;
      }
      return json(res, 404, { error: 'not found' }), true;
    } catch (e) { return json(res, [400, 502].includes(e.code) ? e.code : 400, { error: String(e.message || e) }), true; }
  };
  handler.state = state; handler.sample = sample;
  handler.stop = () => { if (timer) clearInterval(timer); timer = null; };
  return handler;
};
module.exports.core = M;
