import { expect, test } from '@playwright/test';

test('carrega casca mestre MainGeral, rota Home e comunica com /api/health', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));

  await page.goto('/');

  await expect(page.getByRole('banner')).toContainText('Brasfut');
  await expect(page.getByRole('heading', { name: 'Estrutura Base' })).toBeVisible();
  await expect(page.getByTestId('backend-status')).toContainText('Backend online (v0.0.1)');
  expect(errors).toEqual([]);
});
