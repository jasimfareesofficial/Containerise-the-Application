import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { Pool } from 'pg';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const NODE_ENV = process.env.NODE_ENV || 'development';
const DATABASE_URL = process.env.DATABASE_URL || '';

interface ServiceRecord {
  id: number;
  service_name: string;
  image_tag: string;
  environment: string;
  status: string;
  notes: string;
  created_at: string;
}

const DEFAULT_RECORDS: Array<Omit<ServiceRecord, 'id' | 'created_at'>> = [
  {
    service_name: 'harborstack-app',
    image_tag: 'node:22-alpine',
    environment: 'production',
    status: 'healthy',
    notes: 'Multi-stage Vite + Express container listening on port 3000',
  },
  {
    service_name: 'harborstack-db',
    image_tag: 'postgres:16-alpine',
    environment: 'production',
    status: 'healthy',
    notes: 'PostgreSQL 16 database backed by persistent pgdata volume',
  },
  {
    service_name: 'app-network',
    image_tag: 'bridge',
    environment: 'compose',
    status: 'active',
    notes: 'Private DNS resolution between app and db service names',
  },
];

let pgPool: Pool | null = null;
let storageMode: 'postgres' | 'local-file' = 'local-file';
let lastDbError: string | null = null;

const LOCAL_DATA_DIR = path.resolve(__dirname, 'data');
const LOCAL_DATA_FILE = path.join(LOCAL_DATA_DIR, 'records.json');

