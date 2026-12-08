# Khata Manager — UX & Journey Audit (`J1`–`J22` + Step 11 A/B Comparisons)

## Methodology & Honesty Rules
- **Before (`e9a3402`) baseline**: Task tap counts and scripted median durations are taken from `docs/audit-evidence/task-measurements.json` (4x CPU throttle, `360x640`, 3 iterations, `fill()` without human typing delay).
- **After (`main`) measurements**: Taken from `npx vitest run` (37 test files, 167 tests), `qa_5_ab.mjs`, `qa_step6_benchmark.mjs`, `qa_new_routes_matrix.mjs` (96 checks across `360/390/412 × EN/UR × light/dark`), `qa_offline_lazy.mjs` (21 checks), and `npm run baseline:diff` (144 checks).
- Journeys without an automated timing script are explicitly marked **`Not timed in script`**; journeys not exercised end-to-end in a real browser are marked **`Unit/Integration only`** or **`Not verified`**.

## Journey Audit (`J1`–`J22`)
| ID | Journey | Steps & Taps | Before (`e9a3402`) | After (`main`) | Dead Ends / Issues | Severity | Verification Status |
|---|---|---|---|---|---|---|---|
| J1 | First-run 3-screen onboarding (`+92`, business type chips, Skip) | 4 taps (Next, Next, Chip, Finish) or 1 tap (Skip) | 4-screen legacy modal | 3-screen UI kit wizard (`Onboarding.tsx`); not timed in browser | None observed | P2 | **Pass (Vitest)** (`onboarding.test.tsx`) |
| J2 | Load demo data & reset/clear demo data | 2 taps (Load demo -> Confirm) | Not timed | Tested in `App.test.tsx` + Playwright seed | None observed | — | **Pass (Vitest + Playwright)** |
| J3 | Add customer (`+92` phone validation, duplicate check) | 4 taps (Add -> Name/Phone -> Save) | 4 taps, `1026ms` median | Preserved; UI kit buttons (`CustomerForm.tsx`) | None observed | — | **Pass (Vitest)** (`App.test.tsx`) |
| J4 | Record Udhaar (credit) & Payment (vasooli) | 3–4 taps | 4 taps (`1294ms` Home), 3 taps (`940ms` detail) | Preserved; UI kit buttons (`TransactionForm.tsx`) | None observed | — | **Pass (Vitest)** (`App.test.tsx`) |
| J5 | Customer detail, ledger history, reminder, statement print | 3 taps (Detail -> Remind -> Send) | 3 taps, `873ms` median | Preserved; WhatsApp/OS composer not verified | OS WhatsApp handoff unverified | P2 | **Partial (Vitest; OS handoff unverified)** |
| J6 | Home search, status chips, filters BottomSheet | 2 taps (Search + chip) | 2 taps, `430ms` median | Deduped duplicate `"New sale"` CTA in `Home.tsx` | Fixed duplicate CTA (P1 resolved) | — | **Pass (Vitest + Playwright)** |
| J7 | Multi-shop switcher | 2 taps (Header shop -> Switch) | Not timed | Focus trap & Esc verified in `qa_overlays` | None observed | — | **Pass (Playwright overlay check)** |
| J8 | Add/edit product with barcode, SKU, cost/sale, `?barcode=` prefill | 4 taps | Not timed | Tested in `phaseH`/`phaseI` | None observed | — | **Pass (Vitest)** |
| J9 | Barcode labels print sheet (`/items/labels`) | 2 taps (Drawer -> Print labels) | Not timed | Fixed SW precache bug; verified online & offline | Physical print output unverified | P2 | **Pass (Playwright offline/SW; print unverified)** |
| J10 | Stock Entry (In/Out/Adjust, Reason, Supplier, Pay later, 10-min Undo) | 4 taps (`/stock/entry`) | N/A (new in Phase K) | `604ms` load, `0` Axe violations, `minTapPx=22px` | `minTapPx=22px` link/control on page | P2 | **Pass (Vitest + 96-check matrix)** |
| J11 | POS New Sale — search & tile tap (10 items) | 10 search + 10 taps | Not timed | `503ms` (10 items) in `qa_step6_benchmark.mjs` | Slower than continuous scan | P2 | **Pass (Playwright benchmark)** |
| J12 | POS New Sale — continuous inline scan mode (`InlineBarcodeScanner`) | 1 toggle + 10 scans | N/A (single-shot modal reopened 10x) | `286ms` (10 items), `0` Axe violations | Real camera autofocus/torch unverified | P2 | **Pass (Vitest + Playwright; camera unverified)** |
| J13 | Scan mode unknown barcode inline `"Not found: Add product / Search"` | 1 tap (`Add product` or `Search`) | Dead end (error toast only) | Direct link `/items/new?barcode=...` | None observed | — | **Pass (Vitest)** (`scanMode.test.tsx`) |
| J14 | Hold/resume bill & Quick cash (`Exact`, `500`, `1000`, `5000`, `Change due`) | 1–2 taps | N/A (new in Step 6) | Persisted per shop in `localStorage` | None observed | — | **Pass (Vitest)** (`scanMode.test.tsx`) |
| J15 | Atomic sequential invoice numbering (`INV-YYYY-NNNN`) & v5 backfill | Automatic on Complete Sale | Unnumbered / stale-closure risk | Tested 20 rapid sales + v5 backfill | Fixed P1 stale-closure bug | — | **Pass (Vitest)** (`invoiceNumber.test.ts`) |
| J16 | Invoice list, detail, Return (restock + cash/khata + Credit Note), Void (`"VOID"`) | 3–4 taps | Return button missing | Return button + Credit Note + typed `"VOID"` confirm | `58mm`/`80mm` physical printer unverified | P2 | **Pass (Vitest + 96-check matrix; printer unverified)** |
| J17 | New Purchase & Suppliers ledger (`/purchases/new`, `/suppliers`) | 4 taps | N/A (new in Step 7) | Updates `stockQty`, weighted cost, supplier payables | Purchase void/edit deferred to P2 | P2 | **Pass (Vitest + 96-check matrix)** |
| J18 | Expenses home, add/edit expense, category budgets, bills & recurring | 3–4 taps | Not timed | UI kit migrated (`ExpensesHome`, `ExpenseForm`) | None observed | — | **Pass (Vitest)** (`expenses.test.ts`, `phaseD.test.ts`) |
| J19 | Monthly Summary & Double-entry Accounting Reports (`/accounting-reports`) | 2 taps (Drawer -> Accounting) | Trial balance missing stock/returns | Auto-posts sales, purchases, supplier payments, stock adj, returns; non-zero on demo data | None observed | — | **Pass (Vitest)** (`accounting.test.ts`) |
| J20 | JSON Backup export/restore (`schemaVersion: 6`, backwards-compat `1..6`) | 2 taps | `schemaVersion: 5` | Round-trips `purchases` & `supplierPayments` | None observed | — | **Pass (Vitest)** (`backup.test.ts`, `expenses.test.ts`) |
| J21 | Side drawer navigation (`SideDrawer`) & Activity History (`/activity`) | 2 taps (More -> Route) | `SheetContent` missing `tw-` prefixes | Fixed `SheetContent` `tw-` prefixes; `/activity` route added | None observed | — | **Pass (Playwright + 96-check matrix)** |
| J22 | Offline-first PWA service worker (precache all chunks, offline reload) | Automatic | Failed on lazy chunks offline | `21/21` checks passed in `qa_offline_lazy.mjs` | Native PWA install prompt unverified | P2 | **Pass (Playwright offline; install prompt unverified)** |

