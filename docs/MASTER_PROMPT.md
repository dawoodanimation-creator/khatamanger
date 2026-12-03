# KHATA MANAGER — MASTER PROMPT (Phase K + Phase L)

1. **Step 0**: Fix Netlify CSP / inline SW script (Done: `e9a3402`).
2. **Step 1**: UI kit foundation (Done: `3ad235d`, `eb95a80`, plus dual `@config` fix).
3. **Step 1B**: Full migration of the whole app to the kit, one commit per item:
   - 1B.1 Shared primitives (`Button`, `Input`/`AmountInput`, `Label`/field wrappers, `FilterChip`, `Badge`/`StatusChip`, `EmptyState`, `Skeleton`, `StatCard`)
   - 1B.2 Overlays (`Modal.tsx`, `BottomSheet.tsx` -> `Dialog`/`AlertDialog`/`Drawer`)
   - 1B.3 App chrome (`Header`, `BottomNav`, `MoreMenu`, `ModeSegmentedSwitch`, `DesktopSidebar`, `DemoBanner`, `SyncStatusPill`, toasts)
   - 1B.4 `Onboarding.tsx` and PIN lock screen
   - 1B.5 `Home.tsx`, `CustomerCard.tsx`, `CustomersDesktopTable.tsx`, `DesktopDashboard.tsx`, `SalesExpensesChart.tsx`, `DesktopWorkspaces.tsx`
   - 1B.6 Customer flow (`CustomerForm`, `CustomerDetail`, `TransactionForm`, `StatementPrint`)
   - 1B.7 Expenses (`ExpensesHome`, `ExpenseForm`, `ExpenseReports`, `ExpenseCategoriesSettings`, `ExpenseCategoryIcon`, `BillsModal`, `RecurringRulesModal`)
   - 1B.8 Items/stock (`Items`, `ItemsDesktopTable`, `ProductForm`, `ProductDetail`, `ProductPhotoPicker`, `BarcodeLabelsPrint`)
   - 1B.9 Sales (`NewSale`, `SalesHistory`, `SaleReceiptPrint`)
   - 1B.10 Reports & settings (`MonthlySummary`, `AccountingReports`, `Settings`, `Backup`, `ReviewControls`)
   - 1B.11 Cleanup (remove unused legacy CSS from `src/styles.css`, dead components, ESLint/CI check for legacy classes, update `docs/DESIGN_SYSTEM.md`)
4. **Step 2**: Full journey audit (`J1`–`J22`) -> `docs/UX_AUDIT.md`.
5. **Step 3**: Onboarding ("account creating") wizard.
6. **Step 4**: Side drawer navigation (hamburger).
7. **Step 5**: Stock Entry (`/stock/entry`, `/stock/movements`).
8. **Step 6**: Fast barcode scanning during a sale.
9. **Step 7**: Sale & Purchase CTAs + Sales UX + Purchases + Returns.
10. **Step 8**: Invoices (`/invoices`, `/invoices/:id`, fix `/sales/:saleId/receipt`).
11. **Step 9**: Accounting + sync (`supabase/migrations/*.sql`, `.env.example`, `schemaVersion: 6`, `SyncStatusPill`).
12. **Step 10**: Whole-product UX and behaviour review.
13. **Step 11**: QA (`J1`–`J22` + new flows) and A/B design comparison (`?ab=A|B`).
14. **Step 12**: Final acceptance (`tsc`, `lint`, `build`, `vitest x3`, matrix 12/12, docs, unverified list, P2 backlog).
