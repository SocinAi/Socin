// Trang Cài đặt Socin Studio (/settings.html): gom các cài đặt trước đây nằm rải rác (nút Model, Thư viện, Socin Code,
// cột Ngữ cảnh) vào một chỗ. Mục MCP quản lý máy chủ MCP Studio đang dùng và AI khác đang nối vào cổng MCP của Studio.
// Lõi thuần ở settingscore.js. Đường quản lý cổng/máy chủ MCP cần mã giao diện (cookie, uiauth.js).
(() => {
'use strict';
const K = window.SettingsCore;
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
async function api(p, b) {
  const r = await fetch(p, b !== undefined ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) } : {});
  const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || 'Lỗi ' + r.status); return d;
}
const body = $('setbody');
let sec = K.sectionOf(location.hash);
const tag = (tone, text) => `<span class="tag ${tone === 'ok' ? 'ok' : tone === 'bad' ? 'bad' : ''}">${esc(text)}</span>`;
const yes = (v) => (v ? '✓ có' : '— chưa');

function renderNav() {
  $('setnav').innerHTML = K.SECTIONS.map((s) => `<a href="#${s.id}" class="${s.id === sec ? 'on' : ''}" title="${esc(s.hint)}">${esc(s.label)}</a>`).join('');
}
window.addEventListener('hashchange', () => { sec = K.sectionOf(location.hash); show(); });
async function show() {
  renderNav();
  const s = K.SECTIONS.find((x) => x.id === sec);
  body.innerHTML = `<div class="sethead"><h2>${esc(s.label)}</h2><p class="mut">${esc(s.hint)}</p></div><div id="secin"><p class="mut">Đang tải…</p></div>`;
  try { await RENDER[sec]($('secin')); } catch (e) { $('secin').innerHTML = `<p class="err">${esc(e.message)}</p>`; }
}
const again = () => show();
function dialog(html, onSubmit) {
  const d = $('dlg'); const f = $('dlgForm'); f.innerHTML = html; d.showModal();
  const err = f.querySelector('.err');
  f.onsubmit = async (e) => {
    if (e.submitter && e.submitter.value === 'cancel') return;
    e.preventDefault();
    try { await onSubmit(f); d.close(); } catch (x) { if (err) err.textContent = x.message; }
  };
}

// ---------- Chung ----------
async function renderChung(el) {
  const [a, env] = await Promise.all([api('/api/ai/account').catch(() => ({ linked: false })), api('/api/env').catch(() => ({}))]);
  el.innerHTML = `
    <div class="box setrow"><div class="grow"><b>Tài khoản Socin</b>
      <div class="mut sm">${a.linked ? `${esc((a.me && a.me.name) || 'Đã kết nối')}${a.me && a.me.tenant ? ' · ' + esc(a.me.tenant) : ''} · ${esc(a.baseUrl)}` : 'Đang dùng offline. Đăng nhập để dùng AI Socin, lệnh Socin và kho plugin mới nhất.'}</div>
      ${a.error ? `<p class="err sm">${esc(a.error)}</p>` : ''}</div>
      ${a.linked ? '<button class="ghost sm" id="acLogin">Đổi tài khoản</button><button class="ghost sm" id="acOut">Đăng xuất</button>' : '<button class="cta sm" id="acLogin">Đăng nhập Socin</button>'}</div>
    <h2>Máy này</h2>
    <div class="box"><ul class="kv">
      <li>Thư mục làm việc<span>${esc(env.workspace || '—')}</span></li>
      <li>Node<span>${esc(env.node || '—')}</span></li>
      <li>git · gh (GitHub CLI)<span>${yes(env.git)} · ${yes(env.gh)}</span></li>
      <li>Python · Playwright<span>${yes(env.python)} · ${yes(env.playwright)}</span></li>
      <li>Studio chạy từ<span>${env.started ? new Date(env.started).toLocaleString('vi-VN') : '—'}</span></li>
    </ul><div class="row sm"><a href="/station.html">Máy trạm</a><a href="/monitor.html">AI tại máy</a><a href="/apps.html">Ứng dụng</a></div></div>`;
  $('acLogin').onclick = () => dialog(`<h3>Đăng nhập tài khoản Socin</h3><p class="mut">Khoá kết nối được cấp tự động cho máy này; mật khẩu không được lưu.</p>
    <label>Địa chỉ Socin<input name="u" value="${esc(a.baseUrl || 'https://app.socin.org')}" autocomplete="off"></label>
    <label>Tên đăng nhập<input name="n" autocomplete="username" required></label>
    <label>Mật khẩu<input name="p" type="password" autocomplete="current-password" required></label>
    <p class="err" role="alert"></p><div class="row"><span class="flex"></span><button class="ghost" value="cancel" formnovalidate>Huỷ</button><button class="cta">Đăng nhập</button></div>`,
  async (f) => { await api('/api/ai/login', { baseUrl: f.u.value.trim(), username: f.n.value.trim(), password: f.p.value }); again(); });
  const out = $('acOut'); if (out) out.onclick = async () => { if (!confirm('Đăng xuất Socin trên máy này? S Creator, Zoom worker, S Remote dùng chung khoá này cũng sẽ về offline.')) return; await api('/api/ai/logout', {}); again(); };
}

