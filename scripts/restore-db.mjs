#!/usr/bin/env node
/**
 * WAL-safe SQLite restore script using better-sqlite3's Online Backup API.
 * Stop the running VenturePilot AI server before restoring to avoid concurrent writes.
 *
 * Usage:
 *   node scripts/restore-db.mjs --file ./backups/venturepilot-YYYY.db --confirm [--target ./data/venturepilot.db]
 */
import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';

function parseArgs(argv) {
  const args = {
    file: '',
    target: process.env.DATABASE_PATH || './data/venturepilot.db',
    confirm: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const flag = argv[i];
    if (flag === '--file' && argv[i + 1]) {
      args.file = argv[++i];
    } else if (flag === '--target' && argv[i + 1]) {
      args.target = argv[++i];
    } else if (flag === '--confirm') {
      args.confirm = true;
    }
  }
  return args;
}

export async function runRestore({ file, target, confirm }) {
  if (!file) {
    throw new Error('Missing required flag: --file <path-to-backup.db>');
  }
  if (!confirm) {
    throw new Error(
      'Restore overwrites the live database. Stop the server first and pass --confirm to proceed.',
    );
  }

  const backupPath = path.resolve(file);
  const targetPath = path.resolve(target);

  if (!fs.existsSync(backupPath)) {
    throw new Error(`Backup file not found: ${backupPath}`);
  }

  // 1. Validate source backup integrity before touching live database
  const srcCheck = new Database(backupPath, { readonly: true, fileMustExist: true });
  try {
    const row = srcCheck.prepare('PRAGMA integrity_check;').get();
    if (row?.integrity_check !== 'ok') {
      throw new Error(`Backup file failed integrity check: ${row?.integrity_check}`);
    }
  } finally {
    srcCheck.close();
  }

  fs.mkdirSync(path.dirname(targetPath), { recursive: true });

  // 2. Save a pre-restore safety snapshot if target already exists
  let preRestorePath = null;
  if (fs.existsSync(targetPath)) {
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    preRestorePath = `${targetPath}.pre-restore-${stamp}`;
    const existingDb = new Database(targetPath, { fileMustExist: true });
    try {
      await existingDb.backup(preRestorePath);
    } finally {
      existingDb.close();
    }
  }

  // 3. Remove stale WAL/SHM sidecar files before restoring cleanly
  for (const suffix of ['-wal', '-shm']) {
    const sidecar = `${targetPath}${suffix}`;
    if (fs.existsSync(sidecar)) {
      fs.unlinkSync(sidecar);
    }
  }

  // 4. Restore using better-sqlite3's online backup API
  const backupDb = new Database(backupPath, { readonly: true, fileMustExist: true });
  try {
    await backupDb.backup(targetPath);
  } finally {
    backupDb.close();
  }

  // 5. Verify restored database integrity
  const restoredCheck = new Database(targetPath, { readonly: true, fileMustExist: true });
  try {
    const row = restoredCheck.prepare('PRAGMA integrity_check;').get();
    if (row?.integrity_check !== 'ok') {
      throw new Error(`Restored DB failed integrity check: ${row?.integrity_check}`);
    }
  } finally {
    restoredCheck.close();
  }

  return {
    backupPath,
    targetPath,
    preRestorePath,
  };
}

const isCli =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));

if (isCli) {
  const opts = parseArgs(process.argv.slice(2));
  runRestore(opts)
    .then((res) => {
      console.log(`[restore] OK: restored ${res.backupPath} -> ${res.targetPath}`);
      if (res.preRestorePath) {
        console.log(`[restore] Pre-restore safety snapshot saved at: ${res.preRestorePath}`);
      }
    })
    .catch((err) => {
      console.error('[restore] ERROR:', err instanceof Error ? err.message : err);
      process.exit(1);
    });
}
