// Test nút «?» (hướng dẫn cách dùng): nội dung helpcontent.js khớp giao diện; phần trình duyệt chạy khi có Playwright.
// HELP_SHOTS=<thư mục> để lưu ảnh chụp.
const fs = require('fs'); const os = require('os'); const path = require('path'); const { spawn } = require('child_process');
const H = require('./public/helpcontent.js');
let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : (fail++, console.log('FAIL', m)); if (c) console.log('ok  ', m); };
const PUB = path.join(__dirname, 'public'); const nfc = (s) => String(s).normalize('NFC').replace(/&amp;/g, '&');
const PAGES = H.PAGES;
const src = nfc(fs.readdirSync(PUB).filter((f) => /\.(js|html)$/.test(f) && !/^help/.test(f)).map((f) => fs.readFileSync(path.join(PUB, f), 'utf8')).join('\n') + fs.readFileSync(path.join(__dirname, 'server.js'), 'utf8'));

// ---------- nội dung ----------
const entries = Object.entries(PAGES).flatMap(([k, p]) => [[k, p], ...Object.entries(p.parts || {}).map(([n, x]) => [k + ' › ' + n, x])]);
const bad = (f) => entries.filter(([, x]) => f(x)).map(([k]) => k).join(', ');
ok(!bad((x) => !(x.what && x.steps && x.steps.length)), 'mục nào cũng có công dụng và các bước ' + bad((x) => !(x.what && x.steps && x.steps.length)));
const miss = entries.flatMap(([k, x]) => [x.what, ...x.steps, ...(x.tips || [])].flatMap((t) => [...t.matchAll(/«([^»]+)»/g)].map((m) => m[1]).filter((n) => !src.includes(nfc(n))).map((n) => `${k}: «${n}»`)));
ok(!miss.length, 'tên nút trong «…» đều có trên giao diện ' + miss.join(' | '));
const missPart = Object.entries(PAGES).flatMap(([k, p]) => Object.keys(p.parts || {}).filter((n) => !src.includes(nfc(n))).map((n) => k + ': ' + n));
ok(!missPart.length, 'tên phần con có trên giao diện ' + missPart.join(' | '));
ok(Object.values(PAGES).every((p) => (p.see || []).every((k) => PAGES[k])), 'màn liên quan có thật');
const nav = fs.readFileSync(path.join(PUB, 'studionav.js'), 'utf8'); const ids = [...nav.slice(nav.indexOf('const MAIN'), nav.indexOf('const item')).matchAll(/\['([a-z]+)', '/g)].map((m) => m[1]);
ok(ids.length > 10 && ids.every((k) => PAGES[k]), 'mọi mục thanh trái có hướng dẫn: ' + ids.filter((k) => !PAGES[k]).join());
const apps = [...fs.readFileSync(path.join(__dirname, 'server.js'), 'utf8').matchAll(/\{ id: '([a-z]+)', name: '[^']+', icon: '[^']+', type: '(internal|web)'/g)].map((m) => m[1]);
ok(apps.length > 8 && apps.every((k) => PAGES[k]), 'mọi công cụ trong trang Ứng dụng có hướng dẫn: ' + apps.filter((k) => !PAGES[k]).join());
const pg0 = { parts: { 'Tệp': {}, 'Thay đổi': {}, '1 · Cài tiện ích': {} } };
ok(H.partFor(pg0, '📎 Tệp (3)') === 'Tệp' && H.partFor(pg0, 'Tệp tin khác') === null && H.partFor(pg0, '1 · Cài tiện ích (một lần)') === '1 · Cài tiện ích', 'khớp tiêu đề theo đầu câu, trọn từ');

// ---------- trình duyệt ----------
(async () => {
  let pw; try { pw = require('playwright'); } catch { console.log('(bỏ qua phần trình duyệt: không có Playwright)'); return done(); }
  const T = fs.mkdtempSync(path.join(os.tmpdir(), 'help-')); const PORT = require('./testport')(); const SHOTS = process.env.HELP_SHOTS || '';
  fs.writeFileSync(path.join(T, 'c.json'), JSON.stringify({ port: PORT, workspace: path.join(T, 'ws') }));
  const srv = spawn(process.execPath, ['server.js'], { cwd: __dirname, env: { ...process.env, HOME: T, SHUB_CONFIG: path.join(T, 'c.json'), SHUB_NO_TIMER: '1' }, stdio: 'ignore' });
  const base = `http://127.0.0.1:${PORT}`; let b;
  try {
    for (let i = 0; i < 60; i++) { try { if ((await fetch(base + '/api/apps')).ok) break; } catch {} await new Promise((r) => setTimeout(r, 200)); }
    b = await pw.chromium.launch(); const errs = [];
    const open = async (o = {}) => { const c = await b.newContext({ viewport: { width: 1280, height: 860 }, ...(SHOTS ? { deviceScaleFactor: 2 } : {}), ...o }); await c.addInitScript(() => { try { localStorage.setItem('sc.offlineOk', 'true'); } catch {} }); const p = await c.newPage(); p.setDefaultTimeout(8000); p.on('pageerror', (e) => errs.push(p.url() + ' ' + e.message)); return p; };
    const shot = async (p, n) => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, n + '.png') }); };
    const title = (p) => p.locator('#helpTitle').textContent();
    const p = await open();
    // từng màn của Studio
    const views = ['/', '/#projects', '/#plugins', '/#flows', '/#agents', '/#schedules', '/code.html', '/browser.html', '/terminal.html', '/station.html', '/monitor.html', '/apps.html'];
    const want = ['chat', 'projects', 'plugins', 'flows', 'agents', 'schedules', 'code', 'browser', 'terminal', 'station', 'monitor', 'apps']; const got = [];
    for (const v of views) {
      await p.goto('about:blank'); await p.goto(base + v); await p.locator('#helpBtn').waitFor();
      const id = v.startsWith('/#') ? v.slice(2) : ''; if (id) await p.locator('#v-' + id).waitFor({ state: 'visible' });
      await p.locator('#helpBtn').click(); got.push(await title(p)); await p.waitForTimeout(250); await shot(p, 'studio-' + want[got.length - 1]); await p.keyboard.press('Escape');
    }
    ok(got.join() === want.map((k) => PAGES[k].title).join(), 'nút ? cạnh tên mở đúng hướng dẫn từng màn: ' + got.join(', '));
    // phần con, quay lại, đóng bằng bấm ra ngoài
    await p.goto(base + '/browser.html'); await p.locator('.box b .helpdot').first().click(); const part = await title(p);
    await p.locator('.help-back').click(); const back = await title(p); await p.mouse.click(5, 5);
    ok(part === '1 · Cài tiện ích' && back === 'Trình duyệt' && !(await p.locator('#helpDlg').evaluate((d) => d.open)), 'nút ? ở tiêu đề phần con mở đúng phần, quay lại màn, bấm ra ngoài thì đóng');
    // Cài đặt theo mục
    await p.goto(base + '/settings.html#mcp'); await p.locator('#helpBtn').click(); ok(await title(p) === 'MCP', 'Cài đặt: mở mục nào hướng dẫn mục đó'); await shot(p, 'studio-cai-dat-mcp'); await p.keyboard.press('Escape');
    // trang Ứng dụng: nút theo công cụ, trang nhúng không có nút thứ hai
    await p.goto(base + '/apps.html#vps'); await p.frameLocator('#fr').locator('body').waitFor(); await p.waitForFunction(() => document.getElementById('ttl').textContent === 'S VPS');
    await p.locator('#helpBtn').click(); ok(await title(p) === 'S VPS' && await p.frameLocator('#fr').locator('.helpdot').count() === 0, 'Ứng dụng: nút ? theo công cụ đang mở, không trùng nút'); await shot(p, 'studio-ung-dung-vps');
    await p.goto(base + '/ci.html'); await p.locator('.helpdot.float').click(); ok(await title(p) === 'Socin CI', 'mở công cụ ở cửa sổ riêng vẫn có nút ?'); await shot(p, 'studio-ci-cua-so-rieng');
    // chữ đang gõ còn nguyên, Esc không đóng nhầm hộp dưới
    await p.goto(base + '/code.html'); await p.locator('#wsBtn').click(); await p.waitForFunction(() => document.getElementById('pkPath').value); await p.locator('#pkPath').fill('/tmp/abc'); await p.locator('#pickDlg h3 .helpdot').click(); await shot(p, 'studio-chon-thu-muc'); await p.keyboard.press('Escape');
    ok(await p.locator('#pickDlg').evaluate((d) => d.open) && await p.locator('#pkPath').inputValue() === '/tmp/abc', 'đóng hướng dẫn, hộp đang mở và chữ đang gõ còn nguyên');
    // điện thoại + tối
    const m = await open({ viewport: { width: 390, height: 844 }, colorScheme: 'dark' }); await m.goto(base + '/#agents'); await m.locator('#v-agents').waitFor({ state: 'visible' }); await m.locator('#helpBtn').click();
    const r = await m.locator('#helpDlg').boundingBox(); ok(r.x === 0 && r.width === 390 && r.y + r.height <= 845, 'điện thoại: hộp vừa màn hình'); await shot(m, 'studio-dien-thoai');
    ok(!errs.length, 'không lỗi trang ' + errs.join(' | '));
  } catch (e) { ok(false, 'trình duyệt: ' + e.message); } finally { if (b) await b.close(); srv.kill(); }
  done();
})();
function done() { console.log(`\n${pass} đạt, ${fail} lỗi`); process.exit(fail ? 1 : 0); }
