import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

// End-to-end checks for the academy in practice mode. Each test starts from a
// fresh browser store, seeded with the sample cohort and accounts.

const ACADEMY_TOURS = ['learn-home', 'learn-course', 'learn-lesson', 'learn-assignments', 'learn-community', 'learn-messages', 'learn-writing', 'learn-workbook',
  'desk-overview', 'desk-cohorts', 'desk-curriculum', 'desk-lesson', 'desk-students', 'desk-review', 'desk-review-work', 'desk-workbook', 'desk-site',
  'dashboard', 'posts', 'editor', 'comments', 'media', 'categories', 'settings', 'import', 'preview'];
const PW = 'Practice2026!';

async function fresh(page: Page, opts: { tours?: boolean } = {}) {
  await page.addInitScript(({ ids, tours }) => {
    if (!tours && !localStorage.getItem('endowed.onboarding.v1')) localStorage.setItem('endowed.onboarding.v1', JSON.stringify({ dismissed: Object.fromEntries(ids.map((i: string) => [i, 'test'])), tipsOn: true }));
  }, { ids: ACADEMY_TOURS, tours: !!opts.tours });
  // Wipe from a plain file on the same site, so the app isn't holding the database open
  // (an open app postpones the wipe until later, mid-test).
  await page.goto('/robots.txt');
  await page.evaluate(async () => {
    localStorage.clear();
    sessionStorage.clear();
    for (const name of ['endowed-academy-practice', 'endowed-academy']) {
      await new Promise<void>((res, rej) => { const r = indexedDB.deleteDatabase(name); r.onsuccess = () => res(); r.onerror = () => rej(r.error); });
    }
  });
}

async function signInAs(page: Page, email: string) {
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(PW);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
}

const errors: string[] = [];
test.beforeEach(async ({ page }) => {
  errors.length = 0;
  page.on('pageerror', (e) => errors.push(e.message));
});
test.afterEach(() => { expect(errors, 'uncaught page errors').toEqual([]); });

test('public pages: home, programme, FAQ, contact, certificate check, header sign-in', async ({ page }) => {
  await fresh(page);
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.getByTestId('account-link')).toHaveText('Log in');
  await expect(page.locator('a[href^="/enrol/"]').first()).toBeVisible();
  await page.goto('/courses');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Digital Media');
  await expect(page.locator('ol button[aria-expanded]')).toHaveCount(12);
  await page.goto('/faq');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.goto('/contact');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.goto('/verify/EA-NOPE-0000');
  await expect(page.getByText(/not|couldn’t|no certificate/i).first()).toBeVisible();
  await page.goto('/blog');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Bring out what you have been given.');
});

