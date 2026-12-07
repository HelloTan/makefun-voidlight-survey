// A tiny static server for play-testing Voidlight Survey locally: it serves
// game/ at http://localhost:8080 with the right MIME types for .html and .js
// modules. Node 22, standard library only. Run it as: node serve.ts
import { createReadStream } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stat } from 'node:fs/promises';

const here = fileURLToPath(new URL('.', import.meta.url));
const gameDir = join(here, 'game');
const port = Number.parseInt(process.env.PORT ?? '8080', 10);

const types: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
};

const server = createServer(async (req, res) => {
  const raw = req.url ?? '/';
  const path = raw.split('?')[0] ?? '/';
  const decoded = decodeURIComponent(path);
  const safe = decoded.replace(/^\/+/, '');
  const file = join(gameDir, safe === '' ? 'index.html' : safe);
  if (!file.startsWith(gameDir)) {
    res.writeHead(403, { 'content-type': 'text/plain' });
    res.end('forbidden');
    return;
  }
  try {
    const info = await stat(file);
    if (!info.isFile()) throw new Error('not a file');
    res.writeHead(200, {
      'content-type': types[extname(file)] ?? 'application/octet-stream',
      // Never cache during play-testing: a re-render must show at once.
      'cache-control': 'no-store',
    });
    createReadStream(file).pipe(res);
  } catch {
    res.writeHead(404, { 'content-type': 'text/plain' });
    res.end('not found');
  }
});

server.listen(port, () => {
  console.log(`Voidlight Survey at http://localhost:${port}/`);
});
