// Nút «?» và hộp hướng dẫn cách dùng của Socin Studio. Nội dung ở helpcontent.js.
// Trang có thanh trái và trang Ứng dụng: nút cạnh tên trang, cạnh tiêu đề từng phần. Trang công cụ (S VPS, Socin CI…): nút tròn góc phải dưới,
// ẩn khi công cụ nằm trong trang Ứng dụng vì nút ở đầu trang đó đã hướng dẫn đúng công cụ đang mở.
(() => {
'use strict';
const H = window.SocinHelp; if (!H) return;
const TOOL = document.currentScript && document.currentScript.dataset.help; // trang công cụ: <script src="/helpui.js" data-help="vps">
const VIEWS = ['chat', 'projects', 'plugins', 'flows', 'agents', 'schedules'];
const URLS = { chat: '/', projects: '/#projects', plugins: '/#plugins', flows: '/#flows', agents: '/#agents', schedules: '/#schedules', code: '/code.html', browser: '/browser.html', terminal: '/terminal.html', station: '/station.html', monitor: '/monitor.html', settings: '/settings.html', apps: '/apps.html', flow: '/flow.html' };
const nav = document.getElementById('railnav');
const inApps = (() => { try { return window.parent !== window && window.parent.location.pathname === '/apps.html'; } catch { return false; } })();
const onApps = location.pathname === '/apps.html';

function el(tag, attrs, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else if (v != null) n.setAttribute(k, v);
  n.append(...kids.flat().filter((k) => k != null)); return n;
}
/** Khoá hướng dẫn của trang đang mở. */
function pageKey() {
  if (TOOL) return TOOL;
  if (onApps) { const h = location.hash.slice(1); return h && !h.startsWith('c-') && h !== 'home' ? h : 'apps'; }
  const p = nav && nav.dataset.page;
  if (p === 'chat') return VIEWS.find((v) => { const s = document.getElementById('v-' + v); return s && !s.hidden; }) || 'chat';
  return p || null;
}
/** Trang Cài đặt mở mục nào thì hướng dẫn mục đó. */
const startPart = (key) => (key === 'settings' && window.SettingsCore ? (window.SettingsCore.SECTIONS.find((s) => s.id === window.SettingsCore.sectionOf(location.hash)) || {}).label : null);

// ---------- hộp hướng dẫn ----------
let from = null;
function box() {
  let d = document.getElementById('helpDlg'); if (d) return d;
  d = el('dialog', { id: 'helpDlg', 'aria-labelledby': 'helpTitle' });
  d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
  d.addEventListener('keydown', (e) => { if (e.key === 'Escape') e.stopPropagation(); }); // Esc chỉ đóng hộp này, không dừng việc trợ lý đang làm
  d.addEventListener('close', () => { if (from && from.isConnected) from.focus(); from = null; });
  document.body.append(d); return d;
}
function show(key, part) {
  const page = H.PAGES[key]; if (!page) return; const p = part ? page.parts[part] : page; const d = box();
  const list = (tag, a) => el(tag, {}, a.map((t) => el('li', {}, t)));
  const block = (t, body) => el('section', {}, el('h3', {}, t), body);
  const others = part ? [] : Object.keys(page.parts || {});
  const see = part ? [] : (page.see || []).filter((k) => H.PAGES[k] && k !== key);
  d.replaceChildren(el('div', { class: 'help-box' },
    el('header', {}, el('h2', { id: 'helpTitle' }, part || page.title), el('button', { type: 'button', class: 'help-x', 'aria-label': 'Đóng hướng dẫn', onclick: () => d.close() }, '✕')),
    el('div', { class: 'help-body' },
      part ? el('button', { type: 'button', class: 'help-back', onclick: () => show(key) }, '← ' + page.title) : null,
      el('p', {}, p.what), block('Cách dùng', p.steps.length > 1 ? list('ol', p.steps) : el('p', {}, p.steps[0])),
      p.tips ? block('Lưu ý', list('ul', p.tips)) : null,
      others.length ? block('Các phần trong màn này', el('div', { class: 'help-row' }, others.map((k) => el('button', { type: 'button', onclick: () => show(key, k) }, k)))) : null,
      see.length ? block('Màn liên quan', el('div', { class: 'help-row' }, see.map((k) => el('a', { href: URLS[k] || '/apps.html#' + k, onclick: () => d.close(), target: TOOL && window.parent !== window ? '_top' : null }, H.PAGES[k].title)))) : null),
    el('footer', {}, el('button', { type: 'button', class: 'help-ok', onclick: () => d.close() }, 'Đã hiểu'))));
  if (!d.open) { from = document.activeElement; d.showModal(); }
  d.querySelector('.help-body').scrollTop = 0; d.querySelector('.help-ok').focus();
}
/** Dấu hỏi vẽ bằng CSS nên chữ của tiêu đề không đổi (mã khác đọc textContent). */
const dot = (open, cls) => el('button', { type: 'button', class: 'helpdot' + (cls ? ' ' + cls : ''), title: 'Cách dùng', 'aria-label': 'Cách dùng', onclick: (e) => { e.preventDefault(); e.stopPropagation(); open(); } });

// ---------- đặt nút ----------
const HEADS = 'h2,h3,h4,.box > b:first-child,.cfg .ch b,#sideTitle';
function decorate() {
  const key = pageKey(); const page = H.PAGES[key];
  if (main) main.hidden = !page;
  if (!page || !page.parts) return;
  for (const h of document.querySelectorAll(HEADS)) {
    if (h.closest('#helpDlg,.msgs,.msgv,iframe')) continue; // không gắn vào chữ trong câu trả lời
    const old = h.querySelector(':scope > .helpdot'); const part = H.partFor(page, h.textContent);
    if (old && old.dataset.part === part) continue; if (old) old.remove(); if (!part) continue;
    const b = dot(() => show(pageKey(), part)); b.dataset.part = part; h.append(b);
  }
}
let main = null;
function init() {
  const open = () => { const k = pageKey(); show(k, startPart(k)); };
  if (TOOL) { if (!inApps) document.body.append(dot(open, 'float')); }
  else {
    const h1 = document.querySelector('.top h1'); if (!h1) return;
    main = dot(open, 'main-dot'); main.id = 'helpBtn';
    if (onApps) { const row = el('div', { class: 'help-title' }); h1.replaceWith(row); row.append(h1, main); } else h1.after(main);
  }
  let wait = false;
  new MutationObserver(() => { if (!wait) { wait = true; requestAnimationFrame(() => { wait = false; decorate(); }); } }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] });
  window.addEventListener('hashchange', decorate); decorate();
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