test('new student: register, enrol, practice payment (fail then succeed), onboarding', async ({ page }) => {
  await fresh(page);
  await page.goto('/courses');
  await page.locator('a[href^="/enrol/"]').first().click();
  await page.waitForURL(/\/enrol\//);
  await page.getByRole('link', { name: /Create an account/ }).click();
  await page.getByLabel('Full name').fill('Ada Okafor');
  await page.getByLabel('Email').fill('ada@example.com');
  await page.getByLabel('Password', { exact: true }).fill('short');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.locator('.field-error').first()).toBeVisible();
  await page.getByLabel('Password', { exact: true }).fill('Writing-daily-2027');
  await page.getByRole('button', { name: 'Create account' }).click();
  await page.waitForURL(/\/enrol\//);
  const cont = page.getByRole('button', { name: /Continue to payment/ });
  await expect(cont).toBeDisabled();
  await page.getByRole('checkbox').check();
  await cont.click();
  await page.waitForURL(/\/pay\//);
  await page.getByRole('button', { name: 'Try a failed payment' }).click();
  await expect(page.getByRole('heading', { name: 'The payment didn’t go through' })).toBeVisible({ timeout: 10_000 });
  await page.getByRole('button', { name: 'Try again' }).click();
  await page.getByRole('button', { name: /^Pay / }).click();
  await expect(page.getByRole('heading', { name: 'You’re in!' })).toBeVisible({ timeout: 10_000 });
  await page.getByRole('link', { name: /Set up your learning space/ }).click();
  await expect(page.getByRole('heading', { name: /Welcome, Ada/ })).toBeVisible();
  await page.getByRole('button', { name: /Continue/ }).click();
  await page.getByRole('button', { name: /Continue/ }).click();
  await page.getByRole('switch', { name: /Data Saver/ }).click();
  await page.getByRole('button', { name: /Start|Finish|Go to/ }).last().click();
  await page.waitForURL(/\/learn$/);
  // The new cohort hasn't started, so lessons are locked and the date is shown.
  await page.goto('/learn/course');
  await expect(page.getByText(/opens|locked|starts/i).first()).toBeVisible();
  // Signing in again lands on the dashboard, and the header offers "My learning".
  await page.goto('/');
  await expect(page.getByTestId('account-link')).toHaveText('My learning');
});

test('practice student: lesson, notes, completion, assignment, community, chat, writing, workbook', async ({ page }) => {
  await fresh(page);
  await signInAs(page, 'student@practice.academy');
  await page.waitForURL(/\/learn$/);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

  // Course and a lesson that is open.
  await page.goto('/learn/course');
  const open = page.locator('a[href^="/learn/lesson/"]').first();
  await expect(open).toBeVisible();
  await open.click();
  await expect(page.locator('video, audio').first()).toBeAttached();
  await page.getByRole('tab', { name: 'My notes' }).click();
  await page.getByLabel('Private notes').fill('Hook, story, call to action.');
  await expect(page.getByText('Saved', { exact: true })).toBeVisible({ timeout: 5000 });
  await page.getByRole('button', { name: 'Bookmark' }).click();
  await expect(page.getByRole('button', { name: /Jump to/ }).first()).toBeVisible();
  const done = page.getByRole('button', { name: /Mark as complete|Completed/ });
  if ((await done.textContent())?.includes('Mark')) { await done.click(); await expect(page.getByText('Lesson complete. Well done.')).toBeVisible(); }
  await page.getByRole('button', { name: 'Focus' }).click();
  await expect(page.getByRole('timer')).toBeVisible();
  await page.getByRole('button', { name: 'Exit focus' }).click();

  // A locked lesson shows only its title and opening date, never the content.
  await page.goto('/learn/course');
  await expect(page.getByText(/^Opens /).first()).toBeVisible();
  expect(await page.locator('a[href^="/learn/lesson/"]').count()).toBeLessThan(10);

  // Hand in an assignment as text or link.
  await page.goto('/learn/assignments');
  await page.locator('a[href^="/learn/assignments/"]').first().click();
  const linkBox = page.getByLabel('Link to your document');
  if (await page.getByRole('radio', { name: /Google Docs link/ }).count()) await page.getByRole('radio', { name: /Google Docs link/ }).click();
  if (await linkBox.count()) {
    await linkBox.fill('https://docs.google.com/document/d/practice-123/edit');
    await page.getByRole('button', { name: /^Hand in/ }).click();
    await expect(page.getByText('Received', { exact: true })).toBeVisible({ timeout: 10_000 });
  }

  // Community: ask, then reply.
  await page.goto('/learn/community');
  await page.getByRole('button', { name: 'Ask a question' }).click();
  await page.getByLabel('Your question').fill('How often should a small brand post?');
  await page.getByLabel('Details').fill('I run a bakery page and post twice a week.');
  await page.getByRole('button', { name: 'Post', exact: true }).click();
  await page.waitForURL(/\/learn\/community\/.+/);
  await page.getByLabel('Your reply').fill('Adding: most of my followers are in Lagos.');
  await page.getByRole('button', { name: 'Reply' }).click();
  await expect(page.getByRole('list', { name: 'Replies' }).getByText('most of my followers are in Lagos')).toBeVisible();

  // Messages: class chat and a private note to Esther.
  await page.goto('/learn/messages');
  await page.getByRole('button', { name: /Message Esther/ }).click();
  await expect(page.locator('textarea[id^="msg-dm"]')).toBeVisible();
  await page.locator('textarea[id^="msg-dm"]').fill('Thank you for the feedback on week 2!');
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByText('Thank you for the feedback on week 2!')).toBeVisible();

  // Writing Lab: start from a prompt, text autosaves.
  await page.goto('/learn/writing');
  await page.getByRole('button', { name: 'Write' }).first().click();
  await page.getByLabel('Your writing').fill('My brand helps tired parents eat well.');
  await expect(page.getByText('Saved', { exact: true })).toBeVisible({ timeout: 5000 });
  await expect(page.getByText('7 words')).toBeVisible();

  // Workbook reader.
  await page.goto('/learn/workbook');
  await expect(page.getByRole('navigation', { name: 'Chapters' })).toBeVisible();

  // Progress, notes, settings all render.
  for (const path of ['/learn/progress', '/learn/notes', '/learn/settings', '/learn/notifications', '/learn/announcements']) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  }
  await page.goto('/learn/notes');
  await expect(page.getByText('Hook, story, call to action.')).toBeVisible();
});

