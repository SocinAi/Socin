// Test trang Cài đặt Socin Studio: lõi thuần settingscore.js (mục, trạng thái máy chủ MCP, AI đang nối, quyền lệnh)
// và trang settings.html/thanh trái nối đúng. Phần máy chủ (phiên cổng MCP, gỡ khỏi client, đăng xuất) ở socinaitest.js.
const fs = require('fs'); const path = require('path');
const K = require('./public/settingscore.js');
let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : (fail++, console.log('FAIL', m)); if (c) console.log('ok  ', m); };

ok(K.SECTIONS.map((s) => s.id).join() === 'chung,mcp,model,quyen,tri-nho,tim-web', 'đủ 6 mục cài đặt, MCP đứng thứ hai');
ok(K.sectionOf('#mcp') === 'mcp' && K.sectionOf('tim-web') === 'tim-web' && K.sectionOf('#lung-tung') === 'chung' && K.sectionOf('') === 'chung', 'chọn mục theo #, lạ thì về Chung');

const now = 1_000_000_000;
ok(K.ago(now - 10e3, now) === 'vừa xong' && K.ago(now - 5 * 60e3, now) === '5 phút trước' && K.ago(now - 3 * 3600e3, now) === '3 giờ trước' && K.ago(now - 2 * 86400e3, now) === '2 ngày trước' && K.ago(null, now) === 'chưa', 'thời gian tương đối tiếng Việt');

const srv = [
  { id: 'sdraw', name: 'S Draw', kind: 'mcp-http', url: 'auto', enabled: true, builtin: true, tools: null, error: 'S Draw chưa mở' },
  { id: 'notion', name: 'Notion', kind: 'mcp-http', url: 'https://mcp.notion.com/mcp', enabled: true, tools: 12, error: '' },
  { id: 'fs', name: 'Tệp', kind: 'mcp-stdio', command: 'npx', args: ['-y', '@x/fs', '/Users/a'], enabled: true, tools: null, error: '' },
  { id: 'off', name: 'Tắt', kind: 'mcp-http', url: 'https://a/mcp', enabled: false, tools: 3, error: '' },
];
ok(K.serverState(srv[0]).tone === 'bad' && K.serverState(srv[1]).label === 'Đã kết nối · 12 lệnh' && K.serverState(srv[2]).tone === 'idle' && K.serverState(srv[3]).tone === 'off', 'trạng thái máy chủ MCP: lỗi / đã kết nối / chưa kiểm tra / tắt');
ok(K.serverWhere(srv[0]) === 'Tự dò cổng S Draw trên máy' && K.serverWhere(srv[2]) === 'npx -y @x/fs /Users/a' && K.serverWhere(srv[1]) === 'https://mcp.notion.com/mcp', 'địa chỉ / lệnh chạy của máy chủ MCP');

const gw = { enabled: true, url: 'http://127.0.0.1:4777/mcp', claudeCode: true, claudeCodeAdded: true, claudeDesktopAdded: false, gemini: { added: true }, codex: { added: false },
  sessions: [{ id: 'a', name: 'claude-code', last: now - 60e3, calls: 3 }, { id: 'b', name: 'Cursor', last: now - 3600e3, calls: 1 }] };
const sum = K.mcpSummary(srv, gw, now);
ok(sum.servers === 4 && sum.on === 3 && sum.connected === 1 && sum.errors === 1 && sum.tools === 12 && sum.gateway && sum.clients === 2 && sum.live === 1, 'tóm tắt MCP: đếm máy chủ bật/kết nối/lỗi, lệnh, AI đã cài và đang nối');
const rows = K.clientRows(gw);
ok(rows.map((r) => r.id).join() === 'claude-code,claude-desktop,codex,gemini' && rows[0].added && !rows[1].added && rows[3].added && !rows[0].needsCli, 'bảng AI đã cài: đọc trạng thái từng client');
ok(K.clientRows({ ...gw, claudeCode: false }).find((r) => r.id === 'claude-code').needsCli && K.clientRows({ locked: true }).length === 0, 'chưa có lệnh claude thì báo; cổng bị khoá thì không hiện');
const ls = K.liveSessions(gw.sessions, now);
ok(ls[0].id === 'a' && ls[0].live && !ls[1].live && K.liveSessions(null).length === 0, 'phiên đang nối: mới nhất lên đầu, sống trong 15 phút');

const pr = K.policyRows({ vps_deploy: 'always', terminal_run: 'deny', mcp_x__gone: 'always', bad: 'ask' }, [{ name: 'vps_deploy', title: 'Triển khai VPS' }, { name: 'terminal_run', title: 'Chạy lệnh terminal' }]);
ok(pr.length === 3 && pr[0].policy === 'always' && pr.find((r) => r.name === 'mcp_x__gone').missing && pr.find((r) => r.name === 'terminal_run').label === 'Chặn' && !pr.some((r) => r.name === 'bad'), 'quyền lệnh: chỉ lệnh Luôn cho phép/Chặn, đánh dấu lệnh không còn');

const vs = K.httpSnippet(gw, 'vscode', ''); const cu = K.httpSnippet(gw, 'cursor', 'tok');
ok(vs.servers.socin.type === 'http' && vs.servers.socin.headers.Authorization === 'Bearer ••••••' && cu.mcpServers.socin.headers.Authorization === 'Bearer tok' && cu.mcpServers.socin.url === gw.url, 'mẫu HTTP: VS Code dùng servers + type, Cursor dùng mcpServers; mã khoá che khi chưa bấm hiện');

// trang + thanh trái
const html = fs.readFileSync(path.join(__dirname, 'public', 'settings.html'), 'utf8');
ok(/data-page="settings"/.test(html) && /studionav\.js/.test(html) && /settingscore\.js/.test(html) && /settingsui\.js/.test(html), 'settings.html nạp thanh trái, lõi và giao diện');
const nav = fs.readFileSync(path.join(__dirname, 'public', 'studionav.js'), 'utf8');
ok(/\['settings', 'Cài đặt', null, '\/settings\.html', 'settings'\]/.test(nav) && /item\(SETTINGS\)/.test(nav), 'thanh trái có mục Cài đặt luôn hiện');
const ui = fs.readFileSync(path.join(__dirname, 'public', 'settingsui.js'), 'utf8');
ok(['/api/ai/mcp/servers', '/api/ai/mcp/test', '/api/ai/gateway/remove', '/api/ai/gateway/sessions', '/api/ai/logout', '/api/ai/policy', '/api/ai/websearch'].every((p) => ui.includes(p)), 'giao diện gọi đủ đường quản lý MCP, đăng xuất, quyền, tìm web');
ok(!/\$\{(s|x|r|c|l|p|t|a)\.(name|title|error|tool|client|label|url|description|version|reason)\}/.test(ui.replace(/confirm\(`[^`]*`\)/g, '')), 'chữ từ máy chủ (tên, lỗi, địa chỉ) đều qua esc()');
const chat = fs.readFileSync(path.join(__dirname, 'public', 'chat.js'), 'utf8');
ok(/settings\.html#mcp/.test(chat) && !/id="mxAdd"/.test(chat) && /h === 'memory'/.test(chat), 'Thư viện trỏ sang Cài đặt → MCP (không còn form trùng), /#memory mở trí nhớ');

console.log(`\nsettings: ${pass} đạt, ${fail} lỗi`); process.exit(fail ? 1 : 0);
