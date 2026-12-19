// Trang "AI tại máy" (/monitor.html): đọc /api/monitor/state 2 giây một lần (tạm dừng khi tab ẩn), vẽ thẻ Tổng quan và bảng Chi tiết.
(() => {
'use strict';
const M = window.MonitorCore;
const $ = (id) => document.getElementById(id);
const root = $('root');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const dash = (v, suf = '') => (v === null || v === undefined || v === '' ? '—' : v + suf);
let tab = 'overview'; let st = null; let busy = ''; let err = ''; let timer = null;

async function api(p, b) {
  const r = await fetch(p, b ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) } : {});
  const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || 'Lỗi ' + r.status); return d;
}
async function load() {
  try { st = await api('/api/monitor/state'); err = ''; } catch (e) { err = e.message; }
  render();
}
function loop() { clearTimeout(timer); timer = setTimeout(async () => { if (!document.hidden) await load(); loop(); }, 2000); }
document.addEventListener('visibilitychange', () => { if (!document.hidden) load(); });

function spark(vals, max) {
  const w = 200, h = 36; const pts = M.sparkPoints(vals, w, h, max);
  if (!pts) return `<svg class="spark" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true"></svg>`;
  const first = pts.split(' ')[0].split(',')[0], last = pts.split(' ').pop().split(',')[0];
  return `<svg class="spark" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true"><polygon class="ar" points="${first},${h} ${pts} ${last},${h}"/><polyline class="ln" points="${pts}" vector-effect="non-scaling-stroke"/></svg>`;
}
const bar = (p, cls = '') => `<div class="mbar ${cls}"><b style="width:${Math.max(0, Math.min(100, p || 0))}%"></b></div>`;
const roleTags = (roles) => (roles || []).map((r) => `<span class="tag role">${esc(r)}</span>`).join('');

function stateCard(s) {
  const live = s.live[0]; const top = s.loaded[0];
  let line = '', right = '', p = 0, extra = '';
  if (s.state.id === 'off') {
    line = s.ollama.remote ? `Không tới được Ollama ở ${esc(s.ollama.url)}` : 'Ollama chưa chạy trên máy này';
    extra = s.ollama.remote ? '' : `<button type="button" class="sm" data-act="start" ${busy ? 'disabled' : ''}>${busy === 'start' ? 'Đang bật…' : 'Bật Ollama'}</button>`;
  } else if (live) {
    const fill = top && top.fill ? top.fill.pct : top && top.ctx ? M.pct(live.tokens, top.ctx) : null; // thanh = độ đầy ngữ cảnh
    line = live.waitingFirst ? `Đang đọc prompt · ${esc(live.source)}` : `Đang trả lời · ${esc(live.source)}`;
    right = `${M.fmtTok(live.tokens)} token${live.decodeTps ? ' · ' + live.decodeTps + ' tok/s' : ''}`; p = fill || 4;
    if (s.live.length > 1) extra = `<span class="mmut">+${s.live.length - 1} lượt khác đang chạy</span>`;
  } else if (top) {
    const nm = (m) => `${esc(m.name)}${m.roles.length ? ' (' + esc(m.roles.join(', ')) + ')' : ''}`;
    line = s.loaded.length > 1 ? `${s.loaded.length} model nằm sẵn trong bộ nhớ: ${s.loaded.map(nm).join(', ')}` : `${nm(top)} nằm sẵn trong bộ nhớ`;
    right = top.expiresIn !== null ? `tự gỡ sau ${M.fmtSec(top.expiresIn)}` : ''; p = 0;
  } else line = 'Chưa có model nào trong bộ nhớ. Model nạp khi có câu hỏi đầu tiên, hoặc bấm Nạp ở thẻ Chi tiết.';
  return `<section class="mcard"><div class="mrow sp"><div class="mrow"><h3>Trạng thái model</h3><span class="badge ${s.state.tone}"><i></i>${esc(s.state.label)}</span></div>${extra}</div>
    <div class="mrow sp" style="margin-top:12px;font-size:13px"><span>${line}</span><span class="mmut">${esc(right)}</span></div>${bar(p)}
    ${s.ollama.remote ? `<div class="mwarn">Ollama đang chạy ở máy khác (${esc(s.ollama.url)}): số GPU/CPU/RAM bên dưới là của máy đang mở Studio, không phải máy chạy model.</div>` : ''}</section>`;
}

