import { describe, expect, it } from 'vitest';
import { rank, topicOf, looksLikeQuestion, similarity, tokens } from '@/features/academy/matching';

const lib = [
  { id: 'pay', question: 'I paid but I still cannot open my lessons', topic: 'payment', uses: 0, dismissals: 0 },
  { id: 'week', question: 'When does the next week open?', topic: 'schedule', uses: 0, dismissals: 0 },
  { id: 'late', question: 'Can I get an extension on the assignment deadline?', topic: 'deadline', uses: 0, dismissals: 0 },
  { id: 'data', question: 'The video keeps buffering, it uses too much data', topic: 'data', uses: 0, dismissals: 0 },
  { id: 'cert', question: 'How do I get my certificate at the end?', topic: 'certificate', uses: 0, dismissals: 0 },
  { id: 'pwd', question: 'I forgot my password and cannot log in', topic: 'access', uses: 0, dismissals: 0 },
];

describe('question matching', () => {
  it('finds the right answer for differently worded questions', () => {
    const top = (m: string) => rank(m, lib)[0]?.entry.id;
    expect(top('pls ma i have transferred the money via paystack but the course still dey locked')).toBe('pay');
    expect(top('when will week 5 be available?')).toBe('week');
    expect(top('Good evening ma, abeg can u extend the due date for the homework, my network was bad')).toBe('late');
    expect(top('the lesson recording is not loading, my mb is finishing')).toBe('data');
    expect(top('how do I sign in? I can’t remember my pwd')).toBe('pwd');
    expect(top('will we get a certificate after completion')).toBe('cert');
  });

  it('suggests nothing for unrelated messages rather than guessing', () => {
    expect(rank('Thank you so much ma, God bless you', lib)).toEqual([]);
    expect(rank('What colours work best for a bakery brand?', lib)).toEqual([]);
  });

  it('learns from Esther: dismissed answers sink, then stop appearing', () => {
    const msg = 'when does the next week open';
    const tuned = lib.map((e) => (e.id === 'week' ? { ...e, dismissals: 4 } : e));
    expect(rank(msg, tuned).find((m) => m.entry.id === 'week')).toBeUndefined();
    const used = lib.map((e) => (e.id === 'week' ? { ...e, uses: 6 } : e));
    expect(rank(msg, used)[0].score).toBeGreaterThan(rank(msg, lib)[0].score);
  });

  it('sorts messages into topics and spots questions', () => {
    expect(topicOf('My debit card was charged twice')).toBe('payment');
    expect(topicOf('I can’t log in to my account')).toBe('access');
    expect(topicOf('Who is in my group for the campaign?')).toBe('group');
    expect(looksLikeQuestion('Thanks!')).toBe(false);
    expect(looksLikeQuestion('The audio is not working on my phone')).toBe(true);
    expect(similarity('When does week 3 open?', 'when will week three open')).toBeGreaterThan(0.4);
    expect(tokens('Pls hand in')).toContain('submit');
  });
});