test('Esther: overview, cohort with copied curriculum, lesson edit and publish, review, manual enrolment, certificate, website text', async ({ page }) => {
  await fresh(page);
  await signInAs(page, 'owner@practice.academy');
  await page.waitForURL(/\/desk$/);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Good');

  // Edit the public home page headline and see it live.
  await page.goto('/desk/site');
  await page.getByLabel('Headline', { exact: true }).fill('Grow a brand people trust.');
  await page.getByRole('button', { name: 'Publish changes' }).click();
  await expect(page.getByText('All changes saved')).toBeVisible();
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Grow a brand people trust.');
  await expect(page.getByTestId('account-link')).toHaveText('Teaching desk');

  // New cohort copying the current curriculum.
  await page.goto('/desk/cohorts');
  await page.getByRole('button', { name: 'New cohort' }).click();
  await page.getByLabel('Name').fill('March 2027 class');
  await page.getByLabel('First day').fill('2027-03-01');
  await page.getByLabel('Last day of access').fill('2027-05-31');
  await page.getByRole('button', { name: 'Create cohort' }).click();
  await expect(page.getByText('Cohort created')).toBeVisible();
  await page.goto('/desk/curriculum');
  await expect(page.getByLabel('Cohort')).toHaveValue(/.+/);
  await expect(page.locator('[data-tour="weeks"] > li')).toHaveCount(12);

  // Add a lesson, edit it, publish it.
  await page.getByRole('button', { name: 'Add a lesson' }).first().click();
  await page.waitForURL(/\/desk\/lessons\//);
  await page.getByLabel('Lesson title').fill('Live Q&A recap');
  await page.getByLabel('Short summary').fill('Answers from the first live session.');
  await page.getByRole('button', { name: 'Publish' }).click();
  await expect(page.getByText(/Published\. Students see it/)).toBeVisible();
  await page.goto('/desk/curriculum');
  await expect(page.getByText('Live Q&A recap')).toBeVisible();

  // Back to the running cohort for reviewing.
  await page.getByLabel('Cohort').selectOption({ label: await page.getByLabel('Cohort').locator('option', { hasText: 'running' }).first().innerText() });
  await page.goto('/desk/review');
  await page.locator('a[href^="/desk/review/"]').first().click();
  const box = page.getByRole('textbox', { name: 'Feedback' });
  if (await box.count()) {
    await box.click();
    await page.keyboard.type('Strong hook. Tighten the call to action.');
    await page.getByLabel('Private staff note').fill('Check in next week.');
    await page.getByRole('button', { name: 'Mark complete' }).click();
    await expect(page.getByText('Marked complete and sent')).toBeVisible();
  }

  // Manual enrolment.
  await page.goto('/desk/students');
  await page.getByRole('button', { name: 'Add a student' }).click();
  await page.getByLabel('Full name').fill('Bisi Lawal');
  await page.getByLabel('Email').fill('bisi@example.com');
  await page.getByRole('button', { name: 'Add student', exact: true }).click();
  await expect(page.getByText('Say how they paid', { exact: false })).toBeVisible();
  await page.getByLabel('How they paid').fill('Bank transfer ₦25,000, 3 Jan');
  await page.getByRole('button', { name: 'Add student', exact: true }).click();
  await expect(page.getByText('Bisi Lawal added')).toBeVisible();
  await expect(page.getByRole('link', { name: /Bisi Lawal/ })).toBeVisible();

  // Remove and restore access, with a reason.
  await page.getByRole('link', { name: /Bisi Lawal/ }).click();
  await page.getByRole('button', { name: 'Remove access' }).click();
  await expect(page.getByRole('dialog').getByRole('button', { name: 'Remove access' })).toBeDisabled();
  await page.getByLabel('Reason').fill('Testing the record');
  await page.getByRole('dialog').getByRole('button', { name: 'Remove access' }).click();
  await expect(page.getByText('Access removed')).toBeVisible();
  await page.getByRole('button', { name: 'Restore access' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Restore' }).click();
  await expect(page.getByText('Access restored')).toBeVisible();

  // Certificate issued by hand, then verified publicly.
  await page.goto('/desk/certificates');
  await page.getByRole('button', { name: 'Issue anyway' }).first().click();
  await page.getByRole('dialog').getByRole('button', { name: 'Issue certificate' }).click();
  await expect(page.getByText(/Certificate EA-/)).toBeVisible();
  const code = (await page.locator('a[href^="/verify/"]').first().innerText()).trim();
  await page.goto(`/verify/${code}`);
  await expect(page.getByText('Valid certificate')).toBeVisible();

  // Every desk page renders without errors.
  for (const path of ['/desk', '/desk/announcements', '/desk/prompts', '/desk/community', '/desk/messages', '/desk/workbook', '/desk/payments', '/desk/team', '/desk/activity']) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  }
  await expect(page.getByText('enrolled manually')).toBeVisible();
});

test('announcement reaches students; Esther replies to a private message', async ({ page }) => {
  await fresh(page);
  await signInAs(page, 'owner@practice.academy');
  await page.waitForURL(/\/desk$/);
  await page.goto('/desk/announcements');
  await page.getByLabel('Title').fill('Live class on Saturday');
  await page.getByLabel('Message').fill('Join at 10am Lagos time.');
  await page.getByRole('button', { name: 'Post' }).click();
  await expect(page.getByText('Posted. Students have been notified.')).toBeVisible();
  await page.goto('/desk/messages');
  await page.getByRole('button', { name: /Tolu Adebayo/ }).click();
  await expect(page.getByRole('button', { name: /Tolu Adebayo/ })).toHaveAttribute('aria-current', 'true');
  await expect(page.locator('textarea[id^="msg-dm"]')).toBeVisible();
  await page.locator('textarea[id^="msg-dm"]').fill('Well done on your week 3 work, Tolu.');
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByText('Well done on your week 3 work, Tolu.')).toBeVisible();
  await page.getByRole('button', { name: 'Sign out' }).first().click({ force: true }).catch(() => {});

  await signInAs(page, 'student@practice.academy');
  await page.waitForURL(/\/learn$/);
  await page.goto('/learn/announcements');
  await expect(page.getByText('Live class on Saturday')).toBeVisible();
  await page.goto('/learn/notifications');
  await expect(page.getByText('Live class on Saturday').first()).toBeVisible();
  await page.goto('/learn/messages');
  await page.getByRole('button', { name: /Message Esther/ }).click();
  await expect(page.getByText('Well done on your week 3 work, Tolu.')).toBeVisible();
});

test('live chat: Esther and a student in two tabs see messages instantly, both ways', async ({ page, context }) => {
  await fresh(page);
  await signInAs(page, 'owner@practice.academy');
  await page.waitForURL(/\/desk$/);

  // A second tab, signed in separately as the student.
  const student = await context.newPage();
  student.on('pageerror', (e) => errors.push(e.message));
  await signInAs(student, 'student@practice.academy');
  await student.waitForURL(/\/learn$/);
  await student.goto('/learn/messages');
  await student.getByRole('button', { name: /Message Esther/ }).click();
  await expect(student.getByTestId('live-status')).toHaveText('Live');

  // Esther's tab is still Esther.
  await page.goto('/desk/messages');
  await page.getByRole('button', { name: /Tolu Adebayo/ }).click();
  await expect(page.locator('textarea[id^="msg-dm"]')).toBeVisible();
  await page.locator('textarea[id^="msg-dm"]').fill('Are you free for a quick call on Friday?');
  await page.getByRole('button', { name: 'Send' }).click();

  // Arrives in the student's open chat with no refresh.
  await expect(student.getByText('Are you free for a quick call on Friday?')).toBeVisible({ timeout: 3000 });

  await student.getByLabel('Message').fill('Yes, after 4pm works for me.');
  await student.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByRole('list').getByText('Yes, after 4pm works for me.')).toBeVisible({ timeout: 3000 });

  // Class chat too.
  await student.getByRole('button', { name: /Class chat/ }).click();
  await expect(student.locator('textarea[id^="msg-class"]')).toBeVisible();
  await page.getByRole('button', { name: /Class chat|class/i }).first().click();
  await expect(page.locator('textarea[id^="msg-class"]')).toBeVisible();
  await page.locator('textarea[id^="msg-class"]').fill('Live class starts in 10 minutes.');
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(student.getByText('Live class starts in 10 minutes.')).toBeVisible({ timeout: 3000 });
  await student.close();
});

