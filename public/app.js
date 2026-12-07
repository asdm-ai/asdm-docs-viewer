const treeEl = document.getElementById('tree');
const contentEl = document.getElementById('content');
const crumbEl = document.getElementById('crumb');
const searchEl = document.getElementById('search');
const hamburger = document.getElementById('hamburger');
const sidebarBackdrop = document.getElementById('sidebar-backdrop');
const sidebar = document.getElementById('sidebar');
const resizeHandle = document.getElementById('resize-handle');
const versionEl = document.getElementById('version');
const expandToggle = document.getElementById('expand-toggle');
const topbarEl = document.querySelector('.topbar');

let currentPath = null;

// --- Mobile sidebar open/close (drawer) ---
function isMobile() {
  return window.matchMedia('(max-width: 768px)').matches;
}
function openSidebar() { document.body.classList.add('sidebar-open'); }
function closeSidebar() { document.body.classList.remove('sidebar-open'); }

// --- Desktop sidebar collapse (full hide) ---
const COLLAPSED_KEY = 'docs-viewer:sidebar-collapsed';
const WIDTH_KEY = 'docs-viewer:sidebar-w';
const MIN_W = 220;
const MAX_W = 600;
const DEFAULT_W = 300;

function loadCollapsed() {
  try { return localStorage.getItem(COLLAPSED_KEY) === '1'; } catch { return false; }
}
function saveCollapsed(v) {
  try { localStorage.setItem(COLLAPSED_KEY, v ? '1' : '0'); } catch {}
}
function loadWidth() {
  const raw = parseInt(localStorage.getItem(WIDTH_KEY), 10);
  return Number.isFinite(raw) && raw >= MIN_W && raw <= MAX_W ? raw : DEFAULT_W;
}
function saveWidth(w) {
  try { localStorage.setItem(WIDTH_KEY, String(Math.round(w))); } catch {}
}
function applyWidth(w) {
  document.documentElement.style.setProperty('--sidebar-w', w + 'px');
}

// Hamburger: desktop = toggle collapse; mobile = toggle drawer
function onHamburgerClick() {
  if (isMobile()) {
    document.body.classList.toggle('sidebar-open');
  } else {
    const collapsed = !document.body.classList.contains('sidebar-collapsed');
    document.body.classList.toggle('sidebar-collapsed', collapsed);
    saveCollapsed(collapsed);
  }
}
hamburger.addEventListener('click', onHamburgerClick);
sidebarBackdrop.addEventListener('click', closeSidebar);

// Close drawer when switching to desktop
window.matchMedia('(max-width: 768px)').addEventListener('change', e => {
  if (!e.matches) {
    closeSidebar();
    // Reapply desktop collapsed state on resize
    document.body.classList.toggle('sidebar-collapsed', loadCollapsed());
    applyWidth(loadWidth());
  } else {
    // Switching to mobile: clear desktop collapse so the drawer can open
    document.body.classList.remove('sidebar-collapsed');
    document.documentElement.style.removeProperty('--sidebar-w');
  }
});

// --- Resize handle (desktop only) ---
let dragging = false;
function startDrag(e) {
  if (isMobile()) return; // no resize on mobile drawer
  // Don't allow resize while collapsed
  if (document.body.classList.contains('sidebar-collapsed')) return;
  // Only the primary button starts a drag; ignore right/middle clicks.
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  dragging = true;
  resizeHandle.classList.add('dragging');
  document.body.style.cursor = 'col-resize';
  document.body.style.userSelect = 'none';
  // Keep receiving pointer events while dragging, even outside the handle.
  try { resizeHandle.setPointerCapture(e.pointerId); } catch {}
  e.preventDefault();
}
function onMove(e) {
  if (!dragging) return;
  const x = e.clientX;
  const rect = sidebar.getBoundingClientRect();
  const newW = x - rect.left;
  const clamped = Math.max(MIN_W, Math.min(MAX_W, newW));
  applyWidth(clamped);
}
function endDrag() {
  if (!dragging) return;
  dragging = false;
  resizeHandle.classList.remove('dragging');
  document.body.style.cursor = '';
  document.body.style.userSelect = '';
  // Read applied value and persist
  const w = parseInt(getComputedStyle(document.documentElement).getPropertyValue('--sidebar-w'), 10);
  if (Number.isFinite(w)) saveWidth(w);
}
resizeHandle.addEventListener('pointerdown', startDrag);
resizeHandle.addEventListener('pointermove', onMove);
resizeHandle.addEventListener('pointerup', endDrag);
resizeHandle.addEventListener('pointercancel', endDrag);
// Safety net: never leave the handle stuck in drag mode.
window.addEventListener('blur', endDrag);

