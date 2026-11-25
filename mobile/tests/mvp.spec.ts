import { expect, test, type Page } from '@playwright/test';
import type { RequestBody, SessionView } from '../src/api/client';
import type { Workspace } from '../src/state/sessionEngine';

async function readStored<T>(page: Page, key: string): Promise<T | null> {
  return page.evaluate(
    (key) =>
      new Promise((resolve, reject) => {
        const opening = indexedDB.open('ba-client-v1', 1);
        opening.onerror = () => reject(opening.error);
        opening.onsuccess = () => {
          const db = opening.result;
          const tx = db.transaction('records');
          const read = tx.objectStore('records').get(key);
          tx.oncomplete = () => {
            db.close();
            resolve(read.result ? JSON.parse(read.result) : null);
          };
          tx.onerror = () => reject(tx.error);
        };
      }),
    key,
  ) as Promise<T | null>;
}
async function fixture(page: Page, label = '활동 초안') {
  await page.goto('/workflow');
  await page.getByRole('button', { name: label, exact: true }).click();
  await expect(page.getByTestId('plan-card')).toBeVisible();
}
async function chooseScenario(page: Page, name: string) {
  // Client-side navigation preserves the in-memory simulation state.
  await page.getByRole('button', { name: '설정', exact: true }).click();
  await page.getByRole('button', { name: '개발 도구', exact: true }).click();
  await page.getByRole('button', { name, exact: true }).click();
}

test('MVP: 첫 만남 입력·단계 복원과 완료 후 홈 복원', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveURL(/onboarding/);
  await page.getByRole('textbox', { name: '친구의 이름', exact: true }).fill('느긋한 느루');
  await page.getByRole('button', { name: '다음', exact: true }).click();
  await page.getByRole('textbox', { name: '나의 작은 목표', exact: true }).fill('잠깐 창문 열기');
  await expect
    .poll(
      async () =>
        (await readStored<{ goal: string }>(page, 'onboarding:preview:preview-session'))?.goal,
    )
    .toBe('잠깐 창문 열기');
  await page.reload();
  await expect(page.getByRole('textbox', { name: '나의 작은 목표', exact: true })).toHaveValue(
    '잠깐 창문 열기',
  );
  await page.getByRole('button', { name: '다음', exact: true }).click();
  await page.getByRole('button', { name: '작은 활동 제안받기', exact: true }).click();
  await expect(page.getByTestId('plan-card')).toBeVisible();
  await expect(
    page.getByText('느긋한 느루', { exact: true }).filter({ visible: true }),
  ).toBeVisible();
  await page.reload();
  await expect(page.getByTestId('plan-card')).toBeVisible();
  expect(
    (await readStored<Workspace>(page, 'workspace:preview'))?.state.profile?.energy,
  ).toBeNull();
});

test('MVP: 에너지 기록·펫 교감·앱 완료의 하루 흐름', async ({ page }) => {
  await fixture(page);
  await page.getByRole('button', { name: '오늘의 에너지 2점', exact: true }).click();
  await page.getByRole('button', { name: '에너지 기록하기', exact: true }).click();
  await expect(page.getByText('오늘 남긴 에너지 · 2 / 5', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '느루 쓰다듬기', exact: true }).click();
  await expect(page.getByText('여기 함께 있어요.', { exact: true })).toBeVisible();
  expect((await readStored<Workspace>(page, 'workspace:preview'))?.state.growth).toBe(3);
  await page.getByRole('button', { name: '이 활동으로 정하기', exact: true }).click();
  await expect(page.getByRole('button', { name: '느루 쓰다듬기', exact: true })).toBeDisabled();
  await page.getByRole('button', { name: '다 했어요', exact: true }).click();
  await expect
    .poll(async () => (await readStored<Workspace>(page, 'workspace:preview'))?.state.growth)
    .toBe(4);
  const saved = await readStored<Workspace>(page, 'workspace:preview');
  expect(saved?.state.history[0].source).toBe('app');
  expect((await readStored<Workspace>(page, 'workspace:preview'))?.state.growth).toBe(4);
});

test('MVP: 오프라인 완료 보관 → 재시작 → 한 번만 기록 반영', async ({ page }) => {
  await fixture(page, '승인된 활동');
  await chooseScenario(page, '오프라인');
  await page.getByRole('button', { name: '다 했어요', exact: true }).click();
  await expect(
    page
      .getByText('입력 1개를 보관했어요. 동기화 뒤 기록에 반영돼요.', { exact: true })
      .filter({ visible: true }),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: '다 했어요', exact: true })).toBeDisabled();
  const pending = await readStored<Workspace>(page, 'workspace:preview');
  expect(pending?.state.growth).toBe(3);
  expect(pending?.queue[0].body).toMatchObject({
    plan_id: pending?.state.plan?.plan_id,
    plan_version: 1,
  });
  await page.reload();
  await expect(page.getByTestId('reflection-card')).toBeVisible();
  await page.reload();
  await expect(page.getByTestId('reflection-card')).toBeVisible();
  expect((await readStored<Workspace>(page, 'workspace:preview'))?.state.growth).toBe(4);
  await page.screenshot({
    path: test.info().outputPath('completion-restored.png'),
    fullPage: true,
  });
});