test('group work and reminders: Esther makes groups, each gets a chat; reminders reach students', async ({ page }) => {
  await fresh(page);
  await signInAs(page, 'owner@practice.academy');
  await page.waitForURL(/\/desk$/);
  await page.goto('/desk/review');
  await page.getByRole('button', { name: 'New assignment' }).click();
  await page.getByLabel('Title').fill('Brand campaign');
  await page.getByLabel('Due').fill('2030-01-15T13:00');
  await page.getByRole('switch', { name: 'Group work' }).click();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Assignment saved')).toBeVisible();
  await page.getByRole('link', { name: 'Brand campaign' }).click();
  await expect(page.getByText('No groups yet')).toBeVisible();
  await page.getByLabel('Groups of').selectOption('3');
  await page.getByRole('button', { name: 'Make groups for me' }).click();
  await expect(page.getByText('Groups made. Each group has its own chat now.')).toBeVisible();
  await expect(page.locator('[data-tour="groups"] li')).toHaveCount(2);

  // Remind everyone who hasn't handed in, with a preview of the message.
  await page.getByRole('button', { name: /Remind \d+ who haven’t handed in/ }).click();
  await expect(page.getByRole('dialog').getByText('Preview for')).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: /Send reminders/ }).click();
  await expect(page.getByText(/Reminder sent to \d+ students/)).toBeVisible();

  // The student sees their group, its chat with a welcome, and the reminder from Esther.
  await page.getByRole('button', { name: 'Sign out' }).first().click({ force: true }).catch(() => {});
  await signInAs(page, 'student@practice.academy');
  await page.waitForURL(/\/learn$/);
  await page.goto('/learn/assignments');
  await page.getByRole('tab', { name: 'All' }).click();
  await page.getByRole('link', { name: /Brand campaign/ }).click();
  await expect(page.getByText(/You’re in Group [AB]/)).toBeVisible();
  await page.getByRole('link', { name: 'Group chat' }).click();
  await expect(page.getByText(/This is your group chat for “Brand campaign”/)).toBeVisible();
  await expect(page.getByTestId('live-status')).toHaveText('Live');
  await page.getByRole('button', { name: /Message Esther/ }).click();
  await expect(page.getByText(/I noticed you haven’t handed in “Brand campaign” yet/)).toBeVisible();
});

