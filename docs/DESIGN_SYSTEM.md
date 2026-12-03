# Khata Manager Design System (UI Kit)

## 1. Tokens & Theme Variables
- Source of truth: `src/theme/tokens.ts` mapped into `src/styles/kit.css` (`--background`, `--foreground`, `--primary`, `--primary-foreground`, `--secondary`, `--muted`, `--destructive`, `--border`, `--input`, `--ring`, `--radius`).
- Dark mode uses `[data-theme="dark"]` on `document.documentElement`.
- Tailwind preflight is disabled (`corePlugins: { preflight: false }`) so legacy `src/styles.css` coexists cleanly during Step 1B migration.

## 2. RTL & Urdu Guidelines
- Always use logical CSS properties (`ms-*`, `me-*`, `ps-*`, `pe-*`, `start-*`, `end-*`, `text-start`, `text-end`).
- Keep numeric amounts `dir="ltr"` with `tabular-nums whitespace-nowrap` so `Rs 12,400` never wraps or flips.
- Apply `.kit-urdu-safe` on Urdu Nastaliq text blocks for `line-height: 1.9`.

## 3. Do / Don't
- **Do** keep interactive tap targets `>= 44px` (`min-h-[44px]`).
- **Do** use one primary `Button` per screen.
- **Don't** use `eval` or inline `<script>` tags (strict CSP `script-src 'self'`).

## 4. Legacy-to-Kit Migration Mapping
| Legacy Class / Component | Kit Replacement |
| :--- | :--- |
| `.button`, `.button-primary`, `.button-secondary`, `.button-danger-outline` | `Button` (`variant="default" \| "secondary" \| "destructive" \| "outline"`) |
| `.text-input`, `.field-label`, `.field-error` | `Input`, `Textarea`, `Label`, `FormField`, `AmountInput` |
| `.v3-card` | `Card`, `CardHeader`, `CardContent`, `StatCard` |
| `.filter-chip` | `FilterChip`, `Badge`, `StatusChip` |
| `Modal.tsx` | `Dialog` / `AlertDialog` |
| `BottomSheet.tsx` | `Drawer` (mobile) / `Sheet` (side drawer) |
| `.empty-state-minimal` | `EmptyState` |
