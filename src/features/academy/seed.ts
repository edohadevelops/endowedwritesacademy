// Sample content for practice mode. Course structure follows Esther's
// syllabus; everything else (people, dates, chats, feedback) is clearly
// marked sample data and is replaced by real content in week 2.
import { hashPassword } from '@/features/auth/crypto';
import type {
  Person, Preferences, Programme, Cohort, Week, Lesson, Assignment, Enrolment, Progress, Submission, Thread, Reply,
  ChatMessage, Announcement, Notification, Prompt, Workbook, SiteContent, Role, Draft, Payment,
} from './types';
import { addDays, lagosDate, lagosInstant } from './rules';
import { awrite, aread } from './store';

export const PRACTICE_ACCOUNTS = {
  owner: { email: 'owner@practice.academy', password: 'Practice2026!', name: 'Esther (practice owner)' },
  assistant: { email: 'assistant@practice.academy', password: 'Practice2026!', name: 'Praise (practice assistant)' },
  student: { email: 'student@practice.academy', password: 'Practice2026!', name: 'Tolu Adebayo' },
};
const SEED_VERSION = 3;

export const DEFAULT_PREFS: Preferences = {
  dataSaver: false, reducedMotion: false,
  notify: { lessons: true, deadlines: true, feedback: true, announcements: true, community: true },
  quietHours: true, focusMinutes: 25, breakMinutes: 5,
};

const id = () => crypto.randomUUID();
const iso = (d: Date) => d.toISOString();

export const DEFAULT_SITE: SiteContent = {
  heroEyebrow: 'The Endowed Academy',
  heroTitle: 'Filling the gap between talent and transformation.',
  heroText: 'A three-month digital media programme for writers, social media managers and brand builders. Learn the skills, and become clear about who you are, who you speak to and how to say it.',
  heroImageMediaId: null,
  promise: 'Many courses teach skills, but few teach identity, positioning and voice. We help you move from scattered and unsure to strategic and unstoppable.',
  pillars: [
    { title: 'Practical skills that pay', text: 'Social media management, copywriting, content writing and content marketing, taught through real assignments.' },
    { title: 'Your voice and positioning', text: 'Personal branding that reflects your values and attracts opportunities, locally and internationally.' },
    { title: 'Growth, purpose and success', text: 'Mindset, goal setting, confidence and leadership, so you keep going long after the course ends.' },
  ],
  founderStory: 'I had strong ideas but struggled to structure them in a way people could feel, understand and act on. I didn’t have a coach, so I read, practised, made mistakes in public and rewrote endlessly. Today I get to be the guide I once needed, helping writers, creators and brand builders turn their ideas into clear, confident communication and income-earning skills.',
  tutors: [
    { name: 'Esther Wisdom-Oluwaseun', role: 'Founder and lead tutor', bio: 'Writer, social media strategist and coach. Leads Social Media Management, Writing and Personal Branding.', photoMediaId: null },
    { name: 'Wisdom Oluwaseun Okoko', role: 'Self development tutor', bio: 'Teaches Growth, Purpose and Success: mindset, goal setting and leadership.', photoMediaId: null },
  ],
  faqs: [
    { q: 'How long is the programme?', a: 'Three months. A new week of lessons opens every week, and you can watch each lesson whenever suits you.' },
    { q: 'Do I need to be online at a set time?', a: 'No. Lessons are recorded, so you learn at your own pace within each week. Assignments have due dates.' },
    { q: 'What if my data is limited?', a: 'Switch on Data Saver to listen to the audio version of a lesson instead of streaming video.' },
    { q: 'Do I get a certificate?', a: 'Yes. Students who complete the programme requirements receive a certificate of completion.' },
    { q: 'Can I download the lessons?', a: 'Lessons and the workbook are available on the site for the length of your cohort, but they can’t be downloaded.' },
    { q: 'How do I ask questions?', a: 'Use the class discussion board or the class chat, or send Esther a private message for one-to-one mentoring.' },
  ],
  contactEmail: '',
  contactWhatsApp: '',
  contactNote: 'Send a message any time. We usually reply within a day.',
  certificateRules: 'Finish every lesson and have every required assignment, including the final project, marked complete.',
  assistantCan: { reviewAssignments: true, moderate: true, message: true, enrolStudents: true, editLessons: false, announce: true },
};

