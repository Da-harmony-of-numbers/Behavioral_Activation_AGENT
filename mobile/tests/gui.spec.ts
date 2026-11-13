import { expect, test, type Page } from '@playwright/test';
const shot = (name: string) => test.info().outputPath(name);
async function scenario(page: Page, name: string) {
  await page.getByRole('button', { name: '설정', exact: true }).click();
  await page.getByRole('button', { name: '개발 도구', exact: true }).click();
  await page.getByRole('button', { name, exact: true }).click();
}
test.beforeEach(async ({ page }) => {
  await page.goto('/workflow');
  await page.getByRole('button', { name: '활동 초안', exact: true }).click();
  await expect(page.getByRole('button', { name: '이 활동으로 정하기', exact: true })).toBeVisible();
});
test('예시: 승인·완료·회고·기록 수정', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: '다른 부탁 보기', exact: true }).click();
  await page.getByRole('button', { name: '1번 대안 선택', exact: true }).click();
  await expect(
    page.getByTestId('plan-card').getByText('물 한 잔 준비하기', { exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: '이 활동으로 정하기', exact: true }).click();
  await page.getByRole('button', { name: '다 했어요', exact: true }).click();
  await page.getByRole('button', { name: '즐거움 4점', exact: true }).click();
  await page.getByRole('button', { name: '중요도 3점', exact: true }).click();
  await page.getByRole('button', { name: '회고 남기기', exact: true }).click();
  await page.getByRole('button', { name: '기록장 보기', exact: true }).click();
  await page
    .getByRole('button', { name: '물 한 잔 준비하기 기록 상세', exact: true })
    .first()
    .click();
  await page.getByRole('button', { name: '조금 했어요', exact: true }).click();
  await page.getByRole('button', { name: '수정한 기록 저장', exact: true }).click();
  await expect(
    page.getByText('조금 했어요', { exact: true }).filter({ visible: true }).first(),
  ).toBeVisible();
});
test('예시: 어려움·축소·재승인·휴식·재진입', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: '이 활동으로 정하기', exact: true }).click();
  await page.getByRole('button', { name: '지금은 어려워요', exact: true }).click();
  await page.getByRole('button', { name: '더 작게 해보기', exact: true }).click();
  await expect(page.getByText('2분', { exact: true }).filter({ visible: true })).toBeVisible();
  await expect(page.getByRole('button', { name: '다 했어요', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: '이 활동으로 정하기', exact: true }).click();
  await page.getByRole('button', { name: '지금은 어려워요', exact: true }).click();
  await page.getByRole('button', { name: '오늘은 쉬기', exact: true }).click();
  await expect(
    page.getByText('오늘은 쉬어가요', { exact: true }).filter({ visible: true }),
  ).toBeVisible();
  await expect(
    page.getByText('4개의 경험을 함께 나눴어요', { exact: true }).filter({ visible: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: '오늘의 여건 살펴보기', exact: true }).click();
  await expect(page.getByRole('button', { name: '이 활동으로 정하기', exact: true })).toBeVisible();
  await expect(
    page.getByText('4개의 경험을 함께 나눴어요', { exact: true }).filter({ visible: true }),
  ).toBeVisible();
});
test('예시: 오류·오프라인·빈 기록·로딩·지원', async ({ page }) => {
  await page.goto('/');
  await scenario(page, '오류');
  await page.getByRole('button', { name: '다시 시도', exact: true }).click();
  await scenario(page, '오프라인');
  await expect(
    page.getByRole('button', { name: '이 활동으로 정하기', exact: true }),
  ).toBeDisabled();
  await page.getByRole('button', { name: '다시 연결', exact: true }).click();
  await scenario(page, '로딩');
  await page.getByRole('button', { name: '예시 로딩 마치기', exact: true }).click();
  await scenario(page, '빈 기록');
  await expect(
    page.getByText('첫 경험을 기다리고 있어요', { exact: true }).filter({ visible: true }),
  ).toBeVisible();
  await scenario(page, '지원');
  await expect(page.getByTestId('support-card').filter({ visible: true })).toBeVisible();
  await expect(page.getByRole('button', { name: '다 했어요', exact: true })).toHaveCount(0);
});
test('예시: 대화·주간 기록·온보딩·모션 설정', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('tab', { name: '대화', exact: true }).click();
  await page.getByLabel('느루에게 보내는 메시지').fill('오늘은 짧게 해보고 싶어요');
  await page.getByRole('button', { name: '보내기', exact: true }).click();
  await expect(
    page.getByText('오늘은 짧게 해보고 싶어요', { exact: true }).filter({ visible: true }),
  ).toBeVisible();
  await page.getByRole('tab', { name: '기록장', exact: true }).click();
  await page.getByRole('button', { name: '이번 주 일기장', exact: true }).click();
  await page.getByRole('button', { name: '지금 기분 3점', exact: true }).click();
  await page.getByRole('button', { name: '오늘의 기분 저장', exact: true }).click();
  await expect(
    page.getByText('오늘의 여건을 남겼어요.', { exact: true }).filter({ visible: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: '뒤로', exact: true }).click();
  await page.getByRole('button', { name: '설정', exact: true }).click();
  await page.getByRole('switch', { name: '움직임 줄이기', exact: true }).click();
  await expect(page.getByRole('switch', { name: '움직임 줄이기', exact: true })).toBeChecked();
  await page.getByRole('button', { name: '나의 가치와 여건', exact: true }).click();
  await expect(
    page.getByText('우리의 첫 만남', { exact: true }).filter({ visible: true }),
  ).toBeVisible();
  await page.getByRole('textbox', { name: '친구의 이름', exact: true }).fill('느루 친구');
  await page.getByRole('button', { name: '다음', exact: true }).click();
  await page.getByRole('button', { name: '다음', exact: true }).click();
  await page.getByRole('button', { name: '작은 활동 제안받기', exact: true }).click();
  await expect(
    page.getByText('느루 친구', { exact: true }).filter({ visible: true }),
  ).toBeVisible();
});
for (const width of [360, 390, 430])
  test(`레이아웃 ${width}px: 주요 화면·긴 문장`, async ({ page }, info) => {
    test.skip(info.project.name !== 'mobile-web');
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('/');
    await expect(
      page.getByRole('button', { name: '이 활동으로 정하기', exact: true }),
    ).toBeVisible();
    await page.screenshot({ path: shot(`home-${width}.png`) });
    for (const [tab, file] of [
      ['대화', 'chat'],
      ['기록장', 'history'],
      ['도감', 'collection'],
    ]) {
      await page.getByRole('tab', { name: tab, exact: true }).click();
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      ).toBeTruthy();
      if (width === 390) await page.screenshot({ path: shot(`${file}-390.png`) });
    }
    await page.getByRole('tab', { name: '대화', exact: true }).click();
    await page
      .getByLabel('느루에게 보내는 메시지')
      .fill('오늘은 어떤 일을 할 수 있을지 천천히 생각해보고 싶어요. '.repeat(12));
    await page.getByRole('button', { name: '보내기', exact: true }).click();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    ).toBeTruthy();
    expect(errors).toEqual([]);
  });

