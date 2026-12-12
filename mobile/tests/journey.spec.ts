/// <reference types="node" />
import { Buffer } from 'node:buffer';
import { expect, test, type Page } from '@playwright/test';

async function openOnboarding(page: Page) {
  await page.goto('/settings');
  const apiMode = page.getByRole('button', { name: 'API 모드', exact: true });
  await expect(apiMode).toBeEnabled();
  if (!(await page.getByLabel('Activator', { exact: true }).isVisible())) {
    const connected = page.waitForResponse((r) => r.url().endsWith('/api/state') && r.ok());
    await apiMode.click();
    await connected;
    await expect(page.getByLabel('Activator', { exact: true })).toBeVisible();
  }
  await page.goto('/');
  await expect(page).toHaveURL(/onboarding/);
}

async function readiness(page: Page) {
  await page.getByRole('button', { name: '상태 확인하기', exact: true }).click();
  const answers = page.getByRole('button', { name: '전혀 아니다', exact: true });
  await expect(answers).toHaveCount(9);
  for (const answer of await answers.all()) await answer.click();
  await page.getByRole('button', { name: '응답 저장하고 이어가기' }).click();
  await page.getByRole('button', { name: '지금은 안전해요. 이어갈게요' }).click();
}

async function connect(page: Page) {
  await openOnboarding(page);
  await page.getByRole('button', { name: '건너뛰기', exact: true }).click();
  await page.getByRole('button', { name: '일정은 나중에', exact: true }).click();
  await page.getByRole('radio', { name: '배움과 일' }).click();
  await page.getByRole('button', { name: '다음', exact: true }).click();
  await page.getByRole('button', { name: '내 속도를 지키며 꾸준히 실력을 쌓고 싶어요.' }).click();
  await page.getByRole('button', { name: '이 가치로 첫 목표 정하기' }).click();
  await readiness(page);
  await expect(page).toHaveURL(/goals/);
}

async function propose(page: Page) {
  await page.getByRole('button', { name: '내가 직접 정하기' }).click();
  await page.getByLabel('이어가고 싶은 목표').fill('배운 것을 내 말로 정리하기');
  await page.getByLabel('한 번 해볼 행동').fill('읽고 요약하기');
  await page.getByRole('button', { name: '내가 쓴 행동 확인하기' }).click();
  await page.getByRole('button', { name: '이 행동으로 계획 보기' }).click();
  await expect(page.getByRole('button', { name: '이 계획으로 정하기', exact: true })).toBeVisible();
}

test('API: 실제 그래프 승인 대기 복원 → 단계 완료 → 보상과 기록', async ({ page }) => {
  await connect(page);
  await propose(page);
  await page.reload();
  await page.getByRole('button', { name: '이 계획으로 정하기', exact: true }).click();
  await page.getByRole('button', { name: '읽고 요약하기 완료', exact: true }).click();
  await expect(page.getByText(/완료 1단계 · 보상/).filter({ visible: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: '읽고 요약하기 완료', exact: true })).toHaveCount(
    0,
  );
  await page.getByRole('button', { name: '세계 실천 기록 보기', exact: true }).click();
  await expect(page.getByText('가치에 연결한 과업 3회 중 1회를 실천했어요.')).toBeVisible();
  await page.getByRole('button', { name: '세계 실천 기록 닫기', exact: true }).click();
  await page.getByRole('button', { name: '활동 후 느낌 기록', exact: true }).click();
  await page.getByRole('button', { name: '4', exact: true }).first().click();
  const saved = page.waitForResponse((r) => r.url().endsWith('/api/goals/experience') && r.ok());
  await page.getByRole('button', { name: '선택한 점수 저장', exact: true }).click();
  await saved;
  await page.screenshot({
    path: test.info().outputPath('goal-workflow-confirmed.png'),
    fullPage: true,
  });
  await page.getByRole('tab', { name: '기록장', exact: true }).click();
  await expect(
    page.getByTestId('history-completion').getByText('읽고 요약하기', { exact: true }),
  ).toBeVisible();
  await page.getByRole('tab', { name: '세계', exact: true }).click();
  await expect(page.getByText('물이 고인 해안', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: '탐사 동료 보기' })).toHaveCount(0);
  await page.reload();
  await expect(page.getByText('실천 1일', { exact: true })).toBeVisible();
  await expect(page.getByText('오늘 실천한 행동', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: '기록 보기', exact: true })).toBeVisible();
  await expect(page.getByText('계획한 1회 중 1회 실천', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: '다음 세계 살펴보기' })).toHaveCount(0);
});

