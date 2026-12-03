const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { createServer } = require('../server.js');

function listen(server) {
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve(`http://127.0.0.1:${port}`);
    });
  });
}

test('server serve index.html e faz proxy de /api/chat para llama.cpp mock', async (t) => {
  const mockLlama = http.createServer((req, res) => {
    if (req.url === '/health') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ status: 'ok' }));
      return;
    }
    if (req.url === '/v1/chat/completions' && req.method === 'POST') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          choices: [{ message: { content: '[mood:happy] Tudo certo por aqui!' } }],
        }),
      );
      return;
    }
    res.writeHead(404);
    res.end();
  });

  const llamaUrl = await listen(mockLlama);
  const appServer = createServer({
    llamaUrl,
    synthesizeTts: async (text, voice) => Buffer.from(`MP3:${voice}:${text}`),
  });
  const appUrl = await listen(appServer);

  t.after(() => {
    appServer.close();
    mockLlama.close();
  });

  const htmlRes = await fetch(`${appUrl}/`);
  assert.equal(htmlRes.status, 200);
  const html = await htmlRes.text();
  assert.match(html, /face-canvas/);

  const healthRes = await fetch(`${appUrl}/api/health`);
  const health = await healthRes.json();
  assert.equal(health.ok, true);
  assert.equal(health.llamaReachable, true);

  const chatRes = await fetch(`${appUrl}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ messages: [{ role: 'user', content: 'Oi' }] }),
  });
  assert.equal(chatRes.status, 200);
  const chat = await chatRes.json();
  assert.equal(chat.choices[0].message.content, '[mood:happy] Tudo certo por aqui!');

  const ttsRes = await fetch(`${appUrl}/api/tts`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: 'Oi', voice: 'pt-BR-FranciscaNeural' }),
  });
  assert.equal(ttsRes.status, 200);
  assert.equal(ttsRes.headers.get('content-type'), 'audio/mpeg');
  const ttsText = await ttsRes.text();
  assert.equal(ttsText, 'MP3:pt-BR-FranciscaNeural:Oi');
});
