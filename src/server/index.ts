import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, type WebSocket } from 'ws';
import type { ClientToServerMessage, UserPublic } from '../shared/types.js';
import { getSessionUser } from './auth.js';
import { initDb } from './db.js';
import { RoomManager } from './rooms.js';
import { handleApiRequest } from './routes.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '../..');

for (const envFile of ['.env.local', '.env']) {
  const fullEnvPath = path.join(rootDir, envFile);
  if (fs.existsSync(fullEnvPath)) {
    process.loadEnvFile(fullEnvPath);
    break;
  }
}

initDb();

const isProd = process.env.NODE_ENV === 'production';
const port = Number(isProd ? process.env.PORT || 3055 : process.env.SERVER_DEV_PORT || 3001);
const distDir = path.join(rootDir, 'dist');

const roomManager = new RoomManager();
roomManager.startLoop();

const mimeTypes: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
};

const server = http.createServer((req, res) => {
  handleApiRequest(req, res)
    .then((handled) => {
      if (handled) return;

      const urlPath = (req.url || '/').split('?')[0];
      if (isProd && fs.existsSync(distDir)) {
        const safePath = path.normalize(urlPath).replace(/^(\.\.[/\\])+/, '');
        let filePath = path.join(distDir, safePath === '/' ? 'index.html' : safePath);
        if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
          filePath = path.join(distDir, 'index.html');
        }
        const ext = path.extname(filePath);
        res.writeHead(200, { 'Content-Type': mimeTypes[ext] || 'application/octet-stream' });
        fs.createReadStream(filePath).pipe(res);
        return;
      }

      res.writeHead(404, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Not found' }));
    })
    .catch((err) => {
      console.error('[brasfut-server] Erro interno:', err);
      if (!res.headersSent) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Erro interno do servidor.' }));
      }
    });
});

const wss = new WebSocketServer({ noServer: true, maxPayload: 4096 });

server.on('upgrade', (req, socket, head) => {
  const urlPath = (req.url || '/').split('?')[0];
  if (urlPath !== '/ws') {
    socket.destroy();
    return;
  }

  const user = getSessionUser(req);
  if (!user) {
    socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
    socket.destroy();
    return;
  }

  wss.handleUpgrade(req, socket, head, (ws) => {
    wss.emit('connection', ws, req, user);
  });
});

wss.on('connection', (ws: WebSocket, _req: http.IncomingMessage, user: UserPublic) => {
  roomManager.handleConnection(ws, user);

  ws.on('message', (raw) => {
    try {
      const parsed = JSON.parse(raw.toString('utf-8')) as ClientToServerMessage;
      if (parsed && typeof parsed.type === 'string') {
        roomManager.handleMessage(user.id, parsed, ws);
      }
    } catch {
      // Ignora payload malformado
    }
  });

  ws.on('close', () => {
    roomManager.handleDisconnect(user.id, ws);
  });
});

server.listen(port, () => {
  console.log(`[brasfut-server] listening on http://localhost:${port}`);
});
