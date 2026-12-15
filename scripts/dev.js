// Server lokal sederhana: file statis + fungsi di /api (Web Request/Response handler).
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' };
const port = process.env.PORT || 3000;

http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  try {
    if (url.pathname.startsWith('/api/')) {
      const name = 'main'; url.searchParams.set('p', url.pathname.slice(5));
      const mod = await import(path.join(root, 'api', name + '.js'));
      const fn = mod[req.method];
      if (!fn) { res.writeHead(405).end(); return; }
      const chunks = []; for await (const c of req) chunks.push(c);
      const body = chunks.length ? Buffer.concat(chunks) : undefined;
      const r = await fn(new Request(url, { method: req.method, headers: req.headers, body: req.method === 'GET' ? undefined : body }));
      const headers = {}; r.headers.forEach((v, k) => headers[k] = v);
      res.writeHead(r.status, headers).end(Buffer.from(await r.arrayBuffer()));
      return;
    }
    const file = path.join(root, url.pathname === '/' ? 'index.html' : url.pathname);
    if (!file.startsWith(root)) throw new Error('bad');
    const data = await fs.readFile(file);
    res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream' }).end(data);
  } catch (e) {
    res.writeHead(404).end('Not found');
  }
}).listen(port, () => console.log(`CueCam dev di http://localhost:${port}`));
