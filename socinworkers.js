// Thợ Socin cho AI bên ngoài (Claude Code, Codex, Gemini CLI... gọi qua Cổng MCP của Studio).
// AI ngoài làm Điều phối: giao việc code cho đội thợ của Studio (model trên máy như Qwen3 Coder, OpenCode, jcode, Codex),
// thợ sửa file trong WORKTREE GIT RIÊNG, tự chạy lệnh kiểm tra, có soát chéo và trí nhớ đội (như delegate_task trong Socin Code).
// Việc chạy nền, trả mã việc ngay; AI ngoài xem tiến độ bằng worker_job, đọc diff bằng worker_diff, rồi gộp bằng worker_apply.
// An toàn: chỉ nhận thư mục là repo git (thợ không bao giờ sửa thẳng thư mục dự án), giao việc và gộp là lệnh "files" + noAlways
// (cổng MCP phải để quyền "Đầy đủ", AI ngoài hỏi người dùng từng lần), tối đa MAX_RUN việc chạy cùng lúc.
const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawnSync } = require('child_process');

const MAX_RUN = 3, MAX_JOBS = 30, MAX_WAIT = 50;
const obj = (properties = {}, required = []) => ({ type: 'object', properties, ...(required.length ? { required } : {}) });
const str = (description, extra = {}) => ({ type: 'string', description, ...extra });
const H = (r, d, i, o) => ({ readOnlyHint: r, destructiveHint: d, idempotentHint: i, openWorldHint: o });
const ENGINES = ['auto', 'device', 'opencode', 'jcode', 'codex', 'gemini'];

