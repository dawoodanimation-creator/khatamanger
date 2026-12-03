# Khata Manager — Autonomous Run Progress

## Current Step
- **Active:** Step 1B.3 (App chrome: `Header`, `BottomNav`, `MoreMenu`, `ModeSegmentedSwitch`, `DesktopSidebar`, `DemoBanner`, `SyncStatusPill`)
- **Next:** Step 1B.4 (`Onboarding.tsx` and PIN lock screen)

## Completed Items
- `e9a3402`: Step 0 — Netlify CSP / Service Worker (`src/registerSw.ts`, `scripts/check-no-inline-script.mjs`)
- `3ad235d`: Step 1 — UI kit foundation (`src/components/ui/*`, `docs/DESIGN_SYSTEM.md`, `/__kit`)
- `eb95a80`: Step 1 fix — `tw-` prefix on kit utilities
- `2ce00e6`: Step 1 fix — dual `@config` (`tailwind.legacy.config.ts` + `tailwind.config.ts`), `baseline:diff`, `PROGRESS.md`
- `1B.1`: Migrated `PageLoading.tsx` to kit `Card` + `Skeleton` (`6d2aa73`)
- `1B.2`: Migrated `Modal.tsx` and `BottomSheet.tsx` to kit `Dialog` and `Drawer`

## Open Issues
- Restore `e9a3402` legacy Tailwind utilities (`.flex`, `.grid`, `.hidden`, `.text-xs`, `.gap-2`, `sm:`, etc.) via `tailwind.legacy.config.ts` + `@config` without colliding with `tw-` kit utilities.
- Fix `/__kit` axe issues (unnamed Combobox/Select trigger, contrast, heading order).

## Decisions Taken
- Use Tailwind 3.4 `@config` directive with two configs: `tailwind.legacy.config.ts` (unprefixed, exact `e9a3402` config) and `tailwind.config.ts` (`prefix: 'tw-'` for `src/components/ui/**` and `KitShowcase.tsx`).
