/**
 * Matching student questions to Esther's past answers.
 *
 * Free and fully local: no AI service, no running cost. It never answers a
 * student by itself. It only ranks suggestions for staff, who choose, edit or
 * dismiss them, and that choice feeds back into the ranking.
 *
 * How it works:
 * 1. Normalise: lower-case, expand everyday short forms ("pls", "u", "abt"),
 *    fold spelling variants and synonyms into one word ("paystack", "paid",
 *    "transfer" → "pay"; "log in", "password" → "signin").
 * 2. Remove filler words and reduce words to a simple stem.
 * 3. Score with TF-IDF cosine similarity over the whole library, plus a bonus
 *    for shared two-word phrases and for being in the same topic.
 * 4. Weight by track record: entries Esther keeps using rise, entries she keeps
 *    dismissing sink, and after repeated dismissals stop being suggested.
 */

const SHORT_FORMS: Record<string, string> = {
  pls: 'please', plz: 'please', pliz: 'please', u: 'you', ur: 'your', r: 'are', abt: 'about', wat: 'what', wht: 'what',
  hw: 'how', wen: 'when', whn: 'when', b4: 'before', '2day': 'today', tmrw: 'tomorrow', tmr: 'tomorrow', tomoro: 'tomorrow',
  cos: 'because', bcos: 'because', bc: 'because', coz: 'because', dont: 'do not', cant: 'can not', cannot: 'can not',
  didnt: 'did not', isnt: 'is not', wont: 'will not', im: 'i am', ive: 'i have', thx: 'thanks', tnx: 'thanks', msg: 'message',
  vid: 'video', vids: 'videos', asgn: 'assignment', assgn: 'assignment', hwk: 'homework', wk: 'week', wks: 'weeks', pwd: 'password',
  acct: 'account', acc: 'account', info: 'information', n: 'and', d: 'the', dey: 'is', abeg: 'please', ma: '', sir: '',
};

/** Words that mean the same thing for matching purposes, folded to one key. */
const SYNONYMS: [string, string[]][] = [
  ['pay', ['pay', 'paid', 'paying', 'payment', 'payments', 'paystack', 'transfer', 'transferred', 'naira', 'fee', 'fees', 'price', 'cost', 'charge', 'charged', 'debit', 'debited', 'refund', 'receipt', 'card']],
  ['signin', ['login', 'log', 'signin', 'sign', 'password', 'account', 'locked', 'reset', 'email']],
  ['video', ['video', 'videos', 'lesson', 'lessons', 'recording', 'recordings', 'watch', 'watching', 'play', 'playing']],
  // Buffering and slow loading are connection problems, so they count with data.
  ['data', ['data', 'mb', 'gb', 'megabyte', 'network', 'internet', 'connection', 'slow', 'audio', 'saver', 'buffer', 'buffering', 'stream', 'loading', 'finishes', 'finish', 'subscription', 'airtime']],
  ['deadline', ['deadline', 'due', 'late', 'extension', 'extend', 'overdue', 'time', 'date']],
  ['submit', ['submit', 'submitted', 'submission', 'hand', 'handin', 'upload', 'uploaded', 'turn', 'send']],
  ['assignment', ['assignment', 'assignments', 'homework', 'task', 'tasks', 'project', 'exercise']],
  ['certificate', ['certificate', 'certificates', 'cert', 'certification', 'graduate', 'complete', 'completion']],
  ['week', ['week', 'weeks', 'module', 'modules', 'unlock', 'locked', 'open', 'opens', 'release', 'available']],
  ['group', ['group', 'groups', 'team', 'teammate', 'teammates', 'partner', 'members']],
  ['live', ['live', 'meeting', 'meet', 'zoom', 'call', 'session', 'class']],
  ['workbook', ['workbook', 'book', 'pdf', 'chapter', 'reading', 'download']],
  ['feedback', ['feedback', 'grade', 'graded', 'mark', 'marked', 'score', 'review', 'reviewed']],
  ['phone', ['phone', 'mobile', 'android', 'iphone', 'app', 'browser', 'laptop']],
];
const SYN = new Map<string, string>();
for (const [key, words] of SYNONYMS) for (const w of words) if (!SYN.has(w)) SYN.set(w, key);

/** Topics used for the cohort report and as a matching bonus. */
export const TOPICS: { key: string; label: string; words: string[] }[] = [
  { key: 'payment', label: 'Payments and fees', words: ['pay'] },
  { key: 'access', label: 'Signing in and access', words: ['signin'] },
  // Data comes before videos: "the video uses my data" is a data problem, so it wins a tie.
  { key: 'data', label: 'Data and connection', words: ['data'] },
  { key: 'video', label: 'Videos and lessons', words: ['video'] },
  { key: 'deadline', label: 'Deadlines and extensions', words: ['deadline'] },
  { key: 'submit', label: 'Handing in work', words: ['submit', 'assignment'] },
  { key: 'feedback', label: 'Feedback and marks', words: ['feedback'] },
  { key: 'certificate', label: 'Certificates', words: ['certificate'] },
  { key: 'schedule', label: 'Weekly schedule', words: ['week'] },
  { key: 'group', label: 'Group work', words: ['group'] },
  { key: 'live', label: 'Live sessions', words: ['live'] },
  { key: 'workbook', label: 'Workbook and reading', words: ['workbook'] },
  { key: 'device', label: 'Phones and devices', words: ['phone'] },
];
export const OTHER_TOPIC = { key: 'other', label: 'Course content and other' };
export const topicLabel = (key: string) => TOPICS.find((t) => t.key === key)?.label ?? OTHER_TOPIC.label;

