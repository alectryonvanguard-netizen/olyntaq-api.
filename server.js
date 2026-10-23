const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const PORT = process.env.PORT || 3000;
const API_BASE_URL = (process.env.OLYNTAQ_API_BASE_URL || 'https://olyntaq-api.onrender.com').replace(/\/$/, '');
const API_KEY = process.env.OLYNTAQ_CLIENT_API_KEY;
const PUBLIC_DIR = path.join(__dirname, 'public');
const MIME = { '.html':'text/html; charset=utf-8', '.css':'text/css; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.svg':'image/svg+xml' };

const server = http.createServer(async (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Content-Security-Policy', "default-src 'self'; connect-src 'self'; img-src 'self' data: blob:; style-src 'self'; script-src 'self'; base-uri 'self'; form-action 'self'");

  if (req.method === 'POST' && req.url === '/api/chat') {
    if (!API_KEY) return sendJson(res, 503, { error: 'Chat service is not configured yet.' });
    let body = '';
    req.on('data', chunk => { body += chunk; if (body.length > 100000) req.destroy(); });
    req.on('end', async () => {
      try {
        const input = JSON.parse(body || '{}');
        if (!Array.isArray(input.messages) || input.messages.length === 0) return sendJson(res, 400, { error: 'Please enter a message.' });
        const messages = input.messages.slice(-30).map(m => ({ role: ['system','user','assistant'].includes(m.role) ? m.role : 'user', content: String(m.content || '').slice(0, 12000) }));
        const upstream = await fetch(`${API_BASE_URL}/v1/chat/completions`, {
          method: 'POST', headers: { 'Authorization': `Bearer ${API_KEY}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ model: 'nvidia/nemotron-3.5-lightning-30b-a3b', messages, temperature: 0.7, max_tokens: 1200 }),
          signal: AbortSignal.timeout(125000)
        });
        const data = await upstream.json().catch(() => ({}));
        if (!upstream.ok) return sendJson(res, upstream.status, { error: data.detail || data.error?.message || 'The AI service could not complete the request.' });
        return sendJson(res, 200, { reply: data.choices?.[0]?.message?.content || 'No response was returned.' });
      } catch (e) {
        return sendJson(res, 502, { error: e.name === 'TimeoutError' ? 'The AI took too long to respond. Try again.' : 'Could not reach the AI service. Please try again.' });
      }
    });
    return;
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') return sendJson(res, 405, { error: 'Method not allowed.' });
  let urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
  if (urlPath === '/') urlPath = '/index.html';
  const target = path.normalize(path.join(PUBLIC_DIR, urlPath));
  if (!target.startsWith(PUBLIC_DIR)) return sendJson(res, 403, { error: 'Forbidden' });
  fs.readFile(target, (err, data) => {
    if (err) return sendJson(res, 404, { error: 'Not found' });
    res.writeHead(200, { 'Content-Type': MIME[path.extname(target)] || 'application/octet-stream' });
    res.end(req.method === 'HEAD' ? undefined : data);
  });
});
function sendJson(res, status, data) { res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(data)); }
server.listen(PORT, '0.0.0.0', () => console.log(`OLYNTAQ AI website listening on ${PORT}`));
