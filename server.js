
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const PORT = process.env.PORT || 3000;
const API_BASE_URL = (
  process.env.OLYNTAQ_API_BASE_URL ||
  'https://olyntaq-api.onrender.com'
).replace(/\/$/, '');
const API_KEY = process.env.OLYNTAQ_CLIENT_API_KEY;
const PUBLIC_DIR = __dirname;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon'
};

const server = http.createServer(async (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; connect-src 'self'; img-src 'self' data: blob:; style-src 'self'; script-src 'self'; base-uri 'self'; form-action 'self'"
  );

  const route = (req.url || '').split('?')[0];

  if (
    req.method === 'POST' &&
    (route === '/api/chat' || route === '/api/images/generations')
  ) {
    if (!API_KEY) {
      return sendJson(res, 503, {
        error: 'The OLYNTAQ API key is not configured on the website server.'
      });
    }

    try {
      const rawBody = await readBody(req, 100000);
      const input = JSON.parse(rawBody || '{}');

      if (route === '/api/chat') {
        if (!Array.isArray(input.messages) || !input.messages.length) {
          return sendJson(res, 400, { error: 'Please enter a message.' });
        }

        const messages = input.messages.slice(-30).map(m => ({
          role: ['system', 'user', 'assistant'].includes(m.role)
            ? m.role
            : 'user',
          content: String(m.content || '').slice(0, 12000)
        }));

        const upstream = await fetch(
          `${API_BASE_URL}/v1/chat/completions`,
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${API_KEY}`,
              'Content-Type': 'application/json'
            },
            body: JSON.stringify({
              model: 'nvidia/nemotron-3.5-lightning-30b-a3b',
              messages,
              temperature: 0.7,
              max_tokens: 1200
            }),
            signal: AbortSignal.timeout(125000)
          }
        );

        const data = await upstream.json().catch(() => ({}));

        if (!upstream.ok) {
          return sendJson(res, upstream.status, {
            error: data.detail ||
              data.error?.message ||
              'The AI service could not complete the request.'
          });
        }

        return sendJson(res, 200, {
          reply: data.choices?.[0]?.message?.content ||
            'No response was returned.'
        });
      }

      const prompt = typeof input.prompt === 'string'
        ? input.prompt.trim()
        : '';

      if (!prompt || prompt.length > 2048) {
        return sendJson(res, 400, {
          error: 'Enter an image prompt between 1 and 2048 characters.'
        });
      }

      const steps = Number.isInteger(input.steps)
        ? Math.max(1, Math.min(8, input.steps))
        : 4;

      const upstream = await fetch(
        `${API_BASE_URL}/v1/images/generations`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${API_KEY}`,
            'Content-Type': 'application/json',
            Accept: 'image/png, image/jpeg, image/webp'
          },
          body: JSON.stringify({ prompt, steps }),
          signal: AbortSignal.timeout(180000)
        }
      );

      if (!upstream.ok) {
        const text = await upstream.text();
        let message = 'Image generation failed. Please try again.';

        try {
          const data = JSON.parse(text);
          message = data.detail ||
            data.error?.message ||
            data.error ||
            message;
        } catch (_) {
          if (text && text.length < 500) message = text;
        }

        return sendJson(res, upstream.status, { error: message });
      }

      const contentType = (
        upstream.headers.get('content-type') || ''
      ).split(';')[0].trim().toLowerCase();

      if (!['image/png', 'image/jpeg', 'image/webp'].includes(contentType)) {
        return sendJson(res, 502, {
          error: 'The image service did not return a supported image format.'
        });
      }

      const bytes = Buffer.from(await upstream.arrayBuffer());

      if (!bytes.length) {
        return sendJson(res, 502, {
          error: 'The image service returned an empty image.'
        });
      }

      res.writeHead(200, {
        'Content-Type': contentType,
        'Content-Length': bytes.length,
        'Cache-Control': 'no-store',
        'Content-Disposition': 'inline; filename="olyntaq-image"'
      });

      return res.end(bytes);
    } catch (error) {
      if (res.writableEnded || res.destroyed) return;

      const status = error.statusCode || 500;
      let message = 'Could not reach the OLYNTAQ AI service. Please try again.';

      if (error.message === 'Request too large') {
        message = 'Request is too large.';
      } else if (error.name === 'TimeoutError') {
        message = 'The AI service took too long to respond. Please try again.';
      } else if (error instanceof SyntaxError) {
        message = 'Invalid request data.';
      }

      return sendJson(res, status, { error: message });
    }
  }

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return sendJson(res, 405, { error: 'Method not allowed.' });
  }

  let urlPath;

  try {
    urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
  } catch (_) {
    return sendJson(res, 400, { error: 'Invalid URL.' });
  }

  if (urlPath === '/') urlPath = '/index.html';

  const allowedFiles = new Set([
    '/index.html',
    '/style.css',
    '/app.js'
  ]);

  if (!allowedFiles.has(urlPath)) {
    return sendJson(res, 404, { error: 'Not found.' });
  }

  const target = path.join(PUBLIC_DIR, urlPath.slice(1));

  fs.readFile(target, (error, data) => {
    if (error) {
      return sendJson(res, 404, {
        error: 'Website file missing: ' + path.basename(target)
      });
    }

    res.writeHead(200, {
      'Content-Type':
        MIME[path.extname(target)] || 'application/octet-stream',
      'Cache-Control': 'no-cache'
    });

    res.end(req.method === 'HEAD' ? undefined : data);
  });
});

function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    let body = '';
    let finished = false;

    req.on('data', chunk => {
      if (finished) return;

      body += chunk.toString('utf8');

      if (Buffer.byteLength(body, 'utf8') > limit) {
        finished = true;
        const error = new Error('Request too large');
        error.statusCode = 413;
        reject(error);
        req.destroy();
      }
    });

    req.on('end', () => {
      if (finished) return;
      finished = true;
      resolve(body);
    });

    req.on('error', error => {
      if (finished) return;
      finished = true;
      reject(error);
    });
  });
}

function sendJson(res, status, data) {
  if (res.writableEnded || res.destroyed) return;

  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });

  res.end(JSON.stringify(data));
}

server.listen(PORT, '0.0.0.0', () => {
  console.log(`OLYNTAQ AI website listening on ${PORT}`);
});
