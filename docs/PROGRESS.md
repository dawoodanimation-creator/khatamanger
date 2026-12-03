# Khata Manager — Autonomous Run Progress (Reordered)

## New Execution Order
- A. Step 8 — Invoices (`/invoices`, `/invoices/:invoiceId`, `/sales/:saleId/receipt`)
- B. Step 4 — Side drawer (hamburger) built with kit `Sheet`
- C. Step 5 — Stock Entry (`/stock/entry`, `/stock/movements`)
- D. Step 6 — Fast barcode scan mode in New Sale
- E. Step 7 — Sale/Purchase CTAs, sales UX, purchases, returns
- F. Step 3 — Onboarding wizard
- G. Step 9 — Accounting wiring + Supabase migrations
- H. Resume Step 1B.4–1B.11, Steps 2, 10, 11, 12

## Current Step
- **Active:** Step 12 — Final verification & report
- **Next:** None

## Completed Items

## Completed Items
- `e9a3402`: Step 0 — Netlify CSP / Service Worker
- `3ad235d`, `eb95a80`, `2ce00e6`: Step 1 — UI kit foundation + dual `@config`
- `6d2aa73`: Step 1B.1 — `PageLoading` -> `Card` + `Skeleton`
- `7e6f7a7`, `be04d74`: Step 1B.2 — `Modal` / `BottomSheet` -> `Dialog` / `Drawer`
- `b9945ce`: Step 1B.3 — `SyncStatusPill` -> `Badge`
- `07bfb58`, `2993c96`, `3c4e119`, `3093764`: Route-level lazy loading + SW precache + offline fix
- `b251cbf`: A. Step 8 — Invoices (`/invoices`, `/invoices/:invoiceId`, `/sales/:saleId/receipt`, sequential `INV-YYYY-NNNN`)
- `9f04037`: B. Step 4 — Side drawer (`SideDrawer.tsx` + `Header.tsx`)
- `3580dfa`: C. Step 5 — Stock Entry (`/stock/entry`, `/stock/movements`, `applyStockEntryBatch`)
- `af569d7`: Fix Round (pre-Step 6) — Atomic `invoiceNumber`, typed `"VOID"` confirm, Stock Entry Reason/Supplier/Pay/Bill Photo/10-min Undo + `reverseStockBatch`, `SideDrawer` `<Link>` + i18n keys
- `f2797b7`: D. Step 6 — Fast barcode scan mode (`InlineBarcodeScanner.tsx`), hold/resume bills, quick cash + change due in `NewSale.tsx`
- `1a9581a`: E. Step 7 — Sale/Purchase CTAs on Home & SideDrawer, Purchases (`/purchases/new`), Suppliers ledger (`/suppliers`), `recordPurchase` & `recordSupplierPayment`
- `c0b25b4`: F. Step 3 — 3-screen Onboarding wizard (`Onboarding.tsx` migrated to UI kit, `+92` phone prefix, business type chips)
- `8edfe98`: G. Step 9 — Accounting wiring (purchases + supplier payments auto-posted in `convertLedgerToJournal`, `/accounting-reports` in `DesktopSidebar`, `schemaVersion: 6`, `supabase/migrations/20261203000001_init_khata_accounting.sql`, `.env.example`)
- `4c7bbab`: Sheet `tw-` prefix fix
- `9abe01a`: Step 1B.4 — `PinLockScreen` + `MoreMenu` migrated to UI kit
- `1fbd0e8`: Step 1B.5 — `Home`, `CustomersDesktopTable`, `DesktopDashboard` migrated to UI kit + deduped Home `"New sale"` CTA
- `cc431b2`: Step 1B.6 — `CustomerForm`, `CustomerDetail`, `TransactionForm`, `MissingCustomer` migrated to UI kit
- `555e533`: Step 1B.7 — `ExpensesHome`, `ExpenseForm`, `ExpenseCategoriesSettings` migrated to UI kit
- `c35712d`: Step 1B.8 — `Items`, `ItemsDesktopTable`, `ProductForm`, `ProductDetail`, `StockEntry`, `BarcodeLabelsPrint`, `BarcodeScannerModal`, `ProductPhotoPicker` migrated to UI kit
- `45f5080`: Step 1B.9 — `NewSale`, `SalesHistory`, `SaleReceiptPrint`, `InvoiceDetail` migrated to UI kit
- `901b088`: Step 1B.10 — `AccountingReports`, `Backup`, `Settings`, `DemoBanner`, `ReviewControls` migrated to UI kit
- `e72b168`: Step 1B.11 — Removed 217 lines of dead legacy CSS from `src/styles.css` (`3932` -> `3716` lines; 0 `button-primary`/`button-secondary` remaining)
- `d2ac0c6`: Step 7 gaps — Sale returns with restock/khata reduction/Credit Note on `InvoiceDetail`, `/sales` search/filters/bills count, 3-step checkout in `NewSale`, `/activity` history screen
- `f91f2be`: Step 9 gaps — Auto-post stock adjustments & sale returns in `localLedger.ts`, demo accounting test, `SyncStatusPill` & conditional Supabase auth UI in `Settings.tsx`
- Step 2/10/11/12 — Rewrote `docs/UX_AUDIT.md` with real `J1`–`J22` metrics + 5 Step 11 A/B comparisons, final verification suite
