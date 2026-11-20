import { expect, test, type Page } from '@playwright/test';

async function connect(page: Page) {
  await page.goto('/settings');
  const connected = page.waitForResponse((r) => r.url().endsWith('/api/state') && r.ok());
  await page.getByRole('button', { name: 'API 모드', exact: true }).click();
  await connected;
  await expect(page.getByRole('button', { name: 'API 모드', exact: true })).toBeEnabled();
  await page.goto('/');
  await expect(page).toHaveURL(/onboarding/);
  await page.getByRole('button', { name: '다음', exact: true }).click();
  await page.getByRole('button', { name: '다음', exact: true }).click();
  await page.getByRole('button', { name: '작은 활동 제안받기', exact: true }).click();
  await expect(page).toHaveURL(/goals/);
}

async function propose(page: Page) {
  await page.getByLabel('과업별 예상 시간(분)', { exact: true }).fill('30');
  await page.getByLabel('이번 달 목표', { exact: true }).fill('자료 발표 준비');
  await page.getByLabel('이번 주 목표', { exact: true }).fill('읽고 요약하기');
  await page.getByLabel('예정된 과업', { exact: true }).fill('자료 정리');
  await page.getByRole('button', { name: '계획 제안받기', exact: true }).click();
  await expect(page.getByRole('button', { name: '이 계획 승인', exact: true })).toBeVisible();
}

test('API: 실제 그래프 승인 대기 복원 → 단계 완료 → 보상과 기록', async ({ page }) => {
  await connect(page);
  await propose(page);
  await page.reload();
  await page.getByRole('button', { name: '이 계획 승인', exact: true }).click();
  await page.getByRole('button', { name: '자료 정리 · 1단계 클리커 완료', exact: true }).click();
  await expect(page.getByText(/완료 1단계 · 보상/).filter({ visible: true })).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole('button', { name: '자료 정리 · 1단계 완료', exact: true }),
  ).toHaveCount(0);
  await page.getByRole('button', { name: '자료 정리 · 2단계 완료', exact: true }).click();
  await expect(
    page.getByText('완료 2단계 · 보상 100점', { exact: true }).filter({ visible: true }),
  ).toBeVisible();
  await page.screenshot({
    path: test.info().outputPath('goal-workflow-confirmed.png'),
    fullPage: true,
  });
  await page.getByRole('tab', { name: '기록장', exact: true }).click();
  await expect(
    page.getByText('자료 정리 · 1단계', { exact: true }).filter({ visible: true }),
  ).toBeVisible();
});

test('API: 완료 응답 유실 후 같은 이벤트·시각으로 재전송', async ({ page }) => {
  await connect(page);
  await propose(page);
  await page.getByRole('button', { name: '이 계획 승인', exact: true }).click();
  const bodies: unknown[] = [];
  await page.route('**/api/goals/complete', async (route) => {
    bodies.push(route.request().postDataJSON());
    const response = await route.fetch();
    if (bodies.length === 1) return route.abort('failed');
    return route.fulfill({ response });
  });
  await page.getByRole('button', { name: '자료 정리 · 1단계 완료', exact: true }).click();
  await expect.poll(() => bodies.length).toBe(1);
  await page.reload();
  await expect(page.getByText(/완료 1단계 · 보상/).filter({ visible: true })).toBeVisible();
  expect(bodies[1]).toEqual(bodies[0]);
});

test('API: 지원 우선 전환 → 명시적 복귀 → 새 입력', async ({ page }) => {
  await connect(page);
  await propose(page);
  const helpSaved = page.waitForResponse((r) => r.url().endsWith('/api/events') && r.ok());
  await page.getByRole('button', { name: '도움이 필요해요', exact: true }).click();
  await helpSaved;
  await expect(page.getByTestId('support-card').filter({ visible: true })).toBeVisible();
  await page.reload();
  await page.getByLabel('지금의 상황').fill('이제 괜찮아요. 새 계획을 정하고 싶어요.');
  await page.getByRole('button', { name: '새 입력으로 돌아가기', exact: true }).click();
  await expect(page).toHaveURL(/goals/);
  await expect(page.getByRole('button', { name: '이 계획 승인', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: '계획 제안받기', exact: true })).toBeEnabled();
});