test('answer library, live sessions and cohort report', async ({ page, context }) => {
  await fresh(page);
  await signInAs(page, 'owner@practice.academy');
  await page.waitForURL(/\/desk$/);

  // Esther seeds the library from her FAQs, then adds one answer of her own.
  await page.goto('/desk/answers');
  await page.getByRole('button', { name: 'Add my FAQs' }).click();
  await expect(page.getByText(/FAQ answers? added/)).toBeVisible();
  await page.getByRole('button', { name: 'Add an answer' }).click();
  await page.getByLabel('The question').fill('I paid but my lessons are still locked');
  await page.getByLabel('Your answer').fill('Sorry about that! Payments can take a few minutes. Sign out and back in, and if it is still locked after 30 minutes, send me your payment reference.');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Answer saved')).toBeVisible();

  // A student asks in their own words, in a second tab.
  const student = await context.newPage();
  student.on('pageerror', (e) => errors.push(e.message));
  await signInAs(student, 'student@practice.academy');
  await student.waitForURL(/\/learn$/);
  await student.goto('/learn/messages');
  await student.getByRole('button', { name: /Message Esther/ }).click();
  await student.locator('textarea[id^="msg-dm"]').fill('Good morning ma, I have transferred the money but the course still dey locked. Please help');
  await student.getByRole('button', { name: 'Send' }).click();
  await expect(student.getByTestId('suggestions')).toHaveCount(0); // students never see suggestions

  // Esther sees a matching answer, uses it, and sends it.
  await page.goto('/desk/messages');
  await page.getByRole('button', { name: /Tolu Adebayo/ }).click();
  const sug = page.getByTestId('suggestions');
  await expect(sug).toContainText('payment reference');
  await sug.getByRole('button', { name: 'Use' }).first().click();
  await expect(page.locator('textarea[id^="msg-dm"]')).toHaveValue(/payment reference/);
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(student.getByRole('list').getByText(/send me your payment reference/)).toBeVisible({ timeout: 3000 });
  await expect(page.getByTestId('suggestions')).toHaveCount(0);

  // Live session: scheduled with a pasted link, shows on the student's home page.
  await page.goto('/desk/live');
  await page.getByRole('button', { name: 'Schedule a session' }).click();
  await page.getByLabel('Title').fill('Week 4 Q&A');
  const soon = new Date(Date.now() + 10 * 60_000); soon.setMinutes(soon.getMinutes() - soon.getTimezoneOffset());
  await page.getByLabel('Date and time').fill(soon.toISOString().slice(0, 16));
  await page.getByLabel('Meeting link').fill('meet.google.com/abc');
  await page.getByRole('button', { name: 'Schedule and tell the class' }).click();
  await expect(page.locator('.field-error').first()).toBeVisible();
  await page.getByLabel('Meeting link').fill('https://meet.google.com/abc-defg-hij');
  await page.getByRole('button', { name: 'Schedule and tell the class' }).click();
  await expect(page.getByText('Session scheduled. The class has been told.')).toBeVisible();
  await student.goto('/learn');
  await expect(student.getByTestId('next-live')).toContainText('Week 4 Q&A');
  await expect(student.getByTestId('next-live').getByRole('link', { name: 'Join now' })).toHaveAttribute('href', 'https://meet.google.com/abc-defg-hij');
  await student.goto('/learn/live');
  await expect(student.getByRole('link', { name: 'Add to calendar' })).toBeVisible();

  // Cohort report.
  await page.goto('/desk/report');
  await expect(page.getByTestId('report')).toBeVisible();
  await expect(page.getByText('What students asked about')).toBeVisible();
  await expect(page.getByText('Payments and fees').first()).toBeVisible();
  await student.close();
});

