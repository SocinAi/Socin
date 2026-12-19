// Test bảng "AI tại máy" (socinmonitor.js + public/monitorcore.js): đọc số đo GPU/RAM/CPU, tốc độ lượt Ollama, gom /api/ps,
// trạng thái, nạp/gỡ model, lệnh local_ai_status, lượt đang chạy của llmChat, và server.js/studionav nối đúng. Ollama giả lập, không cần mạng.
const http = require('http'); const fs = require('fs'); const os = require('os'); const path = require('path');
const M = require('./public/monitorcore.js');
let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : (fail++, console.log('FAIL', m)); if (c) console.log('ok  ', m); };
const GB = 1024 ** 3;

// ---------- lõi ----------
{
  const io = `+-o AGXAcceleratorG16X  <class AGXAcceleratorG16X>
    {
      "model" = "Apple M5 Ultra"
      "gpu-core-count" = 64
      "PerformanceStatistics" = {"In use system memory"=25769803776,"Tiler Utilization %"=40,"Alloc system memory"=30064771072,"Renderer Utilization %"=97,"Device Utilization %"=99}
    }`;
  const g = M.parseIoreg(io);
  ok(g && g.kind === 'apple' && g.name === 'Apple M5 Ultra' && g.cores === 64 && g.util === 99 && g.memUsed === 24 * GB && g.unified, 'ioreg: tên, số lõi, % dùng, bộ nhớ GPU Apple');
  ok(M.parseIoreg('không có gì') === null, 'ioreg không có số đo thì null');
  const n = M.parseNvidiaSmi('NVIDIA GeForce RTX 4060, 99, 7680, 8188\n');
  ok(n && n.name === 'NVIDIA GeForce RTX 4060' && n.util === 99 && n.memUsed === 7680 * 1024 ** 2 && n.memTotal === 8188 * 1024 ** 2, 'nvidia-smi: tên, %, VRAM dùng/tổng');
  const n2 = M.parseNvidiaSmi('RTX 5090, 20, 1000, 32000\nRTX 5090, 80, 3000, 32000');
  ok(n2.name === '2 × RTX 5090' && n2.util === 80 && n2.memTotal === 64000 * 1024 ** 2, 'nhiều card: cộng bộ nhớ, lấy % cao nhất');
  ok(M.parseNvidiaSmi('') === null, 'không có nvidia-smi thì null');
  const vm = `Mach Virtual Memory Statistics: (page size of 16384 bytes)
Pages free:                               100000.
Pages active:                            2000000.
Pages wired down:                         500000.
Pages purgeable:                          100000.
Anonymous pages:                         1600000.
Pages occupied by compressor:             100000.`;
  const r = M.parseVmStat(vm, 96 * GB);
  ok(r && r.used === (1500000 + 500000 + 100000) * 16384 && r.total === 96 * GB, 'vm_stat: RAM dùng = app + wired + nén');
  const mi = M.parseMeminfo('MemTotal:       32000000 kB\nMemFree:  1000 kB\nMemAvailable:    3000000 kB\n');
  ok(mi.used === 29000000 * 1024 && mi.total === 32000000 * 1024, '/proc/meminfo: dùng = tổng - MemAvailable');
  const a = M.cpuTimes([{ times: { user: 100, nice: 0, sys: 50, irq: 0, idle: 850 } }]);
  const b = M.cpuTimes([{ times: { user: 400, nice: 0, sys: 140, irq: 0, idle: 1460 } }]);
  ok(M.cpuPercent(a, b) === 39, 'CPU %: theo chênh lệch hai lần đo');
  const s = M.runStats({ done: true, prompt_eval_count: 1698, prompt_eval_duration: 1e9, eval_count: 184, eval_duration: 1.5049e9, load_duration: 2e8, total_duration: 2.8e9 });
  ok(s.prefillTps === 1698 && s.decodeTps === 122.3 && s.outTokens === 184 && s.totalSec === 2.8 && s.loadSec === 0.2, 'tốc độ: đọc prompt, sinh chữ token/giây từ dòng done');
  ok(M.runStats({}) === null && M.runStats(null) === null, 'không có số đo thì null');
  const ps = M.psModels({ models: [{ name: 'qwen3.6:35b-a3b-coding', size: 24 * GB, size_vram: 24 * GB, context_length: 65536, expires_at: new Date(Date.now() + 600000).toISOString(), details: { parameter_size: '35B', quantization_level: 'Q4_K_M', family: 'qwen3moe' } }, { name: 'x', size: 10, size_vram: 5 }] });
  ok(ps[0].gpuPct === 100 && ps[0].ctx === 65536 && ps[0].params === '35B' && ps[0].expiresIn > 590 && ps[1].gpuPct === 50, '/api/ps: % trong GPU, ngữ cảnh, còn bao lâu tự gỡ');
  ok(M.tagModels({ models: [{ name: 'a', size: 1 }, { name: 'b', size: 5 }] })[0].name === 'b', '/api/tags: xếp model lớn trước');
  ok(M.contextFill({ promptTokens: 60000, outTokens: 4000 }, 128000).pct === 50 && M.contextFill(null, 10) === null, 'độ đầy ngữ cảnh lượt gần nhất');
  ok(M.same('qwen3.5:4b', 'qwen3.5:4b') && M.same('llama', 'llama:latest') && !M.same('a', 'b'), 'khớp tên model (bỏ :latest)');
  ok(M.rolesOf('qwen3.6:27b-coding', { worker: 'qwen3.6:27b-coding', clerk: 'qwen3.6:35b', x: 'qwen3.6:27b-coding' }).join() === 'Thợ', 'vai của model theo đội model tại máy (bỏ khoá lạ)');
  ok(M.rolesOf('m', { worker: 'm', clerk: 'm:latest' }).join() === 'Thợ,Thư ký', 'một model nhiều vai');
  ok(M.modelState({ running: false }).id === 'off' && M.modelState({ running: true, loaded: [], live: [] }).id === 'empty' && M.modelState({ running: true, loaded: [{}], live: [] }).id === 'idle' && M.modelState({ running: true, loaded: [], live: [{}] }).id === 'gen', 'trạng thái: tắt / chưa nạp / rảnh / đang trả lời');
  let h = []; for (let i = 0; i < 100; i++) h = M.pushSample(h, { i }); ok(h.length === M.HISTORY && h[0].i === 10, 'lịch sử giữ đúng số điểm');
  const pts = M.sparkPoints([0, 50, 100], 200, 36, 100).split(' ');
  ok(pts.length === 3 && pts[0] === '0,35' && pts[2] === '200,1', 'biểu đồ nhỏ: toạ độ đúng khung');
  ok(M.sparkPoints([1], 10, 10) === '', 'một điểm thì chưa vẽ');
  ok(M.okModel('qwen3.6:35b-a3b-coding') && M.okModel('hf.co/user/model:Q4') && !M.okModel('a b') && !M.okModel('-x') && !M.okModel(''), 'tên model hợp lệ');
  ok(M.fmtGb(24 * GB) === '24 GB' && M.fmtTok(64000) === '64k' && M.fmtSec(600) === '10 phút', 'định dạng GB, token, thời gian');
}

