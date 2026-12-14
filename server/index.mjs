import crypto from 'node:crypto';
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
    PRAGMA busy_timeout = 5000;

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
  // Identifies this database, so clients can tell when it was recreated.
  db.prepare("INSERT OR IGNORE INTO meta(key, value) VALUES ('server_id', ?)").run(
    crypto.randomUUID(),
  );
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
  let decodedPath;
  try {
    decodedPath = decodeURIComponent(reqPath);
  } catch {
    sendJson(res, 400, { error: 'BAD_REQUEST' });
    return;
  }
  if (decodedPath.includes('\0')) {
    sendJson(res, 403, { error: 'FORBIDDEN' });
    return;
  }

  const safePath = decodedPath === '/' ? '/index.html' : decodedPath;
  const resolvedDist = path.resolve(distDir);
  const candidate = path.resolve(resolvedDist, `.${safePath}`);

  if (candidate !== resolvedDist && !candidate.startsWith(resolvedDist + path.sep)) {
    sendJson(res, 403, { error: 'FORBIDDEN' });
    return;
  }

  let targetFile = candidate;
  const isAssetPath =
    safePath.startsWith('/assets/') || Boolean(path.extname(safePath));
  let isMissingOrDir = false;
  try {
    isMissingOrDir = !fs.existsSync(targetFile) || fs.statSync(targetFile).isDirectory();
  } catch {
    isMissingOrDir = true;
  }
  if (isMissingOrDir) {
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
  const stream = fs.createReadStream(targetFile);
  stream.on('error', () => {
    if (!res.headersSent) {
      sendJson(res, 500, { error: 'STATIC_READ_FAILED' });
    } else {
      res.destroy();
    }
  });
  stream.pipe(res);
}