test('student stories: write, Esther approves and features, public page, class comments', async ({ page, context }) => {
  await fresh(page);
  const student = await context.newPage();
  student.on('pageerror', (e) => errors.push(e.message));
  await signInAs(student, 'student@practice.academy');
  await student.waitForURL(/\/learn$/);
  await student.goto('/learn/stories');
  await expect(student.getByText('What changed when I stopped posting every day')).toBeVisible(); // sample, class only
  await student.getByRole('link', { name: 'Write a story' }).first().click();
  await student.getByLabel('Title').fill('How I got my first paying client');
  await student.getByRole('textbox', { name: 'Your story' }).click();
  await student.keyboard.type('Three weeks ago I had never charged anyone for social media work. After the lesson on clear captions I rewrote my own page, posted three planned posts, and a bakery owner messaged me to manage her page for a month. I said yes and sent my first invoice. ');
  await student.getByRole('checkbox', { name: /share it on the public website/ }).check();
  await student.getByLabel('Name to show on the website').selectOption('first');
  await student.getByRole('button', { name: 'Send to Esther' }).click();
  await expect(student.getByText('Sent to Esther.', { exact: false })).toBeVisible();
  await expect(student.getByText('Waiting for Esther')).toBeVisible();

  await signInAs(page, 'owner@practice.academy');
  await page.waitForURL(/\/desk$/);
  await page.goto('/desk/stories');
  await page.getByRole('button', { name: /How I got my first paying client/ }).click();
  await page.getByRole('button', { name: 'Publish and feature on website' }).click();
  await expect(page.getByText('Published and featured on the website')).toBeVisible();

  await page.goto('/stories');
  await expect(page.getByRole('link', { name: /How I got my first paying client/ })).toBeVisible();
  await expect(page.getByText(/Tolu · 1 min read/)).toBeVisible();
  await expect(page.getByText('What changed when I stopped posting every day')).toHaveCount(0); // never public without consent
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'In their own words' })).toBeVisible();

  await student.goto('/learn/stories?tab=class');
  await student.getByRole('link', { name: /How I got my first paying client/ }).click();
  await student.getByRole('button', { name: 'Applaud' }).click();
  await expect(student.getByRole('button', { name: 'Applauded' })).toBeVisible();
  await student.getByLabel('Add a comment').fill('Thank you Esther for featuring this!');
  await student.getByRole('button', { name: 'Comment', exact: true }).click();
  await expect(student.getByText('Thank you Esther for featuring this!')).toBeVisible();
  await student.close();
});

