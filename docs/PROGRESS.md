# Khata Manager — Autonomous Run Progress

## Current Step
- **Active:** Step 1 Fix Round (dual `@config` Tailwind setup: `tailwind.legacy.config.ts` + `tailwind.config.ts`, `baseline:diff`, 23-route matrix, `/__kit` axe clean)
- **Next:** Step 1B.1 (Shared primitives)

## Completed Items
- `e9a3402`: Step 0 — Netlify CSP / Service Worker (`src/registerSw.ts`, `scripts/check-no-inline-script.mjs`)
- `3ad235d`: Step 1 — UI kit foundation (`src/components/ui/*`, `docs/DESIGN_SYSTEM.md`, `/__kit`)
- `eb95a80`: Step 1 fix — `tw-` prefix on kit utilities

## Open Issues
- Restore `e9a3402` legacy Tailwind utilities (`.flex`, `.grid`, `.hidden`, `.text-xs`, `.gap-2`, `sm:`, etc.) via `tailwind.legacy.config.ts` + `@config` without colliding with `tw-` kit utilities.
- Fix `/__kit` axe issues (unnamed Combobox/Select trigger, contrast, heading order).

## Decisions Taken
- Use Tailwind 3.4 `@config` directive with two configs: `tailwind.legacy.config.ts` (unprefixed, exact `e9a3402` config) and `tailwind.config.ts` (`prefix: 'tw-'` for `src/components/ui/**` and `KitShowcase.tsx`).