test('API: 완료 응답 유실 후 같은 이벤트·시각으로 재전송', async ({ page }) => {
  await connect(page);
  await propose(page);
  await page.getByRole('button', { name: '이 계획으로 정하기', exact: true }).click();
  const bodies: unknown[] = [];
  await page.route('**/api/goals/complete', async (route) => {
    bodies.push(route.request().postDataJSON());
    const response = await route.fetch();
    if (bodies.length === 1) return route.abort('failed');
    return route.fulfill({ response });
  });
  await page.getByRole('button', { name: '읽고 요약하기 완료', exact: true }).click();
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
  await page.getByRole('button', { name: '이 내용으로 다시 시작하기', exact: true }).click();
  await expect(page).toHaveURL(/goals/);
  await expect(page.getByRole('button', { name: '이 계획으로 정하기', exact: true })).toHaveCount(
    0,
  );
  await expect(
    page.getByRole('button', { name: '오늘의 미션 제안받기', exact: true }),
  ).toBeEnabled();
});

test('일정과 세계: 바쁜 시간 복원 → 과업 분할 → 단계 보상', async ({ page }) => {
  await connect(page);
  await page.getByRole('button', { name: '다음 날', exact: true }).click();
  await page.getByRole('button', { name: '바쁜 시간 등록' }).click();
  await page.getByRole('button', { name: '일정에 반영' }).click();
  await expect(page.getByText('바쁜 시간', { exact: true })).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: '다음 날', exact: true }).click();
  await expect(page.getByText('바쁜 시간', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '이전 날', exact: true }).click();
  await page.getByRole('button', { name: '시간과 할 일' }).click();
  await page.getByLabel('예정된 할 일', { exact: true }).fill('발표 준비');
  await page.getByLabel('할 일 하나에 걸리는 시간(분)', { exact: true }).fill('25');
  await page.getByRole('button', { name: '마감이 가까운 일부터' }).click();
  await page.getByRole('button', { name: '입력 마치기' }).click();
  await page.getByRole('button', { name: '할 일 나눠 보기' }).click();
  await expect(page.getByText('여기까지 하면 오늘의 실천을 마쳐요.')).toBeVisible();
  await expect(page.getByText('첫 슬라이드에 제목이 보여요.')).toBeVisible();
  await expect(page.getByRole('button', { name: /이 단계만 더 작게/ })).toHaveCount(2);
  const approved = page.waitForResponse(
    (r) =>
      r.url().endsWith('/api/goals/resume') &&
      r.ok() &&
      r.request().postDataJSON().decision.action === 'approve',
  );
  await page.getByRole('button', { name: '이 계획으로 정하기' }).click();
  const { steps } = (await (await approved).json()).goal_workspace.plans[0];
  const crossesMidnight = await page.evaluate(
    ([first, second]) => new Date(first).toDateString() !== new Date(second).toDateString(),
    [steps[0].start, steps[1].start] as [string, string],
  );
  await page
    .getByRole('button', { name: '첫 슬라이드에 발표 제목 한 줄 쓰기 완료', exact: true })
    .click();
  if (crossesMidnight) await page.getByRole('button', { name: '다음 날', exact: true }).click();
  await page
    .getByRole('button', { name: '다음 슬라이드에 발표할 요점 세 줄 적기 완료', exact: true })
    .click();
  await page.getByRole('tab', { name: '성장', exact: true }).click();
  await expect(page.getByText('지금까지 완료한 단계 2개')).toBeVisible();
  await expect(page.getByText('100 XP', { exact: true })).toBeVisible();
  await page.getByRole('tab', { name: '세계', exact: true }).click();
  await expect(page.getByText('오늘 실천한 행동', { exact: true })).toBeVisible();
});

test('가치 보류 뒤 복귀 · 장면 추천 · 같은 목표로 다음 실천', async ({ page }) => {
  await openOnboarding(page);
  await page.getByRole('button', { name: '건너뛰기' }).click();
  await page.getByRole('button', { name: '일정은 나중에', exact: true }).click();
  await page.getByRole('radio', { name: '사람과의 관계' }).click();
  await page.getByRole('button', { name: '다음', exact: true }).click();
  await page.getByRole('button', { name: '나중에 생각하기' }).click();
  await expect(page.getByRole('button', { name: '가치 정하기 이어가기' })).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: '가치 정하기 이어가기' }).click();
  await page.getByRole('button', { name: '고마운 마음을 미루지 않고 표현하고 싶어요.' }).click();
  await page.getByRole('button', { name: '이 가치로 첫 목표 정하기' }).click();
  await readiness(page);
  await page.getByLabel('최근의 한 장면 (선택)').fill('친구와 자주 점심을 먹어요.');
  await page.getByRole('button', { name: '첫 과업 제안받기' }).click();
  await expect(page.getByText('평소 하는 일 · 친구와 자주 점심을 먹어요')).toBeVisible();
  await page.getByRole('button', { name: '수정하고 싶어요' }).click();
  await expect(page.getByLabel('최근 이야기 수정')).toHaveValue('친구와 자주 점심을 먹어요.');
  await page.getByRole('button', { name: '수정 닫기' }).click();
  await page.getByRole('button', { name: '이 행동으로 계획 보기' }).click();
  await page.getByRole('button', { name: '이 계획으로 정하기' }).click();
  await page.getByRole('button', { name: '친구에게 고마웠던 일 한 가지 전하기 완료' }).click();
  await page.getByRole('button', { name: '다음 실천 정하기' }).click();
  await page.getByRole('button', { name: '행동 바꾸기' }).click();
  await page.getByLabel('다음에 해볼 행동').fill('친구에게 짧은 편지 쓰기');
  await page.getByRole('button', { name: '다음 계획 보기' }).click();
  await page.getByRole('button', { name: '이 계획으로 정하기' }).click();
  await page.getByRole('button', { name: '다음 날', exact: true }).click();
  await expect(page.getByText('친구에게 짧은 편지 쓰기', { exact: true })).toBeVisible();
});

