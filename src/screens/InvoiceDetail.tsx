import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router';
import { Ban, Printer, RotateCcw, Share2 } from 'lucide-react';
import { Header } from '../components/Header';
import { PageLoading } from '../components/PageLoading';
import { useI18n } from '../i18n';
import { useLedger } from '../state/LedgerContext';
import { useUiPrefs } from '../state/UiPrefsContext';
import { formatMoney } from '../utils/numberFormat';
import { localDate } from '../utils/dates';
import { returnableQty, saleReturnedPaisa } from '../models/sale';
import { getActiveShop } from '../utils/shops';
import { getDisplayInvoiceNumber } from '../utils/invoiceNumber';
import { amountInWords } from '../utils/amountInWords';
import {
  ActionBar,
  Badge,
  Button,
  buttonVariants,
  Card,
  CardContent,
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  EmptyState,
  FilterChip,
  Input,
  PageContainer,
} from '@/components/ui';

type PaperSize = 'a4' | '80mm' | '58mm';

function InvoiceBarcodeSvg({ value }: { value: string }) {
  const bars = useMemo(() => {
    const out: number[] = [];
    for (let i = 0; i < value.length; i++) {
      const code = value.charCodeAt(i);
      out.push((code % 3) + 1, ((code >> 2) % 2) + 1, ((code >> 4) % 3) + 1, 1);
    }
    return out;
  }, [value]);

  let x = 2;
  return (
    <svg
      role="img"
      aria-label={`Barcode ${value}`}
      viewBox={`0 0 ${bars.reduce((a, b) => a + b + 1, 4)} 28`}
      className="tw-mx-auto tw-h-8 tw-max-w-[180px]"
    >
      {bars.map((w, idx) => {
        const curX = x;
        x += w + 1;
        return idx % 2 === 0 ? (
          <rect key={idx} x={curX} y={2} width={w} height={22} fill="#111815" />
        ) : null;
      })}
    </svg>
  );
}

