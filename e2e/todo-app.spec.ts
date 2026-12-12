import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { createHash, randomBytes } from 'node:crypto';
import mongoose from 'mongoose';
import { mondayOf, todayIso } from '../src/lib/dates';

// Login for the suite: a real session document in the same throwaway database the app uses.
// The token is sent as the session cookie, exactly as the browser would after GitHub login.
const OWNER = { username: 'e2e-owner', token: randomBytes(32).toString('base64url') };
const cookieHeader = (token: string) => `todo_session=${token}`;

async function insertLogin(username: string, token: string): Promise<void> {
  if (mongoose.connection.readyState !== 1) {
    await mongoose.connect(process.env.MONGODB_URI as string);
  }
  const now = new Date();
  const user = await mongoose.connection.collection('users').insertOne({
    githubId: Math.floor(Math.random() * 1_000_000_000),
    username,
    avatarUrl: `https://avatars.example/${username}`,
    createdAt: now,
    updatedAt: now,
  });
  await mongoose.connection.collection('sessions').insertOne({
    tokenHash: createHash('sha256').update(token).digest('hex'),
    userId: user.insertedId,
    expiresAt: new Date(now.getTime() + 24 * 60 * 60 * 1000),
    createdAt: now,
    updatedAt: now,
  });
}

// Every API call from `request` carries the owner's session; every page gets it as a cookie.
test.use({ extraHTTPHeaders: { cookie: cookieHeader(OWNER.token) } });

test.beforeAll(async () => {
  await insertLogin(OWNER.username, OWNER.token);
});

test.beforeEach(async ({ context, baseURL }) => {
  await context.addCookies([{ name: 'todo_session', value: OWNER.token, url: baseURL as string }]);
});

// Unique suffix so tests sharing one database never collide on names.
const run = Date.now().toString(36);
const name = (label: string) => `${label} ${run}-${Math.random().toString(36).slice(2, 6)}`;

async function seedGoal(request: APIRequestContext, title: string, year = new Date().getFullYear()) {
  const res = await request.post('/api/goals', { data: { title, year } });
  expect(res.ok()).toBeTruthy();
  return (await res.json()).goal as { id: string; title: string; year: number };
}

async function seedPlan(
  request: APIRequestContext,
  body: { title: string; weekStart?: string; goalId?: string | null },
) {
  const res = await request.post('/api/plans', {
    data: { weekStart: body.weekStart ?? mondayOf(todayIso()), title: body.title, goalId: body.goalId ?? null },
  });
  expect(res.ok()).toBeTruthy();
  return (await res.json()).plan as { id: string; title: string; weekStart: string; goalId: string | null };
}

async function seedTask(
  request: APIRequestContext,
  body: { title: string; date?: string; planId?: string | null },
) {
  const res = await request.post('/api/tasks', {
    data: { title: body.title, date: body.date ?? todayIso(), planId: body.planId ?? null },
  });
  expect(res.ok()).toBeTruthy();
  return (await res.json()).task as { id: string; title: string; planId: string | null };
}

function card(page: Page, title: string) {
  return page.locator(`[data-testid="task-card"][data-task-title="${title}"]`);
}

/** Drags a card's handle onto a column with real mouse events (dnd-kit PointerSensor). */
async function dragCardTo(page: Page, title: string, column: 'todo' | 'doing' | 'done') {
  const handle = page.getByRole('button', { name: `드래그로 이동: ${title}` });
  const target = page.getByTestId(`column-${column}`);
  const from = await handle.boundingBox();
  const to = await target.boundingBox();
  if (!from || !to) throw new Error('drag source or target not visible');
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x + to.width / 2, to.y + 60, { steps: 20 });
  await page.mouse.up();
}