const PROGRAMME_ID = 'programme-digital-media';
export const PROGRAMME: Programme = {
  id: PROGRAMME_ID,
  title: 'The Digital Media Class',
  tagline: 'Learn a digital skill that pays you.',
  description: 'A three-month online programme that equips you with the skills to stand out in the fast-paced digital and professional world. It combines recorded lessons, practical assignments and community, and you finish with portfolio-worthy projects, a professional network and a certificate.',
  outcomes: [
    'Plan, write and run social media content for clients or employers',
    'Write copy, articles and stories that move people to act',
    'Build a personal brand that attracts opportunities',
    'Set goals, stay consistent and lead with confidence',
    'Leave with portfolio projects and a certificate of completion',
  ],
  courses: [
    { code: 'SMM 101', title: 'Social Media Management', summary: 'Content strategy, scheduling, campaigns, branding and analytics, and how to report results to clients.', tutor: 'Esther Wisdom-Oluwaseun' },
    { code: 'CCC 102', title: 'Writing', summary: 'Copywriting, content marketing, creative non-fiction and content writing for different audiences and platforms.', tutor: 'Esther Wisdom-Oluwaseun' },
    { code: 'PBM 104', title: 'Personal Branding', summary: 'Positioning for career and business, online visibility, reputation and networking.', tutor: 'Esther Wisdom-Oluwaseun' },
    { code: 'GPS 105', title: 'Growth, Purpose and Success', summary: 'Growth mindset, self-leadership, goal setting, productivity, communication and resilience.', tutor: 'Wisdom Oluwaseun Okoko' },
  ],
};

/** The twelve weeks from the syllabus: title, course, lesson titles, work due. */
const SYLLABUS: { title: string; course: string; lessons: string[]; due: string }[] = [
  { title: 'Welcome to the Endowed Academy', course: 'GPS 105', lessons: ['Welcome and how the programme works', 'Your vision board and why it matters'], due: '' },
  { title: 'Writing and its different types', course: 'CCC 102', lessons: ['Introduction to writing', 'The origin of content writing and the demand for writers'], due: 'Vision board' },
  { title: 'Types of content and how to write them', course: 'CCC 102', lessons: ['Business writing, emails and resumes', 'Articles, press releases and reports'], due: 'Read and respond to content writing samples' },
  { title: 'Introduction to copywriting', course: 'CCC 102', lessons: ['What copywriting is and types of copy', 'Copywriting formulas that work'], due: 'Writing assignment' },
  { title: 'Introduction to content marketing', course: 'CCC 102', lessons: ['Content marketing fundamentals', 'Revision: what we have covered'], due: 'Copywriting assignment' },
  { title: 'Creative non-fiction', course: 'CCC 102', lessons: ['Introduction to creative non-fiction'], due: 'Content marketing assignment' },
  { title: 'Techniques in creative non-fiction', course: 'CCC 102', lessons: ['Techniques in creative non-fiction'], due: 'Read and respond to creative non-fiction samples' },
  { title: 'Social media management begins', course: 'SMM 101', lessons: ['Project workshop', 'Introduction to social media management', 'Business brand or personal brand?'], due: 'Project' },
  { title: 'Growth, purpose and success', course: 'GPS 105', lessons: ['The relationship between growth, purpose and success'], due: 'Take-home test' },
  { title: 'The how-to series', course: 'SMM 101', lessons: ['The how-to series, continued', 'How to write a winning resume as a social media manager and writer'], due: 'Vision board check-in' },
  { title: 'Personal branding and monetising your skills', course: 'PBM 104', lessons: ['Personal branding', 'How to monetise your skills and position yourself for local and international opportunities'], due: 'Resume' },
  { title: 'Review, ethics and final tests', course: 'PBM 104', lessons: ['Review of vision boards', 'Work ethics as a professional', 'Book review and final tests'], due: 'Page optimisation' },
];

