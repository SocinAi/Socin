// Lõi bảng "AI tại máy" của Socin Studio (hàm thuần, dùng chung trình duyệt và Node để test):
// - Đọc số đo máy: GPU Apple Silicon qua ioreg (không cần sudo), GPU NVIDIA qua nvidia-smi, RAM macOS qua vm_stat, Linux qua /proc/meminfo, CPU theo chênh lệch os.cpus().
// - Tính tốc độ một lượt Ollama (đọc prompt = prefill, sinh chữ = decode, token/giây) từ dòng cuối có done:true.
// - Gom /api/ps của Ollama: model đang nạp, phần nằm trong bộ nhớ GPU, ngữ cảnh, hết hạn; độ đầy ngữ cảnh của lượt gần nhất.
// - Trạng thái chung (đang trả lời / đã nạp, đang rảnh / chưa nạp / Ollama chưa chạy) và chuỗi điểm cho biểu đồ nhỏ.
(function (root, factory) {
  const m = factory();
  if (typeof module === 'object' && module.exports) module.exports = m; else root.MonitorCore = m;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const HISTORY = 90; // số điểm giữ cho biểu đồ nhỏ (2 giây một điểm = 3 phút)
  const RUNS = 30; // số lượt gần nhất giữ lại
  const GB = 1024 ** 3;
  const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : null; };
  const pct = (a, b) => (num(a) !== null && num(b) ? Math.max(0, Math.min(100, Math.round((a / b) * 100))) : null);
  const round1 = (v) => (v === null || v === undefined || !Number.isFinite(v) ? null : Math.round(v * 10) / 10);

  /** ioreg -r -d 1 -w 0 -c IOAccelerator: tên GPU, số lõi, % dùng, bộ nhớ GPU đang dùng (byte). Không thấy thì null. */
  function parseIoreg(text) {
    const s = String(text || ''); if (!/PerformanceStatistics/.test(s)) return null;
    const pick = (re) => { const m = s.match(re); return m ? m[1] : null; };
    const util = num(pick(/"Device Utilization %"\s*=\s*(\d+)/)) ?? num(pick(/"GPU Activity\(%\)"\s*=\s*(\d+)/));
    const renderer = num(pick(/"Renderer Utilization %"\s*=\s*(\d+)/));
    const inUse = num(pick(/"In use system memory"\s*=\s*(\d+)/));
    const alloc = num(pick(/"Alloc system memory"\s*=\s*(\d+)/));
    const name = pick(/"model"\s*=\s*"([^"]+)"/);
    const cores = num(pick(/"gpu-core-count"\s*=\s*(\d+)/));
    return { kind: 'apple', name: name || 'GPU Apple', cores, util: util ?? renderer, memUsed: inUse, memAlloc: alloc, memTotal: null, unified: true };
  }

  /** nvidia-smi --query-gpu=name,utilization.gpu,memory.used,memory.total --format=csv,noheader,nounits (MiB). Nhiều card thì cộng bộ nhớ, lấy % cao nhất. */
  function parseNvidiaSmi(text) {
    const rows = String(text || '').split(/\r?\n/).map((l) => l.split(',').map((x) => x.trim())).filter((r) => r.length >= 4 && r[0]);
    if (!rows.length) return null;
    const MiB = 1024 ** 2; let used = 0, total = 0, util = 0;
    for (const r of rows) { used += (num(r[2]) || 0) * MiB; total += (num(r[3]) || 0) * MiB; util = Math.max(util, num(r[1]) || 0); }
    return { kind: 'nvidia', name: rows.length > 1 ? `${rows.length} × ${rows[0][0]}` : rows[0][0], cores: null, util, memUsed: used, memAlloc: null, memTotal: total || null, unified: false };
  }

  /** vm_stat của macOS: RAM đang dùng kiểu Activity Monitor (app + wired + nén), byte. */
  function parseVmStat(text, totalBytes) {
    const s = String(text || ''); const ps = num((s.match(/page size of (\d+) bytes/) || [])[1]) || 16384;
    const pages = (label) => num((s.match(new RegExp(label + ':\\s+(\\d+)')) || [])[1]) || 0;
    const anon = pages('Anonymous pages'), purge = pages('Pages purgeable'), wired = pages('Pages wired down'), comp = pages('Pages occupied by compressor');
    const app = anon ? Math.max(0, anon - purge) : pages('Pages active');
    const used = (app + wired + comp) * ps;
    if (!used) return null;
    return { used: totalBytes ? Math.min(used, totalBytes) : used, total: totalBytes || null };
  }

  /** /proc/meminfo: dùng = tổng - MemAvailable. */
  function parseMeminfo(text) {
    const kb = (k) => num((String(text || '').match(new RegExp('^' + k + ':\\s+(\\d+)', 'm')) || [])[1]);
    const t = kb('MemTotal'), a = kb('MemAvailable'); if (!t || a === null) return null;
    return { used: (t - a) * 1024, total: t * 1024 };
  }

  /** os.cpus() hai lần → % CPU cả máy giữa hai lần đo. */
  function cpuTimes(cpus) { let idle = 0, total = 0; for (const c of cpus || []) { const t = c.times || {}; idle += t.idle || 0; total += (t.user || 0) + (t.nice || 0) + (t.sys || 0) + (t.irq || 0) + (t.idle || 0); } return { idle, total }; }
  function cpuPercent(prev, cur) { if (!prev || !cur) return null; const dt = cur.total - prev.total, di = cur.idle - prev.idle; return dt > 0 ? Math.max(0, Math.min(100, Math.round((1 - di / dt) * 100))) : null; }

  /** Dòng cuối của Ollama (done:true): token và tốc độ. Thời lượng Ollama tính bằng nano giây. */
  function runStats(d) {
    if (!d || typeof d !== 'object') return null;
    const ns = (v) => (num(v) || 0) / 1e9;
    const pc = num(d.prompt_eval_count) || 0, ec = num(d.eval_count) || 0;
    const pd = ns(d.prompt_eval_duration), ed = ns(d.eval_duration), ld = ns(d.load_duration), td = ns(d.total_duration);
    if (!pc && !ec && !td) return null;
    return { promptTokens: pc, outTokens: ec, prefillTps: pd > 0 ? round1(pc / pd) : null, decodeTps: ed > 0 ? round1(ec / ed) : null, loadSec: round1(ld), totalSec: round1(td) };
  }

  /** /api/ps → model đang nạp: dung lượng, % nằm trong bộ nhớ GPU, ngữ cảnh, còn bao lâu thì Ollama tự gỡ. */
  function psModels(ps, now = Date.now()) {
    return ((ps && ps.models) || []).map((m) => {
      const size = num(m.size) || 0, vram = num(m.size_vram) || 0; const det = m.details || {};
      const exp = m.expires_at ? Date.parse(m.expires_at) : NaN;
      return { name: String(m.name || m.model || ''), size, vram, gpuPct: size ? pct(vram, size) : null, ctx: num(m.context_length), family: det.family || '', params: det.parameter_size || '', quant: det.quantization_level || '', expiresIn: Number.isFinite(exp) ? Math.max(0, Math.round((exp - now) / 1000)) : null };
    }).filter((m) => m.name);
  }

  /** /api/tags → model đã tải về máy. */
  function tagModels(tags) {
    return ((tags && tags.models) || []).map((m) => { const det = m.details || {}; return { name: String(m.name || m.model || ''), size: num(m.size) || 0, family: det.family || '', params: det.parameter_size || '', quant: det.quantization_level || '', modified: m.modified_at || '' }; }).filter((m) => m.name).sort((a, b) => b.size - a.size);
  }

  /** Độ đầy ngữ cảnh: token lượt gần nhất của model (đọc + sinh) trên ngữ cảnh đang nạp. */
  function contextFill(run, ctx) {
    if (!run || !ctx) return null; const used = (run.promptTokens || 0) + (run.outTokens || 0);
    return { used, ctx, pct: pct(used, ctx) };
  }

  /** Khớp tên model (bỏ đuôi :latest). */
  const same = (a, b) => { const n = (x) => String(x || '').replace(/:latest$/, ''); return !!a && !!b && n(a) === n(b); };

  /** Vai của model theo cấu hình đội model tại máy (roles.json → device). */
  const ROLE_LABEL = { lead: 'Điều phối', clerk: 'Thư ký', worker: 'Thợ' };
  function rolesOf(model, device) { return Object.entries(device || {}).filter(([k, v]) => ROLE_LABEL[k] && same(v, model)).map(([k]) => ROLE_LABEL[k]); }

  /** Trạng thái chung cho thẻ đầu trang. */
  function modelState({ running, loaded, live }) {
    if (!running) return { id: 'off', label: 'Ollama chưa chạy', tone: 'mut' };
    if (live && live.length) return { id: 'gen', label: 'Đang trả lời', tone: 'ok' };
    if (loaded && loaded.length) return { id: 'idle', label: 'Đã nạp, đang rảnh', tone: 'acc' };
    return { id: 'empty', label: 'Chưa nạp model', tone: 'mut' };
  }

  /** Đẩy một điểm vào chuỗi lịch sử (giữ HISTORY điểm). */
  function pushSample(list, s, max = HISTORY) { const out = (Array.isArray(list) ? list : []).concat([s]); return out.length > max ? out.slice(out.length - max) : out; }

  /** Chuỗi điểm → toạ độ polyline cho SVG rộng w, cao h. Giá trị null bỏ qua; max mặc định là giá trị lớn nhất (tối thiểu 1). */
  function sparkPoints(vals, w, h, max) {
    const v = (vals || []).map((x) => (x === null || x === undefined ? null : Number(x)));
    const top = max || Math.max(1, ...v.filter((x) => x !== null));
    if (v.length < 2) return '';
    return v.map((x, i) => (x === null ? null : `${round1((i / (v.length - 1)) * w)},${round1(h - (Math.min(x, top) / top) * (h - 2) - 1)}`)).filter(Boolean).join(' ');
  }

  const fmtGb = (b) => (b === null || b === undefined ? '—' : (b / GB >= 100 ? Math.round(b / GB) : round1(b / GB)) + ' GB');
  const fmtTok = (n) => (n >= 1000 ? round1(n / 1000) + 'k' : String(n || 0));
  const fmtSec = (s) => (s === null || s === undefined ? '—' : s >= 3600 ? Math.round(s / 3600) + ' giờ' : s >= 60 ? Math.round(s / 60) + ' phút' : s + ' giây');
  const okModel = (m) => typeof m === 'string' && /^[a-z0-9][a-z0-9._:/-]{0,120}$/i.test(m);

  return { HISTORY, RUNS, GB, parseIoreg, parseNvidiaSmi, parseVmStat, parseMeminfo, cpuTimes, cpuPercent, runStats, psModels, tagModels, contextFill, same, ROLE_LABEL, rolesOf, modelState, pushSample, sparkPoints, fmtGb, fmtTok, fmtSec, okModel, pct, round1 };
});
