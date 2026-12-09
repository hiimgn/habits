import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

function initDatabase(dbPath) {
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const db = new DatabaseSync(dbPath);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA synchronous = NORMAL;

    CREATE TABLE IF NOT EXISTS habits (
      id TEXT PRIMARY KEY,
      payload TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      server_seq INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS entries (
      id TEXT PRIMARY KEY,
      habit_id TEXT NOT NULL,
      payload TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      server_seq INTEGER NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_habits_seq ON habits(server_seq);
    CREATE INDEX IF NOT EXISTS idx_entries_seq ON entries(server_seq);

    CREATE TABLE IF NOT EXISTS meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    INSERT OR IGNORE INTO meta(key, value) VALUES ('server_seq', '0');
  `);
  return db;
}

function sendJson(res, statusCode, body) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(JSON.stringify(body));
}

function applyCors(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, x-sync-pin');
}

function readJsonBody(req, maxBytes = 20 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error('PAYLOAD_TOO_LARGE'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (chunks.length === 0) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(new Error('INVALID_JSON'));
      }
    });
    req.on('error', reject);
  });
}

function serveStaticFile(reqPath, distDir, res) {
  const safePath = reqPath === '/' ? '/index.html' : reqPath;
  const resolvedDist = path.resolve(distDir);
  const candidate = path.resolve(resolvedDist, `.${safePath}`);

  if (!candidate.startsWith(resolvedDist)) {
    sendJson(res, 403, { error: 'FORBIDDEN' });
    return;
  }

  let targetFile = candidate;
  const isAssetPath =
    safePath.startsWith('/assets/') || Boolean(path.extname(safePath));
  if (!fs.existsSync(targetFile) || fs.statSync(targetFile).isDirectory()) {
    if (isAssetPath) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not found');
      return;
    }
    targetFile = path.join(resolvedDist, 'index.html');
  }

  if (!fs.existsSync(targetFile)) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Frontend build not found. Run "npm run build" first.');
    return;
  }

  const ext = path.extname(targetFile).toLowerCase();
  const mime = MIME_TYPES[ext] || 'application/octet-stream';
  res.writeHead(200, {
    'Content-Type': mime,
    'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=31536000, immutable',
  });
  fs.createReadStream(targetFile).pipe(res);
}

/** Create the Habits LAN sync + static web server. */
export function createHabitsServer(options = {}) {
  const port = options.port ?? Number(process.env.PORT || 1606);
  const host = options.host ?? process.env.HOST ?? '0.0.0.0';
  const dbPath =
    options.dbPath ?? process.env.DB_PATH ?? path.join(ROOT_DIR, 'data', 'habits.sqlite');
  const distDir = options.distDir ?? process.env.DIST_DIR ?? path.join(ROOT_DIR, 'dist');
  const syncPin = (options.syncPin ?? process.env.SYNC_PIN ?? '').trim();
  const devVite = options.devVite ?? process.env.DEV_VITE === '1';
  let viteServer = null;

  const db = initDatabase(dbPath);

  const getSeqStmt = db.prepare("SELECT value FROM meta WHERE key = 'server_seq'");
  const setSeqStmt = db.prepare(
    "INSERT INTO meta(key, value) VALUES ('server_seq', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
  );
  const getHabitUpdatedStmt = db.prepare('SELECT updated_at FROM habits WHERE id = ?');
  const upsertHabitStmt = db.prepare(`
    INSERT INTO habits(id, payload, updated_at, server_seq)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      payload = excluded.payload,
      updated_at = excluded.updated_at,
      server_seq = excluded.server_seq
  `);
  const getEntryUpdatedStmt = db.prepare('SELECT updated_at FROM entries WHERE id = ?');
  const upsertEntryStmt = db.prepare(`
    INSERT INTO entries(id, habit_id, payload, updated_at, server_seq)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      habit_id = excluded.habit_id,
      payload = excluded.payload,
      updated_at = excluded.updated_at,
      server_seq = excluded.server_seq
  `);
  const pullHabitsStmt = db.prepare(
    'SELECT payload FROM habits WHERE server_seq > ? ORDER BY server_seq ASC',
  );
  const pullEntriesStmt = db.prepare(
    'SELECT payload FROM entries WHERE server_seq > ? ORDER BY server_seq ASC',
  );

  function isAuthorized(req) {
    if (!syncPin) return true;
    const provided = String(req.headers['x-sync-pin'] || '').trim();
    return provided === syncPin;
  }

  const server = http.createServer(async (req, res) => {
    applyCors(res);

    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    const reqUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    const pathname = reqUrl.pathname;

    if (pathname === '/api/health' && req.method === 'GET') {
      const provided = String(req.headers['x-sync-pin'] || '').trim();
      sendJson(res, 200, {
        ok: true,
        port,
        pinRequired: Boolean(syncPin),
        pinValid: !syncPin || provided === syncPin,
        serverTime: new Date().toISOString(),
      });
      return;
    }

    if (pathname === '/api/export' && req.method === 'GET') {
      if (!isAuthorized(req)) {
        sendJson(res, 401, { error: 'PIN_REQUIRED' });
        return;
      }
      const habits = pullHabitsStmt.all(0).map((r) => JSON.parse(r.payload));
      const entries = pullEntriesStmt.all(0).map((r) => JSON.parse(r.payload));
      sendJson(res, 200, {
        version: 1,
        exportedAt: new Date().toISOString(),
        habits,
        entries,
      });
      return;
    }

    if (pathname === '/api/sync' && req.method === 'POST') {
      if (!isAuthorized(req)) {
        sendJson(res, 401, { error: 'PIN_REQUIRED' });
        return;
      }

      let body;
      try {
        body = await readJsonBody(req);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'BAD_REQUEST';
        sendJson(res, msg === 'PAYLOAD_TOO_LARGE' ? 413 : 400, { error: msg });
        return;
      }

      const sinceSeq = Math.max(0, Number(body.sinceSeq) || 0);
      const incomingHabits = Array.isArray(body.habits) ? body.habits : [];
      const incomingEntries = Array.isArray(body.entries) ? body.entries : [];

      try {
        db.exec('BEGIN IMMEDIATE');
        let seq = Number(getSeqStmt.get()?.value || 0);

        for (const h of incomingHabits) {
          if (!h || typeof h.id !== 'string' || typeof h.updatedAt !== 'string') continue;
          const existing = getHabitUpdatedStmt.get(h.id);
          if (!existing || h.updatedAt >= existing.updated_at) {
            seq += 1;
            upsertHabitStmt.run(h.id, JSON.stringify(h), h.updatedAt, seq);
          }
        }

        for (const e of incomingEntries) {
          if (
            !e ||
            typeof e.id !== 'string' ||
            typeof e.habitId !== 'string' ||
            typeof e.updatedAt !== 'string'
          ) {
            continue;
          }
          const existing = getEntryUpdatedStmt.get(e.id);
          if (!existing || e.updatedAt >= existing.updated_at) {
            seq += 1;
            upsertEntryStmt.run(e.id, e.habitId, JSON.stringify(e), e.updatedAt, seq);
          }
        }

        setSeqStmt.run(String(seq));
        const changedHabits = pullHabitsStmt.all(sinceSeq).map((r) => JSON.parse(r.payload));
        const changedEntries = pullEntriesStmt.all(sinceSeq).map((r) => JSON.parse(r.payload));
        db.exec('COMMIT');

        sendJson(res, 200, {
          ok: true,
          serverSeq: seq,
          habits: changedHabits,
          entries: changedEntries,
        });
      } catch (err) {
        try {
          db.exec('ROLLBACK');
        } catch {
          // Ignore rollback error if transaction was not active.
        }
        sendJson(res, 500, {
          error: 'SYNC_FAILED',
          detail: err instanceof Error ? err.message : String(err),
        });
      }
      return;
    }

    if (pathname.startsWith('/api/')) {
      sendJson(res, 404, { error: 'NOT_FOUND' });
      return;
    }

    if (viteServer) {
      viteServer.middlewares(req, res, () => {
        serveStaticFile(pathname, distDir, res);
      });
      return;
    }

    serveStaticFile(pathname, distDir, res);
  });

  return {
    server,
    db,
    async start() {
      if (devVite && !viteServer) {
        const { createServer: createViteServer } = await import('vite');
        viteServer = await createViteServer({
          root: ROOT_DIR,
          server: { middlewareMode: true, hmr: false },
          appType: 'spa',
        });
      }
      return new Promise((resolve) => {
        server.listen(port, host, () => {
          const addr = server.address();
          const actualPort = typeof addr === 'object' && addr ? addr.port : port;
          console.log(
            `[habits-server] Listening on http://${host}:${actualPort} (${devVite ? 'vite-dev' : 'static'}, db: ${dbPath})`,
          );
          resolve({ port: actualPort });
        });
      });
    },
    async close() {
      if (viteServer) {
        await viteServer.close();
        viteServer = null;
      }
      return new Promise((resolve) => {
        server.close(() => {
          db.close();
          resolve();
        });
      });
    },
  };
}

const isEntrypoint =
  process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;

if (isEntrypoint) {
  const instance = createHabitsServer();
  instance.start();
  const shutdown = async () => {
    await instance.close();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}