test.describe('일일 화면 (AC-1, AC-2, AC-6, AC-13)', () => {
  test('AC-1: blank title shows an error and nothing is created', async ({ page }) => {
    await page.goto('/day');
    const form = page.getByRole('form', { name: '할 일 추가' });
    await form.getByRole('button', { name: '추가' }).click();
    await expect(form.getByRole('alert')).toContainText('제목을 입력하세요');
  });

  test('AC-2: edited title and date persist after reload', async ({ page, request }) => {
    const original = name('원래 할 일');
    const edited = name('수정된 할 일');
    await seedTask(request, { title: original });

    await page.goto('/day');
    await card(page, original).getByRole('button', { name: '편집' }).click();
    const editor = card(page, original).locator('form');
    await editor.getByLabel('제목').fill(edited);
    await editor.getByRole('button', { name: '저장' }).click();

    await expect(card(page, edited)).toBeVisible();
    await page.reload();
    await expect(card(page, edited)).toBeVisible();
    await expect(card(page, original)).toHaveCount(0);
  });

  test('AC-2: a deleted task stays deleted after reload', async ({ page, request }) => {
    const title = name('지울 할 일');
    await seedTask(request, { title });
    await page.goto('/day');
    await card(page, title).getByRole('button', { name: '삭제' }).click();
    await expect(card(page, title)).toHaveCount(0);
    await page.reload();
    await expect(card(page, title)).toHaveCount(0);
  });

  test('AC-6: dragging to done changes the status and survives reload', async ({ page, request }) => {
    const title = name('드래그 할 일');
    await seedTask(request, { title });
    await page.goto('/day');

    // Wait for the server to confirm the save before reloading, otherwise the
    // reload can race the PATCH and test the optimistic state instead of storage.
    const saved = page.waitForResponse(
      (res) => res.url().includes('/status') && res.request().method() === 'PATCH' && res.ok(),
    );
    await dragCardTo(page, title, 'done');
    await saved;
    await expect(page.getByTestId('column-done').locator(`[data-task-title="${title}"]`)).toBeVisible();

    await page.reload();
    await expect(page.getByTestId('column-done').locator(`[data-task-title="${title}"]`)).toBeVisible();
  });

  test('AC-7: when the status save fails, the card returns to its original column', async ({ page, request }) => {
    const title = name('실패할 드래그');
    await seedTask(request, { title });
    await page.goto('/day');

    await page.route(
      (url) => url.pathname.endsWith('/status'),
      (route) => route.abort(),
    );

    await dragCardTo(page, title, 'done');

    await expect(page.getByText('원래 위치로 되돌렸습니다')).toBeVisible();
    await expect(page.getByTestId('column-todo').locator(`[data-task-title="${title}"]`)).toBeVisible();
    await expect(page.getByTestId('column-done').locator(`[data-task-title="${title}"]`)).toHaveCount(0);
  });

  test('AC-13: day screen shows only tasks for the selected date', async ({ page, request }) => {
    const today = todayIso();
    const other = '2030-01-15';
    const onDay = name('오늘 할 일');
    const onOther = name('다른 날 할 일');
    await seedTask(request, { title: onDay, date: today });
    await seedTask(request, { title: onOther, date: other });

    await page.goto('/day');
    await expect(card(page, onDay)).toBeVisible();
    await expect(card(page, onOther)).toHaveCount(0);

    await page.getByLabel('날짜 선택').fill(other);
    await expect(card(page, onOther)).toBeVisible();
    await expect(card(page, onDay)).toHaveCount(0);
  });

  test('US-009: the menu changes status without dragging', async ({ page, request }) => {
    const title = name('메뉴 상태');
    await seedTask(request, { title });
    await page.goto('/day');

    await card(page, title).getByRole('combobox', { name: `상태 변경: ${title}` }).selectOption('doing');
    await expect(page.getByTestId('column-doing').locator(`[data-task-title="${title}"]`)).toBeVisible();

    await page.reload();
    await expect(page.getByTestId('column-doing').locator(`[data-task-title="${title}"]`)).toBeVisible();
  });

  test('US-009: the unlinked filter shows only tasks without a weekly plan', async ({ page, request }) => {
    const plan = await seedPlan(request, { title: name('필터용 계획') });
    const linked = name('연결된 할 일');
    const free = name('미연결 할 일');
    await seedTask(request, { title: linked, planId: plan.id });
    await seedTask(request, { title: free });

    await page.goto('/day');
    await page.getByLabel('미연결 할 일만 보기').check();
    await expect(card(page, free)).toBeVisible();
    await expect(card(page, linked)).toHaveCount(0);
  });
});

