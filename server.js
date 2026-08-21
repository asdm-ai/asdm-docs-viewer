const express = require('express');
const path = require('path');
const fs = require('fs');
const { marked } = require('marked');
const hljs = require('highlight.js');

const DOCS_ROOT = path.resolve(__dirname, '..', 'asdm-agentlink', 'docs');
const PORT = 5060;

const app = express();
app.use(express.json());

// --- Markdown renderer setup ---
const renderer = new marked.Renderer();
const origImage = renderer.image.bind(renderer);
renderer.image = ({ href, title, text }) => {
  // Rewrite relative image src to /raw?path=...
  let src = href;
  try {
    if (src && !/^https?:\/\//.test(src) && !src.startsWith('/raw')) {
      const u = new URL(src, 'http://x');
      const rel = u.pathname;
      // href is relative to the markdown file; resolution happens at request time via ?base=
      src = `/raw?rel=${encodeURIComponent(rel)}`;
    }
  } catch { /* fall through with original */ }
  const t = title ? ` title="${title}"` : '';
  return `<img src="${src}" alt="${text}"${t} />`;
};

marked.setOptions({
  renderer,
  gfm: true,
  breaks: false,
  highlight: (code, lang) => {
    if (lang && hljs.getLanguage(lang)) {
      try { return hljs.highlight(code, { language: lang }).value; } catch {}
    }
    return hljs.highlightAuto(code).value;
  },
});

// --- Helpers ---
function buildTree(dir, base = dir) {
  const name = path.basename(dir);
  const node = { name, path: path.relative(base, dir) || '.', type: 'dir', children: [] };
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); }
  catch { return node; }
  // Sort: dirs first, then files, alphabetical, ignore hidden
  entries = entries.filter(e => !e.name.startsWith('.'));
  entries.sort((a, b) => {
    if (a.isDirectory() !== b.isDirectory()) return a.isDirectory() ? -1 : 1;
    return a.name.localeCompare(b.name);
  });
  for (const e of entries) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) {
      node.children.push(buildTree(full, base));
    } else {
      node.children.push({
        name: e.name,
        path: path.relative(base, full),
        type: 'file',
        ext: path.extname(e.name).slice(1).toLowerCase(),
      });
    }
  }
  return node;
}

function isInsideDocs(target) {
  const resolved = path.resolve(target);
  return resolved.startsWith(DOCS_ROOT + path.sep) || resolved === DOCS_ROOT;
}

// --- Routes ---

// Static UI
app.use('/static', express.static(path.join(__dirname, 'public')));

// API: tree
app.get('/api/tree', (req, res) => {
  try {
    const tree = buildTree(DOCS_ROOT);
    res.json(tree);
  } catch (e) {
    res.status(500).json({ error: String(e) });
  }
});

// API: render a markdown file to HTML
app.get('/api/render', (req, res) => {
  const rel = req.query.path;
  if (typeof rel !== 'string') return res.status(400).json({ error: 'path required' });
  const abs = path.resolve(DOCS_ROOT, rel);
  if (!isInsideDocs(abs)) return res.status(403).json({ error: 'forbidden' });
  fs.readFile(abs, 'utf8', (err, raw) => {
    if (err) return res.status(404).json({ error: 'not found' });
    const ext = path.extname(abs).slice(1).toLowerCase();
    if (ext === 'md' || ext === 'markdown') {
      // Prepend a base query param so renderer can resolve images (handled client-side by rewriter below)
      const html = marked.parse(raw);
      // Rewrite relative image URLs to include base path of the markdown file
      const base = path.dirname(rel).replace(/\\/g, '/');
      const fixed = html.replace(/<img src="\/raw\?rel=([^"]+)"/g, (m, enc) => {
        const decoded = decodeURIComponent(enc);
        const joined = base === '.' ? decoded : `${base}/${decoded}`;
        return `<img src="/raw?path=${encodeURIComponent(joined)}"`;
      });
      res.type('html').send(fixed);
    } else {
      // Non-markdown: return as raw text wrapped in <pre>
      const escaped = raw.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      res.type('html').send(`<pre class="raw"><code>${escaped}</code></pre>`);
    }
  });
});

// API: raw file (for images, etc.)
app.get('/raw', (req, res) => {
  const rel = req.query.path;
  if (typeof rel !== 'string') return res.status(400).send('path required');
  const abs = path.resolve(DOCS_ROOT, rel);
  if (!isInsideDocs(abs)) return res.status(403).send('forbidden');
  res.sendFile(abs);
});

// Root: serve the UI
app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));

app.listen(PORT, () => {
  console.log(`Docs viewer running at http://localhost:${PORT}`);
  console.log(`Docs root: ${DOCS_ROOT}`);
});