test('MVP: 대기 입력 중 도움은 즉시 표시하고 재시작 뒤에도 유지', async ({ page }) => {
  await fixture(page, '승인된 활동');
  await chooseScenario(page, '오프라인');
  await page.getByRole('button', { name: '다 했어요', exact: true }).click();
  await page.getByRole('button', { name: '도움이 필요해요', exact: true }).click();
  await expect(page.getByTestId('support-card').filter({ visible: true })).toBeVisible();
  await expect
    .poll(async () => (await readStored<Workspace>(page, 'workspace:preview'))?.held)
    .toBe(true);
  await page.reload();
  await expect(page.getByTestId('support-card').filter({ visible: true })).toBeVisible();
  await page.goto('/');
  await expect(page).toHaveURL(/support/);
  const saved = await readStored<Workspace>(page, 'workspace:preview');
  expect(saved?.state.growth).toBe(3);
  expect(saved?.queue[0].status).toBe('suspended');
});

test('MVP: API 응답 유실 뒤 재시작해도 같은 요청으로 복구하고 예시 기록과 분리', async ({
  page,
}) => {
  await fixture(page, '승인된 활동');
  const seed = (await readStored<Workspace>(page, 'workspace:preview'))!.state;
  const now = new Date();
  const day = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
  ].join('-');
  const plan = {
    id: 'approved',
    version: 1,
    mission_day: day,
    calendar_revision: 0,
    tasks: [],
    steps: [
      {
        id: 'step',
        task_id: 'task',
        title: '책 펼치기',
        points: 10,
        minutes: 5,
        start: null,
        end: null,
      },
    ],
  };
  let server: SessionView = {
    ...seed,
    session_id: 'mock-api-session',
    goal_workspace: {
      provider: 'demo',
      support_epoch: 0,
      plans: [plan],
      completions: [],
      rewards: [],
    },
  };
  const received: RequestBody[] = [];
  let completed = false;
  await page.route('**/api/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/sessions')
      return route.fulfill({
        json: { session_id: server.session_id, access_token: 'test-only-token' },
      });
    if (path === '/api/state') return route.fulfill({ json: server });
    if (path === '/api/goals/complete') {
      const body = route.request().postDataJSON();
      received.push(body);
      if (!completed) {
        completed = true;
        server = {
          ...server,
          goal_workspace: {
            ...server.goal_workspace!,
            completions: [
              { plan: body.plan_id, step: body.step_id, occurred_at: body.occurred_at },
            ],
            rewards: [{ task: 'task', occurrence: day, earned: 10, completed: 1, cosmetic: null }],
          },
        };
        return route.abort('failed');
      }
      return route.fulfill({ json: server });
    }
    return route.fulfill({ status: 404, json: { error: { message: 'Unexpected route' } } });
  });
  await page.getByRole('button', { name: '설정', exact: true }).click();
  await page.getByRole('button', { name: 'API 모드', exact: true }).click();
  await expect.poll(() => readStored(page, 'ui-mode')).toBe('api');
  await expect(page.getByRole('button', { name: '이름 저장', exact: true })).toBeEnabled();
  await page.getByRole('button', { name: '뒤로', exact: true }).click();
  await page.getByRole('tab', { name: '오늘', exact: true }).click();
  await page.getByRole('button', { name: '책 펼치기 완료', exact: true }).click();
  await expect.poll(() => received.length).toBe(1);
  await page.reload();
  await expect(page.getByText('완료 1단계 · 보상 10점').filter({ visible: true })).toBeVisible();
  expect(received).toHaveLength(2);
  expect(received[1]).toEqual(received[0]);
  expect((await readStored<Workspace>(page, 'workspace:preview'))?.state.growth).toBe(3);
});

test('MVP: API 연결 오류는 재시도로 표시하고 예시 활동으로 대체하지 않음', async ({ page }) => {
  await page.route('**/api/**', (route) => route.abort('failed'));
  await page.goto('/settings');
  await page.getByRole('button', { name: 'API 모드', exact: true }).click();
  await expect(page.getByRole('button', { name: '다시 시도', exact: true })).toBeVisible();
  await page.getByRole('button', { name: '뒤로', exact: true }).click();
  await expect(page.getByRole('button', { name: '다시 시도', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: '이 활동으로 정하기', exact: true })).toHaveCount(
    0,
  );
  await expect(
    page.getByRole('button', { name: '오늘의 미션 정하기', exact: true }),
  ).toBeDisabled();
});
