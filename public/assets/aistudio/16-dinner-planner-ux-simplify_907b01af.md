# 16 — Dinner Planner UX simplify (focused)

Owner screenshot 1 Jan 2027: "it's too much". Planner is a control panel, not choosing dinners. Keep every function, hide complexity. Do not remove batch cooking, budget, max time, lock, swap, customise, view recipe — reorganise only.

## Current problems

Dietary line + Edit in Settings, Cooking for 2/3/4/5+, Max time Any/30/45, Budget cap input, 5 Dinners/Cupboard tabs, summary box, Re-roll unlocked, then each card 4 big buttons (View recipe/Customise/Lock/Swap). User must configure software before seeing dinner.

## Redesign exactly

- Compact header: "Your dinners" + close. One summary line: "5 dinners · Est. £X · 2 bulk buys" + small Preferences button.
- Preferences collapsed sheet: Cooking for, Max time, Budget cap, dietary (link Settings), leftovers night. Remembered, applied on close, chips show active non-defaults.
- Cards: photo left, date pill, name, time · ingredients. Nothing else competing.
- Tap card = View recipe (photo, ingredients, method, back).
- Card actions small icon row / ⋯ menu: Swap, Lock, Customise. Locked card shows lock badge, Re-roll unlocked stays small text button under summary.
- Tabs only if needed: Dinners | Cupboard Check (n). Sticky bottom: Cancel + Review cupboard (n items) always reachable, counts identical.
- Empty/loading/error states plain, Back/Cancel always work, no partial adds.

## Prove it

Screenshot-width check 360px + 200% text, all functions reachable in ≤2 taps, test count, files changed. Not device-tested until owner confirms.