const STOP = new Set(('a an and are as at be been but by can could do does did for from get got have has had hello hi hey how i if in into is it its just '
  + 'let me my no not of on or our please so some still than thank thanks that the their them then there these they this to too up us '
  + 'very was we were what when where which who why will with would you your yours good morning afternoon evening esther ma am also want need '
  + 'like know one any about again already ok okay yes').split(' '));

function stem(w: string): string {
  if (w.length > 5 && w.endsWith('ing')) return w.slice(0, -3);
  if (w.length > 4 && w.endsWith('ed')) return w.slice(0, -2);
  if (w.length > 3 && w.endsWith('s') && !w.endsWith('ss')) return w.slice(0, -1);
  return w;
}

/** Turns free text into matching tokens. */
export function tokens(text: string): string[] {
  const raw = text.toLowerCase().replace(/[’']/g, '').replace(/hand in|turn in/g, 'handin').replace(/log in|sign in|signin/g, 'login')
    .replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(Boolean);
  const out: string[] = [];
  for (const r of raw) {
    const expanded = SHORT_FORMS[r] ?? r;
    for (const w of expanded.split(' ')) {
      if (!w || STOP.has(w)) continue;
      out.push(SYN.get(w) ?? SYN.get(stem(w)) ?? stem(w));
    }
  }
  return out;
}

export function topicOf(text: string): string {
  const t = tokens(text);
  let best = OTHER_TOPIC.key; let bestHits = 0;
  for (const topic of TOPICS) {
    // Count every mention, so "data … audio" outweighs a single "video".
    const hits = t.filter((w) => topic.words.includes(w)).length;
    if (hits > bestHits) { best = topic.key; bestHits = hits; }
  }
  return best;
}

/** True when a message reads like a question or a request for help, not "thanks". */
export function looksLikeQuestion(text: string): boolean {
  const t = text.trim().toLowerCase();
  if (t.length < 8) return false;
  if (t.includes('?')) return true;
  if (/^(how|what|when|where|why|who|which|can|could|is|are|do|does|did|will|should|may|pls|plz|please|abeg|i can'?t|i cannot|i don'?t|i didn'?t|i haven'?t|i need|help)\b/.test(t)) return true;
  // Requests for help often come without a question mark: "please help", "still locked", "not loading".
  return /\b(help|please|pls|plz|abeg|not working|not loading|not opening|can'?t|cannot|unable|issue|problem|error|stuck|still|locked|wrong|missing|didn'?t|haven'?t|hasn'?t|isn'?t|won'?t)\b/.test(t);
}

const bigrams = (ts: string[]) => new Set(ts.slice(1).map((t, i) => `${ts[i]} ${t}`));

export interface Candidate { id: string; question: string; topic: string; uses: number; dismissals: number }
export interface Match<C> { entry: C; score: number; confidence: 'high' | 'medium' }

/** Track record weight: starts neutral, rises with use, falls with dismissals. */
export function quality(uses: number, dismissals: number): number {
  return (uses + 1.5) / (uses + dismissals + 2);
}

/** Ranks library entries against a student's message. Returns at most `limit` useful matches. */
export function rank<C extends Candidate>(message: string, library: C[], limit = 3): Match<C>[] {
  const q = tokens(message);
  if (!q.length || !library.length) return [];
  const docs = library.map((e) => tokens(e.question));
  const df = new Map<string, number>();
  for (const d of docs) for (const t of new Set(d)) df.set(t, (df.get(t) ?? 0) + 1);
  const N = docs.length;
  const idf = (t: string) => Math.log(1 + (N + 1) / ((df.get(t) ?? 0) + 1));
  const vec = (ts: string[]) => { const m = new Map<string, number>(); for (const t of ts) m.set(t, (m.get(t) ?? 0) + 1); for (const [t, c] of m) m.set(t, (1 + Math.log(c)) * idf(t)); return m; };
  const norm = (m: Map<string, number>) => Math.sqrt([...m.values()].reduce((a, v) => a + v * v, 0)) || 1;
  const qv = vec(q); const qn = norm(qv); const qb = bigrams(q); const qTopic = topicOf(message);
  const out: Match<C>[] = [];
  library.forEach((e, i) => {
    // An entry Esther has dismissed far more than used is retired from suggestions.
    if (e.dismissals >= 3 && e.dismissals > e.uses * 2) return;
    const dv = vec(docs[i]);
    let dot = 0; for (const [t, w] of qv) dot += w * (dv.get(t) ?? 0);
    let score = dot / (qn * norm(dv));
    const db = bigrams(docs[i]);
    if ([...qb].some((b) => db.has(b))) score += 0.08;
    if (qTopic !== OTHER_TOPIC.key && e.topic === qTopic) score += 0.07;
    score *= 0.6 + 0.8 * quality(e.uses, e.dismissals);
    if (score >= 0.32) out.push({ entry: e, score, confidence: score >= 0.6 ? 'high' : 'medium' });
  });
  return out.sort((a, b) => b.score - a.score).slice(0, limit);
}

/** How alike two questions are (0 to 1), used to avoid saving duplicates. */
export function similarity(a: string, b: string): number {
  const ta = new Set(tokens(a)); const tb = new Set(tokens(b));
  if (!ta.size || !tb.size) return 0;
  let inter = 0; for (const t of ta) if (tb.has(t)) inter++;
  return inter / Math.sqrt(ta.size * tb.size);
}