test('assistant only sees what Esther allows; students cannot open the desk', async ({ page }) => {
  await fresh(page);
  await signInAs(page, 'assistant@practice.academy');
  await page.waitForURL(/\/desk$/);
  const nav = page.getByRole('navigation', { name: 'Desk' }).first();
  await expect(nav.getByRole('link', { name: 'Payments' })).toHaveCount(0);
  await page.goto('/desk/payments');
  await expect(page.getByRole('alert').or(page.getByText(/don’t have|not allowed|permission/i)).first()).toBeVisible();
  await page.goto('/desk/team');
  await expect(page.getByRole('button', { name: 'Add a team member' })).toHaveCount(0);

  await page.evaluate(() => localStorage.clear());
  await fresh(page);
  await signInAs(page, 'student@practice.academy');
  await page.waitForURL(/\/learn$/);
  await page.goto('/desk');
  await page.waitForURL(/\/learn$/);
});

test('signed-out visitors are sent to sign in, then back', async ({ page }) => {
  await fresh(page);
  await page.goto('/learn/assignments');
  await page.waitForURL(/\/login\?next=/);
  await page.getByLabel('Email').fill('student@practice.academy');
  await page.getByLabel('Password', { exact: true }).fill('wrong-password-1');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('alert')).toBeVisible();
  await page.getByLabel('Password', { exact: true }).fill(PW);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.waitForURL(/\/learn\/assignments$/);
  await page.goto('/desk');
  await page.waitForURL(/\/learn$/);
});

test('page tours show for new students and can be dismissed', async ({ page }) => {
  await fresh(page, { tours: true });
  await signInAs(page, 'student@practice.academy');
  await page.waitForURL(/\/learn$/);
  const tour = page.getByRole('dialog').filter({ hasText: 'Everything is in this menu' });
  await expect(tour).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(tour).toHaveCount(0);
});

test.describe('phones (375px)', () => {
  test.use({ viewport: { width: 375, height: 760 } });
  test('no sideways scrolling on key screens; bottom menu works', async ({ page }) => {
    await fresh(page);
    const check = async (path: string) => {
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
      const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(over, `horizontal overflow on ${path}`).toBeLessThanOrEqual(1);
    };
    for (const p of ['/', '/courses', '/about', '/faq', '/login']) await check(p);
    await signInAs(page, 'student@practice.academy');
    await page.waitForURL(/\/learn$/);
    for (const p of ['/learn', '/learn/course', '/learn/assignments', '/learn/community', '/learn/messages', '/learn/writing', '/learn/progress']) await check(p);
    await page.goto('/learn');
    await page.getByRole('button', { name: 'More' }).click();
    await page.getByRole('link', { name: 'Workbook' }).last().click();
    await page.waitForURL(/\/learn\/workbook/);
    await page.evaluate(() => localStorage.clear());
    await fresh(page);
    await signInAs(page, 'owner@practice.academy');
    await page.waitForURL(/\/desk$/);
    for (const p of ['/desk', '/desk/curriculum', '/desk/students', '/desk/review', '/desk/site']) await check(p);
  });
});

test.describe('accessibility', () => {
// Animations are switched off so contrast is measured on final colours, not mid-fade.
test.use({ reducedMotion: 'reduce' });
test('no serious axe violations on main screens', async ({ page }) => {
  test.setTimeout(180_000);
  await fresh(page);
  const scan = async (path: string) => {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
    await page.waitForTimeout(400);
    const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
    const bad = r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
    expect(bad.map((v) => `${path}: ${v.id} (${v.nodes.length}) ${v.nodes[0]?.target} ${v.nodes[0]?.html.slice(0, 160)} ${(v.nodes[0]?.failureSummary ?? "").slice(0, 200)}`), `axe on ${path}`).toEqual([]);
  };
  for (const p of ['/', '/courses', '/about', '/faq', '/contact', '/login', '/register', '/stories']) await scan(p);
  await signInAs(page, 'student@practice.academy');
  await page.waitForURL(/\/learn$/);
  for (const p of ['/learn', '/learn/course', '/learn/assignments', '/learn/community', '/learn/messages', '/learn/writing', '/learn/workbook', '/learn/progress', '/learn/settings', '/learn/live', '/learn/stories']) await scan(p);
  await page.evaluate(() => localStorage.clear());
  await fresh(page);
  await signInAs(page, 'owner@practice.academy');
  await page.waitForURL(/\/desk$/);
  for (const p of ['/desk', '/desk/curriculum', '/desk/students', '/desk/review', '/desk/messages', '/desk/site', '/desk/team', '/desk/certificates', '/desk/answers', '/desk/live', '/desk/report', '/desk/stories']) await scan(p);
});
});
