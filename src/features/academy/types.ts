// Academy domain types. The practice store (store.ts) and the future Supabase
// schema share this contract, so pages never change when the backend does.

export type ID = string;
export type ISO = string; // UTC ISO-8601

export type StaffRole = 'owner' | 'admin' | 'assistant' | 'tutor';
export type Role = StaffRole | 'student';

export interface Preferences {
  dataSaver: boolean;
  reducedMotion: boolean;
  /** Which notifications the person wants inside the site. */
  notify: { lessons: boolean; deadlines: boolean; feedback: boolean; announcements: boolean; community: boolean };
  quietHours: boolean;
  focusMinutes: number;
  breakMinutes: number;
}

export interface Person {
  id: ID;
  email: string;
  name: string;
  role: Role;
  /** Short line shown on profiles and tutor cards. */
  headline: string;
  bio: string;
  photoMediaId: ID | null;
  phone: string;
  goals: string[];
  preferences: Preferences;
  onboardedAt: ISO | null;
  createdAt: ISO;
  disabled: boolean;
  salt: string;
  hash: string;
}
/** A person as the rest of the app sees them: never the password fields. */
export type PublicPerson = Omit<Person, 'salt' | 'hash'>;

export interface Course { code: string; title: string; summary: string; tutor: string }

export interface Programme {
  id: ID;
  title: string;
  tagline: string;
  description: string;
  outcomes: string[];
  courses: Course[];
}

export type CohortStatus = 'draft' | 'open' | 'active' | 'completed' | 'archived';
export interface Cohort {
  id: ID;
  programmeId: ID;
  name: string;
  /** Lagos calendar dates, YYYY-MM-DD. Access opens at 00:00 and ends at 23:59 Lagos time. */
  startDate: string;
  endDate: string;
  enrolOpen: boolean;
  capacity: number;
  priceNGN: number;
  priceUSD: number | null;
  status: CohortStatus;
  /** Hour of the day (Lagos) each week opens, 0–23. */
  releaseHour: number;
  createdAt: ISO;
}

export interface Week {
  id: ID;
  cohortId: ID;
  index: number; // 1-based
  title: string;
  summary: string;
  courseCode: string;
  /** Overrides the automatic weekly date when set (ISO instant). */
  releaseOverride: ISO | null;
  hidden: boolean;
  workDue: string;
}

export interface LinkItem { label: string; url: string }
export interface Resource { mediaId: ID; label: string }

export interface Lesson {
  id: ID;
  cohortId: ID;
  weekId: ID;
  order: number;
  title: string;
  summary: string;
  objectives: string[];
  videoMediaId: ID | null;
  audioMediaId: ID | null;
  /** Static sample files bundled with the site (practice mode only). */
  videoUrl: string | null;
  audioUrl: string | null;
  durationSec: number;
  materialsHtml: string;
  caseScenarioHtml: string;
  links: LinkItem[];
  resources: Resource[];
  transcript: string;
  status: 'draft' | 'published';
  hidden: boolean;
  updatedAt: ISO;
}

export interface MediaItem {
  id: ID;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  kind: 'video' | 'audio' | 'document' | 'image' | 'other';
  ownerId: ID;
  /** Lesson media is private to enrolled students; submissions to the student and staff. */
  scope: 'lesson' | 'submission' | 'public' | 'workbook' | 'story';
  createdAt: ISO;
}

export interface WorkbookChapter { id: ID; order: number; title: string; html: string }
export interface Workbook { title: string; author: string; note: string; allowDownload: boolean; chapters: WorkbookChapter[] }

export interface Assignment {
  id: ID;
  cohortId: ID;
  weekId: ID | null;
  title: string;
  instructionsHtml: string;
  dueAt: ISO;
  acceptFile: boolean;
  acceptLink: boolean;
  acceptText: boolean;
  /** When on, classmates can read each other's submissions (never the feedback). */
  shareWithClass: boolean;
  allowResubmit: boolean;
  requiredForCertificate: boolean;
  /** Group work: one hand-in per group, shared by every member, with a group chat. */
  groupWork?: boolean;
  createdAt: ISO;
}

/** A group of students working together on one group assignment. */
export interface Group { id: ID; cohortId: ID; assignmentId: ID; name: string; memberIds: ID[]; createdAt: ISO }

export type SubmissionStatus = 'submitted' | 'needs_revision' | 'complete';
export interface Submission {
  id: ID;
  assignmentId: ID;
  studentId: ID;
  version: number;
  fileMediaId: ID | null;
  fileName: string | null;
  link: string | null;
  text: string | null;
  submittedAt: ISO;
  status: SubmissionStatus;
  feedback: { html: string; by: ID; at: ISO } | null;
  /** Staff-only note, never shown to the student. */
  staffNote: string;
  /** Set for group work: the hand-in belongs to everyone in this group. */
  groupId?: ID | null;
}

export type EnrolmentStatus = 'pending_payment' | 'active' | 'revoked';
export interface Enrolment {
  id: ID;
  cohortId: ID;
  studentId: ID;
  status: EnrolmentStatus;
  source: 'payment' | 'manual';
  paymentId: ID | null;
  note: string;
  enrolledBy: ID | null;
  createdAt: ISO;
  revokedAt: ISO | null;
}

