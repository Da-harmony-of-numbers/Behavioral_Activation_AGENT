import { expect, test, type Page } from '@playwright/test';
async function apiSession(page: Page) {
  await page.goto('/settings');
  const restored = page.waitForResponse((r) => r.url().endsWith('/api/state') && r.ok());
  await page.getByRole('button', { name: 'API 모드', exact: true }).click();
  await restored;
  await page.getByRole('button', { name: '뒤로', exact: true }).click();
  await expect(page).toHaveURL(/onboarding/);
  await page.getByRole('button', { name: '다음', exact: true }).click();
  await page.getByLabel('나의 작은 목표').fill('잠깐 몸을 움직이고 싶어요');
  await page.getByRole('button', { name: '다음', exact: true }).click();
  await page.getByRole('button', { name: '작은 활동 제안받기', exact: true }).click();
  await expect(
    page.getByText('선택 대기', { exact: true }).filter({ visible: true }),
  ).toBeVisible();
}
test('API: 가치 선택·재승인·클리커·회고·복원', async ({ page }) => {
  await apiSession(page);
  await page.reload();
  await page.getByRole('button', { name: '더 작게', exact: true }).click();
  await expect(page.getByText('2분', { exact: true }).filter({ visible: true })).toBeVisible();
  await page.getByRole('button', { name: '이 활동으로 정하기', exact: true }).click();
  await expect(page.getByRole('button', { name: '다 했어요', exact: true })).toBeVisible();
  await page.getByRole('button', { name: '설정', exact: true }).click();
  await page.getByRole('button', { name: '개발 도구', exact: true }).click();
  await page.getByRole('button', { name: '앞 버튼 · 완료', exact: true }).click();
  await expect(page.getByRole('button', { name: '앞 버튼 · 쓰다듬기', exact: true })).toBeVisible();
  await page.goto('/');
  await page.getByRole('button', { name: '즐거움 4점', exact: true }).click();
  await page.getByRole('button', { name: '중요도 5점', exact: true }).click();
  await page.getByRole('button', { name: '회고 남기기', exact: true }).click();
  await expect(
    page.getByTestId('reflection-card').getByText('기록장에 잘 남겨뒀어요.', { exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: '기록장 보기', exact: true }).click();
  await expect(page.getByRole('button', { name: /기록 상세$/ }).first()).toContainText(
    '가상 클리커에서 기록',
  );
  await expect(page.getByRole('button', { name: /기록 상세$/ }).first()).toContainText(
    '즐거움 4, 중요도 5',
  );
  await page
    .getByRole('button', { name: /기록 상세$/ })
    .first()
    .click();
  await page.getByRole('button', { name: '조금 했어요', exact: true }).click();
  await page.getByRole('button', { name: '수정한 기록 저장', exact: true }).click();
  await expect(
    page.getByText('조금 했어요', { exact: true }).filter({ visible: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: '이번 주 일기장', exact: true }).click();
  await page.getByRole('button', { name: '지금 기분 4점', exact: true }).click();
  await page.getByRole('button', { name: '오늘의 기분 저장', exact: true }).click();
  await expect(
    page.getByText('오늘의 여건을 남겼어요.', { exact: true }).filter({ visible: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: '이번 주 돌아보기', exact: true }).click();
  await expect(
    page.getByRole('button', { name: '다음 활동 초안 보기', exact: true }),
  ).toBeVisible();
});
test('API: 지원 전환 후 새로고침에도 활동 보류', async ({ page }) => {
  await apiSession(page);
  const supportSaved = page.waitForResponse((r) => r.url().endsWith('/api/events') && r.ok());
  await page.getByRole('button', { name: '도움이 필요해요', exact: true }).click();
  await expect(page.getByTestId('support-card').filter({ visible: true })).toBeVisible();
  await expect(page.getByRole('button', { name: '이 활동으로 정하기', exact: true })).toHaveCount(
    0,
  );
  await supportSaved;
  await page.reload();
  await expect(page.getByTestId('support-card').filter({ visible: true })).toBeVisible();
});
test('API: 응답 유실 후 동일 요청 ID로 승인 복원', async ({ page }) => {
  await apiSession(page);
  let dropped = false;
  let original = '';
  await page.route('**/api/decisions', async (route) => {
    const body = route.request().postData()!;
    if (!dropped) {
      dropped = true;
      original = body;
      await route.fetch();
      await route.abort('failed');
    } else {
      expect(body).toBe(original);
      await route.continue();
    }
  });
  await page.getByRole('button', { name: '이 활동으로 정하기', exact: true }).click();
  await page.getByRole('button', { name: '다시 시도', exact: true }).click();
  await expect(page.getByRole('button', { name: '다 했어요', exact: true })).toBeVisible();
});

test('API: 연결 실패에서 예시 데이터로 전환하지 않음', async ({ page }) => {
  await page.route('**/api/**', (route) => route.abort('failed'));
  await page.goto('/settings');
  await page.getByRole('button', { name: 'API 모드', exact: true }).click();
  await expect(page.getByRole('button', { name: '다시 시도', exact: true })).toBeVisible();
  await page.getByRole('button', { name: '뒤로', exact: true }).click();
  await expect(page.getByRole('button', { name: '다시 시도', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: '이 활동으로 정하기', exact: true })).toHaveCount(
    0,
  );
});