module.exports = function socinWorkers({ ai, code, roles }) {
  const jobs = new Map(); // id → việc (chỉ trong bộ nhớ; worktree của thợ vẫn còn sau khi khởi động lại, xem bằng worker_diff)
  const clip = (s, n) => { s = String(s || ''); return s.length <= n ? s : s.slice(0, Math.floor(n * 0.3)) + `\n… (lược ${s.length - n} ký tự) …\n` + s.slice(-Math.floor(n * 0.7)); };
  const sec = (ms) => Math.round(ms / 1000);
  const isRepo = (p) => { const r = spawnSync('git', ['rev-parse', '--is-inside-work-tree'], { cwd: p, encoding: 'utf8', timeout: 10000 }); return r.status === 0 && String(r.stdout).trim() === 'true'; };

  /** Thư mục dự án theo đường dẫn tuyệt đối (hoặc id thư mục của Socin Code); chưa có thì thêm vào Socin Code. Chỉ nhận repo git. */
  function project(p, { add = false } = {}) {
    const v = String(p || '').trim(); if (!v) throw new Error('Thiếu path: đường dẫn tuyệt đối của thư mục dự án (repo git), vd thư mục đang làm của bạn.');
    const byId = code.workspaces().find((w) => w.id === v); if (byId) return byId;
    const abs = path.resolve(v.replace(/^~(?=$|[\/\\])/, os.homedir()));
    if (!path.isAbsolute(v) && !/^~/.test(v)) throw new Error('path phải là đường dẫn tuyệt đối (vd /Users/ten/du-an).');
    let real; try { real = fs.realpathSync(abs); } catch { throw new Error('Không thấy thư mục ' + abs); }
    const old = code.workspaces().find((w) => w.path === real); if (old) return old;
    if (!add) throw new Error(`Thư mục ${real} chưa có trong Socin Code (chưa giao việc nào ở đây).`);
    if (!isRepo(real)) throw new Error('Thư mục chưa là repo git. Thợ chỉ làm trong worktree git riêng: chạy "git init" và commit một lần trước.');
    return code.addWorkspace(real);
  }
  const pubJob = (j) => ({ id: j.id, state: j.state, project: j.wsName, task: j.task, engine: j.engine, seconds: sec((j.done || Date.now()) - j.started), worker: j.worker || '' });
  function prune() { const done = [...jobs.values()].filter((j) => j.state !== 'running').sort((a, b) => a.started - b.started); while (jobs.size > MAX_JOBS && done.length) jobs.delete(done.shift().id); }
  const running = () => [...jobs.values()].filter((j) => j.state === 'running');
  function jobText(j) {
    const head = `Việc ${j.id} · ${j.wsName} · ${j.state === 'running' ? 'đang chạy' : j.state === 'done' ? 'xong' : j.state === 'stopped' ? 'đã dừng' : 'lỗi'} · ${sec((j.done || Date.now()) - j.started)} giây`;
    if (j.state === 'running') {
      const live = code.WT.list(j.ws).filter((x) => x.state === 'running' && x.created >= j.started - 1000).map((x) => `- thợ ${x.id}${x.name ? ' (' + x.name + ')' : ''} · ${x.engine || 'thợ'} · nhánh ${x.branch}`);
      return `${head}\nViệc: ${j.task}\n${live.length ? 'Thợ đang làm:\n' + live.join('\n') : 'Đang chuẩn bị thợ…'}\nGọi lại worker_job {"id":"${j.id}","wait":${MAX_WAIT}} để chờ tiếp.`;
    }
    const ids = j.workers && j.workers.length ? j.workers : j.worker ? [j.worker] : [];
    const next = ids.length ? `\n\nBước tiếp${ids.length > 1 ? ` (${ids.length} thợ: ${ids.join(', ')})` : ''}: worker_diff {"path":"${j.path}","id":"${ids[0]}"} để đọc diff, chạy test nếu cần, rồi worker_apply {"path":"${j.path}","id":"${ids[0]}","action":"apply"} (hoặc "discard").` : '';
    // báo cáo của thợ nhắc tên lệnh trong Studio: đổi sang tên lệnh trên cổng MCP
    const body = clip(j.text, 16000).replace(/\blist_workers\b/g, 'worker_diff').replace(/\bapply_worker\b/g, 'worker_apply');
    return `${head}\n${body}${next}`;
  }

  const TOOLS = [
    { name: 'worker_projects', title: 'Thư mục dự án của thợ Socin', access: 'read', annotations: H(true, false, true, false), plugin: 'studio',
      description: 'Danh sách thư mục dự án Socin Code trên máy (tên, đường dẫn, có là repo git, số việc thợ chờ gộp) và các việc đang giao cho thợ. Gọi trước worker_delegate để biết thợ làm được ở đâu.',
      inputSchema: obj(),
      run() {
        const ws = code.workspaces().map((w) => { const ready = code.WT.list(w.id).filter((x) => x.state === 'ready').length; return `- ${w.name} · ${w.path}${ready ? ` · ${ready} việc thợ chờ gộp` : ''}`; });
        const rj = running().map((j) => `- ${j.id} · ${j.wsName} · ${sec(Date.now() - j.started)} giây · ${j.task.slice(0, 80)}`);
        return { text: `${ws.length ? 'Thư mục dự án:\n' + ws.join('\n') : 'Chưa có thư mục dự án nào; worker_delegate với path của một repo git sẽ tự thêm.'}${rj.length ? '\n\nViệc đang chạy:\n' + rj.join('\n') : ''}` };
      } },
    { name: 'worker_delegate', title: 'Giao việc code cho thợ Socin', access: 'files', noAlways: true, annotations: H(false, true, false, true), plugin: 'studio',
      description: 'Giao việc code trọn gói cho đội thợ của Socin Studio trên máy người dùng (model trên máy như Qwen3 Coder qua Ollama, hoặc OpenCode, jcode, Codex). Thợ sửa file trong WORKTREE GIT RIÊNG (nhánh socin/tho-<id>), thư mục dự án không đổi cho tới khi worker_apply. Có verify thì thợ tự chạy lệnh đó và tự sửa khi đỏ; xong thì một model khác soát chéo. Việc chạy nền: lệnh trả mã việc ngay, xem bằng worker_job. Viết task rõ: file nào, đổi gì, tiêu chí xong. Nhiều gói độc lập: truyền tasks (tối đa 4, mỗi gói một scope không chồng nhau) để chạy song song. Chỉ nhận repo git có ít nhất một commit.',
      inputSchema: obj({
        path: str('đường dẫn tuyệt đối của repo git (thư mục bạn đang làm)'),
        task: str('việc cần làm: file nào, đổi gì, tiêu chí xong (bỏ trống nếu dùng tasks)'),
        engine: str('auto (theo Vai trò model của Studio) | device (model trên máy) | opencode | jcode | codex | gemini (chỉ trả mã đề xuất)', { enum: ENGINES }),
        verify: str('lệnh kiểm tra chạy trong worktree của thợ, vd "npm test"; đỏ thì thợ tự sửa tiếp'),
        rounds: { type: 'number', description: 'số lần thợ tự sửa khi verify đỏ (0-5)' },
        attempts: { type: 'number', description: '1-3 bản làm thử song song, giữ bản qua verify và gọn nhất' },
        scope: { type: 'array', items: { type: 'string' }, description: 'thư mục/file thợ được sửa, vd ["src/ui"]; file sửa ngoài phạm vi bị trả lại' },
        files: { type: 'array', items: { type: 'string' }, description: 'file liên quan nên đọc trước' },
        tasks: { type: 'array', description: 'nhiều gói chạy song song', items: obj({ name: str('tên ngắn'), task: str('việc'), scope: { type: 'array', items: { type: 'string' } }, engine: str('như engine'), files: { type: 'array', items: { type: 'string' } } }, ['task', 'scope']) },
        timeout: { type: 'number', description: 'giây cho mỗi thợ, mặc định 900, tối đa 1800' },
      }, ['path']),
      async run(a) {
        let w; try { w = project(a.path, { add: true }); } catch (e) { return { text: e.message, isError: true }; }
        if (!isRepo(w.path)) return { text: 'Thư mục chưa là repo git: thợ chỉ làm trong worktree git riêng.', isError: true };
        const tasks = Array.isArray(a.tasks) ? a.tasks.filter((t) => t && String(t.task || '').trim()) : [];
        const task = String(a.task || '').trim();
        if (!task && !tasks.length) return { text: 'Thiếu task (hoặc tasks).', isError: true };
        if (a.engine && !ENGINES.includes(String(a.engine))) return { text: `engine phải là một trong: ${ENGINES.join(', ')}.`, isError: true };
        if (running().length >= MAX_RUN) return { text: `Đang có ${MAX_RUN} việc chạy (${running().map((j) => j.id).join(', ')}). Chờ xong (worker_job) hoặc dừng bớt (worker_stop) rồi giao tiếp.`, isError: true };
        const id = 'j' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
        const input = { task, engine: a.engine || 'auto', verify: a.verify, rounds: a.rounds, attempts: a.attempts, scope: a.scope, files: a.files, timeout: a.timeout, isolate: true, ...(tasks.length ? { tasks } : {}) };
        const j = { id, ws: w.id, wsName: w.name, path: w.path, task: (task || tasks.map((t) => t.name || t.task).join(' | ')).slice(0, 300), engine: input.engine, started: Date.now(), state: 'running', session: 'mcp-' + id, text: '', worker: '' };
        jobs.set(id, j); prune();
        j.promise = code.callTool('delegate_task', input, { ws: w.id, session: j.session, mode: 'ask', confirmed: true })
          .then((r) => { if (j.state === 'running') j.state = r && !r.isError ? 'done' : 'error'; j.text = String((r && r.text) || ''); const ids = [...new Set([...(r && r.worker ? [r.worker] : []), ...[...j.text.matchAll(/\bid (t[a-z0-9]+)/g)].map((m) => m[1])])]; j.worker = ids[0] || ''; j.workers = ids; })
          .catch((e) => { j.state = 'error'; j.text = String(e.message || e); })
          .finally(() => { j.done = Date.now(); });
        return { text: `Đã giao việc ${id} cho thợ Socin ở ${w.name} (${w.path}). Thợ làm trong worktree riêng, thư mục dự án chưa đổi.\nXem tiến độ: worker_job {"id":"${id}","wait":${MAX_WAIT}} (chờ tối đa ${MAX_WAIT} giây mỗi lần, việc thường mất vài phút).` };
      } },
    { name: 'worker_job', title: 'Tiến độ việc của thợ Socin', access: 'read', annotations: H(true, false, true, false), plugin: 'studio',
      description: 'Xem tiến độ / kết quả một việc đã giao bằng worker_delegate: đang chạy (thợ nào, bao lâu) hoặc xong (báo cáo của thợ, kết quả verify, soát chéo, id thợ để xem diff). wait: chờ tới khi xong, tối đa 50 giây. Không có id thì liệt kê các việc gần đây.',
      inputSchema: obj({ id: str('mã việc từ worker_delegate'), wait: { type: 'number', description: 'giây chờ tới khi xong (0-50), mặc định 0' } }),
      async run(a) {
        if (!a.id) { const list = [...jobs.values()].sort((x, y) => y.started - x.started).map(pubJob); return { text: list.length ? list.map((j) => `- ${j.id} · ${j.state} · ${j.project} · ${j.seconds} giây${j.worker ? ' · thợ ' + j.worker : ''} · ${j.task.slice(0, 80)}`).join('\n') : 'Chưa giao việc nào từ lúc Studio chạy.' }; }
        const j = jobs.get(String(a.id)); if (!j) return { text: `Không có việc ${a.id} (Studio khởi động lại thì danh sách việc mất; xem kết quả thợ bằng worker_diff).`, isError: true };
        const wait = Math.max(0, Math.min(MAX_WAIT, Number(a.wait) || 0));
        if (j.state === 'running' && wait) await Promise.race([j.promise, new Promise((r) => setTimeout(r, wait * 1000))]);
        return { text: jobText(j), isError: j.state === 'error' };
      } },
    { name: 'worker_diff', title: 'Xem việc thợ Socin đã làm', access: 'read', annotations: H(true, false, true, false), plugin: 'studio',
      description: 'Kiểm định trước khi gộp: không có id thì liệt kê việc thợ trong thư mục (id, nhánh, file đổi, trạng thái; ready = chờ gộp); có id thì trả diff đầy đủ của thợ đó so với lúc giao.',
      inputSchema: obj({ path: str('đường dẫn tuyệt đối của repo git'), id: str('id thợ (từ worker_job)') }, ['path']),
      async run(a) { let w; try { w = project(a.path); } catch (e) { return { text: e.message, isError: true }; } return code.callTool('list_workers', a.id ? { id: String(a.id) } : {}, { ws: w.id, mode: 'ask' }); } },
    { name: 'worker_apply', title: 'Gộp / bỏ việc của thợ Socin', access: 'files', noAlways: true, annotations: H(false, true, false, false), plugin: 'studio',
      description: 'Sau khi đọc diff (worker_diff) và kiểm: action "apply" áp thay đổi của thợ vào thư mục dự án (chưa commit; chồng với thay đổi đang có thì không đụng gì và báo), "discard" bỏ worktree và nhánh của thợ.',
      inputSchema: obj({ path: str('đường dẫn tuyệt đối của repo git'), id: str('id thợ'), action: str('apply | discard', { enum: ['apply', 'discard'] }) }, ['path', 'id', 'action']),
      async run(a) {
        if (!['apply', 'discard'].includes(a.action)) return { text: 'action phải là apply hoặc discard.', isError: true };
        let w; try { w = project(a.path); } catch (e) { return { text: e.message, isError: true }; }
        return code.callTool('apply_worker', { id: String(a.id || ''), action: a.action }, { ws: w.id, mode: 'ask', confirmed: true });
      } },
    { name: 'worker_stop', title: 'Dừng việc của thợ Socin', access: 'edit', annotations: H(false, false, true, false), plugin: 'studio',
      description: 'Dừng một việc đang chạy đã giao bằng worker_delegate (thợ dừng, worktree dở được dọn).',
      inputSchema: obj({ id: str('mã việc') }, ['id']),
      run(a) {
        const j = jobs.get(String(a.id || '')); if (!j) return { text: `Không có việc ${a.id}.`, isError: true };
        if (j.state !== 'running') return { text: `Việc ${j.id} đã ${j.state === 'done' ? 'xong' : 'kết thúc'}, không cần dừng.` };
        const k = roles && roles.killDelegate ? roles.killDelegate(j.session) : false;
        j.state = 'stopped'; j.text = 'Người dùng (qua AI ngoài) dừng việc.';
        return { text: k ? `Đã dừng việc ${j.id}.` : `Đã đánh dấu dừng việc ${j.id} (thợ đang ở bước chuẩn bị, sẽ không báo kết quả).` };
      } },
  ];
  if (ai && typeof ai.register === 'function') ai.register(TOOLS);
  return { TOOLS, jobs };
};