const SAMPLE_NOTE = '<p><em>Sample material. Esther replaces this with the real notes for the lesson.</em></p>';

function lessonMaterials(title: string): string {
  return `${SAMPLE_NOTE}<h3>Key ideas</h3><ul><li>What “${title.toLowerCase()}” means in practice</li><li>Where it shows up in real client work</li><li>One habit to start this week</li></ul><h3>Before the next lesson</h3><p>Write three sentences about how this lesson applies to the brand or business you want to serve.</p>`;
}

async function person(role: Role, name: string, email: string, password: string | null, extra: Partial<Person> = {}): Promise<Person> {
  const creds = password ? await hashPassword(password) : { salt: '', hash: '' };
  return {
    id: id(), email, name, role, headline: '', bio: '', photoMediaId: null, phone: '', goals: [],
    preferences: structuredClone(DEFAULT_PREFS), onboardedAt: new Date().toISOString(), createdAt: new Date().toISOString(),
    disabled: false, salt: creds.salt, hash: creds.hash, ...extra,
  };
}

let seeding: Promise<void> | null = null;
/** Seeds the practice academy once per browser. Safe to call often. */
export function ensureAcademySeeded(): Promise<void> {
  if (seeding) return seeding;
  seeding = (async () => {
    const meta = await aread('meta');
    if (!meta || meta.version !== SEED_VERSION) await seed();
    // Later additions are layered on without resetting anyone's practice data.
    const now = await aread('meta');
    if (now && !now.extras?.includes('stories')) {
      await seedStories();
      await awrite('meta', { ...now, extras: [...(now.extras ?? []), 'stories'] });
    }
  })().finally(() => { seeding = null; });
  return seeding;
}

