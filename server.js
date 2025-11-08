const http = require('http');
const fs = require('fs');
const fsp = fs.promises;
const path = require('path');

function parseArg(name, short) {
  const idx = process.argv.findIndex((v) => v === `--${name}` || (short && v === `-${short}`));
  if (idx !== -1 && process.argv[idx + 1]) return process.argv[idx + 1];
  const eq = process.argv.find((v) => v.startsWith(`--${name}=`));
  if (eq) return eq.split('=')[1];
  return undefined;
}

const ARG_HOST = parseArg('host', 'H');
const ARG_PORT = parseArg('port', 'p');
const HOST = (process.env.HOST || ARG_HOST || '0.0.0.0');
const ENV_PORT = process.env.PORT;
const CHOSEN_PORT = (ARG_PORT || ENV_PORT || '8080');
let PORT = parseInt(CHOSEN_PORT, 10);
const allowAutoFallback = !ENV_PORT && !ARG_PORT; // only auto-advance when user didn't specify

const PUBLIC_DIR = path.join(__dirname, 'public');
const CONFIG_DIR = path.join(__dirname, 'config');
const EMBED_FILE = path.join(CONFIG_DIR, 'embed.json');

const DEFAULT_EMBED_HTML = `<iframe src="http://localhost/next-search/share?shared_id=a1f6bff6bbcb11f0a440a6d89e9dd407&from=search&auth=Y5MjkxZjJjYmJkMzExZjA5YjNkYTZkOD&tenantId=7b74c198bbbc11f0b85ca6d89e9dd407" style="width: 100%; height: 100%; min-height: 600px" frameborder="0"></iframe>`;

function contentTypeFor(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  switch (ext) {
    case '.html': return 'text/html; charset=utf-8';
    case '.js': return 'application/javascript; charset=utf-8';
    case '.css': return 'text/css; charset=utf-8';
    case '.json': return 'application/json; charset=utf-8';
    case '.svg': return 'image/svg+xml';
    case '.png': return 'image/png';
    case '.ico': return 'image/x-icon';
    default: return 'application/octet-stream';
  }
}

async function ensureConfig() {
  await fsp.mkdir(CONFIG_DIR, { recursive: true });
  try {
    await fsp.access(EMBED_FILE, fs.constants.F_OK);
  } catch {
    const init = { html: DEFAULT_EMBED_HTML, updatedAt: new Date().toISOString() };
    await fsp.writeFile(EMBED_FILE, JSON.stringify(init, null, 2), 'utf-8');
  }
}

async function readEmbed() {
  try {
    const raw = await fsp.readFile(EMBED_FILE, 'utf-8');
    const data = JSON.parse(raw);
    if (!data || typeof data.html !== 'string' || data.html.trim() === '') {
      return { html: DEFAULT_EMBED_HTML };
    }
    return { html: data.html };
  } catch {
    return { html: DEFAULT_EMBED_HTML };
  }
}

function isValidEmbed(html) {
  if (typeof html !== 'string') return false;
  const s = html.toLowerCase();
  if (!s.includes('<iframe')) return false;
  if (s.includes('<script')) return false; // basic guard
  if (html.length > 10000) return false;
  return true;
}

async function saveEmbed(html) {
  const payload = { html, updatedAt: new Date().toISOString() };
  await fsp.writeFile(EMBED_FILE, JSON.stringify(payload, null, 2), 'utf-8');
}

function notFound(res) {
  res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('Not found');
}

function badRequest(res, message) {
  res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify({ error: message || 'Bad Request' }));
}

function okJson(res, data) {
  res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(data));
}

function methodNotAllowed(res) {
  res.writeHead(405, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify({ error: 'Method Not Allowed' }));
}

async function handleApi(req, res) {
  if (req.url === '/api/health' && req.method === 'GET') {
    return okJson(res, { status: 'ok' });
  }
  if (req.url === '/api/embed') {
    if (req.method === 'GET') {
      const data = await readEmbed();
      return okJson(res, data);
    }
    if (req.method === 'POST') {
      let body = '';
      req.on('data', (chunk) => { body += chunk; if (body.length > 1024 * 64) req.destroy(); });
      req.on('end', async () => {
        try {
          const parsed = JSON.parse(body || '{}');
          const html = (parsed && parsed.html) || '';
          if (!isValidEmbed(html)) return badRequest(res, '无效的嵌入代码：只允许 <iframe>，禁止 <script>');
          await saveEmbed(html);
          return okJson(res, { ok: true });
        } catch (e) {
          return badRequest(res, '请求体必须是 JSON');
        }
      });
      return;
    }
    return methodNotAllowed(res);
  }
  return notFound(res);
}

async function serveStatic(req, res) {
  let reqPath = req.url.split('?')[0];
  if (reqPath === '/' || reqPath === '') reqPath = '/index.html';
  const filePath = path.normalize(path.join(PUBLIC_DIR, reqPath));
  if (!filePath.startsWith(PUBLIC_DIR)) {
    return notFound(res);
  }
  try {
    const data = await fsp.readFile(filePath);
    res.writeHead(200, { 'Content-Type': contentTypeFor(filePath) });
    res.end(data);
  } catch (e) {
    notFound(res);
  }
}

function listen(server, host, port) {
  return new Promise((resolve, reject) => {
    const onError = (err) => reject(err);
    server.once('error', onError);
    server.listen(port, host, () => {
      server.off('error', onError);
      resolve();
    });
  });
}

async function router(req, res) {
  if (req.url.startsWith('/api/')) {
    return handleApi(req, res);
  }
  return serveStatic(req, res);
}

async function start() {
  await ensureConfig();
  const server = http.createServer((req, res) => {
    res.setHeader('X-Powered-By', 'YingTai-KB');
    if (req.method === 'OPTIONS') {
      res.writeHead(204, {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
      });
      return res.end();
    }
    router(req, res);
  });

  const maxAttempts = allowAutoFallback ? 15 : 1;
  let attempt = 0, started = false, lastError = null;
  while (attempt < maxAttempts && !started) {
    try {
      await listen(server, HOST, PORT);
      started = true;
    } catch (e) {
      lastError = e;
      if (e && e.code === 'EADDRINUSE' && allowAutoFallback) {
        PORT += 1;
        attempt += 1;
        continue;
      }
      throw e;
    }
  }

  if (!started) {
    throw lastError || new Error('Failed to bind to a port');
  }

  const addr = server.address();
  const shownHost = HOST === '0.0.0.0' ? 'localhost' : HOST;
  console.log(`Server running at http://${shownHost}:${addr.port}`);
}

start().catch((e) => {
  console.error('Failed to start server:', e);
  process.exit(1);
});

