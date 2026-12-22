// Lõi trang Cài đặt Socin Studio (/settings.html): danh sách mục, trạng thái máy chủ MCP, AI đang nối vào cổng MCP.
// Hàm thuần, dùng chung cho trình duyệt và test (node settingstest.js).
(function (root) {
'use strict';

const SECTIONS = [
  { id: 'chung', label: 'Chung', hint: 'Tài khoản Socin, máy này, phiên bản' },
  { id: 'mcp', label: 'MCP', hint: 'Máy chủ MCP Studio dùng và AI khác đang nối vào Studio' },
  { id: 'model', label: 'Model & AI', hint: 'Chế độ model, Ollama, đội AI (Điều phối, Thợ, Thư ký)' },
  { id: 'quyen', label: 'Quyền lệnh', hint: 'Lệnh đã đặt Luôn cho phép hoặc Chặn' },
  { id: 'tri-nho', label: 'Trí nhớ', hint: 'Những điều Socin AI nhớ về bạn' },
  { id: 'tim-web', label: 'Tìm web', hint: 'Nguồn tìm web của trợ lý' },
];
const sectionOf = (hash) => { const h = String(hash || '').replace(/^#/, ''); return SECTIONS.some((s) => s.id === h) ? h : 'chung'; };

/** "vừa xong", "3 phút trước", "2 giờ trước", "5 ngày trước". */
function ago(ts, now = Date.now()) {
  if (!ts) return 'chưa';
  const s = Math.max(0, Math.round((now - ts) / 1000));
  if (s < 45) return 'vừa xong';
  if (s < 3600) return `${Math.max(1, Math.round(s / 60))} phút trước`;
  if (s < 86400) return `${Math.round(s / 3600)} giờ trước`;
  return `${Math.round(s / 86400)} ngày trước`;
}

/** Trạng thái một máy chủ MCP Studio đang dùng (bản tin công khai từ /api/ai/mcp/servers). */
function serverState(s) {
  if (!s || s.enabled === false) return { tone: 'off', label: 'Đã tắt' };
  if (s.error) return { tone: 'bad', label: 'Lỗi kết nối' };
  if (typeof s.tools === 'number') return { tone: 'ok', label: `Đã kết nối · ${s.tools} lệnh` };
  return { tone: 'idle', label: 'Chưa kiểm tra' };
}
/** Địa chỉ hoặc lệnh chạy của máy chủ MCP, để hiện một dòng. */
function serverWhere(s) {
  if (!s) return '';
  if (s.kind === 'mcp-http') return s.url === 'auto' ? 'Tự dò cổng S Draw trên máy' : String(s.url || '');
  return [s.command, ...(s.args || [])].filter(Boolean).join(' ');
}
const KIND_LABEL = { 'mcp-http': 'HTTP', 'mcp-stdio': 'Chạy trên máy (stdio)' };

/** Đếm nhanh cho đầu mục MCP. */
function mcpSummary(servers, gw, now = Date.now()) {
  const list = Array.isArray(servers) ? servers : [];
  const on = list.filter((s) => s.enabled !== false);
  const live = liveSessions(gw && gw.sessions, now).filter((x) => x.live);
  return {
    servers: list.length, on: on.length,
    connected: on.filter((s) => !s.error && typeof s.tools === 'number').length,
    errors: on.filter((s) => s.error).length,
    tools: on.reduce((n, s) => n + (typeof s.tools === 'number' && !s.error ? s.tools : 0), 0),
    gateway: !!(gw && gw.enabled), clients: clientRows(gw).filter((c) => c.added).length, live: live.length,
  };
}

// AI có nút "Thêm vào" trong Studio. added: đọc từ /api/ai/gateway; Cursor/Windsurf/VS Code dán tay nên không biết.
const CLIENTS = [
  { id: 'claude-code', name: 'Claude Code', via: 'stdio', add: '/api/ai/gateway/claude-code', key: (g) => g.claudeCodeAdded },
  { id: 'claude-desktop', name: 'Claude Desktop', via: 'stdio', add: '/api/ai/gateway/claude-desktop', key: (g) => g.claudeDesktopAdded },
  { id: 'codex', name: 'Codex', via: 'stdio', add: '/api/ai/gateway/codex', key: (g) => g.codex && g.codex.added },
  { id: 'gemini', name: 'Gemini CLI', via: 'stdio', add: '/api/ai/gateway/gemini', key: (g) => g.gemini && g.gemini.added },
];
function clientRows(gw) {
  if (!gw || gw.locked) return [];
  return CLIENTS.map((c) => ({ id: c.id, name: c.name, via: c.via, add: c.add, added: !!c.key(gw), needsCli: c.id === 'claude-code' && !gw.claudeCode }));
}

/** Phiên AI đang nối vào cổng: live = có gọi trong 15 phút gần đây. */
function liveSessions(sessions, now = Date.now(), windowMs = 15 * 60e3) {
  return (Array.isArray(sessions) ? sessions : []).map((x) => ({ ...x, live: now - (x.last || 0) < windowMs })).sort((a, b) => (b.last || 0) - (a.last || 0));
}

const TOOLSETS = { compact: 'Gọn (khuyên dùng): lệnh gốc, còn lại AI tự tìm', lean: 'Vừa: lệnh lõi + plugin đang dùng', all: 'Đủ: mọi lệnh của Studio (tốn token nhất)' };
const GW_MODES = { read: 'Chỉ xem', edit: 'Xem và thao tác', full: 'Đầy đủ (cả triển khai, giao việc cho thợ)' };
const POLICY_LABEL = { always: 'Luôn cho phép', deny: 'Chặn' };

/** Lệnh đã đặt khác "Hỏi mỗi lần", kèm tên dễ đọc nếu lệnh còn trong sổ. */
function policyRows(policies, tools) {
  const by = new Map((Array.isArray(tools) ? tools : []).map((t) => [t.name, t]));
  return Object.entries(policies || {}).filter(([, p]) => POLICY_LABEL[p]).map(([name, policy]) => {
    const t = by.get(name);
    return { name, policy, label: POLICY_LABEL[policy], title: t ? t.title || name : name, missing: !t };
  }).sort((a, b) => a.policy.localeCompare(b.policy) || a.title.localeCompare(b.title, 'vi'));
}

/** Mẫu HTTP cho Cursor/Windsurf (mcpServers + url) và VS Code (servers + type http); token rỗng = che. */
function httpSnippet(gw, kind, token) {
  const headers = { Authorization: 'Bearer ' + (token || '••••••') };
  return kind === 'vscode' ? { servers: { socin: { type: 'http', url: gw.url, headers } } } : { mcpServers: { socin: { url: gw.url, headers } } };
}

const SettingsCore = { SECTIONS, sectionOf, ago, serverState, serverWhere, KIND_LABEL, mcpSummary, CLIENTS, clientRows, liveSessions, TOOLSETS, GW_MODES, POLICY_LABEL, policyRows, httpSnippet };
if (typeof module === 'object' && module.exports) module.exports = SettingsCore;
else root.SettingsCore = SettingsCore;
})(typeof window !== 'undefined' ? window : globalThis);
