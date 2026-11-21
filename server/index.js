import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';

const root = fileURLToPath(new URL('..', import.meta.url));
const dataDir = join(root, 'data');
mkdirSync(dataDir, { recursive: true });
const db = new Database(join(dataDir, 'studyspace.sqlite'));
db.pragma('journal_mode = WAL');
db.exec(`CREATE TABLE IF NOT EXISTS focus_sessions (
  id INTEGER PRIMARY KEY,
  day TEXT NOT NULL,
  completed_at TEXT NOT NULL,
  duration_minutes INTEGER NOT NULL CHECK(duration_minutes BETWEEN 1 AND 720)
)`);
const getLegacyDays = db.prepare(`SELECT day,
  SUM(duration_minutes) AS minutes, COUNT(*) AS sessions
  FROM focus_sessions GROUP BY day ORDER BY day`);

const mimeTypes = { '.css': 'text/css', '.html': 'text/html', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.mp4': 'video/mp4', '.gif': 'image/gif' };
const json = (res, status, body) => {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
};
const isLoopback = (address = '') => address === '::1' || address === '127.0.0.1' || address.startsWith('::ffff:127.');

const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname === '/api/summary/legacy' && req.method === 'GET') {
    // Only the browser on this machine may import the old local SQLite history.
    if (!isLoopback(req.socket.remoteAddress)) return json(res, 403, { error: 'Not available remotely' });
    return json(res, 200, getLegacyDays.all());
  }
  if (url.pathname.startsWith('/api/')) return json(res, 404, { error: 'Not found' });

  // Vite dev server is served on its own port; production serves the built SPA here.
  const dist = join(root, 'dist');
  if (existsSync(join(dist, 'index.html'))) {
    const requested = normalize(decodeURIComponent(url.pathname)).replace(/^([.][.][/\\])+/, '').replace(/^[/\\]+/, '');
    const path = join(dist, requested || 'index.html');
    const safe = path.startsWith(dist) && existsSync(path) ? path : join(dist, 'index.html');
    const type = mimeTypes[extname(safe)] || 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': type });
    res.end(readFileSync(safe));
    return;
  }
  json(res, 404, { error: 'Not found' });
});

const port = Number(process.env.PORT || 3000);
server.listen(port, '0.0.0.0', () => console.log(`StudySpace API listening on http://localhost:${port}`));