function metrics(s) {
  const h = s.history || []; const g = s.sys.gpu; const ram = s.sys.ram;
  const live = s.live.find((l) => l.decodeTps); const last = s.runs.find((r) => r.ok && r.decodeTps);
  const tps = live ? live.decodeTps : last ? last.decodeTps : null;
  const speed = `<section class="mcard metric"><div class="hd"><span>Tốc độ</span><span>${live ? 'Đang đo' : last ? 'Lượt gần nhất' : 'Chưa có lượt'}</span></div>
    <div class="big"><div><span class="v">${dash(tps)}</span><span class="u">tok/s</span><div class="sub">Sinh chữ</div></div>
    <div><span class="v">${last && last.prefillTps ? Math.round(last.prefillTps).toLocaleString('vi') : '—'}</span><span class="u">tok/s</span><div class="sub">Đọc prompt</div></div></div>
    ${spark(h.map((x) => x.tps))}</section>`;
  const gpu = `<section class="mcard metric"><div class="hd"><span>GPU</span><span>${g ? 'Đo thật' : 'Không đọc được'}</span></div>
    <div class="big"><div><span class="v">${g ? dash(g.util) : '—'}</span><span class="u">%</span><div class="sub" title="${esc(g ? g.name : '')}">${g ? esc(g.name) + (g.cores ? ` · ${g.cores} lõi` : '') : 'Máy không có ioreg / nvidia-smi'}</div></div></div>
    ${spark(h.map((x) => x.gpu), 100)}</section>`;
  const vramSum = s.loaded.reduce((a, m) => a + m.vram, 0);
  const memTotal = g && g.memTotal; const memUsed = g && g.memUsed !== null ? g.memUsed : null;
  const vram = `<section class="mcard metric"><div class="hd"><span>${g && g.unified ? 'Bộ nhớ GPU (chung)' : 'VRAM'}</span><span>${memUsed !== null ? 'Đo thật' : 'Theo Ollama'}</span></div>
    <div class="big"><div><span class="v">${memUsed !== null ? M.round1(memUsed / M.GB) : M.round1(vramSum / M.GB)}</span><span class="u">${memTotal ? '/ ' + M.fmtGb(memTotal) : 'GB'}</span>
    <div class="sub" title="Số to: bộ nhớ GPU đang dùng thật (ioreg/nvidia-smi). Dòng này: Ollama báo dành cho model (gồm cả phần giữ chỗ ngữ cảnh), nên có thể lớn hơn.">${s.loaded.length ? `Ollama dành cho model ${M.fmtGb(vramSum)} · ${s.loaded.length} model` : 'Chưa nạp model'}</div></div></div>
    ${spark(h.map((x) => x.gpuMem), memTotal || undefined)}</section>`;
  const cpu = `<section class="mcard metric"><div class="hd"><span>CPU</span><span>Đo thật</span></div>
    <div class="big"><div><span class="v">${dash(s.sys.cpu)}</span><span class="u">%</span><div class="sub" title="${esc(s.machine.cpuName)}">${esc(s.machine.cpuName)} · ${s.machine.cores} lõi</div></div></div>
    ${spark(h.map((x) => x.cpu), 100)}</section>`;
  void ram;
  return `<div class="mgrid">${speed}${gpu}${vram}${cpu}</div>`;
}