function ensureLocalStore(): ServiceRecord[] {
  if (!fs.existsSync(LOCAL_DATA_DIR)) {
    fs.mkdirSync(LOCAL_DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(LOCAL_DATA_FILE)) {
    const seeded: ServiceRecord[] = DEFAULT_RECORDS.map((item, idx) => ({
      ...item,
      id: idx + 1,
      created_at: new Date(Date.now() - (DEFAULT_RECORDS.length - idx) * 60000).toISOString(),
    }));
    fs.writeFileSync(LOCAL_DATA_FILE, JSON.stringify(seeded, null, 2), 'utf8');
    return seeded;
  }
  try {
    const raw = fs.readFileSync(LOCAL_DATA_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveLocalStore(records: ServiceRecord[]): void {
  if (!fs.existsSync(LOCAL_DATA_DIR)) {
    fs.mkdirSync(LOCAL_DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(LOCAL_DATA_FILE, JSON.stringify(records, null, 2), 'utf8');
}

async function initDatabase(): Promise<void> {
  if (!DATABASE_URL || DATABASE_URL.includes('MY_')) {
    storageMode = 'local-file';
    ensureLocalStore();
    return;
  }

  try {
    const pool = new Pool({
      connectionString: DATABASE_URL,
      connectionTimeoutMillis: 3000,
    });
    await pool.query('SELECT 1');
    await pool.query(`
      CREATE TABLE IF NOT EXISTS service_records (
        id SERIAL PRIMARY KEY,
        service_name VARCHAR(120) NOT NULL,
        image_tag VARCHAR(120) NOT NULL,
        environment VARCHAR(40) NOT NULL DEFAULT 'production',
        status VARCHAR(40) NOT NULL DEFAULT 'healthy',
        notes TEXT NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    const countResult = await pool.query<{ count: string }>(
      'SELECT COUNT(*)::text AS count FROM service_records'
    );
    if (Number(countResult.rows[0]?.count ?? '0') === 0) {
      for (const item of DEFAULT_RECORDS) {
        await pool.query(
          `INSERT INTO service_records (service_name, image_tag, environment, status, notes)
           VALUES ($1, $2, $3, $4, $5)`,
          [item.service_name, item.image_tag, item.environment, item.status, item.notes]
        );
      }
    }

    pgPool = pool;
    storageMode = 'postgres';
    lastDbError = null;
  } catch (err) {
    storageMode = 'local-file';
    lastDbError = err instanceof Error ? err.message : 'Database connection unavailable';
    ensureLocalStore();
  }
}

function maskConnectionString(raw: string): string {
  if (!raw) return 'Not configured (using local JSON store)';
  try {
    const parsed = new URL(raw);
    const maskedPass = parsed.password ? '••••••' : '';
    const auth = parsed.username ? `${parsed.username}:${maskedPass}@` : '';
    return `${parsed.protocol}//${auth}${parsed.host}${parsed.pathname}`;
  } catch {
    return 'Configured (masked)';
  }
}

async function createApp() {
  await initDatabase();

  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', async (_req: Request, res: Response) => {
    let dbLatencyMs: number | null = null;
    if (storageMode === 'postgres' && pgPool) {
      const start = Date.now();
      try {
        await pgPool.query('SELECT 1');
        dbLatencyMs = Date.now() - start;
      } catch (err) {
        storageMode = 'local-file';
        lastDbError = err instanceof Error ? err.message : 'Query failed';
      }
    }

    res.json({
      status: 'ok',
      service: 'harborstack-app',
      nodeVersion: process.version,
      environment: NODE_ENV,
      port: PORT,
      uptimeSeconds: Math.floor(process.uptime()),
      storageMode,
      databaseConfigured: Boolean(DATABASE_URL),
      databaseTarget: maskConnectionString(DATABASE_URL),
      dbLatencyMs,
      fallbackReason: lastDbError,
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/api/records', async (_req: Request, res: Response) => {
    try {
      if (storageMode === 'postgres' && pgPool) {
        const result = await pgPool.query<ServiceRecord>(
          'SELECT id, service_name, image_tag, environment, status, notes, created_at FROM service_records ORDER BY id DESC'
        );
        res.json({ storageMode, records: result.rows });
        return;
      }
      const records = ensureLocalStore().sort((a, b) => b.id - a.id);
      res.json({ storageMode, records });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to fetch records' });
    }
  });

  app.post('/api/records', async (req: Request, res: Response) => {
    const body = req.body as Partial<ServiceRecord>;
    const serviceName = String(body.service_name ?? '').trim();
    const imageTag = String(body.image_tag ?? '').trim();
    const environment = String(body.environment ?? 'production').trim() || 'production';
    const status = String(body.status ?? 'healthy').trim() || 'healthy';
    const notes = String(body.notes ?? '').trim();

    if (!serviceName || !imageTag) {
      res.status(400).json({ error: 'service_name and image_tag are required.' });
      return;
    }

    try {
      if (storageMode === 'postgres' && pgPool) {
        const result = await pgPool.query<ServiceRecord>(
          `INSERT INTO service_records (service_name, image_tag, environment, status, notes)
           VALUES ($1, $2, $3, $4, $5)
           RETURNING id, service_name, image_tag, environment, status, notes, created_at`,
          [serviceName.slice(0, 120), imageTag.slice(0, 120), environment.slice(0, 40), status.slice(0, 40), notes.slice(0, 500)]
        );
        res.status(201).json({ storageMode, record: result.rows[0] });
        return;
      }

      const records = ensureLocalStore();
      const nextId = records.reduce((max, item) => Math.max(max, item.id), 0) + 1;
      const created: ServiceRecord = {
        id: nextId,
        service_name: serviceName.slice(0, 120),
        image_tag: imageTag.slice(0, 120),
        environment: environment.slice(0, 40),
        status: status.slice(0, 40),
        notes: notes.slice(0, 500),
        created_at: new Date().toISOString(),
      };
      records.push(created);
      saveLocalStore(records);
      res.status(201).json({ storageMode, record: created });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to create record' });
    }
  });

  app.patch('/api/records/:id', async (req: Request, res: Response) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid record id.' });
      return;
    }
    const status = String((req.body as { status?: string }).status ?? '').trim();
    if (!['healthy', 'active', 'restarting', 'degraded'].includes(status)) {
      res.status(400).json({ error: 'Invalid status value.' });
      return;
    }

    try {
      if (storageMode === 'postgres' && pgPool) {
        const result = await pgPool.query<ServiceRecord>(
          `UPDATE service_records SET status = $1 WHERE id = $2
           RETURNING id, service_name, image_tag, environment, status, notes, created_at`,
          [status, id]
        );
        if (result.rowCount === 0) {
          res.status(404).json({ error: 'Record not found.' });
          return;
        }
        res.json({ storageMode, record: result.rows[0] });
        return;
      }

      const records = ensureLocalStore();
      const idx = records.findIndex((item) => item.id === id);
      if (idx === -1) {
        res.status(404).json({ error: 'Record not found.' });
        return;
      }
      records[idx] = { ...records[idx], status };
      saveLocalStore(records);
      res.json({ storageMode, record: records[idx] });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to update record' });
    }
  });

  app.delete('/api/records/:id', async (req: Request, res: Response) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid record id.' });
      return;
    }

    try {
      if (storageMode === 'postgres' && pgPool) {
        const result = await pgPool.query('DELETE FROM service_records WHERE id = $1', [id]);
        if (result.rowCount === 0) {
          res.status(404).json({ error: 'Record not found.' });
          return;
        }
        res.json({ deleted: true, id });
        return;
      }

      const records = ensureLocalStore();
      const filtered = records.filter((item) => item.id !== id);
      if (filtered.length === records.length) {
        res.status(404).json({ error: 'Record not found.' });
        return;
      }
      saveLocalStore(filtered);
      res.json({ deleted: true, id });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to delete record' });
    }
  });

  app.get('/api/repo-files', (_req: Request, res: Response) => {
    const candidates = [
      'Dockerfile',
      '.dockerignore',
      'docker-compose.yml',
      '.env.example',
      'README.md',
      'package.json',
    ];
    const files: Record<string, string> = {};
    for (const rel of candidates) {
      const fullPath = path.resolve(__dirname, rel);
      if (fs.existsSync(fullPath)) {
        files[rel] = fs.readFileSync(fullPath, 'utf8');
      }
    }
    res.json({ files });
  });

  if (NODE_ENV === 'production') {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`HarborStack server running on http://0.0.0.0:${PORT} (${storageMode})`);
  });
}

createApp().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
