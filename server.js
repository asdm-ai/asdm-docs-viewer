const express = require('express');
const path = require('path');
const fs = require('fs');
const { marked } = require('marked');
const hljs = require('highlight.js');

// --- Markdown renderer setup ---
const renderer = new marked.Renderer();
renderer.image = ({ href, title, text }) => {
  // Rewrite relative image src to /raw?rel=... (resolved at request time)
  // Preserve the original href (including ./ and ../) — post-processing handles proper joining
  let src = href;
  if (src && !/^https?:\/\//.test(src) && !src.startsWith('/raw')) {
    src = `/raw?rel=${encodeURIComponent(src)}`;
  }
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

// Strip XML declaration and DOCTYPE from an SVG string so it can be safely
// inlined into HTML. Keeps the <svg> root and all its content.
function inlineSvg(content) {
  return content
    .replace(/<\?xml[^>]*\?>/g, '')
    .replace(/<!DOCTYPE[^>]*>/g, '')
    .trim();
}

// --- Helpers ---
function buildTree(dir, base = dir) {
  const name = path.basename(dir);
  const node = { name, path: path.relative(base, dir) || '.', type: 'dir', children: [] };
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); }
  catch { return node; }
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

function makeIsInside(docsRoot) {
  return (target) => {
    const resolved = path.resolve(target);
    return resolved.startsWith(docsRoot + path.sep) || resolved === docsRoot;
  };
}

// --- App factory: returns an Express app bound to the given docs root ---
function createApp(docsRoot) {
  const isInsideDocs = makeIsInside(docsRoot);
  const app = express();
  app.use(express.json());

  app.use('/static', express.static(path.join(__dirname, 'public')));

  app.get('/api/tree', (req, res) => {
    try {
      res.json(buildTree(docsRoot));
    } catch (e) {
      res.status(500).json({ error: String(e) });
    }
  });

  app.get('/api/render', (req, res) => {
    const rel = req.query.path;
    if (typeof rel !== 'string') return res.status(400).json({ error: 'path required' });
    const abs = path.resolve(docsRoot, rel);
    if (!isInsideDocs(abs)) return res.status(403).json({ error: 'forbidden' });
    fs.readFile(abs, 'utf8', (err, raw) => {
      if (err) return res.status(404).json({ error: 'not found' });
      const ext = path.extname(abs).slice(1).toLowerCase();
      if (ext === 'md' || ext === 'markdown') {
        const html = marked.parse(raw);
        const base = path.dirname(rel).replace(/\\/g, '/');
        // Match the full <img .../> tag produced by renderer.image
        const fixed = html.replace(
          /<img src="\/raw\?rel=([^"]+)" alt="([^"]*)"( title="[^"]*")? \/>/g,
          (m, enc, alt, titlePart) => {
            const decoded = decodeURIComponent(enc);
            // Properly join base path and relative href (handles ./ and ../ correctly)
            const joined = base === '.' ? decoded : path.posix.join(base, decoded);
            // SVG: inline as <svg> element to fix browser rendering
            // (SVGs without width/height attributes don't size correctly via <img>)
            if (/\.svg$/i.test(joined)) {
              const svgAbs = path.resolve(docsRoot, joined);
              if (isInsideDocs(svgAbs)) {
                try {
                  const svgContent = fs.readFileSync(svgAbs, 'utf8');
                  const t = titlePart ? ` title=${titlePart.match(/"([^"]*)"/)[1]}` : '';
                  return `<span class="svg-inline" data-alt="${alt}"${t ? ` data-title="${titlePart.match(/"([^"]*)"/)[1]}"` : ''}>${inlineSvg(svgContent)}</span>`;
                } catch { /* fall through to <img> */ }
              }
            }
            // Other images: serve via /raw endpoint
            const tAttr = titlePart || '';
            return `<img src="/raw?path=${encodeURIComponent(joined)}" alt="${alt}"${tAttr} />`;
          }
        );
        res.type('html').send(fixed);
      } else {
        const escaped = raw.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        res.type('html').send(`<pre class="raw"><code>${escaped}</code></pre>`);
      }
    });
  });

  app.get('/raw', (req, res) => {
    const rel = req.query.path;
    if (typeof rel !== 'string') return res.status(400).send('path required');
    const abs = path.resolve(docsRoot, rel);
    if (!isInsideDocs(abs)) return res.status(403).send('forbidden');
    res.sendFile(abs);
  });

  // Serve docs files at a path that preserves their directory context, so HTML
  // previews can resolve relative CSS/JS/image references against their own
  // folder. Example: /view/product/presales/demo/page.html
  app.get('/view/*', (req, res) => {
    const rel = req.params[0];
    if (typeof rel !== 'string' || !rel) return res.status(404).send('not found');
    const abs = path.resolve(docsRoot, rel);
    if (!isInsideDocs(abs)) return res.status(403).send('forbidden');
    res.sendFile(abs, (err) => {
      if (err && !res.headersSent) res.status(404).send('not found');
    });
  });

  app.get('/', (req, res) => {
    // Inject the current package version into <html data-version="...">
    const indexPath = path.join(__dirname, 'public', 'index.html');
    fs.readFile(indexPath, 'utf8', (err, html) => {
      if (err) return res.status(500).send('index not found');
      const version = require('./package.json').version || '';
      const withVersion = html.replace(/<html\b([^>]*)>/, `<html$1 data-version="${version}">`);
      res.type('html').send(withVersion);
    });
  });

  return app;
}

// --- Start a server with the given config ---
function startServer(options = {}) {
  const docsRoot = path.resolve(options.docsRoot || process.env.DOCS_ROOT || './docs');
  const port = Number(options.port || process.env.PORT || 5060);
  const host = options.host || process.env.HOST || '0.0.0.0';
  const app = createApp(docsRoot);
  return new Promise((resolve, reject) => {
    const server = app.listen(port, host, () => {
      console.log(`Docs viewer running at http://${host === '0.0.0.0' ? 'localhost' : host}:${port}`);
      console.log(`Docs root: ${docsRoot}`);
      resolve({ app, server, docsRoot, port, host });
    });
    server.on('error', reject);
  });
}

module.exports = { createApp, startServer, buildTree };

// Auto-start when run directly (e.g., `node server.js` or `npm start`)
if (require.main === module) {
  startServer().catch(err => {
    console.error('Failed to start docs viewer:', err);
    process.exit(1);
  });
}