// --- Initial state ---
(function initSidebar() {
  if (!isMobile()) {
    document.body.classList.toggle('sidebar-collapsed', loadCollapsed());
    applyWidth(loadWidth());
  }
})();

// Display version (injected by server as data-version on <html> or via global)
const ver = document.documentElement.getAttribute('data-version') || '';
if (ver && versionEl) versionEl.textContent = 'v' + ver;

// --- Mobile expand-toggle for 3-row header (path + search rows) ---
const HEADER_EXPANDED_KEY = 'docs-viewer:header-expanded';
function loadHeaderExpanded() {
  try { return localStorage.getItem(HEADER_EXPANDED_KEY) === '1'; } catch { return false; }
}
function saveHeaderExpanded(v) {
  try { localStorage.setItem(HEADER_EXPANDED_KEY, v ? '1' : '0'); } catch {}
}
function syncTopbarHeight() {
  // Sync --topbar-h so .layout / .sidebar / .backdrop track the actual topbar height
  const h = topbarEl ? topbarEl.getBoundingClientRect().height : 52;
  document.documentElement.style.setProperty('--topbar-h', h + 'px');
}
function applyHeaderExpanded(expanded) {
  document.body.classList.toggle('header-expanded', expanded);
  // Wait for layout to settle, then sync height
  requestAnimationFrame(syncTopbarHeight);
}
if (expandToggle) {
  expandToggle.addEventListener('click', () => {
    const next = !document.body.classList.contains('header-expanded');
    applyHeaderExpanded(next);
    saveHeaderExpanded(next);
  });
}
// Apply persisted state on load (mobile only matters; desktop ignores the class via CSS)
applyHeaderExpanded(isMobile() && loadHeaderExpanded());
// Keep --topbar-h in sync on resize / orientation change
window.addEventListener('resize', syncTopbarHeight);
window.addEventListener('orientationchange', syncTopbarHeight);
if (topbarEl && typeof ResizeObserver !== 'undefined') {
  new ResizeObserver(syncTopbarHeight).observe(topbarEl);
}
// Initial sync
syncTopbarHeight();
// When switching to desktop, clear mobile-expanded so the desktop layout shows everything
window.matchMedia('(max-width: 768px)').addEventListener('change', e => {
  if (!e.matches) {
    document.body.classList.remove('header-expanded');
    document.documentElement.style.removeProperty('--topbar-h');
  } else {
    applyHeaderExpanded(loadHeaderExpanded());
  }
});

const STORAGE_KEY = 'docs-viewer:expanded';
const ACTIVE_KEY = 'docs-viewer:active';

// Load persisted expanded set + active path from localStorage
function loadExpandedSet() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return new Set(JSON.parse(raw || '[]'));
  } catch { return new Set(); }
}
function saveExpandedSet(set) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify([...set])); }
  catch {}
}
const expandedSet = loadExpandedSet();

// Treat '.' (root) as always expanded. Any other dir is expanded only if in set.
function isExpanded(dirPath) {
  return dirPath === '.' || expandedSet.has(dirPath);
}