## Step 11 — 5 A/B Design Comparisons (`qa_5_ab.mjs`, `390x844`)
| Comparison | Taps | Time (ms) | Min Tap (px) | Overflow | Axe Violations | RTL |
|---|---|---|---|---|---|---|
| 1. Drawer vs Bottom More (`/suppliers`) | 2 (Drawer) vs 3+ (Bottom More + scroll) | 427 ms | 44 px | false | 0 | `false`* |
| 2. Action bar vs FAB (Home -> New sale) | 1 | 40 ms | 44 px | false | 0 | true |
| 3. Inline scan strip vs Full-screen (10 items) | 1 toggle + 10 scans | 275 ms | 24 px | false | 0 | true |
| 4. 3-step checkout (`Cart -> Payment -> Done`) | 4 (add, review, continue, complete) | 187 ms | 44 px | false | 0 | true |
| 5. Stock entry page vs Accordion (`/stock/entry`) | 1 page, 1 form | 604 ms | 22 px | false | 0 | true |

\* Note on row 1 `RTL=false`: `qa_5_ab.mjs` navigated to `/suppliers` immediately after clicking `اردو` before async IndexedDB persistence completed; Urdu RTL on `/suppliers` is separately verified in `qa_new_routes_matrix.mjs` (`96/96`, `0` errors).

## Open P2 Backlog
1. Raise `minTapPx` from `22px`/`24px` to `>= 44px` on secondary inline controls in `/stock/entry` and `/sales/new`.
2. Add purchase edit/void workflow and live Supabase background sync conflict-resolution UI (`QuarantineItem` inspector).
3. Verify physical `58mm`/`80mm` Bluetooth thermal printing, live camera barcode autofocus/torch, and native Android/iOS PWA install on hardware devices.

## Phase L — "Premium 2026 Look" Verification (`L0`–`L8`)
- **First-load JS gzip**: `226.41 KB` (`assets/index-CfzXkVMA.js`) — within `256.80 KB` budget.
- **Unit & Integration Tests (`npx vitest run` × 3)**: `38` files, `170` tests passed on all 3 runs (`0` failures).
- **Playwright Offline + SW (`qa_offline_lazy.mjs`)**: `21/21` routes passed (`0` errors), including `/items/labels`, `/sales` offline hard reload, and `abort-reload:/sales`.
- **Playwright New Routes Matrix (`qa_new_routes_matrix.mjs`)**: `96` checks across `360/390/412 × EN/UR × light/dark` + `axe` (`0` errors).
- **Touch Target Check (`qa_sales_44px.mjs`)**: `/sales` `New sale` button `44px`, search input `44px`.
- **Pixel Diff (`docs/design/before/` vs `docs/design/after/`)**:
  - `home_390.png`: `29.71%` (`390x3363` -> `390x3705`, bento KPI tiles, sparkline hero, quick entry, Khata health)
  - `home_1280.png`: `27.63%` (`1280x800`, desktop search bar, expense category donut, top products chart)
  - `sales_new_390.png`: `41.65%` (`390x1824` -> `390x1903`, search+scan bar, category chips, stock badges)
  - `sales_new_1280.png`: `28.42%` (`1280x800`)
  - `summary_390.png`: `24.17%`, `summary_1280.png`: `11.15%`
  - `invoice_detail_390.png`: `13.08%`, `invoice_detail_1280.png`: `6.70%`
  - `items_390.png`: `7.47%`, `items_1280.png`: `5.74%`
  - `customer_detail_390.png`: `2.48%`, `customer_detail_1280.png`: `2.83%`
- **Known Gap**: `qa_phase_j_matrix.mjs` timed out waiting for legacy `locator('dialog')` because `Modal` now renders Radix `[role="dialog"]`; `git push origin main` remains blocked by GitHub `403` credential mismatch (`dawoodusman07-design` vs `dawoodanimation-creator`).
