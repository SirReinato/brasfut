import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';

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
  await page.getByRole('button', { name: 'Encerrar e Voltar ao Lobby' }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('heading', { name: 'Modo Solo (5x5 vs. Bot)' })).toBeVisible();

  expect(errors).toEqual([]);
});
