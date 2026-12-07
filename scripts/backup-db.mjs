#!/usr/bin/env node
/**
 * WAL-safe online SQLite backup script using better-sqlite3's native SQLite Online Backup API.
 * Never copies raw .db files directly (which risks corruption if -wal has uncheckpointed frames).
 *
 * Usage:
 *   node scripts/backup-db.mjs [--source ./data/venturepilot.db] [--out ./backups] [--keep 14]
 */
import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';

function parseArgs(argv) {
  const args = {
    source: process.env.DATABASE_PATH || './data/venturepilot.db',
    out: process.env.BACKUP_DIR || './backups',
    keep: Number(process.env.BACKUP_KEEP_COUNT || 14),
  };

  for (let i = 0; i < argv.length; i++) {
    const flag = argv[i];
    if (flag === '--source' && argv[i + 1]) {
      args.source = argv[++i];
    } else if (flag === '--out' && argv[i + 1]) {
      args.out = argv[++i];
    } else if (flag === '--keep' && argv[i + 1]) {
      args.keep = Math.max(1, Number(argv[++i]) || 14);
    }
  }
  return args;
}

export async function runBackup({ source, out, keep = 14 }) {
  const sourcePath = path.resolve(source);
  const outDir = path.resolve(out);

  if (!fs.existsSync(sourcePath)) {
    throw new Error(`Source SQLite database not found: ${sourcePath}`);
  }

  fs.mkdirSync(outDir, { recursive: true });

  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const destPath = path.join(outDir, `venturepilot-${stamp}.db`);

  const db = new Database(sourcePath, { fileMustExist: true });
  try {
    await db.backup(destPath);
  } finally {
    db.close();
  }

  // Verify backup integrity
  const verifyDb = new Database(destPath, { readonly: true, fileMustExist: true });
  let integrityResult = '';
  try {
    const row = verifyDb.prepare('PRAGMA integrity_check;').get();
    integrityResult = row?.integrity_check ?? '';
    if (integrityResult !== 'ok') {
      throw new Error(`Backup integrity check failed: ${integrityResult}`);
    }
  } finally {
    verifyDb.close();
  }

  // Prune old backups beyond --keep
  const backupFiles = fs
    .readdirSync(outDir)
    .filter((f) => f.startsWith('venturepilot-') && f.endsWith('.db'))
    .map((f) => ({
      name: f,
      fullPath: path.join(outDir, f),
      mtimeMs: fs.statSync(path.join(outDir, f)).mtimeMs,
    }))
    .sort((a, b) => b.mtimeMs - a.mtimeMs);

  const removed = [];
  for (const file of backupFiles.slice(keep)) {
    fs.unlinkSync(file.fullPath);
    removed.push(file.name);
  }

  const sizeBytes = fs.statSync(destPath).size;
  return {
    sourcePath,
    destPath,
    sizeBytes,
    integrityResult,
    retainedCount: Math.min(backupFiles.length, keep),
    removed,
  };
}

const isCli =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));

if (isCli) {
  const opts = parseArgs(process.argv.slice(2));
  runBackup(opts)
    .then((res) => {
      console.log(
        `[backup] OK: ${res.destPath} (${res.sizeBytes} bytes, integrity=${res.integrityResult}, retained=${res.retainedCount}, pruned=${res.removed.length})`,
      );
    })
    .catch((err) => {
      console.error('[backup] ERROR:', err instanceof Error ? err.message : err);
      process.exit(1);
    });
}