test('예시: PHQ-9 선택 기록과 지원 화면', async ({ page }) => {
  await page.goto('/assessment');
  await page.getByRole('button', { name: '원설문을 보며 응답 기록하기', exact: true }).click();
  await expect(page.getByRole('button', { name: '응답 저장', exact: true })).toBeDisabled();
  for (let i = 1; i <= 9; i++)
    await page
      .getByRole('button', { name: `${i}번 문항 ${i === 9 ? 1 : 0}점`, exact: true })
      .click();
  await page.getByRole('button', { name: '응답 저장', exact: true }).click();
  await expect(page.getByTestId('support-card').filter({ visible: true })).toBeVisible();
  await expect(page.getByRole('button', { name: '다 했어요', exact: true })).toHaveCount(0);
});

test('접근성: 큰 글자·짧은 화면·모션 감소', async ({ page }, info) => {
  test.skip(info.project.name !== 'mobile-web');
  await page.setViewportSize({ width: 360, height: 800 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await page.getByRole('button', { name: '이 활동으로 정하기', exact: true }).waitFor();
  await page.evaluate(() => {
    document.querySelectorAll<HTMLElement>('[class*="css-text"]').forEach((el) => {
      const s = getComputedStyle(el);
      el.style.fontSize = `${parseFloat(s.fontSize) * 1.4}px`;
      el.style.lineHeight = '1.5';
    });
  });
  await page
    .getByRole('button', { name: '이 활동으로 정하기', exact: true })
    .scrollIntoViewIfNeeded();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  ).toBeTruthy();
  await page.screenshot({ path: shot('large-text-360.png') });
  await page.getByRole('tab', { name: '대화', exact: true }).click();
  await page.setViewportSize({ width: 360, height: 440 });
  await page
    .getByRole('textbox', { name: '느루에게 보내는 메시지', exact: true })
    .fill('작은 화면에서도 이야기를 남겨요.');
  await page.getByRole('button', { name: '보내기', exact: true }).click();
  await expect(
    page.getByText('작은 화면에서도 이야기를 남겨요.', { exact: true }).filter({ visible: true }),
  ).toBeVisible();
});
