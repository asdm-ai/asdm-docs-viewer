#!/usr/bin/env node
const { startServer } = require('../server');

const pkg = require('../package.json');

function printHelp() {
  console.log(`
${pkg.name} v${pkg.version}

Usage:
  asdm-docs-viewer [path-to-docs] [options]

Arguments:
  path-to-docs     Path to the directory containing Markdown docs.
                   If omitted, uses $DOCS_ROOT or ./docs.

Options:
  --port <n>       HTTP port (default: 5060, or $PORT)
  --host <addr>    Bind address (default: 0.0.0.0, or $HOST)
  --open           Open the browser after start (macOS/Linux/Windows)
  --help, -h       Show this help
  --version, -v    Print version

Environment:
  DOCS_ROOT         Same as the positional path argument
  PORT              Same as --port
  HOST              Same as --host

Examples:
  asdm-docs-viewer ./docs
  asdm-docs-viewer ~/projects/asdm-agentlink/docs --port 8080 --open
  DOCS_ROOT=./docs PORT=8080 asdm-docs-viewer
`);
}

function parseArgs(argv) {
  const opts = { docsRoot: null, port: null, host: null, open: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--help' || a === '-h') { printHelp(); process.exit(0); }
    if (a === '--version' || a === '-v') { console.log(pkg.version); process.exit(0); }
    if (a === '--open') { opts.open = true; continue; }
    if (a === '--port') { opts.port = argv[++i]; continue; }
    if (a === '--host') { opts.host = argv[++i]; continue; }
    if (a.startsWith('--')) {
      console.error(`Unknown option: ${a}`);
      process.exit(2);
    }
    if (opts.docsRoot) {
      console.error(`Unexpected positional argument: ${a}`);
      process.exit(2);
    }
    opts.docsRoot = a;
  }
  return opts;
}

function openBrowser(url) {
  const { exec } = require('child_process');
  const cmd = process.platform === 'darwin'
    ? `open ${url}`
    : process.platform === 'win32'
      ? `start ${url}`
      : `xdg-open ${url}`;
  exec(cmd, () => {});
}

const opts = parseArgs(process.argv.slice(2));
startServer({
  docsRoot: opts.docsRoot || process.env.DOCS_ROOT,
  port: opts.port || process.env.PORT,
  host: opts.host || process.env.HOST,
}).then(({ port, host }) => {
  if (opts.open) {
    const display = host === '0.0.0.0' ? 'localhost' : host;
    openBrowser(`http://${display}:${port}`);
  }
}).catch(err => {
  console.error('Failed to start docs viewer:', err);
  process.exit(1);
});