function ctxCard(s) {
  const m = s.loaded.find((x) => x.fill) || s.loaded[0]; const f = m && m.fill;
  const p = f ? f.pct : 0; const R = 52, C = 2 * Math.PI * R;
  const donut = `<div class="donut"><svg width="130" height="130" viewBox="0 0 130 130" aria-hidden="true"><circle cx="65" cy="65" r="${R}" fill="none" stroke="var(--soft2)" stroke-width="12"/><circle cx="65" cy="65" r="${R}" fill="none" stroke="var(--ok)" stroke-width="12" stroke-linecap="round" stroke-dasharray="${(C * p) / 100} ${C}"/></svg>
    <div class="c"><b>${f ? p + '%' : '—'}</b><span>${f ? `${M.fmtTok(f.used)} / ${M.fmtTok(f.ctx)}` : m && m.ctx ? `ngữ cảnh ${M.fmtTok(m.ctx)}` : 'chưa có lượt'}</span></div></div>`;
  const ram = s.sys.ram; const sumSize = s.loaded.reduce((a, x) => a + x.size, 0), sumV = s.loaded.reduce((a, x) => a + x.vram, 0);
  const gp = sumSize ? M.pct(sumV, sumSize) : null; const rp = M.pct(ram.used, ram.total);
  const lines = [
    `<div class="mline"><div class="mrow sp"><span>Model nằm trong bộ nhớ GPU</span><span>${sumSize ? `${M.fmtGb(sumV)} / ${M.fmtGb(sumSize)} · ${gp}%` : '—'}</span></div>${bar(gp, gp !== null && gp < 100 ? 'warn' : '')}</div>`,
    `<div class="mline"><div class="mrow sp"><span>RAM hệ thống</span><span>${M.fmtGb(ram.used)} / ${M.fmtGb(ram.total)}</span></div>${bar(rp, rp > 90 ? 'warn' : 'acc')}</div>`,
  ];
  const note = gp !== null && gp < 100 ? '<div class="mwarn">Một phần model chạy bằng CPU nên chậm hơn. Giảm ngữ cảnh hoặc dùng bản model nhỏ hơn.</div>' : '';
  return `<section class="mcard"><h3>Độ đầy ngữ cảnh${m ? ` <span class="mmut" style="font-weight:500">· ${esc(m.name)}</span>` : ''}</h3><div class="ctxcard" style="margin-top:14px">${donut}<div>${lines.join('')}${note}</div></div></section>`;
}

function detail(s) {
  const loaded = s.loaded.length ? `<table class="mt"><thead><tr><th>Model</th><th>Dung lượng</th><th>Trong GPU</th><th>Ngữ cảnh</th><th>Lượt gần nhất</th><th>Tự gỡ sau</th><th></th></tr></thead><tbody>${s.loaded.map((m) => `<tr>
    <td><b>${esc(m.name)}</b>${roleTags(m.roles)}<div class="mmut">${esc([m.params, m.quant, m.family].filter(Boolean).join(' · '))}</div></td><td>${M.fmtGb(m.size)}</td><td>${dash(m.gpuPct, '%')}</td><td>${m.ctx ? M.fmtTok(m.ctx) : '—'}</td>
    <td>${m.fill ? `${M.fmtTok(m.fill.used)} (${m.fill.pct}%)` : '—'}</td><td>${M.fmtSec(m.expiresIn)}</td>
    <td style="text-align:right"><button type="button" class="ghost sm" data-act="unload" data-model="${esc(m.name)}" ${busy ? 'disabled' : ''}>${busy === 'unload:' + m.name ? 'Đang gỡ…' : 'Gỡ khỏi bộ nhớ'}</button></td></tr>`).join('')}</tbody></table>` : '<div class="mempty">Chưa có model nào trong bộ nhớ.</div>';
  const inst = s.installed.length ? `<table class="mt"><thead><tr><th>Model</th><th>Dung lượng</th><th>Cỡ · lượng tử</th><th></th></tr></thead><tbody>${s.installed.map((m) => `<tr>
    <td><b>${esc(m.name)}</b>${roleTags(m.roles)}${m.loaded ? '<span class="tag on">đang nạp</span>' : ''}</td><td>${M.fmtGb(m.size)}</td><td>${esc([m.params, m.quant].filter(Boolean).join(' · ') || '—')}</td>
    <td style="text-align:right">${m.loaded ? '' : `<button type="button" class="ghost sm" data-act="load" data-model="${esc(m.name)}" ${busy ? 'disabled' : ''} title="Nạp sẵn vào bộ nhớ 30 phút để câu hỏi đầu không phải chờ">${busy === 'load:' + m.name ? 'Đang nạp…' : 'Nạp sẵn'}</button>`}</td></tr>`).join('')}</tbody></table>` : `<div class="mempty">${s.ollama.running ? 'Chưa tải model nào. Tải ở nút Model trong Trò chuyện.' : 'Ollama chưa chạy.'}</div>`;
  const runs = s.runs.length ? `<table class="mt"><thead><tr><th>Lúc</th><th>Model</th><th>Từ</th><th>Đọc prompt</th><th>Sinh</th><th>Đọc tok/s</th><th>Sinh tok/s</th><th>Thời gian</th></tr></thead><tbody>${s.runs.map((r) => `<tr>
    <td>${new Date(r.at).toLocaleTimeString('vi')}</td><td>${esc(r.model)}${r.ok ? '' : ' <span class="tag">lỗi/dừng</span>'}</td><td>${esc(r.source)}</td><td>${dash(r.promptTokens)}</td><td>${dash(r.outTokens)}</td><td>${dash(r.prefillTps)}</td><td>${dash(r.decodeTps)}</td><td>${dash(r.totalSec, ' giây')}</td></tr>`).join('')}</tbody></table>` : '<div class="mempty">Chưa có lượt nào từ khi Studio khởi động. Lượt của Trò chuyện, Socin Code, Thợ, Thư ký chạy bằng model trên máy sẽ hiện ở đây.</div>';
  const g = s.sys.gpu; const mc = s.machine;
  const roles = Object.entries(s.roles || {}).filter(([, v]) => v).map(([k, v]) => `${M.ROLE_LABEL[k]}: ${esc(v)}`).join(' · ');
  const info = [['Máy', `${esc(mc.host)} · ${esc(mc.platform)}/${esc(mc.arch)}`], ['CPU', `${esc(mc.cpuName)} · ${mc.cores} lõi`], ['RAM', `${M.fmtGb(s.sys.ram.total)}`], ['GPU', g ? `${esc(g.name)}${g.cores ? ' · ' + g.cores + ' lõi' : ''}${g.unified ? ' · bộ nhớ chung với RAM' : ''}` : 'không đọc được'],
    ['Hồ sơ máy', mc.profile ? `${esc(mc.profile.label)} · ngữ cảnh ${M.fmtTok(mc.numCtx)} · ${mc.toolsMax} lệnh` : '—'], ['Ollama', `${s.ollama.running ? 'đang chạy' : 'chưa chạy'}${s.ollama.version ? ' · bản ' + esc(s.ollama.version) : ''} · ${esc(s.ollama.url)}`], ['Đội model tại máy', roles || 'chưa chọn (Socin Code → Model → Vai trò model)']];
  return `<section class="mcard"><h3>Model đang nạp</h3><div style="margin-top:10px;overflow:auto">${loaded}</div></section>
    <section class="mcard"><h3>Lượt gần đây của Studio</h3><div style="margin-top:10px;overflow:auto">${runs}</div></section>
    <section class="mcard"><h3>Model đã tải về máy</h3><div style="margin-top:10px;overflow:auto">${inst}</div></section>
    <section class="mcard"><h3>Máy này</h3><table class="mt" style="margin-top:8px"><tbody>${info.map(([k, v]) => `<tr><td class="mmut" style="width:170px">${k}</td><td>${v}</td></tr>`).join('')}</tbody></table></section>`;
}

