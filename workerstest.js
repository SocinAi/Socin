// Test "Thợ Socin cho AI ngoài" (socinworkers.js): Claude Code… gọi qua Cổng MCP để giao việc code cho thợ của Studio,
// xem tiến độ, đọc diff, gộp. Thợ giả là OpenCode (script shell). Không cần mạng, không cần model thật.
const fs = require('fs'); const os = require('os'); const path = require('path'); const { execSync } = require('child_process');
let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : (fail++, console.log('FAIL', m)); if (c) console.log('ok  ', m); };
const T = fs.mkdtempSync(path.join(os.tmpdir(), 'sworkers-'));
const WS = path.join(T, 'ws'); fs.mkdirSync(path.join(WS, 'socin-studio'), { recursive: true });
const json = () => {}; const body = async () => ({});

(async () => {
  // OpenCode giả: chờ một chút (để thấy trạng thái "đang chạy"), ghi file trong worktree; có STOP thì chạy lâu để thử dừng
  const BIN = path.join(T, 'bin'); fs.mkdirSync(BIN);
  fs.writeFileSync(path.join(BIN, 'opencode'), `#!/bin/sh\necho "$*" > "${path.join(T, 'oc-args')}"\ncase "$*" in *chạy-lâu*) sleep 30;; esac\nsleep 1\necho "exports.mul = (a, b) => a * b;" >> math.js\necho "ngoai" > ngoai.txt\necho "OpenCode đã thêm mul"\n`, { mode: 0o755 });
  const fakeAi = { socinPing: async () => false, socinLinked: () => false, listModels: async () => ['qwen3-coder:30b'], llmStatus: async () => ({ ready: true, config: { model: 'qwen3-coder:30b' } }), llmChat: async () => ({ ok: true, content: [{ type: 'text', text: 'KẾT LUẬN: ĐẠT' }] }) };
  const ai = require('./socinai')({ WS, cfg: { port: 1 }, json, body, ROOT: __dirname });
  const code = require('./socincode')({ WS, json, body });
  const roles = require('./socinroles')({ WS, json, body, ai: fakeAi, bins: { jcode: '', codex: '', opencode: path.join(BIN, 'opencode'), claude: '' } });
  code.setDelegate(roles.delegate, roles.killDelegate, roles.lessons, roles.attempts);
  fs.writeFileSync(path.join(WS, 'socin-studio', 'roles.json'), JSON.stringify({ team: { review: '', memory: false } }));
  const W = require('./socinworkers')({ ai, code, roles });

  const REPO = path.join(T, 'repo'); fs.mkdirSync(REPO);
  fs.writeFileSync(path.join(REPO, 'math.js'), 'exports.add = (a, b) => a + b;\n');
  fs.writeFileSync(path.join(REPO, 'mtest.js'), "const m = require('./math.js'); if (m.mul(2, 3) !== 6) process.exit(1); console.log('ok');\n");
  execSync('git init -q && git add -A && git -c user.email=a@b -c user.name=t commit -q -m i', { cwd: REPO });
  const PLAIN = path.join(T, 'plain'); fs.mkdirSync(PLAIN);

  // ---- cổng MCP: lệnh giao việc chỉ hiện khi để quyền Đầy đủ ----
  const mcpFile = path.join(WS, 'socin-studio', 'mcp.json');
  const rpc = async (method, params) => (await ai.rpc({ jsonrpc: '2.0', id: 1, method, params })).result;
  fs.writeFileSync(mcpFile, JSON.stringify({ enabled: true, token: 'x'.repeat(30), mode: 'edit', toolset: 'all' }));
  let names = (await rpc('tools/list')).tools.map((t) => t.name);
  ok(names.includes('worker_job') && names.includes('worker_diff') && names.includes('worker_projects') && !names.includes('worker_delegate') && !names.includes('worker_apply'), 'quyền "Xem và thao tác": thấy lệnh xem, không thấy giao việc/gộp');
  let r = await rpc('tools/call', { name: 'worker_delegate', arguments: { path: REPO, task: 'x' } });
  ok(r.isError && /quyền thấp hơn/.test(r.content[0].text), 'quyền thấp: gọi giao việc bị chặn ở máy chủ');
  fs.writeFileSync(mcpFile, JSON.stringify({ enabled: true, token: 'x'.repeat(30), mode: 'full', toolset: 'all' }));
  const list = (await rpc('tools/list')).tools; const del = list.find((t) => t.name === 'worker_delegate');
  ok(del && del.annotations.destructiveHint === true && del.annotations.readOnlyHint === false && list.find((t) => t.name === 'worker_apply').annotations.destructiveHint === true, 'quyền Đầy đủ: thấy giao việc + gộp, chú thích phá huỷ để AI ngoài hỏi người dùng');
  ok(/worker_delegate/.test((await rpc('initialize', {})).instructions), 'hướng dẫn cổng MCP nói cách giao việc cho thợ');

  // ---- giao việc ----
  r = await rpc('tools/call', { name: 'worker_delegate', arguments: { path: PLAIN, task: 'x' } });
  ok(r.isError && /repo git/.test(r.content[0].text), 'thư mục không phải repo git: từ chối (thợ không sửa thẳng thư mục dự án)');
  r = await rpc('tools/call', { name: 'worker_delegate', arguments: { path: 'repo', task: 'x' } });
  ok(r.isError && /tuyệt đối/.test(r.content[0].text), 'đường dẫn tương đối: từ chối');
  r = await rpc('tools/call', { name: 'worker_delegate', arguments: { path: REPO, task: 'thêm hàm mul vào math.js', engine: 'opencode', scope: ['math.js'], verify: 'node mtest.js' } });
  const jid = (/việc (j[a-z0-9]+)/.exec(r.content[0].text) || [])[1];
  ok(!r.isError && jid && /worker_job/.test(r.content[0].text), 'giao việc: trả mã việc ngay, chỉ cách xem tiến độ');
  ok(code.workspaces().some((w) => w.path === fs.realpathSync(REPO)), 'repo tự thêm vào Socin Code');
  r = await rpc('tools/call', { name: 'worker_job', arguments: { id: jid } });
  ok(/đang chạy/.test(r.content[0].text), 'tiến độ: đang chạy');
  r = await rpc('tools/call', { name: 'worker_job', arguments: { id: jid, wait: 20 } });
  const t = r.content[0].text; const wid = (/"id":"(t[a-z0-9]+)"/.exec(t) || [])[1];
  ok(!r.isError && /xong/.test(t) && /OpenCode đã thêm mul/.test(t) && /✓ node mtest\.js/.test(t), 'chờ xong: báo cáo của thợ + verify xanh');
  ok(wid && /ngoai\.txt/.test(t) && /worker_apply/.test(t) && !/list_workers|apply_worker/.test(t), 'file ngoài phạm vi bị trả lại, chỉ bước tiếp (diff → gộp)');
  ok(fs.readFileSync(path.join(REPO, 'math.js'), 'utf8').indexOf('mul') < 0, 'thư mục dự án chưa đổi trước khi gộp');
  ok(/(^| )--auto /.test(fs.readFileSync(path.join(T, 'oc-args'), 'utf8')), 'OpenCode trong worktree riêng chạy kèm --auto (không dừng chờ bấm duyệt)');
  r = await rpc('tools/call', { name: 'worker_diff', arguments: { path: REPO } });
  ok(r.content[0].text.includes(wid) && /ready/.test(r.content[0].text), 'worker_diff không id: liệt kê thợ chờ gộp');
  r = await rpc('tools/call', { name: 'worker_diff', arguments: { path: REPO, id: wid } });
  ok(/\+exports\.mul/.test(r.content[0].text) && !/b\/ngoai\.txt/.test(r.content[0].text) && /trả lại.*ngoai\.txt/.test(r.content[0].text), 'worker_diff có id: diff đúng, không có file ngoài phạm vi');
  r = await rpc('tools/call', { name: 'worker_job', arguments: {} });
  ok(r.content[0].text.includes(jid), 'worker_job không id: liệt kê việc gần đây');
  r = await rpc('tools/call', { name: 'worker_projects', arguments: {} });
  ok(r.content[0].text.includes(fs.realpathSync(REPO)) && /1 việc thợ chờ gộp/.test(r.content[0].text), 'worker_projects: thấy thư mục + việc chờ gộp');
  r = await rpc('tools/call', { name: 'worker_apply', arguments: { path: REPO, id: wid, action: 'apply' } });
  ok(!r.isError && /a \* b/.test(fs.readFileSync(path.join(REPO, 'math.js'), 'utf8')) && !fs.existsSync(path.join(REPO, 'ngoai.txt')), 'gộp: thay đổi vào thư mục dự án, file ngoài phạm vi không vào');
  execSync('node mtest.js', { cwd: REPO });
  ok(true, 'test của dự án xanh sau khi gộp');

  // ---- dừng việc, giới hạn chạy cùng lúc ----
  execSync('git -c user.email=a@b -c user.name=t commit -qam mul', { cwd: REPO });
  r = await rpc('tools/call', { name: 'worker_delegate', arguments: { path: REPO, task: 'việc chạy-lâu', engine: 'opencode' } });
  const j2 = (/việc (j[a-z0-9]+)/.exec(r.content[0].text) || [])[1];
  await new Promise((res) => setTimeout(res, 400));
  r = await rpc('tools/call', { name: 'worker_stop', arguments: { id: j2 } });
  ok(!r.isError && /dừng/.test(r.content[0].text), 'dừng việc đang chạy');
  await W.jobs.get(j2).promise;
  ok(W.jobs.get(j2).state === 'stopped' && code.WT.list().filter((x) => x.state === 'running').length === 0, 'việc đã dừng, không còn thợ chạy');
  const started = [];
  for (let i = 0; i < 4; i++) started.push(await rpc('tools/call', { name: 'worker_delegate', arguments: { path: REPO, task: 'việc chạy-lâu ' + i, engine: 'opencode' } }));
  ok(started.slice(0, 3).every((x) => !x.isError) && started[3].isError && /Đang có 3 việc/.test(started[3].content[0].text), 'tối đa 3 việc chạy cùng lúc');
  for (const j of W.jobs.values()) if (j.state === 'running') roles.killDelegate(j.session);
  await Promise.all([...W.jobs.values()].map((j) => j.promise));

  console.log(`\n${pass} đạt, ${fail} lỗi`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
