import { APP_VERSION } from './version.js';
import type http from 'node:http';
import {
  buildClearSessionCookie,
  buildSessionCookie,
  checkLoginRateLimit,
  createSession,
  getSessionUser,
  revokeSessionFromRequest,
  verifyPassword,
} from './auth.js';
import {
  createUserRecord,
  findUserByUsername,
  getStatsSummary,
  listAllUsers,
  updateUserPassword,
  updateUserStatus,
} from './db.js';
import type { UserRole } from '../shared/types.js';

function sendJson(res: http.ServerResponse, status: number, body: unknown, extraHeaders?: Record<string, string>): void {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    ...extraHeaders,
  });
  res.end(JSON.stringify(body));
}

async function readJsonBody<T>(req: http.IncomingMessage): Promise<T | null> {
  const chunks: Buffer[] = [];
  let totalBytes = 0;

  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    totalBytes += buf.length;
    if (totalBytes > 16_384) {
      return null;
    }
    chunks.push(buf);
  }

  if (chunks.length === 0) return {} as T;
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf-8')) as T;
  } catch {
    return null;
  }
}

export async function handleApiRequest(req: http.IncomingMessage, res: http.ServerResponse): Promise<boolean> {
  const method = req.method ?? 'GET';
  const urlPath = (req.url ?? '/').split('?')[0];

  if (!urlPath.startsWith('/api/')) {
    return false;
  }

  if (method === 'GET' && urlPath === '/api/health') {
    sendJson(res, 200, { ok: true, version: APP_VERSION });
    return true;
  }

  if (method === 'POST' && urlPath === '/api/auth/login') {
    const ip = req.socket.remoteAddress ?? 'unknown';
    if (!checkLoginRateLimit(ip)) {
      sendJson(res, 429, { error: 'Muitas tentativas de login. Aguarde 1 minuto.' });
      return true;
    }

    const body = await readJsonBody<{ username?: string; password?: string }>(req);
    const username = body?.username?.trim();
    const password = body?.password;
    if (!username || !password) {
      sendJson(res, 400, { error: 'Usuário e senha são obrigatórios.' });
      return true;
    }

    const userRow = findUserByUsername(username);
    if (!userRow || userRow.is_active !== 1 || !verifyPassword(password, userRow.password_hash)) {
      sendJson(res, 401, { error: 'Credenciais inválidas ou conta desativada.' });
      return true;
    }

    const token = createSession(userRow.id);
    sendJson(
      res,
      200,
      {
        user: {
          id: userRow.id,
          username: userRow.username,
          displayName: userRow.display_name,
          role: userRow.role,
          isActive: true,
        },
      },
      { 'Set-Cookie': buildSessionCookie(token) },
    );
    return true;
  }

  if (method === 'POST' && urlPath === '/api/auth/logout') {
    revokeSessionFromRequest(req);
    sendJson(res, 200, { ok: true }, { 'Set-Cookie': buildClearSessionCookie() });
    return true;
  }

  const currentUser = getSessionUser(req);
  if (!currentUser) {
    sendJson(res, 401, { error: 'Não autenticado.' });
    return true;
  }

  if (method === 'GET' && urlPath === '/api/auth/me') {
    sendJson(res, 200, { user: currentUser });
    return true;
  }

  if (method === 'GET' && urlPath === '/api/stats/summary') {
    sendJson(res, 200, getStatsSummary());
    return true;
  }

  // Rotas exclusivas de Administrador
  if (urlPath.startsWith('/api/admin/')) {
    if (currentUser.role !== 'admin') {
      sendJson(res, 403, { error: 'Acesso restrito a administradores.' });
      return true;
    }

    if (method === 'GET' && urlPath === '/api/admin/users') {
      sendJson(res, 200, { users: listAllUsers() });
      return true;
    }

    if (method === 'POST' && urlPath === '/api/admin/users') {
      const body = await readJsonBody<{
        username?: string;
        displayName?: string;
        password?: string;
        role?: UserRole;
      }>(req);

      const username = body?.username?.trim();
      const displayName = body?.displayName?.trim();
      const password = body?.password;
      const role: UserRole = body?.role === 'admin' ? 'admin' : 'player';

      if (!username || !displayName || !password || password.length < 4) {
        sendJson(res, 400, { error: 'Informe username, displayName e senha (mín. 4 caracteres).' });
        return true;
      }

      if (findUserByUsername(username)) {
        sendJson(res, 409, { error: 'Nome de usuário já existe.' });
        return true;
      }

      const created = createUserRecord(username, displayName, password, role);
      sendJson(res, 201, { user: created });
      return true;
    }

    const resetMatch = urlPath.match(/^\/api\/admin\/users\/(\d+)\/reset-password$/);
    if (method === 'PATCH' && resetMatch) {
      const targetId = Number(resetMatch[1]);
      const body = await readJsonBody<{ password?: string }>(req);
      if (!body?.password || body.password.length < 4) {
        sendJson(res, 400, { error: 'Nova senha deve ter pelo menos 4 caracteres.' });
        return true;
      }
      const updated = updateUserPassword(targetId, body.password);
      if (!updated) {
        sendJson(res, 404, { error: 'Usuário não encontrado.' });
        return true;
      }
      sendJson(res, 200, { ok: true });
      return true;
    }

    const statusMatch = urlPath.match(/^\/api\/admin\/users\/(\d+)\/status$/);
    if (method === 'PATCH' && statusMatch) {
      const targetId = Number(statusMatch[1]);
      const body = await readJsonBody<{ isActive?: boolean }>(req);
      if (typeof body?.isActive !== 'boolean') {
        sendJson(res, 400, { error: 'Campo isActive (boolean) é obrigatório.' });
        return true;
      }
      if (targetId === currentUser.id && !body.isActive) {
        sendJson(res, 400, { error: 'Administrador não pode desativar a própria conta.' });
        return true;
      }
      const updated = updateUserStatus(targetId, body.isActive);
      if (!updated) {
        sendJson(res, 404, { error: 'Usuário não encontrado.' });
        return true;
      }
      sendJson(res, 200, { ok: true });
      return true;
    }
  }

  sendJson(res, 404, { error: 'Rota não encontrada.' });
  return true;
}
