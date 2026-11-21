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
const insertSession = db.prepare('INSERT INTO focus_sessions (day, completed_at, duration_minutes) VALUES (?, ?, ?)');
const getDays = db.prepare(`SELECT day,
  SUM(duration_minutes) AS minutes, COUNT(*) AS sessions
  FROM focus_sessions WHERE day >= ? AND day < ? GROUP BY day`);

const mimeTypes = { '.css': 'text/css', '.html': 'text/html', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.mp4': 'video/mp4', '.gif': 'image/gif' };
const json = (res, status, body) => {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
};

const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname === '/api/sessions' && req.method === 'POST') {
    let body = '';
    for await (const chunk of req) body += chunk;
    try {
      const payload = JSON.parse(body);
      const minutes = Number(payload.durationMinutes);
      const day = payload.day;
      const completedAt = new Date();
      const parsedDay = /^\d{4}-\d{2}-\d{2}$/.test(day || '') ? new Date(`${day}T00:00:00Z`) : null;
      if (!Number.isInteger(minutes) || minutes < 1 || minutes > 720 || !parsedDay || Number.isNaN(parsedDay.valueOf()) || parsedDay.toISOString().slice(0, 10) !== day) {
        return json(res, 400, { error: 'Invalid focus session' });
      }
      insertSession.run(day, completedAt.toISOString(), minutes);
      return json(res, 201, { saved: true });
    } catch {
      return json(res, 400, { error: 'Invalid request body' });
    }
  }
  if (url.pathname === '/api/summary' && req.method === 'GET') {
    const month = url.searchParams.get('month') || new Date().toISOString().slice(0, 7);
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return json(res, 400, { error: 'Invalid month' });
    const end = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 1)).toISOString().slice(0, 10);
    const days = getDays.all(`${month}-01`, end);
    const totalMinutes = days.reduce((sum, day) => sum + day.minutes, 0);
    const totalSessions = days.reduce((sum, day) => sum + day.sessions, 0);
    return json(res, 200, { month, days, totalMinutes, totalSessions });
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