/** Create the Habits LAN sync + static web server. */
export function createHabitsServer(options = {}) {
  const port = options.port ?? Number(process.env.PORT || 1606);
  const host = options.host ?? process.env.HOST ?? '0.0.0.0';
  const dbPath =
    options.dbPath ?? process.env.DB_PATH ?? path.join(ROOT_DIR, 'data', 'habits.sqlite');
  const distDir = options.distDir ?? process.env.DIST_DIR ?? path.join(ROOT_DIR, 'dist');
  const envSyncPin = (options.syncPin ?? process.env.SYNC_PIN ?? '').trim();
  const envPinHash = envSyncPin
    ? crypto.createHash('sha256').update(envSyncPin).digest()
    : null;
  const devVite = options.devVite ?? process.env.DEV_VITE === '1';
  let viteServer = null;

  // Per-IP sliding-window rate limiter for auth failures & general API bursts
  const authFailuresByIp = new Map();
  const AUTH_WINDOW_MS = 5 * 60 * 1000;
  const AUTH_MAX_FAILURES = 15;

  function getClientIp(req) {
    return req.socket?.remoteAddress || 'unknown';
  }

  function isRateLimited(ip) {
    const now = Date.now();
    const rec = authFailuresByIp.get(ip);
    if (!rec) return false;
    if (now - rec.windowStart > AUTH_WINDOW_MS) {
      authFailuresByIp.delete(ip);
      return false;
    }
    return rec.count >= AUTH_MAX_FAILURES;
  }

  function recordAuthFailure(ip) {
    const now = Date.now();
    const rec = authFailuresByIp.get(ip);
    if (!rec || now - rec.windowStart > AUTH_WINDOW_MS) {
      authFailuresByIp.set(ip, { count: 1, windowStart: now });
    } else {
      rec.count += 1;
    }
  }

  function clearAuthFailures(ip) {
    authFailuresByIp.delete(ip);
  }

  const db = initDatabase(dbPath);

  const getMetaStmt = db.prepare('SELECT value FROM meta WHERE key = ?');
  const setMetaStmt = db.prepare(
    'INSERT INTO meta(key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
  );
  const getSeqStmt = db.prepare("SELECT value FROM meta WHERE key = 'server_seq'");
  const setSeqStmt = db.prepare(
    "INSERT INTO meta(key, value) VALUES ('server_seq', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
  );
  let currentServerId = db.prepare("SELECT value FROM meta WHERE key = 'server_id'").get().value;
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

  function loadStoredPinVerifier() {
    try {
      const row = getMetaStmt.get('sync_pin_scrypt');
      if (!row?.value) return null;
      const parsed = JSON.parse(row.value);
      if (typeof parsed?.salt !== 'string' || typeof parsed?.hash !== 'string') return null;
      const saltBuf = Buffer.from(parsed.salt, 'hex');
      const hashBuf = Buffer.from(parsed.hash, 'hex');
      if (saltBuf.length < 8 || hashBuf.length !== 32) return null;
      return { saltBuf, hashBuf };
    } catch {
      return null;
    }
  }

  let storedPinVerifier = loadStoredPinVerifier();

  function hasActivePin() {
    return Boolean(storedPinVerifier || envPinHash);
  }

  function verifyPinValue(rawPin) {
    const provided = String(rawPin || '').trim();
    if (storedPinVerifier) {
      const derived = crypto.scryptSync(provided, storedPinVerifier.saltBuf, 32);
      return (
        derived.length === storedPinVerifier.hashBuf.length &&
        crypto.timingSafeEqual(derived, storedPinVerifier.hashBuf)
      );
    }
    if (envPinHash) {
      const providedHash = crypto.createHash('sha256').update(provided).digest();
      return crypto.timingSafeEqual(providedHash, envPinHash);
    }
    return true;
  }

  function isAuthorized(req) {
    return verifyPinValue(req.headers['x-sync-pin']);
  }

  function getServerCounts() {
    const allHabits = pullHabitsStmt.all(0).map((r) => JSON.parse(r.payload));
    const allEntries = pullEntriesStmt.all(0).map((r) => JSON.parse(r.payload));
    return {
      activeHabitCount: allHabits.filter((h) => !h.deletedAt).length,
      activeEntryCount: allEntries.filter((e) => !e.deletedAt).length,
      totalHabitCount: allHabits.length,
      totalEntryCount: allEntries.length,
    };
  }

  function writePreOverwriteBackup() {
    try {
      const habits = pullHabitsStmt.all(0).map((r) => JSON.parse(r.payload));
      const entries = pullEntriesStmt.all(0).map((r) => JSON.parse(r.payload));
      if (habits.length === 0 && entries.length === 0) return null;

      const backupsDir = path.join(path.dirname(dbPath), 'backups');
      fs.mkdirSync(backupsDir, { recursive: true });
      const stamp = new Date().toISOString().replace(/[:.]/g, '-');
      const fileName = `habits-before-overwrite-${stamp}.json`;
      const fullPath = path.join(backupsDir, fileName);
      fs.writeFileSync(
        fullPath,
        JSON.stringify(
          {
            version: 1,
            exportedAt: new Date().toISOString(),
            previousServerId: currentServerId,
            habits,
            entries,
          },
          null,
          2,
        ),
        'utf8',
      );

      const files = fs
        .readdirSync(backupsDir)
        .filter((f) => f.startsWith('habits-before-overwrite-') && f.endsWith('.json'))
        .sort()
        .reverse();
      for (const oldFile of files.slice(5)) {
        try {
          fs.unlinkSync(path.join(backupsDir, oldFile));
        } catch {
          // Ignore cleanup errors
        }
      }
      return fileName;
    } catch {
      return null;
    }
  }

  const server = http.createServer(async (req, res) => {
    try {
      applyCors(res);

      if (req.method === 'OPTIONS') {
        res.writeHead(204);
        res.end();
        return;
      }

      let reqUrl;
      try {
        reqUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
      } catch {
        sendJson(res, 400, { error: 'BAD_REQUEST' });
        return;
      }
      const pathname = reqUrl.pathname;

      if (pathname === '/api/health' && req.method === 'GET') {
        sendJson(res, 200, {
          ok: true,
          port,
          pinRequired: hasActivePin(),
          serverTime: new Date().toISOString(),
        });
        return;
      }

      const clientIp = getClientIp(req);
      if (pathname.startsWith('/api/') && isRateLimited(clientIp)) {
        res.setHeader('Retry-After', String(Math.ceil(AUTH_WINDOW_MS / 1000)));
        sendJson(res, 429, { error: 'RATE_LIMITED' });
        return;
      }

      if (pathname === '/api/status' && req.method === 'GET') {
        if (!isAuthorized(req)) {
          recordAuthFailure(clientIp);
          sendJson(res, 401, { error: 'PIN_REQUIRED' });
          return;
        }
        clearAuthFailures(clientIp);
        const seq = Number(getSeqStmt.get()?.value || 0);
        sendJson(res, 200, {
          ok: true,
          serverId: currentServerId,
          serverSeq: seq,
          pinRequired: hasActivePin(),
          ...getServerCounts(),
        });
        return;
      }

      if (pathname === '/api/pin' && req.method === 'POST') {
        let body;
        try {
          body = await readJsonBody(req, 64 * 1024);
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'BAD_REQUEST';
          sendJson(res, msg === 'PAYLOAD_TOO_LARGE' ? 413 : 400, { error: msg });
          return;
        }

        const providedCurrent =
          typeof body?.currentPin === 'string'
            ? body.currentPin
            : String(req.headers['x-sync-pin'] || '');
        if (!verifyPinValue(providedCurrent)) {
          recordAuthFailure(clientIp);
          sendJson(res, 401, { error: 'INVALID_CURRENT_PIN' });
          return;
        }

        const nextPin = typeof body?.newPin === 'string' ? body.newPin.trim() : '';
        if (nextPin.length < 4 || nextPin.length > 128) {
          sendJson(res, 400, { error: 'PIN_TOO_SHORT' });
          return;
        }

        clearAuthFailures(clientIp);
        const saltBuf = crypto.randomBytes(16);
        const hashBuf = crypto.scryptSync(nextPin, saltBuf, 32);
        setMetaStmt.run(
          'sync_pin_scrypt',
          JSON.stringify({
            salt: saltBuf.toString('hex'),
            hash: hashBuf.toString('hex'),
            updatedAt: new Date().toISOString(),
          }),
        );
        storedPinVerifier = { saltBuf, hashBuf };
        sendJson(res, 200, { ok: true, pinRequired: true });
        return;
      }

      if (pathname === '/api/export' && req.method === 'GET') {
        if (!isAuthorized(req)) {
          recordAuthFailure(clientIp);
          sendJson(res, 401, { error: 'PIN_REQUIRED' });
          return;
        }
        clearAuthFailures(clientIp);
        const seq = Number(getSeqStmt.get()?.value || 0);
        const habits = pullHabitsStmt.all(0).map((r) => JSON.parse(r.payload));
        const entries = pullEntriesStmt.all(0).map((r) => JSON.parse(r.payload));
        sendJson(res, 200, {
          version: 1,
          exportedAt: new Date().toISOString(),
          serverId: currentServerId,
          serverSeq: seq,
          habits,
          entries,
        });
        return;
      }

      if (pathname === '/api/sync/overwrite' && req.method === 'POST') {
        if (!isAuthorized(req)) {
          recordAuthFailure(clientIp);
          sendJson(res, 401, { error: 'PIN_REQUIRED' });
          return;
        }
        clearAuthFailures(clientIp);

        let body;
        try {
          body = await readJsonBody(req);
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'BAD_REQUEST';
          sendJson(res, msg === 'PAYLOAD_TOO_LARGE' ? 413 : 400, { error: msg });
          return;
        }

        const incomingHabits = Array.isArray(body.habits) ? body.habits : [];
        const incomingEntries = Array.isArray(body.entries) ? body.entries : [];
        const backupFile = writePreOverwriteBackup();

        try {
          db.exec('BEGIN IMMEDIATE');
          db.exec('DELETE FROM habits; DELETE FROM entries;');

          const nextServerId = crypto.randomUUID();
          setMetaStmt.run('server_id', nextServerId);

          let seq = 0;
          let pushedHabits = 0;
          let pushedEntries = 0;

          for (const h of incomingHabits) {
            if (!h || typeof h.id !== 'string' || typeof h.updatedAt !== 'string') continue;
            seq += 1;
            pushedHabits += 1;
            upsertHabitStmt.run(h.id, JSON.stringify(h), h.updatedAt, seq);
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
            seq += 1;
            pushedEntries += 1;
            upsertEntryStmt.run(e.id, e.habitId, JSON.stringify(e), e.updatedAt, seq);
          }

          setSeqStmt.run(String(seq));
          db.exec('COMMIT');
          currentServerId = nextServerId;

          sendJson(res, 200, {
            ok: true,
            serverId: currentServerId,
            serverSeq: seq,
            pushedHabits,
            pushedEntries,
            backupFile,
          });
        } catch (err) {
          try {
            db.exec('ROLLBACK');
          } catch {
            // Ignore rollback error
          }
          sendJson(res, 500, {
            error: 'OVERWRITE_FAILED',
            detail: err instanceof Error ? err.message : String(err),
          });
        }
        return;
      }

      if (pathname === '/api/sync' && req.method === 'POST') {
        if (!isAuthorized(req)) {
          recordAuthFailure(clientIp);
          sendJson(res, 401, { error: 'PIN_REQUIRED' });
          return;
        }
        clearAuthFailures(clientIp);

        let body;
        try {
          body = await readJsonBody(req);
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'BAD_REQUEST';
          sendJson(res, msg === 'PAYLOAD_TOO_LARGE' ? 413 : 400, { error: msg });
          return;
        }

        if (
          typeof body.expectedServerId === 'string' &&
          body.expectedServerId.length > 0 &&
          body.expectedServerId !== currentServerId
        ) {
          const seq = Number(getSeqStmt.get()?.value || 0);
          sendJson(res, 409, {
            error: 'SERVER_ID_MISMATCH',
            serverId: currentServerId,
            serverSeq: seq,
            ...getServerCounts(),
          });
          return;
        }

        if (body.firstConnectCheck === true) {
          const counts = getServerCounts();
          if (counts.activeHabitCount > 0 || counts.activeEntryCount > 0) {
            const seq = Number(getSeqStmt.get()?.value || 0);
            sendJson(res, 409, {
              error: 'FIRST_SYNC_CONFLICT',
              serverId: currentServerId,
              serverSeq: seq,
              ...counts,
            });
            return;
          }
        }

        const sinceSeq = Math.max(0, Number(body.sinceSeq) || 0);
        const incomingHabits = Array.isArray(body.habits) ? body.habits : [];
        const incomingEntries = Array.isArray(body.entries) ? body.entries : [];

        try {
          db.exec('BEGIN IMMEDIATE');
          let seq = Number(getSeqStmt.get()?.value || 0);
          const baseSeq = seq;

          for (const h of incomingHabits) {
            if (!h || typeof h.id !== 'string' || typeof h.updatedAt !== 'string') continue;
            const existing = getHabitUpdatedStmt.get(h.id);
            if (!existing || h.updatedAt > existing.updated_at) {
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
            if (!existing || e.updatedAt > existing.updated_at) {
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
            serverId: currentServerId,
            baseSeq,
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
    } catch {
      if (!res.headersSent) {
        sendJson(res, 500, { error: 'INTERNAL_ERROR' });
      }
    }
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
      return new Promise((resolve, reject) => {
        const onError = (err) => {
          server.off('error', onError);
          reject(err);
        };
        server.once('error', onError);
        server.listen(port, host, () => {
          server.off('error', onError);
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
        server.closeAllConnections?.();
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
