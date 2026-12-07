import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Database from 'better-sqlite3';
import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import { createApiApp } from '../server/app.ts';
import { assertValidProductionSecrets } from '../server/config.ts';
import { getDb, setDbForTesting } from '../server/db.ts';
import { runBackup } from '../scripts/backup-db.mjs';
import { runRestore } from '../scripts/restore-db.mjs';

describe('Section C — Production Readiness, Secret Guards & WAL-Safe Backups', () => {
  const originalEnv = { ...process.env };

  afterEach(() => {
    process.env.NODE_ENV = originalEnv.NODE_ENV;
    process.env.SECRET_KEY = originalEnv.SECRET_KEY;
    process.env.REFRESH_SECRET_KEY = originalEnv.REFRESH_SECRET_KEY;
  });

  it('serves clean liveness (/health) and readiness (/health/ready) responses without leaking internal details', async () => {
    const app = createApiApp({ dbPath: ':memory:' });

    const healthRes = await request(app).get('/api/v1/health');
    expect(healthRes.status).toBe(200);
    expect(healthRes.body).toEqual({ ok: true, service: 'venturepilot-api', phase: '5' });

    const readyRes = await request(app).get('/api/v1/health/ready');
    expect(readyRes.status).toBe(200);
    expect(readyRes.body).toEqual({ ok: true, status: 'ready', db: 'reachable' });

    const aliasRes = await request(app).get('/api/v1/ready');
    expect(aliasRes.status).toBe(200);
    expect(aliasRes.body).toEqual({ ok: true, status: 'ready', db: 'reachable' });

    // Simulate unreachable DB by closing the in-memory connection
    const db = getDb();
    db.close();

    const failReadyRes = await request(app).get('/api/v1/health/ready');
    expect(failReadyRes.status).toBe(503);
    expect(failReadyRes.body).toEqual({ ok: false, status: 'not_ready', db: 'unreachable' });
    expect(JSON.stringify(failReadyRes.body)).not.toMatch(/error|stack|sqlite|path|secret/i);

    setDbForTesting(null as unknown as Database.Database);
  });

  it('refuses to start in production when SECRET_KEY or REFRESH_SECRET_KEY is missing, default, weak, or identical', () => {
    expect(() =>
      assertValidProductionSecrets({
        NODE_ENV: 'production',
      }),
    ).toThrow(/SECRET_KEY is required/i);

    expect(() =>
      assertValidProductionSecrets({
        NODE_ENV: 'production',
        SECRET_KEY: 'CHANGE_ME_TO_A_LONG_RANDOM_SECRET_AT_LEAST_32_CHARS',
        REFRESH_SECRET_KEY: 'a_very_strong_distinct_refresh_secret_key_over_32_chars',
      }),
    ).toThrow(/default or example placeholder/i);

    expect(() =>
      assertValidProductionSecrets({
        NODE_ENV: 'production',
        SECRET_KEY: 'short-secret',
        REFRESH_SECRET_KEY: 'a_very_strong_distinct_refresh_secret_key_over_32_chars',
      }),
    ).toThrow(/at least 32 characters/i);

    const sameKey = '9f8e7d6c5b4a392817263544536271809f8e7d6c5b4a39281726354453627180';
    expect(() =>
      assertValidProductionSecrets({
        NODE_ENV: 'production',
        SECRET_KEY: sameKey,
        REFRESH_SECRET_KEY: sameKey,
      }),
    ).toThrow(/distinct values/i);

    // Non-production allows missing keys (uses dev fallback)
    expect(() =>
      assertValidProductionSecrets({
        NODE_ENV: 'development',
      }),
    ).not.toThrow();

    // Production succeeds when strong, distinct secrets are provided
    expect(() =>
      assertValidProductionSecrets({
        NODE_ENV: 'production',
        SECRET_KEY: '1111111111111111111111111111111111111111111111111111111111111111',
        REFRESH_SECRET_KEY: '2222222222222222222222222222222222222222222222222222222222222222',
      }),
    ).not.toThrow();

    // createApiApp itself throws in production when secrets are invalid
    process.env.NODE_ENV = 'production';
    process.env.SECRET_KEY = 'CHANGE_ME_TO_A_LONG_RANDOM_SECRET_AT_LEAST_32_CHARS';
    process.env.REFRESH_SECRET_KEY = 'CHANGE_ME_TO_A_DIFFERENT_LONG_RANDOM_REFRESH_SECRET';
    expect(() => createApiApp({ dbPath: ':memory:' })).toThrow(/default or example placeholder/i);
  });

  it('performs WAL-safe SQLite online backup and verified restore using better-sqlite3 backup API', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vp-sqlite-backup-'));
    const liveDbPath = path.join(tmpDir, 'venturepilot.db');
    const backupDir = path.join(tmpDir, 'backups');

    try {
      // Create a WAL-mode database with live data
      const liveDb = new Database(liveDbPath);
      liveDb.pragma('journal_mode = WAL');
      liveDb.exec('CREATE TABLE items (id INTEGER PRIMARY KEY, label TEXT NOT NULL);');
      liveDb.prepare('INSERT INTO items (label) VALUES (?)').run('Before backup row');

      // Run online backup WHILE liveDb connection is open in WAL mode
      const backupRes = await runBackup({
        source: liveDbPath,
        out: backupDir,
        keep: 5,
      });
      expect(backupRes.integrityResult).toBe('ok');
      expect(fs.existsSync(backupRes.destPath)).toBe(true);

      // Mutate liveDb after backup, then close before restore
      liveDb.prepare('INSERT INTO items (label) VALUES (?)').run('After backup row');
      liveDb.close();

      // Verify restore requires --confirm
      await expect(
        runRestore({ file: backupRes.destPath, target: liveDbPath, confirm: false }),
      ).rejects.toThrow(/--confirm/);

      // Perform verified restore
      const restoreRes = await runRestore({
        file: backupRes.destPath,
        target: liveDbPath,
        confirm: true,
      });
      expect(restoreRes.preRestorePath).toBeTruthy();

      const verifyDb = new Database(liveDbPath, { readonly: true });
      const rows = verifyDb.prepare('SELECT label FROM items').all() as Array<{ label: string }>;
      verifyDb.close();

      expect(rows.map((r) => r.label)).toEqual(['Before backup row']);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