async function loadTree() {
  const r = await fetch('/api/tree');
  const data = await r.json();
  treeEl.innerHTML = '';
  treeEl.appendChild(renderNode(data, true));
  // Determine initial file: URL hash takes precedence, then localStorage active
  const initial = pathFromHash() || localStorage.getItem(ACTIVE_KEY);
  if (initial) {
    loadFile({ path: initial });
  }
}

// --- URL hash routing: #/<relative/path/to/file.md> ---
function pathFromHash() {
  const h = location.hash;
  if (!h || h === '#' || h === '#/') return null;
  // Format: #/path/to/file.md
  let p = h.replace(/^#\/?/, '');
  // Decode percent-encoded characters (e.g. spaces, non-ASCII)
  try { p = decodeURIComponent(p); } catch {}
  return p || null;
}

function applyHashToUrl(filePath) {
  const newHash = '#/' + filePath;
  if (location.hash !== newHash) {
    // Assigning location.hash pushes a history entry and fires hashchange.
    // The hashchange handler dedups against currentPath to avoid a loop.
    location.hash = newHash;
  }
}

window.addEventListener('hashchange', () => {
  const p = pathFromHash();
  if (p && p !== currentPath) {
    loadFile({ path: p });
  }
});

// SVG icons (Lucide-style, stroke=currentColor)
const ICONS = {
  chevron: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>',
  folder: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.93a2 2 0 0 1-1.66-.9l-.82-1.2A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13c0 1.1.9 2 2 2Z"/></svg>',
  folderOpen: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 14 1.45-2.9A2 2 0 0 1 9.24 10H20a2 2 0 0 1 1.94 2.5l-1.55 6a2 2 0 0 1-1.94 1.5H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3.93a2 2 0 0 1 1.66.9l.82 1.2a2 2 0 0 0 1.66.9H18a2 2 0 0 1 2 2v2"/></svg>',
  md: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><line x1="10" y1="9" x2="8" y2="9"/></svg>',
  image: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><circle cx="9" cy="9" r="2"/><polyline points="21 15 16 10 5 21"/></svg>',
  code: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/></svg>',
  default: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>',
};

function iconTypeFor(ext) {
  if (!ext) return 'default';
  if (ext === 'md' || ext === 'markdown') return 'md';
  if (['png', 'jpg', 'jpeg', 'svg', 'gif', 'webp', 'bmp'].includes(ext)) return 'image';
  if (['ts', 'tsx', 'js', 'jsx', 'json', 'sql', 'sh', 'py', 'go', 'rs', 'java', 'c', 'cpp', 'h', 'yml', 'yaml'].includes(ext)) return 'code';
  return 'default';
}

function renderNode(node, isRoot = false) {
  const wrap = document.createElement('div');
  if (node.type === 'dir') {
    wrap.className = 'dir' + (isExpanded(node.path) ? '' : ' collapsed');
    wrap.dataset.path = node.path;
    // Row is a direct child of the dir wrap (so collapsing only hides the children ul)
    const row = document.createElement('div');
    row.className = 'row';
    const chevron = document.createElement('span');
    chevron.className = 'chevron';
    chevron.innerHTML = ICONS.chevron;
    const ficon = document.createElement('span');
    ficon.className = 'ficon folder';
    // Both closed/open icons in DOM; CSS swaps them based on collapsed state
    ficon.innerHTML = `<span class="ic-closed">${ICONS.folder}</span><span class="ic-open">${ICONS.folderOpen}</span>`;
    const name = document.createElement('span');
    name.className = 'name';
    name.textContent = isRoot ? 'docs' : node.name;
    row.appendChild(chevron);
    row.appendChild(ficon);
    row.appendChild(name);
    row.addEventListener('click', () => {
      const collapsed = wrap.classList.toggle('collapsed');
      const dp = wrap.dataset.path;
      if (dp && dp !== '.') {
        if (collapsed) expandedSet.delete(dp);
        else expandedSet.add(dp);
        saveExpandedSet(expandedSet);
      }
    });
    wrap.appendChild(row);
    // Children list as a direct sibling of the row
    if (node.children && node.children.length) {
      const ul = document.createElement('ul');
      for (const c of node.children) ul.appendChild(renderNode(c));
      wrap.appendChild(ul);
    }
  } else {
    wrap.className = `file ext-${node.ext || 'unknown'}`;
    const row = document.createElement('div');
    row.className = 'row';
    row.dataset.path = node.path;
    const chevron = document.createElement('span');
    chevron.className = 'chevron';
    const type = iconTypeFor(node.ext);
    const ficon = document.createElement('span');
    ficon.className = 'ficon ' + type;
    ficon.innerHTML = ICONS[type] || ICONS.default;
    const name = document.createElement('span');
    name.className = 'name';
    name.textContent = node.name;
    row.appendChild(chevron);
    row.appendChild(ficon);
    row.appendChild(name);
    row.addEventListener('click', () => loadFile(node));
    wrap.appendChild(row);
  }
  return wrap;
}

async function loadFile(node) {
  if (currentPath === node.path) return;
  currentPath = node.path;
  localStorage.setItem(ACTIVE_KEY, node.path);
  applyHashToUrl(node.path);
  // On mobile, close the sidebar after a file is selected so the content is visible
  if (isMobile()) closeSidebar();
  document.querySelectorAll('.tree .row.active').forEach(el => el.classList.remove('active'));
  const row = treeEl.querySelector(`.row[data-path="${cssEscape(node.path)}"]`);
  if (row) row.classList.add('active');
  crumbEl.textContent = 'docs / ' + node.path.split(/[\\/]/).join(' / ');
  // Auto-expand parent dirs (and persist)
  expandParents(node.path);

  // HTML file: render with a preview/source toggle. Detect from both the
  // tree's ext and the path, since hash/deep-link loads pass only { path }.
  if (/^html?$/.test(node.ext || '') || /\.html?$/i.test(node.path || '')) {
    renderHtmlFile(node);
    return;
  }

  contentEl.classList.remove('html-file');
  contentEl.classList.add('loading');
  contentEl.innerHTML = '';
  try {
    const r = await fetch('/api/render?path=' + encodeURIComponent(node.path));
    if (!r.ok) {
      const err = await r.text();
      contentEl.innerHTML = `<div class="placeholder">无法加载：${err}</div>`;
      return;
    }
    const html = await r.text();
    contentEl.innerHTML = html;
    // Rewire relative markdown links to load via viewer
    contentEl.querySelectorAll('a[href]').forEach(a => {
      const href = a.getAttribute('href');
      if (!href || /^(https?:|mailto:|#)/.test(href)) return;
      if (/\.(md|markdown)$/i.test(href) || /\/$/ .test(href)) {
        a.addEventListener('click', e => {
          e.preventDefault();
          const base = node.path.split(/[\\/]/).slice(0, -1).join('/');
          const target = normalizeJoin(base, href);
          loadFile({ path: target, ext: 'md' });
        });
      }
    });
  } catch (e) {
    contentEl.innerHTML = `<div class="placeholder">错误：${e}</div>`;
  } finally {
    contentEl.classList.remove('loading');
  }
}

// HTML file view: toolbar + preview/source modes.
let htmlViewMode = 'preview';

function renderHtmlFile(node) {
  // Each newly opened HTML file starts in preview mode.
  htmlViewMode = 'preview';
  contentEl.classList.remove('loading');
  contentEl.classList.add('html-file');
  contentEl.innerHTML = '';

  const bar = document.createElement('div');
  bar.className = 'html-toolbar';
  const previewBtn = document.createElement('button');
  previewBtn.type = 'button';
  previewBtn.textContent = '预览';
  const sourceBtn = document.createElement('button');
  sourceBtn.type = 'button';
  sourceBtn.textContent = '源码';
  bar.appendChild(previewBtn);
  bar.appendChild(sourceBtn);

  const body = document.createElement('div');
  body.className = 'html-view-body';
  contentEl.appendChild(bar);
  contentEl.appendChild(body);

  function applyMode() {
    previewBtn.classList.toggle('active', htmlViewMode === 'preview');
    sourceBtn.classList.toggle('active', htmlViewMode === 'source');
    body.classList.toggle('is-preview', htmlViewMode === 'preview');
    body.classList.toggle('is-source', htmlViewMode === 'source');
    body.innerHTML = '';
    if (htmlViewMode === 'preview') {
      const src = '/view/' + node.path.split(/[\\/]/).map(encodeURIComponent).join('/');
      const iframe = document.createElement('iframe');
      iframe.className = 'doc-frame';
      iframe.title = node.name || node.path;
      iframe.src = src;
      body.appendChild(iframe);
    } else {
      loadHtmlSource(node, body);
    }
  }
  previewBtn.addEventListener('click', () => { htmlViewMode = 'preview'; applyMode(); });
  sourceBtn.addEventListener('click', () => { htmlViewMode = 'source'; applyMode(); });
  applyMode();
}

async function loadHtmlSource(node, body) {
  body.innerHTML = `<div class="placeholder">加载源码中…</div>`;
  try {
    const r = await fetch('/api/render?path=' + encodeURIComponent(node.path));
    if (!r.ok) {
      body.innerHTML = `<div class="placeholder">无法加载：${await r.text()}</div>`;
      return;
    }
    body.innerHTML = await r.text();
  } catch (e) {
    body.innerHTML = `<div class="placeholder">错误：${e}</div>`;
  }
}

function expandParents(filePath) {
  // Walk up the DOM and ensure each ancestor dir is expanded (and persisted)
  let row = treeEl.querySelector(`.row[data-path="${cssEscape(filePath)}"]`);
  if (!row) return;
  let p = row.parentElement;
  while (p && p !== treeEl) {
    if (p.classList && p.classList.contains('dir')) {
      const dp = p.dataset.path;
      if (p.classList.contains('collapsed')) {
        p.classList.remove('collapsed');
        if (dp && dp !== '.' && !expandedSet.has(dp)) {
          expandedSet.add(dp);
          saveExpandedSet(expandedSet);
        }
      }
    }
    p = p.parentElement;
  }
}

function normalizeJoin(base, rel) {
  const segs = (base ? base.split('/') : []);
  for (const s of rel.split('/')) {
    if (s === '..') segs.pop();
    else if (s !== '.' && s !== '') segs.push(s);
  }
  return segs.join('/');
}

function cssEscape(s) {
  return (window.CSS && CSS.escape) ? CSS.escape(s) : String(s).replace(/"/g, '\\"');
}

// Search filter
searchEl.addEventListener('input', () => {
  const q = searchEl.value.trim().toLowerCase();
  document.querySelectorAll('.tree .file').forEach(li => {
    const name = li.querySelector('.name')?.textContent.toLowerCase() || '';
    const show = !q || name.includes(q);
    li.style.display = show ? '' : 'none';
    if (q && show) {
      let p = li.parentElement;
      while (p && p !== treeEl) {
        if (p.classList && p.classList.contains('dir')) {
          p.style.display = '';
          p.classList.remove('collapsed');
        }
        p = p.parentElement;
      }
    }
  });
  if (q) {
    document.querySelectorAll('.tree .dir').forEach(d => {
      const filesInside = d.querySelectorAll('.file');
      let anyVisible = false;
      filesInside.forEach(f => { if (f.style.display !== 'none') anyVisible = true; });
      d.style.display = anyVisible ? '' : 'none';
    });
  } else {
    // Reset visibility; expansion state restored from persisted set
    document.querySelectorAll('.tree .dir').forEach(d => {
      d.style.display = '';
      const dp = d.dataset.path;
      if (dp && dp !== '.' && !expandedSet.has(dp)) {
        d.classList.add('collapsed');
      }
    });
  }
});

loadTree().catch(e => {
  treeEl.innerHTML = `<div class="placeholder">加载目录失败：${e}</div>`;
});