test('일상 단서를 선택하거나 직접 고치고, 시작 시각 없이 계획을 확정한다', async ({ page }) => {
  await connect(page);
  await page.getByRole('button', { name: '내가 직접 정하기' }).click();
  await page.getByLabel('한 번 해볼 행동').fill('책 한 쪽 읽기');
  const ownCue = page.getByLabel('나에게 맞는 순간', { exact: true });
  await expect(ownCue).toHaveCount(0);
  await expect(page.getByRole('button', { name: '점심을 먹고 나서', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: '이때쯤이면 좋겠어요', exact: true }).click();
  await page.getByRole('button', { name: '점심을 먹고 나서', exact: true }).click();
  await page.getByRole('button', { name: '내가 쓴 행동 확인하기' }).click();
  await expect(page.getByText('점심을 먹고 나서', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '목표·행동 수정' }).click();
  await page.getByRole('button', { name: '직접 적을래요', exact: true }).click();
  await ownCue.fill('커피를 내린 뒤');
  await expect(ownCue).toHaveValue('커피를 내린 뒤');
  await page.getByRole('button', { name: '이 행동으로 계획 보기' }).click();
  await expect(page.getByText(/커피를 내린 뒤 · \d+분/)).toBeVisible();
  await page.getByRole('button', { name: '이 계획으로 정하기' }).click();
  await expect(page.getByText(/커피를 내린 뒤 · \d+분 · 예정/)).toBeVisible();
  await page.reload();
  await expect(page.getByText(/커피를 내린 뒤 · \d+분 · 예정/)).toBeVisible();
});

test('선택한 시·분으로 초안을 확인하고 승인한 일정의 시간을 복원한다', async ({ page }) => {
  await connect(page);
  await page.getByRole('button', { name: '내가 직접 정하기' }).click();
  await page.getByLabel('한 번 해볼 행동').fill('물 한 잔 마시기');
  await page.getByRole('button', { name: '시간을 정할래요', exact: true }).click();
  await expect(page.getByRole('button', { name: '내가 쓴 행동 확인하기' })).toBeDisabled();
  await page.getByRole('button', { name: '실천 시각의 시' }).click();
  await page.getByRole('radio', { name: '14시', exact: true }).click();
  await page.getByRole('button', { name: '실천 시각의 분' }).click();
  await page.getByRole('radio', { name: '37분', exact: true }).click();
  await page.getByRole('button', { name: '내가 쓴 행동 확인하기' }).click();
  await expect(page.getByText('14:37', { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByText('14:37', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '이 행동으로 계획 보기' }).click();
  const response = page.waitForResponse(
    (r) =>
      r.url().endsWith('/api/goals/resume') &&
      r.ok() &&
      r.request().postDataJSON().decision.action === 'approve',
  );
  await page.getByRole('button', { name: '이 계획으로 정하기' }).click();
  const plan = (await (await response).json()).goal_workspace.plans[0];
  const clock = await page.evaluate((start) => {
    const d = new Date(start);
    return [d.getHours(), d.getMinutes()];
  }, plan.steps[0].start);
  expect(clock).toEqual([14, 37]);
  await page.reload();
  await expect(page.getByText(/2:37.*예정/)).toBeVisible();
});

test('첫날 입력한 루틴과 마감 과업을 제안에 전달하고, 고른 외부 일정의 시간만 등록한다', async ({
  page,
}) => {
  await openOnboarding(page);
  await page.getByLabel('자주 반복하는 일 (선택)').fill('점심 산책');
  await page.getByLabel('좋아하는 활동 (선택)').fill('책 읽기');
  await page.getByRole('button', { name: '다음', exact: true }).click();
  const date = await page.evaluate(() => {
    const d = new Date();
    return [
      d.getFullYear(),
      String(d.getMonth() + 1).padStart(2, '0'),
      String(d.getDate()).padStart(2, '0'),
    ].join('');
  });
  const pick = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: '캘린더 파일(.ics) 열기' }).click();
  await (
    await pick
  ).setFiles({
    name: 'school.ics',
    mimeType: 'text/calendar',
    buffer: Buffer.from(
      [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        'PRODID:-//Activator//Test//KO',
        'BEGIN:VEVENT',
        'UID:class-1',
        'SUMMARY:디자인 수업',
        'DTSTART:' + date + 'T090000',
        'DTEND:' + date + 'T100000',
        'END:VEVENT',
        'END:VCALENDAR',
      ].join('\r\n'),
    ),
  });
  const calendar = page.waitForResponse((r) => r.url().endsWith('/api/goals/calendar'));
  await page.getByRole('button', { name: /디자인 수업.*등록$/ }).click();
  const reply = await calendar;
  expect(reply.ok()).toBe(true);
  expect(reply.request().postData()).not.toContain('디자인 수업');
  await expect(page.getByRole('button', { name: /디자인 수업.*등록됨/ })).toBeDisabled();
  await page.getByLabel('마감할 일 (선택)').fill('설계 발표 준비');
  await page.getByRole('button', { name: '가치 선택으로' }).click();
  await page.getByRole('radio', { name: '배움과 일' }).click();
  await page.getByRole('button', { name: '다음', exact: true }).click();
  await page.getByRole('button', { name: '내 속도를 지키며 꾸준히 실력을 쌓고 싶어요.' }).click();
  await page.getByRole('button', { name: '이 가치로 첫 목표 정하기' }).click();
  await readiness(page);
  const goal = page.waitForResponse((r) => r.url().endsWith('/api/goals/start'));
  await page.getByRole('button', { name: '첫 과업 제안받기' }).click();
  const started = await goal;
  expect(started.ok()).toBe(true);
  expect(started.request().postDataJSON()).toMatchObject({
    profile: { routines: ['점심 산책'], preferences: ['책 읽기'] },
    tasks: [{ title: '설계 발표 준비' }],
  });
  await page.getByRole('tab', { name: '세계', exact: true }).click();
  await page.getByRole('button', { name: '전체 일정 보기' }).click();
  await expect(page).toHaveURL(/agenda/);
  await expect(
    page.getByText('설계 발표 준비', { exact: true }).filter({ visible: true }),
  ).toBeVisible();
});
test('세계에서 작은 화면·확대·정지 장면으로 오늘의 행동과 일정에 접근한다', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await connect(page);
  await propose(page);
  await page.goto('/');
  const action = page.getByRole('button', { name: '계획 확인하기', exact: true });
  for (const width of [360, 390, 430]) {
    await page.setViewportSize({ width, height: 844 });
    await expect(action).toBeInViewport({ ratio: 1 });
    const [box, tab] = await Promise.all([
      action.boundingBox(),
      page.getByRole('tablist').boundingBox(),
    ]);
    expect(box!.y + box!.height).toBeLessThanOrEqual(tab!.y);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      width,
    );
  }
  await expect(page.getByTestId('earth-rendered')).toHaveCount(0);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addStyleTag({ content: 'html {zoom: 2;}' });
  await action.scrollIntoViewIfNeeded();
  await expect(action).toBeInViewport();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.getByRole('button', { name: '전체 일정 보기', exact: true }).click();
  const trigger = page.getByRole('button', { name: '바쁜 시간 등록', exact: true });
  await trigger.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: '일정에 반영', exact: true })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(trigger).toBeFocused();
});

test('WebGL을 사용할 수 없어도 지구의 정지 장면에서 행동을 선택한다', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (
      this: HTMLCanvasElement,
      type: string,
      ...args: unknown[]
    ) {
      if (type.includes('webgl')) {
        document.documentElement.dataset.webglAttempt = 'yes';
        return null;
      }
      return Reflect.apply(getContext, this, [type, ...args]);
    } as typeof getContext;
  });
  await connect(page);
  await expect(page.getByRole('button', { name: '내가 직접 정하기', exact: true })).toBeVisible();
  await page.goto('/');
  const action = page.getByRole('button', { name: '첫 행동 정하기', exact: true });
  await expect(page.getByText('식어 가는 해안', { exact: true })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-webgl-attempt', 'yes');
  await expect(page.getByRole('button', { name: '정지 화면', exact: true })).toHaveCount(0, {
    timeout: 20000,
  });
  await expect(page.getByTestId('earth-rendered')).toHaveCount(0);
  await action.click();
  await expect(page.getByRole('button', { name: '내가 직접 정하기' })).toBeVisible();
});