test.describe('구조 연결과 상위 항목 표시 (AC-3, AC-4)', () => {
  test('AC-3/AC-4: a task linked to a plan and goal shows both names on its card', async ({ page, request }) => {
    const goal = await seedGoal(request, name('마라톤 목표'));
    const plan = await seedPlan(request, { title: name('장거리 주'), goalId: goal.id });
    const title = name('10km 달리기');
    await seedTask(request, { title });

    await page.goto('/day');
    await card(page, title).getByRole('button', { name: '편집' }).click();
    const editor = card(page, title).locator('form');
    await editor.getByLabel('주간 계획').selectOption({ value: plan.id });
    await editor.getByRole('button', { name: '저장' }).click();

    await expect(card(page, title)).toContainText(plan.title);
    await expect(card(page, title)).toContainText(goal.title);
  });

  test('AC-3: a task can be unlinked from its plan', async ({ page, request }) => {
    const plan = await seedPlan(request, { title: name('해제 계획') });
    const title = name('해제할 할 일');
    await seedTask(request, { title, planId: plan.id });

    await page.goto('/day');
    await card(page, title).getByRole('button', { name: '편집' }).click();
    const editor = card(page, title).locator('form');
    await editor.getByLabel('주간 계획').selectOption({ value: '' });
    await editor.getByRole('button', { name: '저장' }).click();

    await expect(card(page, title)).toContainText('미연결');
  });
});

test.describe('주간 화면 (AC-8, AC-14)', () => {
  test('AC-14: shows the plan, its linked tasks and progress', async ({ page, request }) => {
    const plan = await seedPlan(request, { title: name('이번 주 계획') });
    const done = name('끝낸 일');
    const todo = name('남은 일');
    const doneTask = await seedTask(request, { title: done, planId: plan.id });
    await seedTask(request, { title: todo, planId: plan.id });
    await request.patch(`/api/tasks/${doneTask.id}/status`, { data: { status: 'done' } });

    await page.goto('/week');
    const row = page.locator(`[data-testid="plan-row"][data-plan-title="${plan.title}"]`);
    await expect(row).toBeVisible();
    await expect(row.getByTestId('plan-percent')).toHaveText('50%');
    await expect(row).toContainText(done);
    await expect(row).toContainText(todo);
  });

  test('AC-8: changing a linked task status updates progress without reload', async ({ page, request }) => {
    const plan = await seedPlan(request, { title: name('갱신 계획') });
    const a = name('작업 A');
    const b = name('작업 B');
    await seedTask(request, { title: a, planId: plan.id });
    await seedTask(request, { title: b, planId: plan.id });

    await page.goto('/week');
    const row = page.locator(`[data-testid="plan-row"][data-plan-title="${plan.title}"]`);
    await expect(row.getByTestId('plan-percent')).toHaveText('0%');

    const taskRow = row.getByTestId('plan-task').filter({ hasText: a });
    await taskRow.getByRole('combobox', { name: `상태 변경: ${a}` }).selectOption('done');

    await expect(row.getByTestId('plan-percent')).toHaveText('50%');
  });

  test('plans can be created for the selected week', async ({ page }) => {
    const title = name('새 주간 계획');
    await page.goto('/week');
    const form = page.getByRole('form', { name: '주간 계획 추가' });
    await form.getByLabel('계획 이름').fill(title);
    await form.getByRole('button', { name: '계획 추가' }).click();
    await expect(page.locator(`[data-testid="plan-row"][data-plan-title="${title}"]`)).toBeVisible();
  });
});