function render() {
  if (!st) { root.innerHTML = `<div class="mempty">${err ? 'Không đọc được số đo: ' + esc(err) : 'Đang đọc số đo…'}</div>`; return; }
  const lastRun = st.runs[0] && st.loaded.find((m) => M.same(m.name, st.runs[0].model));
  const top = st.live[0] ? st.live[0].model : lastRun ? lastRun.name : st.loaded[0] ? st.loaded[0].name : '';
  const tm = st.loaded.find((m) => M.same(m.name, top));
  $('topModel').textContent = top ? `${top}${tm && tm.ctx ? ' · ' + M.fmtTok(tm.ctx) : ''}` : '';
  const warn = err ? `<div class="mwarn">Mất kết nối với Studio: ${esc(err)}</div>` : '';
  root.innerHTML = warn + stateCard(st) + (tab === 'overview' ? metrics(st) + ctxCard(st) : detail(st));
}

document.querySelectorAll('.seg button').forEach((b) => b.addEventListener('click', () => {
  tab = b.dataset.tab; document.querySelectorAll('.seg button').forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-selected', x === b ? 'true' : 'false'); }); render();
}));
root.addEventListener('click', async (e) => {
  const b = e.target.closest('button[data-act]'); if (!b || busy) return;
  const act = b.dataset.act, model = b.dataset.model || '';
  busy = model ? act + ':' + model : act; render();
  try {
    if (act === 'start') await api('/api/ai/llm/start', {});
    else st = await api('/api/monitor/' + act, { model });
    err = '';
  } catch (x) { err = x.message; }
  busy = ''; await load();
});
$('snap').addEventListener('click', () => {
  if (!st) return;
  const blob = new Blob([JSON.stringify(st, null, 2)], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
  a.download = `ai-tai-may-${new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)}.json`; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
});
load().then(loop);
})();
