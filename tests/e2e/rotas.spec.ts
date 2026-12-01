import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import type { BallContactEvent, MatchInput, ServerToClientMessage } from '../../src/shared/types';
const { version } = JSON.parse(fs.readFileSync(new URL('../../package.json', import.meta.url), 'utf8')) as { version: string };

function getAdminCredentials(): { username: string; password: string } {
  const envPath = path.resolve(process.cwd(), '.env.local');
  let username = process.env.INITIAL_ADMIN_USER || 'admin';
  let password = process.env.INITIAL_ADMIN_PASS || 'admin123';

  if (fs.existsSync(envPath)) {
    const content = fs.readFileSync(envPath, 'utf-8');
    for (const line of content.split(/\r?\n/)) {
      const [k, ...rest] = line.split('=');
      if (!k || rest.length === 0) continue;
      const val = rest.join('=').trim();
      if (k.trim() === 'INITIAL_ADMIN_USER' && val) username = val;
      if (k.trim() === 'INITIAL_ADMIN_PASS' && val) password = val;
    }
  }
  return { username, password };
}

test('redireciona não autenticados para /login, autentica admin e conecta WebSocket', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  const socketVersions: string[] = [];
  const matchInputs: MatchInput[] = [];
  page.on('websocket', socket => {
    socket.on('framereceived', ({ payload }) => {
      const message = JSON.parse(payload.toString());
      if (message.type === 'server:ready') socketVersions.push(message.payload.version);
    });
    socket.on('framesent', ({ payload }) => {
      const message = JSON.parse(payload.toString());
      if (message.type === 'match:input') matchInputs.push(message.payload.input);
    });
  });

  const { username, password } = getAdminCredentials();

  await page.goto('/');
  await expect(page).toHaveURL(/\/login$/);

  await page.getByLabel('Usuário').fill(username);
  await page.getByLabel('Senha').fill(password);
  await page.getByRole('button', { name: 'Entrar' }).click();

  await expect(page).toHaveURL(/\/$/);
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  await expect(page.getByRole('banner')).toContainText('Brasfut');
  await expect(page.getByRole('contentinfo')).toContainText(`v${version}`);
  await expect.poll(() => socketVersions.at(-1)).toBe(version);
  const health = await page.request.get('/api/health');
  expect(await health.json()).toEqual({ ok: true, version });
  await expect(page.getByTestId('ws-status')).toContainText('WS: Online');
  await expect(page.getByRole('heading', { name: 'Modo Solo (5x5 vs. Bot)' })).toBeVisible();

  await page.goto('/admin');
  await expect(page.getByRole('heading', { name: 'Cadastrar Novo Usuário' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Usuários Cadastrados' })).toBeVisible();
  const testUsername = `e2e_${Date.now()}`;
  await page.getByLabel('Usuário').fill(testUsername);
  await page.getByLabel('Nome de exibição').fill('Jogador E2E');
  await page.getByLabel('Senha', { exact: true }).fill('1234');
  await page.getByRole('button', { name: 'Criar Usuário' }).click();
  await expect(page.getByRole('cell', { name: testUsername })).toBeVisible();

  await page.goto('/historico');
  await expect(page.getByRole('button', { name: 'Recordes de Gols' })).toBeVisible();

  await page.goto('/solo');
  await page.getByRole('button', { name: 'Iniciar Partida Solo' }).click();
  await expect(page.getByTestId('match-canvas')).toBeVisible();
  for (const [right, pass, up] of [['d', 'j', 'w'], ['ArrowRight', 'z', 'ArrowUp']]) {
    const beforePass = matchInputs.length;
    await page.keyboard.down(right);
    await page.keyboard.down(pass);
    await page.keyboard.down(pass);
    await page.keyboard.up(right);
    await page.keyboard.down(up);
    await page.keyboard.up(pass);
    await page.keyboard.up(up);
    await expect.poll(() => matchInputs.slice(beforePass).filter(input => input.pass))
      .toMatchObject([{ dx: 1, dy: 0 }]);
    await expect.poll(() => matchInputs.slice(beforePass).at(-1)?.dy).toBe(0);
    expect(matchInputs.slice(beforePass).filter(input => input.pass)).toHaveLength(1);
  }

  for (const key of ['q', 'Tab']) {
    const before = matchInputs.length;
    await page.keyboard.press(key);
    await expect.poll(() => matchInputs.slice(before).some(input => input.switchPlayer)).toBe(true);
  }
  await page.keyboard.down('k');
  try {
    await expect.poll(() => page.getByTestId('match-canvas').evaluate((element: HTMLCanvasElement) => {
      const pixels = element.getContext('2d')?.getImageData(0, 0, element.width, element.height).data;
      if (!pixels) return false;
      for (let i = 0; i < pixels.length; i += 4) {
        if (pixels[i] === 255 && pixels[i + 1] === 133 && pixels[i + 2] === 107) return true;
      }
      return false;
    })).toBe(true);
    await page.waitForTimeout(320);
  } finally {
    await page.keyboard.up('k');
  }
  await expect.poll(() => matchInputs.filter(input => input.shootCharge > 0).map(input => input.shootCharge))
    .toEqual([expect.any(Number)]);
  expect(matchInputs.find(input => input.shootCharge > 0)?.shootCharge).toBeGreaterThan(0.75);

  const beforeAltShot = matchInputs.length;
  await page.keyboard.press('x');
  await expect.poll(() => matchInputs.slice(beforeAltShot).filter(input => input.shootCharge > 0)).toHaveLength(1);

  const sendKeys = (keys: Array<[string, string]>) => page.evaluate((events) => {
    for (const [type, code] of events) window.dispatchEvent(new KeyboardEvent(type, { code }));
  }, keys);

  const beforePlaced = matchInputs.length;
  await sendKeys([['keydown', 'KeyK'], ['keyup', 'KeyK'], ['keydown', 'KeyR'], ['keyup', 'KeyR']]);
  await expect.poll(() => matchInputs.slice(beforePlaced).filter(input => input.shootCharge > 0))
    .toMatchObject([{ placedShot: true }]);

  const beforeLate = matchInputs.length;
  await page.keyboard.press('k');
  await expect.poll(() => matchInputs.slice(beforeLate).filter(input => input.shootCharge > 0))
    .toMatchObject([{ placedShot: false }]);
  await page.keyboard.press('r');

  const beforeFake = matchInputs.length;
  await sendKeys([['keydown', 'KeyK'], ['keyup', 'KeyK'], ['keydown', 'KeyJ'], ['keyup', 'KeyJ']]);
  await expect.poll(() => matchInputs.slice(beforeFake).filter(input => input.fakeShot)).toHaveLength(1);

  const beforeCancel = matchInputs.length;
  await sendKeys([
    ['keydown', 'KeyK'], ['keyup', 'KeyK'], ['keydown', 'KeyE'], ['keydown', 'KeyR'],
    ['keyup', 'KeyR'], ['keyup', 'KeyE'],
  ]);
  await expect.poll(() => matchInputs.slice(beforeCancel).filter(input => input.superCancel)).toHaveLength(1);
  await page.waitForTimeout(100);
  expect(matchInputs.slice(beforeLate, beforeFake).filter(input => input.shootCharge > 0)).toHaveLength(1);
  expect(matchInputs.slice(beforeFake).some(input => input.shootCharge > 0 || input.pass)).toBe(false);

  const beforeBlur = matchInputs.length;
  await page.keyboard.down('x');
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await page.keyboard.up('x');
  await expect.poll(() => matchInputs.slice(beforeBlur).some(input => input.reset)).toBe(true);
  expect(matchInputs.slice(beforeBlur).some(input => input.shootCharge > 0)).toBe(false);
  await page.getByRole('button', { name: 'Encerrar e Voltar ao Lobby' }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('heading', { name: 'Modo Solo (5x5 vs. Bot)' })).toBeVisible();

  expect(errors).toEqual([]);
});

test('SIR-251: o áudio no Canvas reage aos contatos confirmados uma vez', async ({ page }) => {
  await page.addInitScript(() => {
    const played: string[] = [];
    Object.defineProperty(window, 'brasfutTestContacts', { value: played });
    const start = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (when?: number) {
      if (this.type === 'triangle') played.push(this.type);
      return start.call(this, when);
    };
  });

  let sentShot = false;
  let snapshots = 0;
  let deliver = false;
  let replay = false;
  let batch: BallContactEvent[] | undefined;
  await page.routeWebSocket('**/ws', (client) => {
    const server = client.connectToServer();
    client.onMessage((raw) => {
      const message = JSON.parse(raw.toString());
      if (message.type === 'match:input' && message.payload.input.shootCharge > 0) sentShot = true;
      server.send(raw);
    });
    server.onMessage((raw) => {
      const message = JSON.parse(raw.toString()) as ServerToClientMessage;
      if (message.type !== 'match:snapshot') {
        client.send(raw);
        return;
      }
      snapshots++;
      const { snapshot } = message.payload;
      if (deliver && !batch) {
        const point = {
          x: snapshot.ball.x, y: snapshot.ball.y, z: snapshot.ball.z,
          tick: snapshot.tick, athleteId: 'blue_ATA', team: 'blue', controlledAthleteId: 'blue_ATA',
        } as const;
        batch = [
          { ...point, sequence: 1, kind: 'pass', fraction: 0.25 },
          { ...point, sequence: 2, kind: 'control', fraction: 0.75 },
        ];
        message.payload.contacts = batch;
      } else {
        message.payload.contacts = replay ? batch : undefined;
      }
      client.send(JSON.stringify(message));
    });
  });

  const credentials = getAdminCredentials();
  const admin = await page.request.post('/api/auth/login', { data: credentials });
  expect(admin.ok()).toBe(true);
  const username = `e2e_audio_${Date.now()}`;
  const password = 'e2e_audio_local';
  const created = await page.request.post('/api/admin/users', {
    data: { username, password, displayName: 'Áudio E2E', role: 'player' },
  });
  expect(created.status()).toBe(201);
  await page.request.post('/api/auth/logout');
  await page.goto('/');
  await page.getByLabel('Usuário').fill(username);
  await page.getByLabel('Senha').fill(password);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByTestId('ws-status')).toContainText('WS: Online');
  await page.getByRole('button', { name: 'Jogar Solo' }).click();
  await page.getByRole('button', { name: 'Iniciar Partida Solo' }).click();
  const canvas = page.getByTestId('match-canvas');
  await expect(canvas).toBeVisible();
  await expect.poll(() => snapshots).toBeGreaterThan(1);
  await canvas.click();
  await page.keyboard.press('k');
  await expect.poll(() => sentShot).toBe(true);
  const before = snapshots;
  await expect.poll(() => snapshots).toBeGreaterThan(before + 1);
  const audioCount = () => page.evaluate(() =>
    (window as Window & { brasfutTestContacts?: string[] }).brasfutTestContacts?.length ?? 0,
  );
  expect(await audioCount()).toBe(0);

  deliver = true;
  await expect.poll(audioCount).toBe(2);
  replay = true;
  const after = snapshots;
  await expect.poll(() => snapshots).toBeGreaterThan(after + 1);
  expect(await audioCount()).toBe(2);
});

test('mantém a partida Solo utilizável em tela estreita quando o atlas falha', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/art/athletes.png', route => route.abort());
  const assetFailure = page.waitForEvent('requestfailed', request => request.url().endsWith('/art/athletes.png'));

  const { username, password } = getAdminCredentials();
  await page.goto('/');
  await page.getByLabel('Usuário').fill(username);
  await page.getByLabel('Senha').fill(password);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByTestId('ws-status')).toContainText('WS: Online');
  await page.getByRole('button', { name: 'Jogar Solo' }).click();
  await page.getByLabel('Regulamento').selectOption('officiated');
  await page.getByRole('button', { name: 'Iniciar Partida Solo' }).click();
  await assetFailure;

  const canvas = page.getByTestId('match-canvas');
  await expect(canvas).toBeVisible();
  const conditionSummary = page.locator('summary').filter({ hasText: 'Condição dos atletas' });
  await expect(conditionSummary).toBeVisible();
  await conditionSummary.evaluate((summary) => { (summary.parentElement as HTMLDetailsElement).open = true; });
  await expect(page.locator('details').getByText(/ATA [↓↘→↗↑]/)).toHaveCount(2);
  const bounds = await canvas.boundingBox();
  expect(bounds).not.toBeNull();
  expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(390);

  // A cor interna azul do marcador de contingência só aparece depois de desenhar os atletas.
  await expect.poll(() => canvas.evaluate((element: HTMLCanvasElement) => {
    const ctx = element.getContext('2d');
    const pixels = ctx?.getImageData(0, 0, element.width, element.height).data;
    if (!pixels) return false;
    for (let i = 0; i < pixels.length; i += 4) {
      if (pixels[i] === 11 && pixels[i + 1] === 37 && pixels[i + 2] === 69 && pixels[i + 3] === 255) return true;
    }
    return false;
  })).toBe(true);

  await page.getByRole('button', { name: 'Encerrar e Voltar ao Lobby' }).click();
  await expect(page).toHaveURL(/\/$/);
  expect(errors).toEqual([]);
});