// ---------- MCP ----------
async function renderMcp(el) {
  const [sv, gw] = await Promise.all([api('/api/ai/mcp/servers'), api('/api/ai/gateway').catch((e) => ({ locked: true, error: e.message }))]);
  const servers = sv.servers || []; const sum = K.mcpSummary(servers, gw);
  const now = Date.now();
  const srvRow = (s) => { const st = K.serverState(s); return `<div class="srv" data-id="${esc(s.id)}">
      <div class="setrow"><span class="dot ${st.tone}" aria-hidden="true"></span><div class="grow"><b>${esc(s.name)}</b> <span class="tag">${esc(K.KIND_LABEL[s.kind] || s.kind)}</span>${s.builtin ? ' <span class="tag">Có sẵn</span>' : ''}
        <div class="mut sm mono">${esc(K.serverWhere(s))}${s.hasToken ? ' · có mã khoá' : ''}</div>
        <div class="mut sm">${tag(st.tone, st.label)} · kiểm tra ${esc(K.ago(s.checkedAt, now))}${s.error ? ` · <span class="err">${esc(s.error)}</span>` : ''}</div>
        <label class="chk sm"><input type="checkbox" data-share="${esc(s.id)}" ${s.shared ? 'checked' : ''}> Cho AI nối qua cổng MCP dùng máy chủ này</label></div>
        <div class="acts"><button class="ghost sm" data-test="${esc(s.id)}">Thử</button>${s.builtin ? '' : `<button class="ghost sm" data-edit="${esc(s.id)}">Sửa</button>`}<button class="ghost sm" data-tog="${esc(s.id)}" data-on="${s.enabled ? 0 : 1}">${s.enabled ? 'Tắt' : 'Bật'}</button>${s.builtin ? '' : `<button class="ghost sm" data-rm="${esc(s.id)}">Gỡ</button>`}</div></div>
      <div class="sm res" data-res="${esc(s.id)}"></div></div>`; };
  const sessions = K.liveSessions(gw.sessions, now);
  const clients = K.clientRows(gw);
  el.innerHTML = `
    <div class="stats">
      <div><b>${sum.connected}/${sum.on}</b><span>máy chủ đã kết nối</span></div>
      <div><b>${sum.tools}</b><span>lệnh từ MCP</span></div>
      <div><b class="${sum.errors ? 'bad' : ''}">${sum.errors}</b><span>lỗi kết nối</span></div>
      <div><b>${gw.locked ? '—' : sum.gateway ? 'Bật' : 'Tắt'}</b><span>cổng MCP cho AI khác</span></div>
      <div><b>${sum.live}</b><span>AI đang nối (15 phút)</span></div>
    </div>

    <div class="sechd"><h2>Máy chủ MCP Studio đang dùng</h2><span class="flex"></span><button class="ghost sm" id="mcpAll">Kiểm tra tất cả</button><button class="cta sm" id="mcpAdd">＋ Thêm máy chủ</button></div>
    <p class="mut sm">Lệnh của các máy chủ này có trong trò chuyện, Flow, Agent. Lệnh thay đổi quan trọng vẫn hỏi trước khi chạy. AI nối qua cổng MCP bên dưới cũng gọi được (tìm bằng <code>socin_find</code>), nên chỉ cần nối một cổng Socin. Cài thêm từ <a href="/#plugins">Thư viện → Kho plugin</a>.</p>
    <div class="box list">${servers.map(srvRow).join('') || '<p class="mut">Chưa có máy chủ MCP nào.</p>'}</div>

    <div class="sechd"><h2>AI khác nối vào Studio (cổng MCP)</h2></div>
    ${gw.locked ? `<div class="box sm">${esc(gw.error)} Mở Studio từ app Socin Studio hoặc start.command để quản lý cổng MCP.</div>` : `
    <div class="box form">
      <div class="setrow"><div class="grow"><b>Cho Claude, Codex, Gemini, Cursor… gọi vào các ứng dụng Socin</b><div class="mut sm mono">${esc(gw.url)}</div></div>${tag(gw.enabled ? 'ok' : '', gw.enabled ? 'Đang bật' : 'Đang tắt')}<button class="${gw.enabled ? 'ghost' : 'cta'} sm" id="gwTog">${gw.enabled ? 'Tắt cổng' : 'Bật cổng'}</button></div>
      <div class="row"><label class="grow">Bộ lệnh đưa ra ngoài<select id="gwSet">${Object.entries(K.TOOLSETS).map(([k, v]) => `<option value="${k}" ${gw.toolset === k ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select></label>
        <label class="grow">Quyền của AI bên ngoài<select id="gwMode">${Object.entries(K.GW_MODES).map(([k, v]) => `<option value="${k}" ${gw.mode === k ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select></label></div>
    </div>
    <h2>Đang nối</h2>
    <div class="box list">${sessions.length ? `<table class="st"><thead><tr><th>AI</th><th>Đường nối</th><th>Lần gọi</th><th>Gần nhất</th><th></th></tr></thead><tbody>${sessions.map((x) => `<tr><td><span class="dot ${x.live ? 'ok' : 'off'}" aria-hidden="true"></span> <b>${esc(x.name)}</b>${x.version ? ` <span class="mut sm">${esc(x.version)}</span>` : ''}</td><td>${x.via === 'stdio' ? 'stdio (cầu nối)' : 'HTTP'}</td><td>${x.calls}</td><td title="${esc(new Date(x.last).toLocaleString('vi-VN'))}">${esc(K.ago(x.last, now))}</td><td><button class="ghost sm" data-forget="${esc(x.id)}" title="Bỏ khỏi danh sách (client vẫn nối lại được)">Bỏ</button></td></tr>`).join('')}</tbody></table>
      <div class="row sm"><span class="mut">Danh sách tính từ lần Studio khởi động. Muốn chặn hẳn một AI: gỡ ở bảng dưới hoặc đổi mã khoá.</span><span class="flex"></span><button class="ghost sm" id="gwForgetAll">Xoá danh sách</button></div>` : `<p class="mut">${gw.enabled ? 'Chưa có AI nào nối từ lúc Studio khởi động.' : 'Cổng đang tắt.'}</p>`}</div>
    <h2>Đã cài vào</h2>
    <div class="box list">${clients.map((c) => `<div class="setrow"><span class="dot ${c.added ? 'ok' : 'off'}" aria-hidden="true"></span><div class="grow"><b>${esc(c.name)}</b> <span class="tag">stdio</span><div class="mut sm">${c.added ? 'Đã nối Socin' : c.needsCli ? 'Máy này chưa có lệnh claude' : 'Chưa nối'}</div><div class="sm res" data-cres="${esc(c.id)}"></div></div>
        <button class="${c.added ? 'ghost' : 'cta'} sm" data-add="${esc(c.id)}" ${c.needsCli ? 'disabled' : ''}>${c.added ? 'Nối lại' : 'Thêm vào'}</button>${c.added ? `<button class="ghost sm" data-unadd="${esc(c.id)}">Gỡ</button>` : ''}</div>`).join('')}
      ${gw.claudeCodeCmd ? `<details class="sm"><summary>Lệnh cài Claude Code chạy tay</summary><pre>${esc(gw.claudeCodeCmd)}</pre></details>` : ''}</div>
    <h2>Cursor, Windsurf, VS Code (HTTP, dán tay)</h2>
    <div class="box sm"><div class="row"><span class="grow">Header <code>Authorization: Bearer …</code>. Cổng 4777 bận thì Studio nhảy cổng khác và mẫu này phải sửa lại.</span><button class="ghost sm" id="gwShow">Hiện mã khoá</button><button class="ghost sm" id="gwNew">Đổi mã khoá</button></div>
      <div class="mut">Cursor, Windsurf:</div><pre id="gwCursor">${esc(JSON.stringify(K.httpSnippet(gw, 'cursor', ''), null, 2))}</pre>
      <div class="mut">VS Code (.vscode/mcp.json):</div><pre id="gwVsc">${esc(JSON.stringify(K.httpSnippet(gw, 'vscode', ''), null, 2))}</pre></div>
    ${gw.log && gw.log.length ? `<h2>Lệnh gọi gần đây qua cổng</h2><div class="box sm"><ul class="kv">${gw.log.map((l) => `<li><span class="l">${l.ok ? '✓' : '✗'} ${esc(l.tool)}${l.client ? ` <small class="mut">· ${esc(l.client)}</small>` : ''}</span><span>${esc(K.ago(l.at, now))}</span></li>`).join('')}</ul></div>` : ''}`}`;

  const q = (s) => el.querySelectorAll(s);
  const out = (id, html) => { const o = el.querySelector(`[data-res="${CSS.escape(id)}"]`); if (o) o.innerHTML = html; };
  const test = async (id) => {
    out(id, '<span class="mut">Đang thử…</span>');
    const r = await api('/api/ai/mcp/test', { id }).catch((e) => ({ ok: false, error: e.message }));
    out(id, r.ok ? `✓ ${r.tools.length} lệnh <details><summary>Xem lệnh</summary><ul class="tl">${r.tools.map((t) => `<li><code>${esc(t.name)}</code> <span class="tag">${esc(t.access)}</span> <span class="mut">${esc(t.description)}</span></li>`).join('')}</ul></details>` : `<span class="err">${esc(r.error)}</span>`);
    return r;
  };
  q('[data-test]').forEach((b) => { b.onclick = () => test(b.dataset.test); });
  $('mcpAll').onclick = async () => { const b = $('mcpAll'); b.disabled = true; b.textContent = 'Đang kiểm tra…'; await Promise.all(servers.filter((s) => s.enabled).map((s) => test(s.id))); again(); };
  q('[data-tog]').forEach((b) => { b.onclick = async () => { await api('/api/ai/mcp/toggle', { id: b.dataset.tog, enabled: b.dataset.on === '1' }); again(); }; });
  q('[data-share]').forEach((b) => { b.onchange = async () => { await api('/api/ai/mcp/share', { id: b.dataset.share, shared: b.checked }); again(); }; });
  q('[data-rm]').forEach((b) => { b.onclick = async () => { if (!confirm('Gỡ máy chủ MCP này? Lệnh của nó sẽ biến khỏi trò chuyện, Flow, Agent.')) return; await api('/api/ai/mcp/remove', { id: b.dataset.rm }); again(); }; });
  const editDlg = (s) => dialog(`<h3>${s ? 'Sửa máy chủ MCP' : 'Thêm máy chủ MCP'}</h3>
    <label>Tên<input name="name" value="${esc(s ? s.name : '')}" placeholder="Ví dụ: Notion của tôi" required></label>
    <label>Kiểu<select name="kind"><option value="mcp-http" ${!s || s.kind === 'mcp-http' ? 'selected' : ''}>HTTP (URL)</option><option value="mcp-stdio" ${s && s.kind === 'mcp-stdio' ? 'selected' : ''}>Chạy lệnh trên máy (stdio)</option></select></label>
    <label data-k="mcp-http">Địa chỉ<input name="url" value="${esc(s && s.url || '')}" placeholder="https://…/mcp hoặc http://127.0.0.1:cổng/mcp"></label>
    <label data-k="mcp-stdio">Lệnh<input name="command" value="${esc(s && s.command || '')}" placeholder="npx"></label>
    <label data-k="mcp-stdio">Tham số<input name="args" value="${esc(s && s.args ? s.args.map((a) => (/\s/.test(a) ? `"${a}"` : a)).join(' ') : '')}" placeholder="-y @scope/server"></label>
    <label>Mã khoá (gửi dạng Bearer, lưu trên máy này)<input name="token" type="password" autocomplete="off" placeholder="${s && s.hasToken ? 'Để trống = giữ mã cũ' : 'Tuỳ chọn'}"></label>
    ${s && s.hasToken ? '<label class="chk"><input type="checkbox" name="clear"> Xoá mã khoá đang lưu</label>' : ''}
    <p class="err" role="alert"></p><div class="row"><span class="flex"></span><button class="ghost" value="cancel" formnovalidate>Huỷ</button><button class="cta">${s ? 'Lưu' : 'Thêm'}</button></div>`,
  async (f) => {
    const r = await api('/api/ai/mcp/servers', { ...(s ? { id: s.id, pluginId: s.pluginId, enabled: s.enabled } : {}), name: f.name.value, kind: f.kind.value, url: f.url.value.trim(), command: f.command.value.trim(), args: f.args.value, token: f.token.value, clearToken: !!(f.clear && f.clear.checked) });
    await api('/api/ai/mcp/test', { id: r.server.id }).catch(() => null); again();
  });
  const kindSync = () => { const f = $('dlgForm'); if (!f.kind) return; f.querySelectorAll('[data-k]').forEach((l) => { l.hidden = l.dataset.k !== f.kind.value; }); };
  $('mcpAdd').onclick = () => { editDlg(null); kindSync(); $('dlgForm').kind.onchange = kindSync; };
  q('[data-edit]').forEach((b) => { b.onclick = () => { editDlg(servers.find((s) => s.id === b.dataset.edit)); kindSync(); $('dlgForm').kind.onchange = kindSync; }; });
  if (gw.locked) return;
  $('gwTog').onclick = async () => { await api('/api/ai/gateway', { enabled: !gw.enabled }); again(); };
  $('gwSet').onchange = async (e) => { await api('/api/ai/gateway', { toolset: e.target.value }); };
  $('gwMode').onchange = async (e) => { await api('/api/ai/gateway', { mode: e.target.value }); };
  q('[data-forget]').forEach((b) => { b.onclick = async () => { await api('/api/ai/gateway/sessions', { id: b.dataset.forget }); again(); }; });
  const fa = $('gwForgetAll'); if (fa) fa.onclick = async () => { await api('/api/ai/gateway/sessions', { all: true }); again(); };
  const cres = (id, t, bad) => { const o = el.querySelector(`[data-cres="${CSS.escape(id)}"]`); if (o) o.innerHTML = bad ? `<span class="err">${esc(t)}</span>` : esc(t); };
  q('[data-add]').forEach((b) => { b.onclick = async () => {
    const c = clients.find((x) => x.id === b.dataset.add); b.disabled = true; cres(c.id, 'Đang thêm…');
    try { const r = await api(c.add, {}); cres(c.id, r.note || 'Đã thêm.'); setTimeout(again, 1800); } catch (e) { cres(c.id, e.message, true); b.disabled = false; }
  }; });
  q('[data-unadd]').forEach((b) => { b.onclick = async () => {
    const c = clients.find((x) => x.id === b.dataset.unadd); if (!confirm(`Gỡ Socin khỏi ${c.name}? Có bản sao lưu cấu hình cũ.`)) return;
    try { const r = await api('/api/ai/gateway/remove', { client: c.id }); cres(c.id, r.note); setTimeout(again, 1800); } catch (e) { cres(c.id, e.message, true); }
  }; });
  $('gwShow').onclick = async () => { const g = await api('/api/ai/gateway'); $('gwCursor').textContent = JSON.stringify(K.httpSnippet(g, 'cursor', g.token), null, 2); $('gwVsc').textContent = JSON.stringify(K.httpSnippet(g, 'vscode', g.token), null, 2); };
  $('gwNew').onclick = async () => { if (!confirm('Đổi mã khoá? Cursor/Windsurf/VS Code đang dán mã cũ phải cập nhật lại; Claude Code, Codex, Gemini, Claude Desktop (stdio) tự dùng mã mới.')) return; await api('/api/ai/gateway', { newToken: true }); again(); };
}

// ---------- Model & AI ----------
const MODE_LABEL = { auto: 'Tự động: AI Socin khi đã đăng nhập, không được thì model trên máy', socin: 'Chỉ AI Socin', local: 'Chỉ model trên máy (offline)' };
async function renderModel(el) {
  const [l, ro] = await Promise.all([api('/api/ai/llm').catch(() => null), api('/api/roles/status').catch(() => null)]);
  const c = l ? l.config : {};
  el.innerHTML = `
    <div class="box form"><label>Model cho trò chuyện<select id="mdMode">${Object.entries(MODE_LABEL).map(([k, v]) => `<option value="${k}" ${c.mode === k ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select></label>
      <ul class="kv"><li>Model trên máy<span>${esc(c.model || '—')}</span></li>
        <li>Ollama${l && l.remote ? ' (máy khác)' : ''}<span>${!l ? 'không đọc được' : l.running ? (l.ready ? '✓ đang chạy, model sẵn sàng' : 'đang chạy, chưa tải model') : l.installed ? 'đã cài, chưa chạy' : 'chưa cài'}</span></li>
        ${c.url ? `<li>Địa chỉ Ollama<span class="mono">${esc(c.url)}</span></li>` : ''}
        ${l && l.machine ? `<li>Máy<span>${esc(l.machine.ramGb ? l.machine.ramGb + ' GB RAM' : '')}${l.machine.profile && l.machine.profile.label ? ' · ' + esc(l.machine.profile.label) : ''}</span></li>` : ''}</ul>
      <div class="row sm"><a href="/#model">Mở bảng model đầy đủ (cài Ollama, tải model, ngữ cảnh)</a><a href="/monitor.html">AI tại máy</a></div></div>
    <h2>Đội AI</h2>
    <div class="box list">${ro ? Object.entries(ro.roles).map(([id, r]) => { const p = ro.picks[id] || {}; return `<div class="setrow"><span class="ic">${esc(r.icon)}</span><div class="grow"><b>${esc(r.label)}</b> ${tag(p.engine ? 'ok' : '', p.label || 'chưa có')}<div class="mut sm">${esc(p.reason || r.desc)}</div></div></div>`; }).join('') + `${(ro.cooling || []).length ? `<p class="mut sm">Đang tạm nghỉ: ${ro.cooling.map((x) => `${esc(x.label)} (${esc(x.why)}, còn ${x.secondsLeft}s)`).join(' · ')}</p>` : ''}` : '<p class="mut">Không đọc được đội AI.</p>'}
      <div class="row sm"><a href="/code.html">Chỉnh đội AI (Claude, Gemini, OpenCode, model trên máy) trong Socin Code</a></div></div>`;
  $('mdMode').onchange = async (e) => { await api('/api/ai/llm/config', { mode: e.target.value }); again(); };
}

// ---------- Quyền lệnh ----------
async function renderQuyen(el) {
  const t = await api('/api/ai/tools');
  const rows = K.policyRows(t.policies, t.tools);
  el.innerHTML = `<p class="mut sm">Mặc định mọi lệnh thay đổi dữ liệu đều hỏi trước. Lệnh bạn đã bấm "Luôn cho phép" hoặc chặn nằm ở đây. Lệnh tốn phí luôn hỏi.</p>
    <div class="box list">${rows.length ? rows.map((r) => `<div class="setrow"><div class="grow"><b>${esc(r.title)}</b> <code class="sm">${esc(r.name)}</code>${r.missing ? ' <span class="tag">lệnh không còn</span>' : ''}</div>
      <select data-pol="${esc(r.name)}"><option value="ask">Hỏi mỗi lần</option><option value="always" ${r.policy === 'always' ? 'selected' : ''}>Luôn cho phép</option><option value="deny" ${r.policy === 'deny' ? 'selected' : ''}>Chặn</option></select></div>`).join('') : '<p class="mut">Chưa đặt riêng lệnh nào: mọi lệnh thay đổi đều hỏi trước.</p>'}</div>
    ${rows.length ? '<div class="row"><span class="flex"></span><button class="ghost sm" id="polReset">Đưa tất cả về "Hỏi mỗi lần"</button></div>' : ''}<p class="err" id="polErr"></p>`;
  el.querySelectorAll('[data-pol]').forEach((s) => { s.onchange = async () => { try { await api('/api/ai/policy', { name: s.dataset.pol, policy: s.value }); again(); } catch (e) { $('polErr').textContent = e.message; } }; });
  const rs = $('polReset'); if (rs) rs.onclick = async () => { if (!confirm('Đưa mọi lệnh về "Hỏi mỗi lần"?')) return; await api('/api/ai/policy', { reset: true }); again(); };
}

// ---------- Trí nhớ ----------
async function renderTriNho(el) {
  const m = await api('/api/memory');
  el.innerHTML = `<div class="box form">
    <label class="chk"><input type="checkbox" id="umOn" ${m.on ? 'checked' : ''}> Dùng trí nhớ về bạn trong mọi cuộc trò chuyện</label>
    <label class="chk"><input type="checkbox" id="umAuto" ${m.auto ? 'checked' : ''} ${m.on ? '' : 'disabled'}> Thư ký (model trên máy) tự rút điều đáng nhớ sau vài câu hỏi</label>
    <ul class="kv"><li>Đang nhớ<span>${(m.items || []).length} điều</span></li><li>Lưu ở<span>máy này, không gửi mật khẩu hay khoá</span></li></ul>
    <div class="row sm"><a href="/#memory">Xem, sửa, ghim từng điều</a></div><p class="err" id="umErr"></p></div>`;
  const set = async (b) => { try { const r = await api('/api/memory/settings', b); if (r.ok === false && r.note) $('umErr').textContent = r.note; else again(); } catch (e) { $('umErr').textContent = e.message; } };
  $('umOn').onchange = (e) => set({ on: e.target.checked });
  $('umAuto').onchange = (e) => set({ auto: e.target.checked });
}

// ---------- Tìm web ----------
const SRC_LABEL = { auto: 'Tự động: máy chủ Socin trước, không được thì tìm trên máy', socin: 'Chỉ máy chủ Socin', device: 'Chỉ tìm trên máy' };
async function renderTimWeb(el) {
  const w = await api('/api/ai/websearch');
  const prov = (w.providers || []).find((p) => p.id === w.provider) || {};
  el.innerHTML = `<div class="box form">
    <label>Nguồn<select id="wsSrc">${(w.sources || []).map((s) => `<option value="${s}" ${w.source === s ? 'selected' : ''}>${esc(SRC_LABEL[s] || s)}</option>`).join('')}</select></label>
    <p class="mut sm">${w.linked ? (w.socin ? `Máy chủ Socin: ${w.socin.enabled ? 'đã bật tìm web' + (w.socin.provider ? ' (' + esc(w.socin.provider) + ')' : '') : 'admin chưa bật tìm web'}.` : 'Không hỏi được máy chủ Socin.') : 'Chưa đăng nhập Socin: dùng nhà cung cấp trên máy.'}</p>
    <label>Nhà cung cấp trên máy<select id="wsProv">${(w.providers || []).map((p) => `<option value="${p.id}" ${w.provider === p.id ? 'selected' : ''}>${esc(p.label)}</option>`).join('')}</select></label>
    <p class="mut sm">${esc(prov.help || '')}</p>
    ${prov.needsUrl ? `<label>Địa chỉ SearXNG<input id="wsUrl" value="${esc(w.url || '')}" placeholder="http://127.0.0.1:8888"></label>` : ''}
    ${prov.needsKey ? `<label>Khoá API (lưu trên máy, mode 600, không hiện lại)<input id="wsKey" type="password" autocomplete="off" placeholder="${w.has_key ? 'Đã lưu khoá · nhập để thay' : 'Dán khoá'}"></label>` : ''}
    <div class="row">${tag(w.ready ? 'ok' : 'bad', w.ready ? 'Sẵn sàng' : 'Chưa đủ cài đặt')}<span class="flex"></span>${prov.needsKey ? '<button class="ghost sm" id="wsSave">Lưu</button>' : prov.needsUrl ? '<button class="ghost sm" id="wsSave">Lưu</button>' : ''}<button class="ghost sm" id="wsTest">Thử tìm</button></div>
    <div class="sm" id="wsOut"></div></div>`;
  const save = async (b) => { try { await api('/api/ai/websearch', b); again(); } catch (e) { $('wsOut').innerHTML = `<span class="err">${esc(e.message)}</span>`; } };
  $('wsSrc').onchange = (e) => save({ source: e.target.value });
  $('wsProv').onchange = (e) => save({ provider: e.target.value });
  const sv = $('wsSave'); if (sv) sv.onclick = () => save({ ...($('wsUrl') ? { url: $('wsUrl').value.trim() } : {}), ...($('wsKey') && $('wsKey').value.trim() ? { key: $('wsKey').value.trim() } : {}) });
  $('wsTest').onclick = async () => { $('wsOut').textContent = 'Đang tìm…'; const r = await api('/api/ai/websearch/test', { q: 'Socin' }).catch((e) => ({ ok: false, text: e.message })); $('wsOut').innerHTML = r.ok ? `✓ ${(r.sources || []).length} kết quả: ${(r.sources || []).slice(0, 3).map((s) => esc(s.title || s.url)).join(' · ')}` : `<span class="err">${esc(r.text)}</span>`; };
}

const RENDER = { chung: renderChung, mcp: renderMcp, model: renderModel, quyen: renderQuyen, 'tri-nho': renderTriNho, 'tim-web': renderTimWeb };
show();
})();