async function seed(): Promise<void> {
  const now = new Date();
  const today = lagosDate(now);
  // A running cohort in its fourth week, and the next one open for enrolment.
  const start = addDays(today, -24);
  const cohort: Cohort = {
    id: 'cohort-current', programmeId: PROGRAMME_ID, name: 'Current cohort (sample dates)', startDate: start, endDate: addDays(start, 83),
    enrolOpen: false, capacity: 30, priceNGN: 25000, priceUSD: null, status: 'active', releaseHour: 8, createdAt: iso(now),
  };
  const nextStart = addDays(today, 45);
  const next: Cohort = {
    id: 'cohort-next', programmeId: PROGRAMME_ID, name: 'Next cohort (sample dates)', startDate: nextStart, endDate: addDays(nextStart, 83),
    enrolOpen: true, capacity: 30, priceNGN: 25000, priceUSD: null, status: 'open', releaseHour: 8, createdAt: iso(now),
  };

  const owner = await person('owner', PRACTICE_ACCOUNTS.owner.name, PRACTICE_ACCOUNTS.owner.email, PRACTICE_ACCOUNTS.owner.password, { headline: 'Founder and lead tutor' });
  const assistant = await person('assistant', PRACTICE_ACCOUNTS.assistant.name, PRACTICE_ACCOUNTS.assistant.email, PRACTICE_ACCOUNTS.assistant.password, { headline: 'Academy assistant' });
  const tutor = await person('tutor', 'Wisdom Oluwaseun Okoko', 'tutor@practice.academy', null, { headline: 'Self development tutor' });
  const me = await person('student', PRACTICE_ACCOUNTS.student.name, PRACTICE_ACCOUNTS.student.email, PRACTICE_ACCOUNTS.student.password, { goals: ['Get my first social media client', 'Write with confidence'], headline: 'Aspiring social media manager' });
  const others = await Promise.all(
    [['Chidinma Okafor', 'chidinma'], ['Bolaji Adeyemi', 'bolaji'], ['Amaka Eze', 'amaka'], ['Kemi Balogun', 'kemi'], ['Ifeanyi Nwosu', 'ifeanyi']]
      .map(([n, e]) => person('student', n, `${e}@sample.academy`, null)),
  );
  const people = [owner, assistant, tutor, me, ...others];

  const weeks: Week[] = []; const lessons: Lesson[] = [];
  for (const c of [cohort, next]) {
    SYLLABUS.forEach((w, i) => {
      const week: Week = { id: `${c.id}-w${i + 1}`, cohortId: c.id, index: i + 1, title: w.title, summary: `Week ${i + 1} of ${SYLLABUS.length}. ${w.course}.`, courseCode: w.course, releaseOverride: null, hidden: false, workDue: w.due };
      weeks.push(week);
      w.lessons.forEach((t, j) => lessons.push({
        id: `${week.id}-l${j + 1}`, cohortId: c.id, weekId: week.id, order: j + 1, title: t,
        summary: `A recorded lesson from ${w.course}. Watch it, then try the short task in the notes.`,
        objectives: ['Understand the core idea', 'See it applied to real client work', 'Practise it in this week’s task'],
        videoMediaId: null, audioMediaId: null, videoUrl: '/practice/sample-lesson.mp4', audioUrl: '/practice/sample-lesson.m4a', durationSec: 60,
        materialsHtml: lessonMaterials(t),
        caseScenarioHtml: `${SAMPLE_NOTE}<p><strong>Case scenario.</strong> A small bakery in Lekki wants more orders through Instagram. Using this lesson, what would you change first, and why?</p>`,
        links: [{ label: 'Further reading (sample link)', url: 'https://www.nngroup.com/articles/how-users-read-on-the-web/' }],
        resources: [], transcript: 'Sample transcript. The lesson transcript appears here when it is added, so students can read along or search the lesson.',
        status: 'published', hidden: false, updatedAt: iso(now),
      }));
    });
  }

  const dueFor = (weekIndex: number) => new Date(lagosInstant(start, 20).getTime() + ((weekIndex - 1) * 7 + 6) * 86_400_000).toISOString();
  const assignments: Assignment[] = SYLLABUS.map((w, i) => ({ w, i })).filter(({ w }) => w.due).map(({ w, i }) => ({
    id: `assignment-${i + 1}`, cohortId: cohort.id, weekId: `${cohort.id}-w${i + 1}`, title: w.due,
    instructionsHtml: `${SAMPLE_NOTE}<p>Complete “${w.due}” for week ${i + 1}. Write it in Google Docs or Word, then upload the file or paste a share link. Keep it under 800 words unless the brief says otherwise.</p>`,
    dueAt: dueFor(i + 1), acceptFile: true, acceptLink: true, acceptText: true,
    shareWithClass: i + 1 === 2 || i + 1 === 3, allowResubmit: true, requiredForCertificate: !/read and respond|check-in/i.test(w.due), createdAt: iso(now),
  }));

  const enrolments: Enrolment[] = [me, ...others].map((p) => ({ id: id(), cohortId: cohort.id, studentId: p.id, status: 'active', source: p === me ? 'payment' : 'manual', paymentId: null, note: p === me ? '' : 'Sample student', enrolledBy: owner.id, createdAt: iso(new Date(now.getTime() - 30 * 86_400_000)), revokedAt: null }));
  const payments: Payment[] = [{ id: id(), cohortId: cohort.id, studentId: me.id, provider: 'practice', reference: 'PRACTICE-0001', amount: 25000, currency: 'NGN', status: 'success', createdAt: iso(new Date(now.getTime() - 30 * 86_400_000)), verifiedAt: iso(new Date(now.getTime() - 30 * 86_400_000)) }];
  enrolments[0].paymentId = payments[0].id;

  // The practice student has finished weeks 1–3 and started week 4.
  const progress: Progress[] = [];
  for (const l of lessons.filter((x) => x.cohortId === cohort.id)) {
    const wi = Number(l.weekId.split('-w')[1]);
    if (wi <= 3) progress.push({ id: `${me.id}:${l.id}`, studentId: me.id, lessonId: l.id, positionSec: 60, watchedSec: 60, completedAt: iso(new Date(now.getTime() - (5 - wi) * 86_400_000)), lastOpenedAt: iso(new Date(now.getTime() - (5 - wi) * 86_400_000)) });
    if (l.id === `${cohort.id}-w4-l1`) progress.push({ id: `${me.id}:${l.id}`, studentId: me.id, lessonId: l.id, positionSec: 23, watchedSec: 23, completedAt: null, lastOpenedAt: iso(new Date(now.getTime() - 3_600_000)) });
    others.forEach((o, k) => { if (wi <= 3 - (k % 3)) progress.push({ id: `${o.id}:${l.id}`, studentId: o.id, lessonId: l.id, positionSec: 60, watchedSec: 60, completedAt: iso(now), lastOpenedAt: iso(now) }); });
  }

  const sub = (a: string, s: Person, status: Submission['status'], fb: string | null, link: string): Submission => ({
    id: id(), assignmentId: a, studentId: s.id, version: 1, fileMediaId: null, fileName: null, link, text: null,
    submittedAt: iso(new Date(now.getTime() - 9 * 86_400_000)), status, feedback: fb ? { html: `<p>${fb}</p>`, by: owner.id, at: iso(new Date(now.getTime() - 7 * 86_400_000)) } : null, staffNote: '',
  });
  const submissions: Submission[] = [
    sub('assignment-2', me, 'complete', 'Lovely clear vision board. Your goal for month two is specific and measurable. Keep it where you can see it every day.', 'https://docs.google.com/document/d/sample-vision-board'),
    sub('assignment-3', me, 'needs_revision', 'Good start. Your email sample buries the request at the end. Move the ask into the first two lines and resubmit.', 'https://docs.google.com/document/d/sample-content-samples'),
    sub('assignment-2', others[0], 'submitted', null, 'https://docs.google.com/document/d/sample-chidinma'),
    sub('assignment-2', others[1], 'submitted', null, 'https://docs.google.com/document/d/sample-bolaji'),
    sub('assignment-3', others[2], 'submitted', null, 'https://docs.google.com/document/d/sample-amaka'),
  ];

  const t1: Thread = { id: id(), cohortId: cohort.id, lessonId: `${cohort.id}-w4-l2`, authorId: others[0].id, title: 'AIDA or PAS for a product launch?', body: 'For a brand-new product with no reviews yet, which formula works better? (Sample post)', pinned: false, resolved: true, hidden: false, createdAt: iso(new Date(now.getTime() - 2 * 86_400_000)), lastActivityAt: iso(new Date(now.getTime() - 86_400_000)) };
  const t2: Thread = { id: id(), cohortId: cohort.id, lessonId: null, authorId: owner.id, title: 'Introduce yourself here', body: 'Tell the class your name, where you are, and one goal for this programme. (Sample post)', pinned: true, resolved: false, hidden: false, createdAt: iso(new Date(now.getTime() - 25 * 86_400_000)), lastActivityAt: iso(new Date(now.getTime() - 20 * 86_400_000)) };
  const threads = [t2, t1];
  const replies: Reply[] = [
    { id: id(), threadId: t1.id, authorId: owner.id, body: 'PAS is usually stronger when people don’t know you yet: name the pain clearly first. Try both and compare. (Sample reply)', hidden: false, createdAt: iso(new Date(now.getTime() - 86_400_000)) },
    { id: id(), threadId: t2.id, authorId: me.id, body: 'I’m Tolu from Ibadan. My goal is to land my first paid social media client. (Sample reply)', hidden: false, createdAt: iso(new Date(now.getTime() - 24 * 86_400_000)) },
    { id: id(), threadId: t2.id, authorId: others[1].id, body: 'Bolaji here, Lagos. I want to write with more confidence. (Sample reply)', hidden: false, createdAt: iso(new Date(now.getTime() - 23 * 86_400_000)) },
  ];
  const chat: ChatMessage[] = [
    { id: id(), channel: `class:${cohort.id}`, authorId: owner.id, body: 'Good morning everyone. Week 4 is open: copywriting! (Sample message)', createdAt: iso(new Date(now.getTime() - 3 * 86_400_000)), hidden: false },
    { id: id(), channel: `class:${cohort.id}`, authorId: others[3].id, body: 'Thank you ma, starting now. (Sample message)', createdAt: iso(new Date(now.getTime() - 3 * 86_400_000 + 600_000)), hidden: false },
    { id: id(), channel: `dm:${cohort.id}:${me.id}`, authorId: owner.id, body: 'Hi Tolu, well done on your vision board. How are you finding the pace so far? (Sample message)', createdAt: iso(new Date(now.getTime() - 2 * 86_400_000)), hidden: false },
  ];
  const announcements: Announcement[] = [
    { id: id(), cohortId: cohort.id, title: 'Week 4 is open', body: 'This week is all about copywriting. Watch both lessons, then start your writing assignment, due on Sunday. (Sample announcement)', authorId: owner.id, pinned: true, createdAt: iso(new Date(now.getTime() - 3 * 86_400_000)) },
    { id: id(), cohortId: cohort.id, title: 'Welcome to the cohort', body: 'Welcome! Start with the welcome lesson and introduce yourself on the discussion board. (Sample announcement)', authorId: owner.id, pinned: false, createdAt: iso(new Date(now.getTime() - 24 * 86_400_000)) },
  ];
  const notifications: Notification[] = [
    { id: id(), personId: me.id, kind: 'lesson', title: 'Week 4 is open', body: 'Introduction to copywriting', link: '/learn/course', createdAt: iso(new Date(now.getTime() - 3 * 86_400_000)), readAt: null },
    { id: id(), personId: me.id, kind: 'feedback', title: 'Feedback on “Read and respond to content writing samples”', body: 'Esther asked for a small revision.', link: '/learn/assignments/assignment-3', createdAt: iso(new Date(now.getTime() - 7 * 86_400_000)), readAt: null },
    { id: id(), personId: me.id, kind: 'message', title: 'New message from Esther', body: 'Hi Tolu, well done on your vision board…', link: '/learn/messages?c=dm', createdAt: iso(new Date(now.getTime() - 2 * 86_400_000)), readAt: null },
  ];
  const prompts: Prompt[] = SYLLABUS.map((_w, i) => ({ id: `prompt-${i + 1}`, cohortId: cohort.id, weekIndex: i + 1, text: [
    'Describe the person you want to become by the end of this programme, in 150 words.',
    'Write about a piece of writing that changed how you think. What made it work?',
    'Rewrite a confusing email you received recently so the ask is clear in the first line.',
    'Write a 50-word product description for something on your desk.',
    'What is one thing you want your audience to believe about you? Write a post that shows it.',
    'Tell a true story from your week in under 200 words.',
    'Describe a place you know well using all five senses.',
    'Write the bio you want on your profile a year from now.',
    'What does success look like for you, in your own words?',
    'Explain one thing you’re good at as a three-step “how to”.',
    'Write a pitch to a dream client in five sentences.',
    'Write a letter to the student you were on week one.',
  ][i] ?? 'Write freely for ten minutes.', createdAt: iso(now) }));
  const drafts: Draft[] = [{ id: id(), studentId: me.id, promptId: 'prompt-1', title: 'Who I am becoming', html: '<p>By the end of this programme I will be a confident writer who… (sample draft)</p>', wordCount: 13, updatedAt: iso(new Date(now.getTime() - 20 * 86_400_000)), createdAt: iso(new Date(now.getTime() - 20 * 86_400_000)) }];

  const workbook: Workbook = {
    title: 'Your Complete Social Media Strategy Guide', author: 'Esther Marcus',
    note: 'Sample chapters. Esther’s full workbook replaces these.', allowDownload: false,
    chapters: [
      { id: 'ch-1', order: 1, title: 'Before you post: know why', html: `${SAMPLE_NOTE}<p>Every strong social media plan starts with a reason. Write down what the brand wants people to think, feel and do after seeing its content.</p><h3>Exercise</h3><p>Finish this sentence for a brand you admire: “People follow this brand because…”</p>` },
      { id: 'ch-2', order: 2, title: 'Know who you are speaking to', html: `${SAMPLE_NOTE}<p>Describe your audience as one real person: their day, their worries and what would make them stop scrolling.</p>` },
      { id: 'ch-3', order: 3, title: 'Plan a month of content', html: `${SAMPLE_NOTE}<p>Group your ideas into three or four themes, then plan how often each one appears so your page feels consistent.</p>` },
      { id: 'ch-4', order: 4, title: 'Measure what matters', html: `${SAMPLE_NOTE}<p>Pick one or two numbers that match the goal: saves and shares for awareness, messages and link clicks for sales.</p>` },
    ],
  };

  await Promise.all([
    awrite('people', people), awrite('programmes', [PROGRAMME]), awrite('cohorts', [cohort, next]), awrite('weeks', weeks),
    awrite('lessons', lessons), awrite('media', []), awrite('workbook', workbook), awrite('readingPositions', []),
    awrite('assignments', assignments), awrite('submissions', submissions), awrite('enrolments', enrolments),
    awrite('payments', payments), awrite('progress', progress), awrite('notes', []), awrite('threads', threads),
    awrite('replies', replies), awrite('chat', chat), awrite('chatReads', []), awrite('announcements', announcements),
    awrite('notifications', notifications), awrite('prompts', prompts), awrite('drafts', drafts), awrite('certificates', []),
    awrite('focus', []), awrite('site', structuredClone(DEFAULT_SITE)), awrite('audit', []),
  ]);
  await awrite('meta', { seededAt: iso(now), version: SEED_VERSION });
}

