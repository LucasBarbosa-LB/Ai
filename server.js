const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { MsEdgeTTS, OUTPUT_FORMAT } = require('msedge-tts');

const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '0.0.0.0';
const LLAMA_URL = (process.env.LLAMA_URL || 'http://192.168.1.18:8085').replace(/\/+$/, '');
const APP_DIR = path.join(__dirname, 'app');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function readJsonBody(req, maxBytes = 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;

    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(new Error('Payload too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(new Error('Invalid JSON body'));
      }
    });

    req.on('error', reject);
  });
}

async function handleHealth(res, llamaUrl) {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2500);
    const upstream = await fetch(`${llamaUrl}/health`, { signal: controller.signal });
    clearTimeout(timer);

    sendJson(res, 200, {
      ok: true,
      llamaUrl,
      llamaReachable: upstream.ok,
      llamaStatus: upstream.status,
    });
  } catch (err) {
    sendJson(res, 200, {
      ok: true,
      llamaUrl,
      llamaReachable: false,
      error: err.message,
    });
  }
}

async function handleChat(req, res, llamaUrl) {
  let body;
  try {
    body = await readJsonBody(req);
  } catch (err) {
    sendJson(res, 400, { error: err.message });
    return;
  }

  if (!Array.isArray(body.messages) || body.messages.length === 0) {
    sendJson(res, 400, { error: 'Field "messages" must be a non-empty array.' });
    return;
  }

  const payload = {
    messages: body.messages,
    temperature: typeof body.temperature === 'number' ? body.temperature : 0.7,
    max_tokens: typeof body.max_tokens === 'number' ? body.max_tokens : 256,
    stream: false,
    chat_template_kwargs: body.chat_template_kwargs || { enable_thinking: false },
  };

  if (body.model) {
    payload.model = body.model;
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 30000);

    const upstream = await fetch(`${llamaUrl}/v1/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    clearTimeout(timer);

    const text = await upstream.text();
    if (!upstream.ok) {
      sendJson(res, upstream.status, {
        error: `llama.cpp returned HTTP ${upstream.status}`,
        details: text.slice(0, 500),
      });
      return;
    }

    res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    });
    res.end(text);
  } catch (err) {
    sendJson(res, 502, {
      error: `Failed to reach llama.cpp at ${llamaUrl}`,
      details: err.message,
    });
  }
}

async function defaultSynthesizeTts(text, voice = 'pt-BR-FranciscaNeural') {
  const tts = new MsEdgeTTS({ connectionTimeoutMs: 8000, synthesisTimeoutMs: 12000 });
  try {
    await tts.setMetadata(voice, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
    const { audioStream } = tts.toStream(text);
    const chunks = [];
    for await (const chunk of audioStream) {
      chunks.push(chunk);
    }
    return Buffer.concat(chunks);
  } finally {
    tts.close();
  }
}

async function handleTts(req, res, synthesizeTts) {
  let body;
  try {
    body = await readJsonBody(req);
  } catch (err) {
    sendJson(res, 400, { error: err.message });
    return;
  }

  const text = typeof body.text === 'string' ? body.text.trim() : '';
  if (!text) {
    sendJson(res, 400, { error: 'Field "text" must be a non-empty string.' });
    return;
  }

  const voice =
    typeof body.voice === 'string' && /^[a-zA-Z0-9-]+$/.test(body.voice)
      ? body.voice
      : 'pt-BR-FranciscaNeural';

  try {
    const audioBuffer = await synthesizeTts(text.slice(0, 600), voice);
    res.writeHead(200, {
      'Content-Type': 'audio/mpeg',
      'Content-Length': audioBuffer.length,
      'Cache-Control': 'no-store',
    });
    res.end(audioBuffer);
  } catch (err) {
    sendJson(res, 502, {
      error: 'Failed to synthesize neural TTS',
      details: err.message,
    });
  }
}

function serveStatic(req, res, appDir) {
  const urlPath = (req.url || '/').split('?')[0];
  const relativePath = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
  const resolved = path.resolve(appDir, relativePath);

  if (!resolved.startsWith(path.resolve(appDir))) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  fs.readFile(resolved, (err, content) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not found');
      return;
    }
    const ext = path.extname(resolved).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
    });
    res.end(content);
  });
}

function createServer(options = {}) {
  const llamaUrl = (options.llamaUrl || LLAMA_URL).replace(/\/+$/, '');
  const appDir = options.appDir || APP_DIR;
  const synthesizeTts = options.synthesizeTts || defaultSynthesizeTts;

  return http.createServer(async (req, res) => {
    const urlPath = (req.url || '/').split('?')[0];

    if (req.method === 'GET' && urlPath === '/api/health') {
      await handleHealth(res, llamaUrl);
      return;
    }

    if (req.method === 'POST' && urlPath === '/api/chat') {
      await handleChat(req, res, llamaUrl);
      return;
    }

    if (req.method === 'POST' && urlPath === '/api/tts') {
      await handleTts(req, res, synthesizeTts);
      return;
    }

    if (req.method === 'GET') {
      serveStatic(req, res, appDir);
      return;
    }

    res.writeHead(405);
    res.end('Method Not Allowed');
  });
}

if (require.main === module) {
  const server = createServer();
  server.listen(PORT, HOST, () => {
    console.log(`[Looi Local] Web App em http://${HOST}:${PORT}`);
    console.log(`[Looi Local] Proxy llama.cpp -> ${LLAMA_URL}`);
  });
}

module.exports = { createServer };
