# Khata Manager — UX & Journey Audit (`J1`–`J22` + New Flows)

## Summary
- **Scope**: End-to-end audit across mobile (`360px`, `390px`, `412px`) and desktop (`1280px`), `EN` (`ltr`) and `UR` (`rtl`), `light` and `dark` themes, and offline-first PWA behavior.
- **UI Kit Isolation**: Dual `@config` Tailwind (`tailwind.legacy.config.ts` unprefixed + `tailwind.config.ts` with `prefix: 'tw-'`) eliminates class collisions (`.text-muted`, `.text-input`, `.p-4`) with legacy screens while enabling kit primitives (`Button`, `Input`, `Card`, `Badge`, `Dialog`, `Drawer`, `Sheet`) on all new and migrated surfaces.

## Core Journeys (`J1`–`J22`)
| ID | Journey | Route(s) | Status | Notes / Verification |
|---|---|---|---|---|
| J1 | First-run onboarding (3 screens, `+92` phone, business type chips, Skip) | `/` | Pass | Migrated to UI kit (`Onboarding.tsx`); tested in `onboarding.test.tsx`. |
| J2 | Load demo data & reset/clear demo data | `/`, `/settings` | Pass | Preserves user settings; tested in `App.test.tsx`. |
| J3 | Add customer (`+92` phone validation, duplicate phone check) | `/customers/new` | Pass | Validated in `App.test.tsx` and `baseline:diff`. |
| J4 | Record Udhaar (credit) & Payment (vasooli) | `/customers/:id/entry` | Pass | Updates balance immediately; persists in storage. |
| J5 | Customer detail, ledger history, WhatsApp reminder, statement print | `/customers/:id`, `/customers/:id/statement` | Pass | Verified RTL/LTR and print layout. |
| J6 | Home search, status chips (`All`, `Owed`, `Overdue`, `Settled`), filters sheet | `/` | Pass | Tested in `App.test.tsx` and `qa_new_routes_matrix.mjs`. |
| J7 | Multi-shop switcher (`ShopSwitcherModal`) | `/` | Pass | Verified focus trap, Esc close, and shop isolation. |
| J8 | Add/edit product with barcode, SKU, cost/sale price, low-stock threshold | `/items/new`, `/items/:id/edit` | Pass | Supports `?barcode=` prefill from scan-mode not-found banner. |
| J9 | Barcode labels print sheet | `/items/labels` | Pass | Lazy-loaded; verified online & offline with active SW. |
| J10 | Stock Entry (In / Out / Adjustment, Reason chips, Supplier, Pay later, 10-min Undo) | `/stock/entry`, `/stock/movements` | Pass | `applyStockEntryBatch` + `reverseStockBatch`; 84-check matrix clean. |
| J11 | POS New Sale — search & tile tap | `/sales/new` | Pass | Measured 10 items in `503ms` in Playwright benchmark. |
| J12 | POS New Sale — continuous inline scan mode (`InlineBarcodeScanner`) | `/sales/new` | Pass | Single camera session, `1200ms` dedup, `qty++`, `286ms` for 10 items. |
| J13 | Scan mode unknown barcode inline `"Not found: Add product / Search"` | `/sales/new` | Pass | Links directly to `/items/new?barcode=...`; tested in `scanMode.test.tsx`. |
| J14 | Hold bill & resume bill + Quick cash (`Exact`, `500`, `1000`, `5000`, `Change due`) | `/sales/new` | Pass | Persisted per shop in `localStorage`; tested in `scanMode.test.tsx`. |
| J15 | Atomic sequential invoice numbering (`INV-YYYY-NNNN`) & v5 backfill migration | `/sales/new`, `/invoices` | Pass | Tested with 20 rapid sequential sales in `invoiceNumber.test.ts`. |
| J16 | Invoice list, detail, sticky Share/Print (A4/58mm/80mm)/Return, typed `"VOID"` confirm | `/invoices`, `/invoices/:invoiceId`, `/sales/:saleId/receipt` | Pass | Verified in `phaseK.test.tsx` and 84-check Axe matrix. |
| J17 | New Purchase & Suppliers ledger (payable tracking & supplier payments) | `/purchases/new`, `/suppliers` | Pass | Updates `stockQty`, weighted-avg cost, and supplier payables; `purchase.test.tsx`. |
| J18 | Expenses home, add/edit expense, category budgets, bills & recurring rules | `/expenses`, `/expenses/new`, `/expenses/reports` | Pass | Verified in `expenses.test.ts` and `phaseD.test.ts`. |
| J19 | Monthly Summary & Double-entry Accounting Reports (Trial Balance, P&L, Balance Sheet) | `/summary`, `/accounting-reports` | Pass | Auto-posts sales, purchases, supplier payments, expenses; `accounting.test.ts`. |
| J20 | JSON Backup export/restore (`schemaVersion: 6`, backwards-compatible `1..6`) | `/settings/backup` | Pass | Verified in `backup.test.ts`, `expenses.test.ts`, `App.test.tsx`. |
| J21 | Side drawer navigation (`SideDrawer` Sheet) & Desktop sidebar | All routes | Pass | Real `<Link>` elements, i18n labels, accessible focus & Esc close. |
| J22 | Offline-first PWA service worker (precache all chunks, offline reload & navigation) | All routes | Pass | `qa_offline_lazy.mjs` passed 20/20 online-with-SW & offline checks. |

## Whole-Product Review & P2 Backlog
- **Completed in this cycle**:
  - Eliminated Tailwind class collisions via dual `@config` (`tw-` prefix for UI kit).
  - Route-level `React.lazy()` + `LazyErrorBoundary` + build-time SW precache injection kept first-load JS at `263.82 KB gzip` (0 modulepreloads) while guaranteeing 100% offline route availability.
  - Added atomic `INV-YYYY-NNNN` numbering, typed `"VOID"` guard, continuous scan mode, hold/resume bills, quick-cash change calculation, Stock Entry with 10-min reversal, Purchases & Suppliers ledger, 3-screen onboarding, and double-entry accounting + Supabase SQL migration.
- **P2 Backlog (Deferred / Optional Future Enhancements)**:
  1. Complete `tw-` kit migration of remaining legacy screens (`1B.5`–`1B.11`) and remove residual `src/styles.css` classes once `baseline:diff` snapshots are refreshed.
  2. Multi-line purchase editing / purchase void & return workflow.
  3. Live Supabase background sync conflict-resolution UI (`QuarantineItem` inspector) when `VITE_SUPABASE_URL` is configured.
  4. Thermal ESC/POS Bluetooth direct printing (currently uses browser print CSS for A4 / 58mm / 80mm).
