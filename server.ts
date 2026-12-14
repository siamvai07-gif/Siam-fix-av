/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { executeAdminAction } from './shared/rbac';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Ensure public static assets are present
try {
  const assetsDir = path.join(__dirname, 'public/assets/aistudio');
  const pubDir = path.join(__dirname, 'public');
  if (fs.existsSync(assetsDir)) {
    const extSrc = path.join(assetsDir, 'SX_PRO__1__f2b7b262.js');
    const extDest = path.join(pubDir, 'extension.js');
    if (fs.existsSync(extSrc) && !fs.existsSync(extDest)) {
      fs.copyFileSync(extSrc, extDest);
    }
  }
} catch (e) {
  console.warn('Asset copy warning:', e);
}

const app = express();
app.use(express.json());

// Admin & Super Master Admin API endpoint (permission-enforced)
app.post('/api/admin/action', async (req, res) => {
  try {
    const authHeader = req.get('authorization');
    const result = await executeAdminAction(req.body, authHeader);
    return res.status(result.status).json(result.body);
  } catch (e: any) {
    console.error('Admin action error:', e);
    return res.status(500).json({ ok: false, error: e.message || 'Server error' });
  }
});

// Serve gateway HTML pages directly
const resolveFile = (relativePaths: string[]) => {
  for (const rel of relativePaths) {
    const full = path.join(__dirname, rel);
    if (fs.existsSync(full)) return full;
  }
  return null;
};

app.get(['/bkash', '/bkash.html'], (req, res) => {
  const filePath = resolveFile(['public/bkash.html', 'dist/bkash.html']);
  if (filePath) {
    res.sendFile(filePath);
  } else {
    res.status(404).send('bKash gateway file not found');
  }
});

app.get(['/nagad', '/nagad.html'], (req, res) => {
  const filePath = resolveFile(['public/nagad.html', 'dist/nagad.html']);
  if (filePath) {
    res.sendFile(filePath);
  } else {
    res.status(404).send('Nagad gateway file not found');
  }
});

app.get(['/extension.js', '/SX_PRO.user.js'], (req, res) => {
  const filePath = resolveFile(['public/extension.js', 'dist/extension.js']);
  if (filePath) {
    res.setHeader('Content-Type', 'application/javascript');
    res.sendFile(filePath);
  } else {
    res.status(404).send('Extension script not found');
  }
});

app.get('/admin', (req, res) => {
  res.redirect('/');
});

app.get('/api/health', (req, res) => {
  res.json({ ok: true, status: 'healthy', timestamp: Date.now() });
});

// Setup Vite middleware for React SPA in development
const isProduction = process.env.NODE_ENV === 'production';

async function startServer() {
  if (!isProduction) {
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.join(__dirname, 'dist')));
    app.get('*', (req, res) => {
      res.sendFile(path.join(__dirname, 'dist', 'index.html'));
    });
  }

  const PORT = process.env.PORT || 3000;
  app.listen(Number(PORT), '0.0.0.0', () => {
    console.log(`Server running on port ${PORT}`);
  });
}

startServer();
