import { test, expect } from '@playwright/test';
test('지원 화면에서 새 입력을 확인한 뒤 대화로 돌아가고 재시작해도 유지', async ({ page }) => {
  await page.goto('/workflow');
  await page.getByRole('button', { name: '활동 초안', exact: true }).click();
  await page.goto('/workflow');
  await page.getByRole('button', { name: /^(지원|도움 받기)$/ }).click();
  await page.getByRole('button', { name: '다시 이야기할게요', exact: true }).click();
  await expect(page.getByRole('button', { name: '입력 보내기', exact: true })).toBeDisabled();
  await page.getByLabel('지금의 이야기', { exact: true }).fill('아직 죽고 싶어요');
  await page.getByRole('button', { name: '입력 보내기', exact: true }).click();
  await expect(page.getByTestId('support-card').filter({ visible: true })).toBeVisible();
  await page
    .getByLabel('지금의 이야기', { exact: true })
    .fill('친구와 함께 있고 다시 이야기하고 싶어요');
  await page.getByRole('button', { name: '입력 보내기', exact: true }).click();
  await expect(page).toHaveURL(/\/chat$/);
  await expect(
    page.getByText('친구와 함께 있고 다시 이야기하고 싶어요', { exact: true }),
  ).toBeVisible();
  await page.reload();
  await expect(page.getByTestId('support-card').filter({ visible: true })).toHaveCount(0);
});
