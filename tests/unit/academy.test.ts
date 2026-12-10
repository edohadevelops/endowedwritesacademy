import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { resetPractice, aread, aupdate } from '@/features/academy/store';
import { session, enrol, learn, desk, chat, media, catalog, can, stories } from '@/features/academy/api';
import { PRACTICE_ACCOUNTS } from '@/features/academy/seed';
import { subscribe } from '@/lib/data/events';
import {
  lagosInstant, weekReleaseAt, lessonAccess, accessState, cohortClosesAt, addDays, currentWeekIndex, certificateEligibility, isLessonComplete,
} from '@/features/academy/rules';
import type { Cohort, Enrolment, Lesson, Week } from '@/features/academy/types';

const cohort = (start: string, end: string): Cohort => ({ id: 'c1', programmeId: 'p', name: 'C', startDate: start, endDate: end, enrolOpen: true, capacity: 2, priceNGN: 25000, priceUSD: null, status: 'active', releaseHour: 8, createdAt: '' });
const week = (index: number, extra: Partial<Week> = {}): Week => ({ id: `w${index}`, cohortId: 'c1', index, title: '', summary: '', courseCode: '', releaseOverride: null, hidden: false, workDue: '', ...extra });
const lesson = (extra: Partial<Lesson> = {}): Lesson => ({ id: 'l1', cohortId: 'c1', weekId: 'w1', order: 1, title: 'L', summary: '', objectives: [], videoMediaId: null, audioMediaId: null, videoUrl: null, audioUrl: null, durationSec: 100, materialsHtml: '', caseScenarioHtml: '', links: [], resources: [], transcript: '', status: 'published', hidden: false, updatedAt: '', ...extra });
const active: Enrolment = { id: 'e', cohortId: 'c1', studentId: 's', status: 'active', source: 'payment', paymentId: null, note: '', enrolledBy: null, createdAt: '', revokedAt: null };

describe('release and access rules', () => {
  const c = cohort('2027-02-01', '2027-04-25');
  it('uses Lagos time (UTC+1) for release', () => {
    expect(lagosInstant('2027-02-01', 8).toISOString()).toBe('2027-02-01T07:00:00.000Z');
    expect(weekReleaseAt(c, week(3)).toISOString()).toBe('2027-02-15T07:00:00.000Z');
    expect(weekReleaseAt(c, week(3, { releaseOverride: '2027-02-10T10:00:00.000Z' })).toISOString()).toBe('2027-02-10T10:00:00.000Z');
  });
  it('keeps future weeks locked and never reveals them by date tricks on the client', () => {
    const now = new Date('2027-02-09T12:00:00Z'); // week 2
    expect(currentWeekIndex(c, now)).toBe(2);
    expect(lessonAccess({ enrolment: active, cohort: c, week: week(1), lesson: lesson(), now }).open).toBe(true);
    const w3 = lessonAccess({ enrolment: active, cohort: c, week: week(3), lesson: lesson({ weekId: 'w3' }), now });
    expect(w3).toMatchObject({ open: false, reason: 'not_released' });
  });
  it('closes everything after the last day, and for revoked or unpaid students', () => {
    expect(cohortClosesAt(c).toISOString()).toBe('2027-04-25T22:59:59.000Z');
    const after = new Date('2027-04-26T00:00:00Z');
    expect(lessonAccess({ enrolment: active, cohort: c, week: week(1), lesson: lesson(), now: after }).reason).toBe('expired');
    const mid = new Date('2027-03-01T12:00:00Z');
    expect(lessonAccess({ enrolment: { ...active, status: 'revoked' }, cohort: c, week: week(1), lesson: lesson(), now: mid }).reason).toBe('revoked');
    expect(lessonAccess({ enrolment: { ...active, status: 'pending_payment' }, cohort: c, week: week(1), lesson: lesson(), now: mid }).reason).toBe('pending');
    expect(lessonAccess({ enrolment: null, cohort: c, week: week(1), lesson: lesson(), now: mid }).reason).toBe('none');
    expect(accessState(active, c, new Date('2027-01-20T00:00:00Z'))).toBe('upcoming');
  });
  it('hides hidden and draft lessons from students but not from staff', () => {
    const now = new Date('2027-03-01T12:00:00Z');
    expect(lessonAccess({ enrolment: active, cohort: c, week: week(1), lesson: lesson({ hidden: true }), now }).reason).toBe('hidden');
    expect(lessonAccess({ enrolment: active, cohort: c, week: week(1, { hidden: true }), lesson: lesson(), now }).reason).toBe('hidden');
    expect(lessonAccess({ enrolment: active, cohort: c, week: week(1), lesson: lesson({ status: 'draft' }), now }).reason).toBe('hidden');
    expect(lessonAccess({ enrolment: null, cohort: c, week: week(9), lesson: lesson({ status: 'draft' }), now, staff: true }).open).toBe(true);
  });
  it('counts a lesson complete only when marked or mostly watched', () => {
    const base = { id: 'p', studentId: 's', lessonId: 'l1', positionSec: 100, watchedSec: 10, completedAt: null, lastOpenedAt: '' };
    expect(isLessonComplete(base, { durationSec: 100 })).toBe(false); // seeking to the end isn't watching
    expect(isLessonComplete({ ...base, watchedSec: 95 }, { durationSec: 100 })).toBe(true);
    expect(isLessonComplete({ ...base, completedAt: 'x' }, { durationSec: 100 })).toBe(true);
  });
  it('lists what is missing before a certificate', () => {
    const e = certificateEligibility({ lessons: [lesson()], progress: [], assignments: [{ id: 'a', cohortId: 'c1', weekId: null, title: 'Project', instructionsHtml: '', dueAt: '', acceptFile: true, acceptLink: true, acceptText: true, shareWithClass: false, allowResubmit: true, requiredForCertificate: true, createdAt: '' }], submissions: [] });
    expect(e.eligible).toBe(false);
    expect(e.missing.join(' ')).toMatch(/1 lesson.*Project/);
  });
  it('adds calendar days without timezone drift', () => {
    expect(addDays('2027-02-27', 2)).toBe('2027-03-01');
  });
});

