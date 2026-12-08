// Development-only motion laboratory (route /dev/motion, never built into production).
// Every animation in the academy can be replayed here, with and without reduced motion.
import { useState, type ReactNode } from 'react';
import { CheckCircle2, RotateCcw } from 'lucide-react';
import { Celebrate } from '../AuthPages';
import { Card, Pill, ProgressBar, Ring } from '@/features/academy/ui';

const SPECS: { name: string; cls: string; purpose: string; trigger: string; duration: string; easing: string; interrupt: string; reduced: string; demo: (k: number) => ReactNode }[] = [
  { name: 'Fade up', cls: 'motion-fade-up', purpose: 'A new block of content arriving (feedback card, page sections).', trigger: 'Mount', duration: '260ms', easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)', interrupt: 'Runs once; unmounting cancels it.', reduced: 'Appears instantly.', demo: (k) => <Card key={k} className="motion-fade-up p-4">Feedback from Esther</Card> },
  { name: 'Fade', cls: 'motion-fade', purpose: 'Tab panels and status lines changing in place.', trigger: 'Mount / tab change', duration: '200ms', easing: 'ease-out', interrupt: 'A new tab remounts and restarts it.', reduced: 'Appears instantly.', demo: (k) => <p key={k} className="motion-fade rounded bg-paper p-4">Tab content</p> },
  { name: 'Scale in', cls: 'motion-scale-in', purpose: 'Confirmations: lesson complete, receipt, ask form.', trigger: 'Mount', duration: '200ms', easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)', interrupt: 'Runs once.', reduced: 'Appears instantly.', demo: (k) => <Card key={k} className="motion-scale-in border-success/30 bg-success/5 p-4 text-success"><CheckCircle2 className="mr-2 inline h-5 w-5" />Received</Card> },
  { name: 'Sheet', cls: 'motion-sheet', purpose: 'The More menu on phones rising from the bottom bar.', trigger: 'Open', duration: '260ms', easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)', interrupt: 'Closing removes it at once; Escape and the backdrop close it.', reduced: 'Appears instantly.', demo: (k) => <div key={k} className="h-28 overflow-hidden rounded bg-obsidian/10"><div className="motion-sheet mt-8 h-20 rounded-t-xl bg-paper p-3 shadow-cover">More</div></div> },
  { name: 'Drawer', cls: 'motion-drawer', purpose: 'Lesson list and desk menu sliding in on small screens.', trigger: 'Open', duration: '240ms', easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)', interrupt: 'Closing removes it at once.', reduced: 'Appears instantly.', demo: (k) => <div key={k} className="h-24 overflow-hidden rounded bg-obsidian/10"><div className="motion-drawer h-full w-1/2 bg-obsidian p-3 text-ivory">Menu</div></div> },
  { name: 'Stagger', cls: 'motion-stagger', purpose: 'Lists of cards settling in order, capped at 200ms total delay.', trigger: 'Mount', duration: '280ms + 40ms per item (max 200ms)', easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)', interrupt: 'Data refreshes don’t replay it (items keep their keys).', reduced: 'All items appear together.', demo: (k) => <ul key={k} className="motion-stagger grid grid-cols-3 gap-2">{[1, 2, 3, 4, 5, 6].map((i) => <li key={i} className="rounded bg-paper p-3 text-center">{i}</li>)}</ul> },
  { name: 'Press', cls: 'press', purpose: 'Tactile feedback on primary buttons.', trigger: ':active', duration: '100ms', easing: 'ease-out', interrupt: 'Releases with the pointer.', reduced: 'No scale.', demo: (k) => <button key={k} className="btn btn-primary press">Press me</button> },
  { name: 'Lift', cls: 'lift', purpose: 'Hover affordance on clickable cards.', trigger: ':hover', duration: '180ms', easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)', interrupt: 'Reverses on pointer leave.', reduced: 'No movement; border colour only.', demo: (k) => <div key={k} className="lift rounded-lg border border-line bg-paper p-4">Hover this card</div> },
  { name: 'Celebrate', cls: 'confetti-piece', purpose: 'Finishing a lesson, enrolling, paying. Rare by design.', trigger: 'Success state', duration: '900ms', easing: 'ease-out', interrupt: 'Decorative layer, pointer-events none; navigation removes it.', reduced: 'Not shown; the message carries the meaning.', demo: (k) => <div key={k} className="relative h-24 overflow-hidden rounded bg-success/5 p-4"><Celebrate /><span className="font-medium text-success">Lesson complete</span></div> },
  { name: 'Progress', cls: 'transition-[width]', purpose: 'Progress bars and rings filling to a new value.', trigger: 'Value change', duration: '500ms', easing: 'ease-out', interrupt: 'Retargets smoothly to the latest value.', reduced: 'Jumps to the value.', demo: (k) => <div key={k} className="flex items-center gap-4"><Ring value={(k % 4) + 1} max={4} label="Demo" /><ProgressBar value={(k % 4) + 1} max={4} label="Demo" className="flex-1" /></div> },
];

export default function MotionLab() {
  const [k, setK] = useState(0);
  const [reduced, setReduced] = useState(false);
  const toggle = () => { const v = !reduced; setReduced(v); document.documentElement.toggleAttribute('data-reduce-motion', v); setK((x) => x + 1); };
  return (
    <div className="min-h-screen bg-ivory">
      <div className="container-site py-10">
        <Pill tone="dark">Development only</Pill>
        <h1 className="mt-3 font-serif text-4xl">Motion laboratory</h1>
        <p className="mt-2 max-w-2xl text-stone">Each movement used in the academy, with its purpose and rules. The full specification lives in docs/design/motion.md. Everything here is pure CSS: no animation library ships to students.</p>
        <div className="mt-5 flex gap-2"><button className="btn btn-primary" onClick={() => setK((x) => x + 1)}><RotateCcw className="h-4 w-4" /> Replay all</button><button className={`btn ${reduced ? 'btn-dark' : 'btn-outline'}`} aria-pressed={reduced} onClick={toggle}>Reduced motion {reduced ? 'on' : 'off'}</button></div>
        <ul className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-2">
          {SPECS.map((s) => (
            <Card as="li" key={s.name} className="p-5">
              <div className="flex items-center justify-between"><p className="font-serif text-xl">{s.name}</p><code className="text-xs text-stone">.{s.cls}</code></div>
              <div className="my-4 min-h-24">{s.demo(k)}</div>
              <dl className="grid grid-cols-[7rem_1fr] gap-x-3 gap-y-1 text-sm">
                <dt className="text-stone">Purpose</dt><dd>{s.purpose}</dd>
                <dt className="text-stone">Trigger</dt><dd>{s.trigger}</dd>
                <dt className="text-stone">Duration</dt><dd>{s.duration}</dd>
                <dt className="text-stone">Easing</dt><dd><code className="text-xs">{s.easing}</code></dd>
                <dt className="text-stone">Interruption</dt><dd>{s.interrupt}</dd>
                <dt className="text-stone">Reduced</dt><dd>{s.reduced}</dd>
              </dl>
            </Card>
          ))}
        </ul>
      </div>
    </div>
  );
}
