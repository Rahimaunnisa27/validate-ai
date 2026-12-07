import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { createApiApp } from './server/app.ts';
import { assertValidProductionSecrets, config } from './server/config.ts';

async function startServer() {
  assertValidProductionSecrets(process.env);
  const app = createApiApp();

  if (config.nodeEnv !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(config.port, '0.0.0.0', () => {
    console.log(`[VenturePilot AI] Server listening on http://0.0.0.0:${config.port}`);
  });
}

startServer().catch((err) => {
  console.error('[VenturePilot AI] Failed to start server:', err);
  process.exit(1);
});