export type PaymentStatus = 'pending' | 'success' | 'failed' | 'refunded';
export interface Payment {
  id: ID;
  cohortId: ID;
  studentId: ID;
  provider: 'practice' | 'paystack' | 'flutterwave';
  reference: string;
  amount: number;
  currency: 'NGN' | 'USD';
  status: PaymentStatus;
  createdAt: ISO;
  verifiedAt: ISO | null;
}

export interface Progress {
  id: ID; // `${studentId}:${lessonId}`
  studentId: ID;
  lessonId: ID;
  positionSec: number;
  /** Seconds actually played (not seeking), an encouragement signal, not proof of attention. */
  watchedSec: number;
  completedAt: ISO | null;
  lastOpenedAt: ISO;
}

export interface Bookmark { id: ID; atSec: number; label: string }
export interface Note { id: ID; studentId: ID; lessonId: ID; text: string; bookmarks: Bookmark[]; updatedAt: ISO }

export interface Thread {
  id: ID;
  cohortId: ID;
  lessonId: ID | null;
  authorId: ID;
  title: string;
  body: string;
  pinned: boolean;
  resolved: boolean;
  hidden: boolean;
  createdAt: ISO;
  lastActivityAt: ISO;
}
export interface Reply { id: ID; threadId: ID; authorId: ID; body: string; hidden: boolean; createdAt: ISO }

/** `class:<cohortId>` for the group chat, `dm:<cohortId>:<studentId>` for private mentoring. */
export interface ChatMessage { id: ID; channel: string; authorId: ID; body: string; createdAt: ISO; hidden: boolean }
export interface ChatRead { id: ID; personId: ID; channel: string; lastReadAt: ISO }

export interface Announcement { id: ID; cohortId: ID; title: string; body: string; authorId: ID; pinned: boolean; createdAt: ISO }

export type NotificationKind = 'lesson' | 'deadline' | 'feedback' | 'announcement' | 'community' | 'message' | 'enrolment';
export interface Notification { id: ID; personId: ID; kind: NotificationKind; title: string; body: string; link: string; createdAt: ISO; readAt: ISO | null }

export interface Prompt { id: ID; cohortId: ID; weekIndex: number; text: string; createdAt: ISO }
export interface Draft { id: ID; studentId: ID; promptId: ID | null; title: string; html: string; wordCount: number; updatedAt: ISO; createdAt: ISO }

export interface Certificate { id: ID; cohortId: ID; studentId: ID; code: string; issuedAt: ISO; issuedBy: ID; revokedAt: ISO | null }

export interface FocusSession { id: ID; studentId: ID; minutes: number; endedAt: ISO }

export interface FAQ { q: string; a: string }
export interface TutorCard { name: string; role: string; bio: string; photoMediaId: ID | null }
/** Everything on the public academy pages that Esther can edit herself. */
export interface SiteContent {
  heroEyebrow: string;
  heroTitle: string;
  heroText: string;
  heroImageMediaId: ID | null;
  promise: string;
  pillars: { title: string; text: string }[];
  founderStory: string;
  tutors: TutorCard[];
  faqs: FAQ[];
  contactEmail: string;
  contactWhatsApp: string;
  contactNote: string;
  certificateRules: string;
  /** Assistant permissions Esther can switch on or off. */
  assistantCan: { reviewAssignments: boolean; moderate: boolean; message: boolean; enrolStudents: boolean; editLessons: boolean; announce: boolean };
}

export interface AuditEvent { id: ID; at: ISO; actorId: ID; action: string; target: string }

/**
 * One entry in Esther's answer library. Built from her own replies (and FAQs).
 * Students never see suggestions; only staff do, and staff decide what is sent.
 */
export interface AnswerEntry {
  id: ID;
  question: string;
  answer: string;
  topic: string;
  /** Times staff used this suggestion (as is or edited). */
  uses: number;
  /** Times staff saw it suggested and dismissed it as wrong. */
  dismissals: number;
  /** How many separate student questions this entry has matched or been saved from. */
  askedCount: number;
  createdBy: ID;
  createdAt: ISO;
  updatedAt: ISO;
}

/** A live class on Google Meet, Zoom or similar. Esther pastes the link; nobody signs in here. */
export interface LiveSession {
  id: ID;
  cohortId: ID;
  title: string;
  description: string;
  startsAt: ISO;
  durationMin: number;
  joinUrl: string;
  recordingUrl: string | null;
  createdBy: ID;
  createdAt: ISO;
}

/**
 * A student's post in "Student stories". Esther reviews every post first.
 * Approved posts appear on the class feed; with the student's consent she can
 * also feature one on the public website.
 */
export type StoryStatus = 'draft' | 'pending' | 'changes' | 'published' | 'declined';
export interface StoryPost {
  id: ID;
  cohortId: ID;
  authorId: ID;
  title: string;
  slug: string;
  html: string;
  coverMediaId: ID | null;
  status: StoryStatus;
  /** Esther's note when she asks for changes or declines. */
  reviewNote: string;
  /** The student agreed that Esther may feature this on the public website. */
  allowPublic: boolean;
  /** Esther chose to feature it publicly (only possible when allowPublic). */
  featured: boolean;
  /** How the author's name appears publicly. */
  publicName: 'full' | 'first';
  applause: ID[];
  submittedAt: ISO | null;
  publishedAt: ISO | null;
  reviewedBy: ID | null;
  createdAt: ISO;
  updatedAt: ISO;
}
export interface StoryComment { id: ID; postId: ID; authorId: ID; body: string; hidden: boolean; createdAt: ISO }
