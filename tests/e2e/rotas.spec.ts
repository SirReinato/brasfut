import { expect, test } from '@playwright/test';

test('redireciona não autenticados para /login, autentica admin e conecta WebSocket', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));

  await page.goto('/');
  await expect(page).toHaveURL(/\/login$/);

  await page.getByLabel('Usuário').fill('admin');
  await page.getByLabel('Senha').fill('admin123');
  await page.getByRole('button', { name: 'Entrar' }).click();

  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('banner')).toContainText('Brasfut');
  await expect(page.getByTestId('ws-status')).toContainText('WS: Online');
  await expect(page.getByTestId('backend-status')).toContainText('Backend online (v0.0.1)');
  expect(errors).toEqual([]);
});