export function InvoiceDetail() {
  const { invoiceId, saleId } = useParams();
  const targetId = invoiceId || saleId;
  const { ledger, isHydrated, voidSale, returnSaleItems } = useLedger();
  const { prefs } = useUiPrefs();
  const { t, language } = useI18n();
  const isUrInv = language === 'ur';
  const isUr = language === 'ur';

  const [paperSize, setPaperSize] = useState<PaperSize>('58mm');
  const [confirmVoid, setConfirmVoid] = useState(false);
  const [voidText, setVoidText] = useState('');
  const [returnOpen, setReturnOpen] = useState(false);
  const [returnRestock, setReturnRestock] = useState(true);
  const [returnRefundMethod, setReturnRefundMethod] = useState<'cash' | 'khata'>('cash');
  const [returnReason, setReturnReason] = useState('');
  const [returnQtys, setReturnQtys] = useState<Record<string, string>>({});
  const [returnError, setReturnError] = useState('');

  if (!isHydrated) return <PageLoading backTo="/invoices" />;

  const sales = ledger.sales ?? [];
  const sale = sales.find(s => s.id === targetId);
  if (!sale) {
    return (
      <>
        <Header title={t('saleReceipt')} backTo="/invoices" />
        <PageContainer>
          <EmptyState
            title={t('notFound')}
            action={
              <Link to="/invoices" className={buttonVariants({ variant: 'default' })}>
                {isUr ? 'انوائسز' : 'Invoices'}
              </Link>
            }
          />
        </PageContainer>
      </>
    );
  }

  const shop = (ledger.shops ?? []).find(s => s.id === sale.shopId) || getActiveShop(ledger);
  const profile = shop.profile || ledger.settings.profile;
  const shopName = profile?.shopName?.trim() || shop.name?.trim() || 'My Shop';
  const customer = sale.customerId
    ? ledger.customers.find(c => c.id === sale.customerId)
    : undefined;
  const shopSales = sales.filter(s => s.shopId === sale.shopId);
  const invNumber = getDisplayInvoiceNumber(sale, shopSales);

  const shareText = [
    `${shopName} — ${invNumber}`,
    `${localDate(sale.date, language)}`,
    customer ? `${t('customerLabel')}: ${customer.name}` : '',
    ...sale.lines.map(l => `${l.name} x${l.qty}: ${formatMoney(l.lineTotalPaisa, 'Rs', prefs.numberFormat)}`),
    `${t('totalLabel')}: ${formatMoney(sale.totalPaisa, 'Rs', prefs.numberFormat)}`,
  ]
    .filter(Boolean)
    .join('\n');

  const whatsappUrl = customer?.phone
    ? `https://wa.me/${customer.phone.replace(/[^\d]/g, '')}?text=${encodeURIComponent(shareText)}`
    : `https://wa.me/?text=${encodeURIComponent(shareText)}`;

  const pageCss =
    paperSize === '58mm'
      ? 'size: 58mm auto; margin: 2mm;'
      : paperSize === '80mm'
        ? 'size: 80mm auto; margin: 3mm;'
        : 'size: A4; margin: 14mm;';

  return (
    <>
      <style>{`@media print { @page { ${pageCss} } .print-break-avoid { break-inside: avoid; } }`}</style>

      <div className="no-print">
        <Header
          title={invNumber}
          backTo="/invoices"
          actions={
            <div className="tw-flex tw-items-center tw-gap-1.5">
              <FilterChip active={paperSize === '58mm'} onClick={() => setPaperSize('58mm')}>
                58mm
              </FilterChip>
              <FilterChip active={paperSize === '80mm'} onClick={() => setPaperSize('80mm')}>
                80mm
              </FilterChip>
              <FilterChip active={paperSize === 'a4'} onClick={() => setPaperSize('a4')}>
                A4
              </FilterChip>
            </div>
          }
        />
      </div>

      <PageContainer className="tw-flex tw-flex-col tw-items-center tw-gap-4">
        <Card
          className="tw-relative tw-overflow-hidden tw-bg-white tw-text-[#111815]"
          style={{
            width: paperSize === '58mm' ? '58mm' : paperSize === '80mm' ? '80mm' : '100%',
            maxWidth: paperSize === 'a4' ? '720px' : undefined,
          }}
        >
          <CardContent className="tw-p-3 sm:tw-p-6" style={{ fontSize: paperSize === 'a4' ? '14px' : '12px' }}>
            {!sale.voidedAt && !sale.returnedAt && (sale.returns ?? []).length > 0 && (
              <div className="tw-mb-2 tw-flex tw-flex-col tw-items-center tw-gap-1">
                <Badge variant="secondary">{isUrInv ? 'جزوی واپسی' : 'Partly returned'}</Badge>
                <span className="tw-text-[11px] tw-font-semibold tw-text-slate-700" dir="ltr">
                  {(sale.returns ?? []).map(r => r.creditNoteNumber).join(', ')} · -{formatMoney(saleReturnedPaisa(sale), 'Rs', prefs.numberFormat)}
                </span>
              </div>
            )}
            {(sale.voidedAt || sale.returnedAt) && (
              <div className="tw-mb-2 tw-flex tw-flex-col tw-items-center tw-gap-1">
                <Badge variant="destructive">
                  {sale.voidedAt ? 'VOID' : t('returnedBadge')}
                </Badge>
                {sale.returnCreditNoteNumber && (
                  <span className="tw-text-[11px] tw-font-semibold tw-text-slate-700" dir="ltr">
                    {t('creditNoteLabel')}: {sale.returnCreditNoteNumber}
                    {sale.returnReason ? ` · ${sale.returnReason}` : ''}
                  </span>
                )}
              </div>
            )}

            {paperSize === 'a4' ? (
              <div className="tw-space-y-5" data-testid="invoice-a4">
                <div className="tw-flex tw-items-start tw-justify-between tw-gap-4 tw-border-b-2 tw-border-slate-900 tw-pb-4">
                  <div className="tw-min-w-0">
                    <div className="tw-text-2xl tw-font-extrabold tw-leading-tight">{shopName}</div>
                    {profile?.phone && (
                      <div className="tw-mt-1 tw-text-slate-600" dir="ltr">
                        {profile.phone}
                      </div>
                    )}
                    {profile?.ownerName && <div className="tw-text-slate-600">{profile.ownerName}</div>}
                    {ledger.settings.tax?.registrationNo && (
                      <div className="tw-text-slate-600" dir="ltr">
                        {isUr ? 'این ٹی این' : 'NTN/STRN'}: {ledger.settings.tax.registrationNo}
                      </div>
                    )}
                  </div>
                  <div className="tw-text-end">
                    <div className="tw-text-xl tw-font-bold tw-tracking-wide tw-text-slate-900">
                      {isUr ? 'سیلز انوائس' : 'SALES INVOICE'}
                    </div>
                    <div className="tw-mt-1 tw-text-sm tw-font-semibold" dir="ltr">{invNumber}</div>
                    <div className="tw-text-sm tw-text-slate-600">{localDate(sale.date, language)}</div>
                  </div>
                </div>

                <div className="tw-flex tw-items-start tw-justify-between tw-gap-4">
                  <div>
                    <div className="tw-text-xs tw-font-semibold tw-uppercase tw-tracking-wide tw-text-slate-500">
                      {isUr ? 'بل برائے' : 'Bill to'}
                    </div>
                    <div className="tw-text-base tw-font-semibold">
                      {customer ? customer.name : isUr ? 'کیش سیل (واک ان)' : 'Cash sale (Walk-in)'}
                    </div>
                    {customer?.phone && (
                      <div className="tw-text-slate-600" dir="ltr">
                        {customer.phone}
                      </div>
                    )}
                  </div>
                  <div className="tw-text-end">
                    <div className="tw-text-xs tw-font-semibold tw-uppercase tw-tracking-wide tw-text-slate-500">
                      {isUr ? 'ادائیگی' : 'Payment'}
                    </div>
                    <div className="tw-text-base tw-font-semibold">
                      {sale.khataPaisa > 0
                        ? sale.paidPaisa > 0
                          ? isUr ? 'جزوی ادائیگی' : 'Partially paid'
                          : isUr ? 'ادھار کھاتہ' : 'On account (Khata)'
                        : isUr ? 'ادا شدہ' : 'Paid'}
                    </div>
                  </div>
                </div>

                <table className="tw-w-full tw-border-collapse">
                  <thead>
                    <tr className="tw-bg-slate-900 tw-text-white">
                      <th className="tw-w-10 tw-px-2 tw-py-2 tw-text-start">#</th>
                      <th className="tw-px-2 tw-py-2 tw-text-start">{t('itemName')}</th>
                      <th className="tw-px-2 tw-py-2 tw-text-end">{t('qty')}</th>
                      <th className="tw-px-2 tw-py-2 tw-text-end">{isUr ? 'ریٹ' : 'Rate'}</th>
                      <th className="tw-px-2 tw-py-2 tw-text-end">{isUr ? 'رعایت' : 'Disc.'}</th>
                      <th className="tw-px-2 tw-py-2 tw-text-end">{t('amount')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sale.lines.map((l, i) => (
                      <tr key={l.id} className="print-break-avoid tw-border-b tw-border-slate-200">
                        <td className="tw-px-2 tw-py-2 tw-text-slate-500">{i + 1}</td>
                        <td className="tw-px-2 tw-py-2 tw-break-words">{l.name}</td>
                        <td className="tw-px-2 tw-py-2 tw-text-end tw-tabular-nums tw-whitespace-nowrap" dir="ltr">
                          {l.qty}
                          {l.unit ? ` ${l.unit}` : ''}
                        </td>
                        <td className="tw-px-2 tw-py-2 tw-text-end tw-tabular-nums tw-whitespace-nowrap" dir="ltr">
                          {formatMoney(l.unitPricePaisa, 'Rs', prefs.numberFormat)}
                        </td>
                        <td className="tw-px-2 tw-py-2 tw-text-end tw-tabular-nums tw-whitespace-nowrap" dir="ltr">
                          {l.discountPaisa > 0 ? formatMoney(l.discountPaisa, 'Rs', prefs.numberFormat) : '—'}
                        </td>
                        <td className="tw-px-2 tw-py-2 tw-text-end tw-font-semibold tw-tabular-nums tw-whitespace-nowrap" dir="ltr">
                          {formatMoney(l.lineTotalPaisa, 'Rs', prefs.numberFormat)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                <div className="print-break-avoid tw-flex tw-items-start tw-justify-between tw-gap-6">
                  <div className="tw-max-w-[55%]">
                    <div className="tw-text-xs tw-font-semibold tw-uppercase tw-tracking-wide tw-text-slate-500">
                      {isUr ? 'رقم الفاظ میں' : 'Amount in words'}
                    </div>
                    <div className="tw-mt-1 tw-font-semibold" dir="ltr">{amountInWords(sale.totalPaisa)}</div>
                  </div>
                  <div className="tw-w-64 tw-space-y-1.5 tw-text-sm">
                    <div className="tw-flex tw-justify-between">
                      <span className="tw-text-slate-600">{isUr ? 'ذیلی کل' : 'Sub total'}</span>
                      <span className="tw-tabular-nums" dir="ltr">
                        {formatMoney(sale.lines.reduce((sum, l) => sum + l.lineTotalPaisa, 0), 'Rs', prefs.numberFormat)}
                      </span>
                    </div>
                    {sale.discountPaisa > 0 && (
                      <div className="tw-flex tw-justify-between">
                        <span className="tw-text-slate-600">{t('overallDiscount')}</span>
                        <span className="tw-tabular-nums" dir="ltr">
                          - {formatMoney(sale.discountPaisa, 'Rs', prefs.numberFormat)}
                        </span>
                      </div>
                    )}
                    {(sale.taxPaisa ?? 0) > 0 && (
                      <div className="tw-flex tw-justify-between">
                        <span className="tw-text-slate-600">
                          {isUr ? 'سیلز ٹیکس' : 'Sales tax'}
                          {sale.taxRatePct ? ` ${sale.taxRatePct}%` : ''}
                          {sale.taxMode === 'inclusive' ? (isUr ? ' (قیمت میں شامل)' : ' (included)') : ''}
                        </span>
                        <span className="tw-tabular-nums" dir="ltr">
                          {formatMoney(sale.taxPaisa as number, 'Rs', prefs.numberFormat)}
                        </span>
                      </div>
                    )}
                    <div className="tw-flex tw-justify-between tw-rounded-md tw-bg-slate-900 tw-px-3 tw-py-2 tw-text-base tw-font-extrabold tw-text-white">
                      <span>{t('totalLabel')}</span>
                      <span className="tw-tabular-nums" dir="ltr">
                        {formatMoney(sale.totalPaisa, 'Rs', prefs.numberFormat)}
                      </span>
                    </div>
                    <div className="tw-flex tw-justify-between">
                      <span className="tw-text-slate-600">{isUr ? 'وصول شدہ' : 'Received'}</span>
                      <span className="tw-tabular-nums" dir="ltr">
                        {formatMoney(sale.paidPaisa, 'Rs', prefs.numberFormat)}
                      </span>
                    </div>
                    <div className="tw-flex tw-justify-between tw-font-bold">
                      <span>{isUr ? 'بقایا' : 'Balance'}</span>
                      <span className="tw-tabular-nums" dir="ltr">
                        {formatMoney(sale.khataPaisa, 'Rs', prefs.numberFormat)}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="print-break-avoid tw-flex tw-items-end tw-justify-between tw-gap-6 tw-border-t tw-border-slate-300 tw-pt-6">
                  <div>
                    <InvoiceBarcodeSvg value={invNumber} />
                    <div className="tw-mt-1 tw-text-xs tw-text-slate-600">{t('invoiceThankYou')}</div>
                  </div>
                  <div className="tw-w-56 tw-border-t tw-border-slate-900 tw-pt-1 tw-text-center tw-text-xs tw-text-slate-600">
                    {isUr ? 'مجاز دستخط' : 'Authorized signature'}
                  </div>
                </div>
              </div>
            ) : (
              <>
            <div className="tw-border-b tw-border-dashed tw-border-slate-300 tw-pb-2 tw-text-center">
              <strong className="tw-block tw-text-base">{shopName}</strong>
              {profile?.phone && <div dir="ltr">{profile.phone}</div>}
              {ledger.settings.tax?.registrationNo && (
                <div dir="ltr">{isUr ? 'این ٹی این' : 'NTN/STRN'}: {ledger.settings.tax.registrationNo}</div>
              )}
              <div className="tw-mt-1 tw-text-[11px] tw-text-slate-600" dir="ltr">
                {invNumber} · {localDate(sale.date, language)}
              </div>
              <div className="tw-mt-0.5 tw-text-[11px]">
                {customer ? `${t('customerLabel')}: ${customer.name}` : isUr ? 'واک ان گاہک' : 'Walk-in'}
              </div>
            </div>

            <table className="tw-my-2 tw-w-full tw-border-collapse">
              <thead>
                <tr className="tw-border-b tw-border-slate-300 tw-text-start">
                  <th className="tw-py-1 tw-text-start">{t('itemName')}</th>
                  <th className="tw-px-1 tw-py-1 tw-text-end">{t('qty')}</th>
                  <th className="tw-py-1 tw-text-end">{t('amount')}</th>
                </tr>
              </thead>
              <tbody>
                {sale.lines.map(l => (
                  <tr key={l.id} className="print-break-avoid tw-border-b tw-border-dashed tw-border-slate-200">
                    <td className="tw-py-1 tw-break-words">{l.name}</td>
                    <td className="tw-px-1 tw-py-1 tw-text-end tw-tabular-nums tw-whitespace-nowrap" dir="ltr">
                      {l.qty}
                    </td>
                    <td className="tw-py-1 tw-text-end tw-tabular-nums tw-whitespace-nowrap" dir="ltr">
                      {formatMoney(l.lineTotalPaisa, 'Rs', prefs.numberFormat)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="tw-space-y-1 tw-border-t tw-border-slate-900 tw-pt-2">
              {sale.discountPaisa > 0 && (
                <div className="tw-flex tw-justify-between">
                  <span>{t('overallDiscount')}</span>
                  <span className="tw-tabular-nums tw-whitespace-nowrap" dir="ltr">
                    - {formatMoney(sale.discountPaisa, 'Rs', prefs.numberFormat)}
                  </span>
                </div>
              )}
              {(sale.taxPaisa ?? 0) > 0 && (
                <div className="tw-flex tw-justify-between">
                  <span>
                    {isUr ? 'سیلز ٹیکس' : 'Sales tax'}
                    {sale.taxRatePct ? ` ${sale.taxRatePct}%` : ''}
                    {sale.taxMode === 'inclusive' ? (isUr ? ' (شامل)' : ' (incl.)') : ''}
                  </span>
                  <span className="tw-tabular-nums tw-whitespace-nowrap" dir="ltr">
                    {formatMoney(sale.taxPaisa as number, 'Rs', prefs.numberFormat)}
                  </span>
                </div>
              )}
              <div className="tw-flex tw-justify-between tw-text-sm tw-font-extrabold">
                <span>{t('totalLabel')}</span>
                <span className="tw-tabular-nums tw-whitespace-nowrap" dir="ltr">
                  {formatMoney(sale.totalPaisa, 'Rs', prefs.numberFormat)}
                </span>
              </div>
              {sale.paidPaisa > 0 && (
                <div className="tw-flex tw-justify-between tw-text-xs">
                  <span>{t('paidNowRs')}</span>
                  <span className="tw-tabular-nums tw-whitespace-nowrap" dir="ltr">
                    {formatMoney(sale.paidPaisa, 'Rs', prefs.numberFormat)}
                  </span>
                </div>
              )}
              {sale.khataPaisa > 0 && (
                <div className="tw-flex tw-justify-between tw-text-xs">
                  <span>{t('toKhataRemainder')}</span>
                  <span className="tw-tabular-nums tw-whitespace-nowrap" dir="ltr">
                    {formatMoney(sale.khataPaisa, 'Rs', prefs.numberFormat)}
                  </span>
                </div>
              )}
            </div>

            <div className="tw-mt-3 tw-border-t tw-border-dashed tw-border-slate-300 tw-pt-2 tw-text-center">
              <InvoiceBarcodeSvg value={invNumber} />
              <div className="tw-mt-1 tw-text-[11px] tw-text-slate-600">
                {t('invoiceThankYou')}
              </div>
            </div>
              </>
            )}
          </CardContent>
        </Card>

        <div className="no-print tw-w-full tw-max-w-lg">
          <ActionBar className="tw-justify-between">
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="tw-inline-flex tw-min-h-[44px] tw-items-center tw-gap-2 tw-rounded-lg tw-bg-secondary tw-px-3 tw-text-sm tw-font-semibold tw-text-secondary-foreground tw-no-underline"
            >
              <Share2 className="tw-h-4 tw-w-4" aria-hidden="true" />
              <span>{t('shareLabel')}</span>
            </a>
            <Button onClick={() => window.print()}>
              <Printer className="tw-h-4 tw-w-4" aria-hidden="true" />
              <span>{t('print')} / PDF</span>
            </Button>
            {!sale.voidedAt && !sale.returnedAt && (
              <Button
                variant="outline"
                onClick={() => {
                  setReturnRestock(true);
                  setReturnRefundMethod(sale.customerId && sale.khataPaisa > 0 ? 'khata' : 'cash');
                  setReturnReason('');
                  setReturnError('');
                  setReturnQtys(Object.fromEntries(sale.lines.map(l => [l.id, String(returnableQty(sale, l.id))])));
                  setReturnOpen(true);
                }}
              >
                <RotateCcw className="tw-h-4 tw-w-4" aria-hidden="true" />
                <span>{t('returnSaleBtn')}</span>
              </Button>
            )}
            {!sale.voidedAt && (
              <Button variant="destructive" onClick={() => { setVoidText(''); setConfirmVoid(true); }}>
                <Ban className="tw-h-4 tw-w-4" aria-hidden="true" />
                <span>{t('voidLabel')}</span>
              </Button>
            )}
          </ActionBar>
        </div>
      </PageContainer>

      <Dialog open={confirmVoid} onOpenChange={setConfirmVoid}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('voidInvoiceTitle')}</DialogTitle>
          </DialogHeader>
          <p className="tw-text-sm tw-text-muted-foreground">
            {t('voidInvoiceBody')}
          </p>
          <Input
            aria-label={t('typeVoidPlaceholder')}
            placeholder={t('typeVoidPlaceholder')}
            value={voidText}
            onChange={e => setVoidText(e.target.value)}
            dir="ltr"
          />
          <DialogFooter>
            <Button variant="secondary" onClick={() => setConfirmVoid(false)}>
              {t('cancel')}
            </Button>
            <Button
              variant="destructive"
              disabled={voidText.trim().toUpperCase() !== 'VOID'}
              onClick={async () => {
                await voidSale(sale.id, 'Voided from invoice');
                setConfirmVoid(false);
              }}
            >
              {t('confirmVoid')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={returnOpen} onOpenChange={setReturnOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('returnInvoiceTitle')}</DialogTitle>
          </DialogHeader>
          <div className="tw-grid tw-gap-3">
            <div className="tw-grid tw-gap-2" role="group" aria-label={isUrInv ? 'واپس ہونے والی اشیاء' : 'Items coming back'}>
              {sale.lines.map(l => {
                const left = returnableQty(sale, l.id);
                return (
                  <div key={l.id} className="tw-flex tw-items-center tw-justify-between tw-gap-2 tw-text-sm">
                    <span className="tw-min-w-0 tw-flex-1">
                      <span className="tw-block tw-truncate tw-font-medium">{l.name}</span>
                      <span className="tw-text-xs tw-text-muted-foreground" dir="ltr">
                        {isUrInv ? 'واپس ہو سکتا' : 'Can return'}: {left}
                      </span>
                    </span>
                    <div className="tw-w-24 tw-shrink-0">
                    <Input
                      type="number"
                      inputMode="decimal"
                      min={0}
                      max={left}
                      step="any"
                      disabled={left <= 0}
                      className="tw-text-center"
                      aria-label={`${isUrInv ? 'واپسی تعداد' : 'Return quantity'}: ${l.name}`}
                      value={returnQtys[l.id] ?? ''}
                      onChange={e => setReturnQtys(prev => ({ ...prev, [l.id]: e.target.value }))}
                    />
                    </div>
                  </div>
                );
              })}
            </div>
            {returnError && <p className="tw-m-0 tw-text-xs tw-text-destructive" role="alert">{returnError}</p>}
            <label className="tw-flex tw-items-center tw-gap-2 tw-text-sm tw-cursor-pointer">
              <input
                type="checkbox"
                checked={returnRestock}
                onChange={e => setReturnRestock(e.target.checked)}
              />
              <span>{t('restockItemsLabel')}</span>
            </label>
            <div className="tw-flex tw-flex-wrap tw-gap-2">
              <FilterChip
                active={returnRefundMethod === 'cash'}
                onClick={() => setReturnRefundMethod('cash')}
              >
                {t('refundCashLabel')}
              </FilterChip>
              {sale.customerId && sale.khataPaisa > 0 && (
                <FilterChip
                  active={returnRefundMethod === 'khata'}
                  onClick={() => setReturnRefundMethod('khata')}
                >
                  {t('reduceKhataLabel')}
                </FilterChip>
              )}
            </div>
            <Input
              aria-label={t('returnReasonPlaceholder')}
              placeholder={t('returnReasonPlaceholder')}
              value={returnReason}
              onChange={e => setReturnReason(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setReturnOpen(false)}>
              {t('cancel')}
            </Button>
            <Button
              variant="destructive"
              onClick={async () => {
                const picked = sale.lines
                  .map(l => ({ lineId: l.id, qty: Number(returnQtys[l.id]) || 0 }))
                  .filter(l => l.qty > 0);
                if (picked.length === 0) {
                  setReturnError(isUrInv ? 'کم از کم ایک چیز کی تعداد لکھیں۔' : 'Enter a quantity for at least one item.');
                  return;
                }
                if (picked.some(p => p.qty > returnableQty(sale, p.lineId) + 1e-9)) {
                  setReturnError(isUrInv ? 'تعداد بل سے زیادہ ہے۔' : 'Quantity is more than was sold.');
                  return;
                }
                const ok = await returnSaleItems({
                  saleId: sale.id,
                  restock: returnRestock,
                  refundMethod: returnRefundMethod,
                  reason: returnReason,
                  lines: picked,
                });
                if (ok) setReturnOpen(false);
                else setReturnError(isUrInv ? 'واپسی محفوظ نہیں ہوئی۔' : 'Could not save the return.');
              }}
            >
              {t('confirmReturn')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