// ---------- module với Ollama giả ----------
(async () => {
  const calls = [];
  const fake = http.createServer((req, res) => {
    let b = ''; req.on('data', (d) => { b += d; }); req.on('end', () => {
      calls.push({ url: req.url, body: b });
      res.setHeader('content-type', 'application/json');
      if (req.url === '/api/version') return res.end(JSON.stringify({ version: '0.40.21' }));
      if (req.url === '/api/ps') return res.end(JSON.stringify({ models: [{ name: 'qwen3.6:27b-coding', size: 20 * GB, size_vram: 20 * GB, context_length: 65536, expires_at: new Date(Date.now() + 1800000).toISOString(), details: { parameter_size: '27B' } }] }));
      if (req.url === '/api/tags') return res.end(JSON.stringify({ models: [{ name: 'qwen3.6:27b-coding', size: 20 * GB }, { name: 'bge-m3:latest', size: GB }] }));
      if (req.url === '/api/generate') { const j = JSON.parse(b); if (j.model === 'khong-co') { res.statusCode = 404; return res.end(JSON.stringify({ error: "model 'khong-co' not found" })); } return res.end(JSON.stringify({ done: true })); }
      res.statusCode = 404; res.end('{}');
    });
  });
  await new Promise((r) => fake.listen(0, '127.0.0.1', r));
  const OURL = `http://127.0.0.1:${fake.address().port}`;
  const WS = fs.mkdtempSync(path.join(os.tmpdir(), 'mon-')); fs.mkdirSync(path.join(WS, 'socin-studio'));
  fs.writeFileSync(path.join(WS, 'socin-studio', 'roles.json'), JSON.stringify({ device: { worker: 'qwen3.6:27b-coding', clerk: 'qwen3.6:35b-a3b-coding' } }));
  const reg = []; const runs = [{ model: 'qwen3.6:27b-coding', source: 'Thợ', ok: true, promptTokens: 30000, outTokens: 2768, prefillTps: 900, decodeTps: 55.2, totalSec: 80, at: Date.now() }];
  const ai = { register: (d) => reg.push(...d), ollamaUrl: () => OURL, machine: () => ({ ramGb: 96, profile: { label: 'Máy trạm lớn (64 GB+)' }, numCtx: 65536, toolsMax: 80 }), llmActivity: () => ({ live: [{ model: 'qwen3.6:27b-coding', source: 'Thợ', tokens: 120, decodeTps: 60.1 }], runs }) };
  const io = '"model" = "Apple M5 Ultra"\n"PerformanceStatistics" = {"In use system memory"=21474836480,"Device Utilization %"=88}';
  const exec = async (bin) => (bin === 'ioreg' ? io : bin === 'vm_stat' ? 'page size of 16384 bytes\nPages wired down: 1000.\nAnonymous pages: 2000.\n' : '');
  const res = () => { const r = { code: 0, data: null, writeHead(c) { r.code = c; }, end(s) { r.data = JSON.parse(s); } }; return r; };
  const json = (r, c, o) => { r.writeHead(c); r.end(JSON.stringify(o)); };
  let next = {}; const body = async () => next;
  const mon = require('./socinmonitor.js')({ WS, json, body, ai, exec, platform: 'darwin' });
  const call = async (p, b) => { next = b || {}; const r = res(); const handled = await mon({ method: b ? 'POST' : 'GET' }, r, new URL('http://x' + p)); return handled ? r : null; };

  const st = (await call('/api/monitor/state')).data;
  ok(st.state.id === 'gen' && st.ollama.running && st.ollama.version === '0.40.21' && !st.ollama.remote, 'trạng thái: đang trả lời, Ollama chạy, đúng bản');
  ok(st.sys.gpu && st.sys.gpu.util === 88 && st.sys.gpu.memUsed === 20 * GB && st.sys.gpu.memTotal === os.totalmem(), 'GPU Apple: % dùng, bộ nhớ chung lấy tổng RAM');
  ok(st.sys.ram.used === 3000 * 16384, 'RAM macOS đọc từ vm_stat');
  ok(st.loaded.length === 1 && st.loaded[0].roles.join() === 'Thợ' && st.loaded[0].fill.used === 32768 && st.loaded[0].fill.pct === 50, 'model đang nạp: vai Thợ, độ đầy ngữ cảnh 50% từ lượt gần nhất');
  ok(st.installed.length === 2 && st.installed[0].loaded && !st.installed[1].loaded, 'model đã tải: đánh dấu model đang nạp');
  ok(st.roles.worker === 'qwen3.6:27b-coding' && st.history.length >= 1 && st.history[st.history.length - 1].tps === 60.1, 'đội model + lịch sử có tốc độ lượt đang chạy');
  ok(st.machine.cores === os.cpus().length && st.machine.numCtx === 65536, 'thông tin máy + hồ sơ máy');

  let r = await call('/api/monitor/unload', { model: 'qwen3.6:27b-coding' });
  const g = calls.filter((c) => c.url === '/api/generate').pop();
  ok(r.code === 200 && JSON.parse(g.body).keep_alive === 0, 'gỡ model: gửi keep_alive 0 cho Ollama');
  r = await call('/api/monitor/load', { model: 'bge-m3:latest' });
  ok(r.code === 200 && JSON.parse(calls.filter((c) => c.url === '/api/generate').pop().body).keep_alive === '30m', 'nạp sẵn: keep_alive 30 phút');
  r = await call('/api/monitor/unload', { model: 'a; rm -rf /' });
  ok(r.code === 400, 'tên model lạ bị chặn');
  r = await call('/api/monitor/load', { model: 'khong-co' });
  ok(r.code === 502 && /not found/.test(r.data.error), 'Ollama báo lỗi thì trả lỗi rõ');
  ok((await call('/api/khac')) === null, 'đường khác không phải của bảng');

  const tool = reg.find((t) => t.name === 'local_ai_status');
  ok(tool && tool.access === 'read' && tool.annotations.readOnlyHint && !tool.annotations.openWorldHint, 'lệnh local_ai_status chỉ đọc, không ra ngoài');
  const out = await tool.run({}); const j = JSON.parse(out.text);
  ok(j.trangThai === 'Đang trả lời' && j.dangNap[0].vai === 'Thợ' && j.luotGanDay[0].decodeTokS === 55.2 && /Apple M5 Ultra: 88%/.test(j.gpu), 'local_ai_status trả model đang nạp, vai, tốc độ, GPU');
  mon.stop();

  // Ollama tắt + máy không có GPU đọc được
  const ai2 = { ...ai, ollamaUrl: () => 'http://127.0.0.1:1', llmActivity: () => ({ live: [], runs: [] }) };
  const mon2 = require('./socinmonitor.js')({ WS, json, body, ai: ai2, exec: async () => '', platform: 'linux' });
  const s2 = await mon2.state(); mon2.stop();
  ok(s2.state.id === 'off' && s2.sys.gpu === null && s2.sys.ram.total === os.totalmem() && s2.loaded.length === 0, 'Ollama tắt, không GPU: vẫn trả số đo máy');
  const mon3 = require('./socinmonitor.js')({ WS, json, body, ai: { ...ai2, ollamaUrl: () => 'http://mac-studio:11434' }, exec: async () => '', platform: 'linux' });
  ok((await mon3.state()).ollama.remote === true, 'Ollama ở máy khác: báo remote'); mon3.stop();

  // ---------- llmChat ghi lượt đang chạy + số đo ----------
  const chatSrv = http.createServer((req, res) => {
    let b = ''; req.on('data', (d) => { b += d; }); req.on('end', () => {
      if (req.url === '/api/tags') { res.setHeader('content-type', 'application/json'); return res.end(JSON.stringify({ models: [{ name: 'm:1' }] })); }
      if (req.url === '/api/chat') {
        const j = JSON.parse(b);
        if (j.stream) { res.write(JSON.stringify({ message: { content: 'Xin ' } }) + '\n'); setTimeout(() => { res.write(JSON.stringify({ message: { content: 'chào' } }) + '\n'); res.end(JSON.stringify({ done: true, message: { content: '' }, prompt_eval_count: 500, prompt_eval_duration: 5e8, eval_count: 2, eval_duration: 4e7, total_duration: 6e8 }) + '\n'); }, 150); return; }
        res.setHeader('content-type', 'application/json'); return res.end(JSON.stringify({ done: true, message: { content: 'ok' }, prompt_eval_count: 100, prompt_eval_duration: 1e8, eval_count: 10, eval_duration: 2e8, total_duration: 4e8 }));
      }
      res.statusCode = 404; res.end('{}');
    });
  });
  await new Promise((r2) => chatSrv.listen(0, '127.0.0.1', r2));
  const WS2 = fs.mkdtempSync(path.join(os.tmpdir(), 'monai-')); fs.mkdirSync(path.join(WS2, 'socin-studio'));
  fs.writeFileSync(path.join(WS2, 'socin-studio', 'llm.json'), JSON.stringify({ url: `http://127.0.0.1:${chatSrv.address().port}`, model: 'm:1', mode: 'local' }));
  const sai = require('./socinai')({ WS: WS2, cfg: { port: 1 }, json, body, ROOT: __dirname });
  const p = sai.llmChat([{ role: 'user', content: [{ type: 'text', text: 'chào' }] }], [], '', '', () => {}, undefined, undefined, { system: 'x', source: 'Thử' });
  await new Promise((r2) => setTimeout(r2, 80));
  const mid = sai.llmActivity();
  ok(mid.live.length === 1 && mid.live[0].source === 'Thử' && mid.live[0].model === 'm:1', 'llmChat: đang chạy hiện trong lượt đang trả lời (không lưu nội dung)');
  const rr = await p;
  const act = sai.llmActivity();
  ok(rr.ok && act.live.length === 0 && act.runs[0].prefillTps === 1000 && act.runs[0].decodeTps === 50 && act.runs[0].ok, 'llmChat stream: xong thì ghi tốc độ đọc/sinh');
  await sai.llmChat([{ role: 'user', content: [{ type: 'text', text: 'x' }] }], [], '', 'code', undefined, undefined, undefined, { system: 'x' });
  const a2 = sai.llmActivity();
  ok(a2.runs[0].source === 'Socin Code' && a2.runs[0].decodeTps === 50 && a2.runs.length === 2 && !('content' in a2.runs[0]), 'llmChat không stream: ghi số đo, nguồn mặc định theo profile');
  chatSrv.close(); fake.close();

  // ---------- nối vào Studio ----------
  const srv = fs.readFileSync(path.join(__dirname, 'server.js'), 'utf8');
  ok(/require\('\.\/socinmonitor'\)/.test(srv) && /monitorHandle\(req, res, u\)/.test(srv) && /id: 'monitor'.*\/monitor\.html/.test(srv), 'server.js nạp module, chuyển yêu cầu, có ứng dụng AI tại máy');
  const nav = fs.readFileSync(path.join(__dirname, 'public', 'studionav.js'), 'utf8');
  ok(/\['monitor', 'AI tại máy', null, '\/monitor\.html', 'monitor'\]/.test(nav), 'thanh trái: Công cụ → AI tại máy');
  const html = fs.readFileSync(path.join(__dirname, 'public', 'monitor.html'), 'utf8');
  ok(/data-page="monitor"/.test(html) && /studionav\.js/.test(html) && /monitorcore\.js/.test(html) && /monitorui\.js/.test(html), 'trang monitor.html nạp thanh trái và mã giao diện');

  console.log(`\n${pass} đạt, ${fail} lỗi`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