test.describe('로그인과 격리 (AUTH-007, AUTH-009)', () => {
  test('a visitor without a session sees the login prompt and no data', async ({ browser, baseURL }) => {
    // Override the suite-wide cookie header so this visitor is truly logged out.
    const anonymous = await browser.newContext({ baseURL, extraHTTPHeaders: {} });
    const page = await anonymous.newPage();
    await page.goto('/dashboard');
    await expect(page.getByTestId('login-prompt')).toBeVisible();
    await expect(page.getByTestId('dash-daily')).toHaveCount(0);
    await anonymous.close();
  });

  test('logout deletes the session and shows the login prompt again', async ({ browser, baseURL, request }) => {
    const token = randomBytes(32).toString('base64url');
    await insertLogin('e2e-logout', token);
    const context = await browser.newContext({ baseURL });
    await context.addCookies([{ name: 'todo_session', value: token, url: baseURL as string }]);
    const page = await context.newPage();

    await page.goto('/dashboard');
    await expect(page.getByTestId('auth-username')).toHaveText('e2e-logout');

    await page.getByRole('button', { name: '로그아웃' }).click();
    await expect(page.getByTestId('login-prompt')).toBeVisible();

    // The old token no longer works anywhere, not just in this browser.
    const res = await request.get('/api/me', { headers: { cookie: cookieHeader(token) } });
    expect(res.status()).toBe(401);
    await context.close();
  });

  test("user B's screen never shows user A's tasks", async ({ browser, baseURL, request }) => {
    const date = '2031-07-01';
    const aTitle = name('A만의 할 일');
    await seedTask(request, { title: aTitle, date });

    const bToken = randomBytes(32).toString('base64url');
    await insertLogin('e2e-other', bToken);
    const context = await browser.newContext({ baseURL });
    await context.addCookies([{ name: 'todo_session', value: bToken, url: baseURL as string }]);
    const page = await context.newPage();

    await page.goto('/day');
    await page.getByLabel('날짜 선택').fill(date);
    await expect(page.getByTestId('column-todo')).toBeVisible();
    await expect(card(page, aTitle)).toHaveCount(0);
    await context.close();
  });
});

test.describe('대시보드', () => {
  test('shows yearly, weekly and daily progress for the chosen date', async ({ page, request }) => {
    // A dedicated date keeps this test's data out of every other test's view.
    const date = '2031-03-04';
    const goal = await seedGoal(request, name('대시보드 목표'), 2031);
    const plan = await seedPlan(request, { title: name('대시보드 주간'), weekStart: mondayOf(date), goalId: goal.id });
    const doneTitle = name('끝낸 대시보드 일');
    const openTitle = name('남은 대시보드 일');
    const done = await seedTask(request, { title: doneTitle, date, planId: plan.id });
    await seedTask(request, { title: openTitle, date, planId: plan.id });
    await request.patch(`/api/tasks/${done.id}/status`, { data: { status: 'done' } });

    await page.goto('/dashboard');
    await page.getByLabel('기준 날짜').fill(date);

    await expect(page.getByTestId('dash-daily-percent')).toHaveText('50%');
    await expect(page.getByTestId('dash-daily-done')).toContainText('1');
    await expect(page.getByTestId('dash-daily-todo')).toContainText('1');

    const planRow = page.locator(`[data-testid="dash-plan"][data-title="${plan.title}"]`);
    await expect(planRow).toContainText('50%');
    await expect(page.getByTestId('dash-weekly-percent')).toHaveText('50%');

    const goalRow = page.locator(`[data-testid="dash-goal"][data-title="${goal.title}"]`);
    await expect(goalRow).toContainText('50%');
    await expect(page.getByTestId('dash-yearly-percent')).toHaveText('50%');
  });
});

test.describe('1년 화면 (AC-15)', () => {
  test('AC-15: shows the goal and the weekly plans linked to it', async ({ page, request }) => {
    const goal = await seedGoal(request, name('책 30권 읽기'));
    const plan = await seedPlan(request, { title: name('독서 주간'), goalId: goal.id });

    await page.goto('/year');
    const row = page.locator(`[data-testid="goal-row"][data-goal-title="${goal.title}"]`);
    await expect(row).toBeVisible();
    await expect(row.getByTestId('goal-plan').filter({ hasText: plan.title })).toBeVisible();
  });

  test('goals can be created from the year screen', async ({ page }) => {
    const title = name('새 1년 목표');
    await page.goto('/year');
    const form = page.getByRole('form', { name: '1년 목표 추가' });
    await form.getByLabel(/목표 이름/).fill(title);
    await form.getByRole('button', { name: '목표 추가' }).click();
    await expect(page.locator(`[data-testid="goal-row"][data-goal-title="${title}"]`)).toBeVisible();
  });
});
