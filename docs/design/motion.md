# Motion in The Endowed Academy

Motion exists to explain change: something arrived, something finished, something opened. It never decorates for its own sake, never delays a task, and never runs when a person has asked for less motion.

## Tools considered

| Tool | Verdict | Why |
|---|---|---|
| **CSS keyframes and transitions** | **Used** | Zero download cost, which matters for students paying for mobile data. Covers every movement the academy needs. |
| **View Transition API** | **Used, progressive** | A soft cross-fade between pages in browsers that support it. Browsers without it simply skip it. |
| Motion for React (Framer Motion) | Not installed | Around 30–50 KB for effects CSS already handles. Worth revisiting only for drag-and-drop reordering. |
| GSAP | Not installed | Built for timeline-heavy marketing animation. Nothing in the academy needs it. |
| Rive | Not installed | Good for interactive illustrations, but needs a runtime and designed assets that don't exist yet. A candidate for a future animated certificate or mascot. |
| Lottie | Not installed | Needs After Effects exports and a player. Same verdict as Rive. |

Result: no animation library ships to students.

## Rules

1. Durations stay between 100 and 360 ms; the one celebration runs 900 ms and is decorative.
2. One easing for entrances: `cubic-bezier(0.2, 0.7, 0.2, 1)` (fast start, gentle settle). `ease-out` for fades.
3. Lists stagger by 40 ms per item, capped at 200 ms, so long lists never feel slow.
4. Nothing animates layout properties; only `opacity` and `transform`.
5. **Reduced motion** is honoured two ways: the device setting (`prefers-reduced-motion`) and the student's own "Reduce motion" switch in Settings (sets `data-reduce-motion` on the page). Either one makes every animation instant.
6. Meaning never depends on motion. Every animated state also has text (for example "Lesson complete. Well done.").

## Catalogue

| Name | Class | Purpose | Trigger | Duration | Easing | Interruption | Reduced motion |
|---|---|---|---|---|---|---|---|
| Fade up | `.motion-fade-up` | New content arriving (feedback, sections) | Mount | 260 ms | entrance curve | Runs once; unmount cancels | Appears instantly |
| Fade | `.motion-fade` | Tab panels, status lines | Mount / tab change | 200 ms | ease-out | New tab restarts it | Appears instantly |
| Scale in | `.motion-scale-in` | Confirmations: lesson complete, receipt | Mount | 200 ms | entrance curve | Runs once | Appears instantly |
| Sheet | `.motion-sheet` | Phone "More" menu rising | Open | 260 ms | entrance curve | Close removes at once; Escape and backdrop close | Appears instantly |
| Drawer | `.motion-drawer` | Lesson list and desk menu on small screens | Open | 240 ms | entrance curve | Close removes at once | Appears instantly |
| Stagger | `.motion-stagger` | Card lists settling in order | Mount | 280 ms + 40 ms/item (max 200 ms) | entrance curve | Data refreshes don't replay it | All appear together |
| Press | `.press` | Tactile button feedback | `:active` | 100 ms | ease-out | Releases with pointer | No scale |
| Lift | `.lift` | Hover affordance on clickable cards | `:hover` | 180 ms | entrance curve | Reverses on leave | No movement |
| Celebrate | `Celebrate` / `.confetti-piece` | Finishing a lesson, enrolling, paying | Success state | 900 ms | ease-out | Pointer-events none; navigation removes it | Not shown |
| Progress | bar and ring transitions | Progress filling to a new value | Value change | 500 ms | ease-out | Retargets to latest value | Jumps to value |
| Page change | `::view-transition-*` | Soft cross-fade between pages | Navigation (supported browsers) | 120 / 180 ms | ease-out | Browser-managed | Off |
| Hero orbit / thread | `.hero-orbit`, `.hero-thread` | Slow ambient ring and gold thread on the home page | Page load | 60 s loop / 1.4 s | linear / ease-out | Decorative only | Static |

## Motion laboratory

In development, open `/dev/motion` to replay every movement above, with a switch to preview reduced motion. The page is excluded from the production build.