describe('academy (practice mode)', () => {
  beforeEach(async () => {
    localStorage.clear();
    await resetPractice();
  });

  it('seeds the syllabus: four courses, twelve weeks and ₦25,000 cohorts', async () => {
    const prog = await catalog.programme();
    expect(prog.courses.map((c) => c.code)).toEqual(['SMM 101', 'CCC 102', 'PBM 104', 'GPS 105']);
    const offers = await catalog.openCohorts();
    expect(offers[0].cohort.priceNGN).toBe(25000);
    expect((await catalog.curriculum()).length).toBe(12);
  });

  it('signs the practice student in and shows their course with future weeks locked', async () => {
    await session.practiceAs('student');
    const course = await learn.course();
    const lessons = course.flatMap((w) => w.lessons);
    expect(lessons.filter((l) => l.week.index <= 4).every((l) => l.open)).toBe(true);
    expect(lessons.filter((l) => l.week.index >= 6).every((l) => !l.open && l.reason === 'not_released')).toBe(true);
    const locked = await learn.lesson(lessons.find((l) => l.week.index === 8)!.lesson.id);
    expect(locked.locked).toBe(true);
    expect(locked).not.toHaveProperty('lesson'); // no lesson body or media for locked content
  });

  it('rejects wrong passwords and duplicate accounts', async () => {
    await expect(session.signIn(PRACTICE_ACCOUNTS.student.email, 'nope-nope-1234')).rejects.toThrow(/don’t match/);
    await expect(session.register({ name: 'Tolu', email: PRACTICE_ACCOUNTS.student.email, password: 'Another-pass-2026' })).rejects.toThrow(/already exists/);
    await expect(session.register({ name: 'A', email: 'bad', password: 'short' })).rejects.toMatchObject({ fields: { name: expect.any(String), email: expect.any(String), password: expect.any(String) } });
  });

  it('enrols a new student only after a verified payment, without duplicates', async () => {
    await session.register({ name: 'New Student', email: 'new@student.test', password: 'Learning-2026-ok' });
    const [offer] = await catalog.openCohorts();
    const p1 = await enrol.start(offer.cohort.id);
    const p2 = await enrol.start(offer.cohort.id);
    expect(p2.id).toBe(p1.id); // going back and forth reuses the pending payment
    let mine = await enrol.mine();
    expect(mine[0].enrolment.status).toBe('pending_payment');
    await enrol.practiceComplete(p1.id, 'failed');
    expect((await enrol.mine())[0].enrolment.status).toBe('pending_payment');
    const p3 = await enrol.start(offer.cohort.id);
    await enrol.practiceComplete(p3.id, 'success');
    await enrol.practiceComplete(p3.id, 'success'); // duplicate confirmation is harmless
    mine = await enrol.mine();
    expect(mine).toHaveLength(1);
    expect(mine[0].enrolment.status).toBe('active');
    await expect(enrol.start(offer.cohort.id)).rejects.toThrow(/already enrolled/);
    // The next cohort hasn't started, so lessons stay closed until it does.
    const course = await learn.course();
    expect(course.flatMap((w) => w.lessons).every((l) => !l.open && l.reason === 'upcoming')).toBe(true);
  });

  it('keeps students out of the desk and other students’ private messages', async () => {
    await session.practiceAs('student');
    await expect(desk.overview()).rejects.toThrow(/permission/);
    await expect(desk.enrolManually({ name: 'X', email: 'x@y.z', cohortId: 'cohort-current', note: 'cash' })).rejects.toThrow(/permission/);
    const people = await aread('people');
    const other = people.find((p) => p.email === 'chidinma@sample.academy')!;
    await expect(chat.messages(`dm:cohort-current:${other.id}`)).rejects.toThrow(/can’t open/);
    const me = people.find((p) => p.email === PRACTICE_ACCOUNTS.student.email)!;
    await chat.send(`dm:cohort-current:${me.id}`, 'Hello Esther');
    expect((await chat.messages(`dm:cohort-current:${me.id}`)).at(-1)?.message.body).toBe('Hello Esther');
  });

  it('lets students hand in work and see feedback, and hides staff notes', async () => {
    await session.practiceAs('student');
    const list = await learn.assignments();
    const todo = list.find((a) => a.state === 'todo' || a.state === 'overdue')!;
    await expect(learn.submit(todo.assignment.id, {})).rejects.toThrow(/Add a file/);
    await expect(learn.submit(todo.assignment.id, { link: 'not a link' })).rejects.toThrow(/https/);
    const sub = await learn.submit(todo.assignment.id, { link: 'https://docs.google.com/document/d/x' });
    await session.practiceAs('owner');
    await desk.giveFeedback(sub.id, { html: '<p>Great work</p>', status: 'complete', staffNote: 'Private: strong student' });
    await session.practiceAs('student');
    const detail = await learn.assignment(todo.assignment.id);
    expect(detail.state).toBe('complete');
    expect(detail.history[0].feedback?.html).toContain('Great work');
    expect(detail.history[0].staffNote).toBe('');
    await expect(learn.submit(todo.assignment.id, { link: 'https://x.test/again' })).rejects.toThrow(/already marked complete/);
  });

  it('stops expired and revoked students from opening lessons or posting', async () => {
    await session.practiceAs('owner');
    const rows = await desk.students('cohort-current');
    const tolu = rows.find((r) => r.person.email === PRACTICE_ACCOUNTS.student.email)!;
    await expect(desk.setAccess(tolu.enrolment!.id, false, '')).rejects.toThrow(/reason/);
    await desk.setAccess(tolu.enrolment!.id, false, 'Testing');
    await session.practiceAs('student');
    const lessonId = 'cohort-current-w1-l1';
    expect((await learn.lesson(lessonId)).locked).toBe(true);
    await expect(learn.postThread({ title: 'Question here', body: 'Hi' })).rejects.toThrow();
    // Restore, then end the cohort.
    await session.practiceAs('owner');
    await desk.setAccess(tolu.enrolment!.id, true, 'Back in');
    await aupdate('cohorts', (l) => ({ next: l.map((c) => (c.id === 'cohort-current' ? { ...c, endDate: addDays(c.startDate, 1) } : c)), result: undefined }));
    await session.practiceAs('student');
    const res = await learn.lesson(lessonId);
    expect(res.locked && res.reason).toBe('expired');
  });

  it('enforces assistant permissions from Esther’s settings', async () => {
    await session.practiceAs('assistant');
    const me = await desk.me();
    expect(me?.perms.review).toBe(true);
    expect(me?.perms.payments).toBe(false);
    expect(me?.perms.team).toBe(false);
    await expect(desk.payments()).rejects.toThrow(/permission/);
    await expect(desk.saveSite({ heroTitle: 'x' })).rejects.toThrow(/permission/);
    expect(can({ role: 'assistant' }, 'lessons', { assistantCan: { editLessons: true } } as never)).toBe(true);
  });

  it('records manual enrolment with a reason and lets the owner issue certificates only when eligible', async () => {
    await session.practiceAs('owner');
    await expect(desk.enrolManually({ name: 'Bank Payer', email: 'bank@payer.test', cohortId: 'cohort-current', note: '' })).rejects.toMatchObject({ fields: { note: expect.any(String) } });
    await desk.enrolManually({ name: 'Bank Payer', email: 'bank@payer.test', cohortId: 'cohort-current', note: 'Bank transfer 3 Jan' });
    const row = (await desk.students('cohort-current')).find((r) => r.person.email === 'bank@payer.test')!;
    expect(row.enrolment).toMatchObject({ source: 'manual', status: 'active', note: 'Bank transfer 3 Jan' });
    const certs = await desk.certificates('cohort-current');
    const notReady = certs.find((c) => !c.eligibility.eligible)!;
    await expect(desk.issueCertificate('cohort-current', notReady.student.id)).rejects.toThrow(/Not eligible/);
    const cert = await desk.issueCertificate('cohort-current', notReady.student.id, true);
    expect(await catalog.verifyCertificate(cert.code)).toMatchObject({ name: notReady.student.name });
    expect(await catalog.verifyCertificate('EA-NOPE-0000')).toBeNull();
  });

  it('refuses unsafe uploads', async () => {
    await session.practiceAs('student');
    await expect(media.upload(new File(['x'], 'x.exe', { type: 'application/x-msdownload' }), 'submission')).rejects.toThrow(/PDF/);
    await expect(media.upload(new File(['x'], 'v.mp4', { type: 'video/mp4' }), 'lesson')).rejects.toThrow(/staff/);
  });

  it('opening a lesson or a chat never triggers a reload loop', async () => {
    await session.practiceAs('student');
    const ctx = await learn.context();
    const ch = (await learn.channels())[0].id;
    await chat.messages(ch); // first open may record "read" once
    let changes = 0;
    const off = subscribe((k) => { if (k === 'academy') changes++; });
    const open = (await learn.course()).flatMap((w) => w.lessons).find((l) => l.open)!;
    for (let i = 0; i < 3; i++) { await learn.lesson(open.lesson.id); await chat.messages(ch); }
    off();
    expect(ctx).not.toBeNull();
    expect(changes).toBe(0);
  });

  it('group work: one hand-in covers the group, group chat is private to members, feedback reaches everyone', async () => {
    await session.practiceAs('owner');
    const cohortId = 'cohort-current';
    const a = await desk.saveAssignment({ cohortId, title: 'Brand campaign (group)', dueAt: new Date(Date.now() + 5 * 86_400_000).toISOString(), groupWork: true });
    const rows = await desk.students(cohortId);
    const tolu = rows.find((r) => r.person.email === 'student@practice.academy')!.person;
    const others = rows.filter((r) => r.person.id !== tolu.id && r.enrolment?.status === 'active').map((r) => r.person);
    await desk.saveGroups(a.id, [{ name: 'Group A', memberIds: [tolu.id, others[0].id] }, { name: 'Group B', memberIds: [others[1].id, others[2].id] }]);
    await expect(desk.saveGroups(a.id, [{ name: 'X', memberIds: [tolu.id] }, { name: 'Y', memberIds: [tolu.id] }])).rejects.toThrow(/one group/);

    await session.practiceAs('student');
    const ch = (await learn.channels()).find((c) => c.kind === 'group')!;
    expect(ch.label).toBe('Group A');
    expect((await chat.messages(ch.id)).length).toBe(1); // welcome message
    await learn.submit(a.id, { link: 'https://docs.google.com/document/d/group-a' });

    // A teammate sees it as handed in; someone in another group does not.
    const groups = await aread('groups');
    const groupB = groups.find((g) => g.name === 'Group B')!;
    const outsiderChannel = `group:${cohortId}:${groupB.id}`;
    await expect(chat.messages(outsiderChannel)).rejects.toThrow();

    await session.practiceAs('owner');
    const review = await desk.review(a.id);
    const teammate = review.rows.find((r) => r.student.id === others[0].id)!;
    expect(teammate.latest?.link).toContain('group-a');
    expect(teammate.group?.name).toBe('Group A');
    expect(review.rows.find((r) => r.student.id === others[1].id)!.latest).toBeNull();
    await desk.giveFeedback(teammate.latest!.id, { html: '<p>Great teamwork.</p>', status: 'complete' });
    const notes = await aread('notifications');
    expect(notes.some((n) => n.personId === others[0].id && n.kind === 'feedback')).toBe(true);
    expect(notes.some((n) => n.personId === tolu.id && n.kind === 'feedback')).toBe(true);
    const list = await desk.assignments(cohortId);
    expect(list.find((x) => x.assignment.id === a.id)!.handedIn).toBe(2);
  });

  it('reminders: Esther can nudge students; automatic reminders are sent once', async () => {
    await session.practiceAs('owner');
    const cohortId = 'cohort-current';
    const a = await desk.saveAssignment({ cohortId, title: 'Caption practice', dueAt: new Date(Date.now() + 6 * 3_600_000).toISOString() });
    const tolu = (await desk.students(cohortId)).find((r) => r.person.email === 'student@practice.academy')!.person;
    const n = await desk.remind(a.id, [tolu.id], 'Hi {name}, I noticed “{assignment}” isn’t in yet. Let me know if you need anything.');
    expect(n).toBe(1);
    await session.practiceAs('student');
    const dm = (await learn.channels()).find((c) => c.kind === 'dm')!;
    const msgs = await chat.messages(dm.id);
    expect(msgs.at(-1)!.message.body).toBe('Hi Tolu, I noticed “Caption practice” isn’t in yet. Let me know if you need anything.');
    const first = await learn.checkReminders();
    expect(first).toBeGreaterThan(0);
    expect(await learn.checkReminders()).toBe(0);
    const mine = (await aread('notifications')).filter((x) => x.personId === tolu.id && x.id.startsWith(`rem:${a.id}`));
    expect(mine).toHaveLength(1);
  });

  it('answer library: suggests Esther’s past answers to staff only, and learns from her choices', async () => {
    await session.practiceAs('owner');
    const cohortId = 'cohort-current';
    const tolu = (await desk.students(cohortId)).find((r) => r.person.email === 'student@practice.academy')!.person;
    const dm = `dm:${cohortId}:${tolu.id}`;
    await desk.saveAnswer({ question: 'I paid but my lessons are still locked', answer: 'Sorry about that! Payments can take a few minutes to confirm. Sign out and back in; if it’s still locked after 30 minutes, send me your payment reference.' });

    await session.practiceAs('student');
    await chat.send(dm, 'Good morning ma, I have transferred the money but the course still dey locked. Please help');
    await expect(desk.suggest(dm)).rejects.toThrow(); // students can never see suggestions

    await session.practiceAs('owner');
    const s1 = await desk.suggest(dm);
    expect(s1.question).toContain('transferred');
    expect(s1.matches[0]?.answer).toContain('payment reference');
    await desk.rateSuggestion(s1.matches[0].id, 'used');
    await chat.send(dm, s1.matches[0].answer);
    expect((await desk.suggest(dm)).question).toBeNull(); // answered, nothing waiting

    // A new kind of question gets saved from Esther's reply, and duplicates are only counted.
    await session.practiceAs('student');
    await chat.send(dm, 'How do I change the email on my account?');
    await session.practiceAs('owner');
    expect(await desk.learnAnswer('How do I change the email on my account?', 'Go to Settings, then Profile, and change your email there. You will sign in with the new one.')).toBe('added');
    expect(await desk.learnAnswer('how can I change my account email', 'Settings, then Profile. You can change it there anytime.')).toBe('counted');
    expect(await desk.learnAnswer('thanks', 'You’re welcome, Tolu!')).toBe('skipped');
    const lib = await desk.answers();
    expect(lib.find((a) => a.question.startsWith('How do I change the email'))!.askedCount).toBe(2);
    expect(lib.find((a) => a.question.startsWith('I paid'))!.uses).toBe(1);
  });

  it('live sessions: validated links, students notified, reminder before start', async () => {
    await session.practiceAs('owner');
    await expect(desk.saveSession({ cohortId: 'cohort-current', title: 'Q&A', description: '', startsAt: new Date(Date.now() + 3_600_000).toISOString(), durationMin: 60, joinUrl: 'meet.google.com/abc' })).rejects.toThrow(/Check/);
    await desk.saveSession({ cohortId: 'cohort-current', title: 'Week 4 Q&A', description: 'Bring questions', startsAt: new Date(Date.now() + 3_600_000).toISOString(), durationMin: 60, joinUrl: 'https://meet.google.com/abc-defg-hij' });
    await session.practiceAs('student');
    const list = await learn.sessions();
    expect(list.map((x) => x.title)).toContain('Week 4 Q&A');
    const me = await session.me();
    const notes = (await aread('notifications')).filter((n) => n.personId === me!.id);
    expect(notes.some((n) => n.title === 'Live session: Week 4 Q&A')).toBe(true);
    await learn.checkReminders();
    expect((await aread('notifications')).some((n) => n.personId === me!.id && n.title === 'Live soon: Week 4 Q&A')).toBe(true);
  });

  it('cohort report: a topic is only recurring when several different students raise it', async () => {
    await session.practiceAs('owner');
    const cohortId = 'cohort-current';
    const rows = (await desk.students(cohortId)).filter((r) => r.enrolment?.status === 'active');
    // Three different students ask about data; one student asks about payments three times.
    await aupdate('chat', (l) => ({ next: [
      ...l,
      ...rows.slice(0, 3).map((r, i) => ({ id: `q-data-${i}`, channel: `dm:${cohortId}:${r.person.id}`, authorId: r.person.id, body: 'The video uses too much data, is there an audio version?', createdAt: new Date().toISOString(), hidden: false })),
      ...[0, 1, 2].map((i) => ({ id: `q-pay-${i}`, channel: `dm:${cohortId}:${rows[4].person.id}`, authorId: rows[4].person.id, body: `Did my payment go through? (${i})`, createdAt: new Date().toISOString(), hidden: false })),
    ], result: undefined }));
    const r = await desk.report(cohortId);
    expect(r.recurringAt).toBe(3);
    expect(r.questions.topics.find((t) => t.key === 'data')!.status).toBe('recurring');
    expect(r.questions.topics.find((t) => t.key === 'payment')!.status).toBe('one-off');
    expect(r.weekly.length).toBeGreaterThan(0);
    expect(r.assignments.length).toBeGreaterThan(0);
    expect(r.questions.unanswered).toBeGreaterThan(0);
  });

  it('student stories: Esther approves first, public only with consent, edits go back to review', async () => {
    await session.practiceAs('student');
    const body = '<p>' + 'I learned to plan my posts around one clear purpose and it changed how people respond. '.repeat(4) + '</p>';
    // Sample posts exist on the class feed, none of them public.
    expect((await stories.feed()).length).toBeGreaterThanOrEqual(2);
    expect(await stories.publicList()).toEqual([]);

    const draft = await stories.save({ title: 'My first client', html: '<p>Too short</p>', allowPublic: false, publicName: 'first' });
    await expect(stories.submit(draft.id)).rejects.toThrow(/40 words/);
    await stories.save({ id: draft.id, title: 'My first client', html: body, allowPublic: false, publicName: 'first' });
    await stories.submit(draft.id);
    expect((await stories.feed()).some((c) => c.post.id === draft.id)).toBe(false); // not visible until approved

    await session.practiceAs('owner');
    expect((await stories.queue('pending')).some((c) => c.post.id === draft.id)).toBe(true);
    await expect(stories.review(draft.id, 'feature')).rejects.toThrow(/didn’t agree/);
    await expect(stories.review(draft.id, 'changes', '')).rejects.toThrow(/note/);
    await stories.review(draft.id, 'publish');
    expect(await stories.publicList()).toEqual([]);

    await session.practiceAs('student');
    const card = (await stories.feed('class')).find((c) => c.post.id === draft.id)!;
    expect(card.post.status).toBe('published');
    await stories.applaud(draft.id);
    await stories.comment(draft.id, 'Proud of this one.');
    expect((await stories.get(draft.id)).thread.length).toBe(1);

    // The author agrees to share it publicly; editing a published post sends it back to Esther.
    await stories.save({ id: draft.id, title: 'My first paying client', html: body, allowPublic: true, publicName: 'first' });
    expect((await stories.get(draft.id)).post.status).toBe('pending');
    await session.practiceAs('owner');
    await stories.review(draft.id, 'feature');
    const pub = await stories.publicList();
    expect(pub).toHaveLength(1);
    expect(pub[0].author).toBe('Tolu'); // first name only, as the student chose
    expect(JSON.stringify(pub[0])).not.toContain('@');
    expect((await stories.publicGet(pub[0].slug)).html).toContain('clear purpose');

    // Another student can't edit it.
    await expect(stories.save({ id: draft.id, title: 'Hijack', html: body, allowPublic: true, publicName: 'full' })).rejects.toThrow();
  });
});