/** Sample student stories: two on the class feed and one waiting for Esther. Never featured publicly. */
async function seedStories(): Promise<void> {
  const people = await aread('people');
  const by = (email: string) => people.find((p) => p.email === email);
  const a = by('chidinma@sample.academy'); const b = by('bolaji@sample.academy'); const c = by('amaka@sample.academy');
  if (!a || !b || !c) return;
  const day = 86_400_000; const t = Date.now();
  const iso = (ms: number) => new Date(ms).toISOString();
  const mk = (author: typeof a, n: number, title: string, html: string, status: 'published' | 'pending', applause: string[]) => ({
    id: `story-sample-${n}`, cohortId: 'cohort-current', authorId: author.id, title, slug: `sample-story-${n}`, html: `<p><em>Sample post.</em></p>${html}`, coverMediaId: null,
    status, reviewNote: '', allowPublic: false, featured: false, publicName: 'first' as const, applause, submittedAt: iso(t - (6 - n) * day),
    publishedAt: status === 'published' ? iso(t - (5 - n) * day) : null, reviewedBy: null, createdAt: iso(t - (7 - n) * day), updatedAt: iso(t - (6 - n) * day),
  });
  await awrite('stories', [
    mk(a, 1, 'What changed when I stopped posting every day', '<p>For two years I posted something every single day for my small food business. I was tired and the numbers barely moved.</p><p>In week 2 we learned to start with why. I cut back to three planned posts a week, each with one clear purpose. Fewer posts, but people now save and share them.</p><p>My one tip: write the purpose of a post in one sentence before you design anything.</p>', 'published', [b.id, c.id]),
    mk(b, 2, 'Writing my first caption without fear', '<p>I used to rewrite one caption for an hour. This week I tried the simple formula from the lesson: hook, story, call to action.</p><p>My first try was not perfect, but I posted it, and two people sent me a message asking for prices. That was the first time a caption did any work for me.</p>', 'published', [a.id]),
    mk(c, 3, 'My vision board, one month later', '<p>When we made vision boards in week 1, I put “speak at a youth event” in the middle. Last week I was invited to share at my church youth fellowship.</p><p>Writing goals down where I see them every morning made me act on them. I am sharing this so it encourages someone else in the class.</p>', 'pending', []),
  ]);
  await awrite('storyComments', [{ id: 'story-sample-c1', postId: 'story-sample-1', authorId: b.id, body: 'This is so true. I am trying three posts a week from Monday. (Sample comment)', hidden: false, createdAt: iso(t - 3 * day) }]);
}
