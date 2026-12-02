import { DEFAULT_SHOP_ID, type Ledger, type Shop, type BillReminder, type RecurringExpenseRule } from '../models/ledger';
import type { Customer } from '../models/customer';
import type { LedgerTransaction, TransactionItem, TransactionKind } from '../models/transaction';
import type { Product, ProductUnit } from '../models/product';
import type { StockMovement, StockMovementReason } from '../models/stockMovement';
import type { Sale } from '../models/sale';
import type { CategoryBudget, Expense } from '../models/expense';
import type { TranslationKey } from '../i18n';

function ean13(prefix12: string): string {
  const digits = prefix12.padStart(12, '0').slice(0, 12).split('').map(Number);
  let sum = 0;
  for (let i = 0; i < 12; i++) {
    sum += digits[i] * (i % 2 === 0 ? 1 : 3);
  }
  const check = (10 - (sum % 10)) % 10;
  return `${digits.join('')}${check}`;
}

function dayOffsetStr(daysAgo: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  d.setHours(0, 0, 0, 0);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function isoOffset(daysAgo: number, hour = 11): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  d.setHours(hour, 15, 0, 0);
  const clamped = Math.min(d.getTime(), Date.now() - 60_000);
  return new Date(clamped).toISOString();
}

const DEMO_PHOTO_SVGS: Array<{ id: string; title: string; bg: string; fg: string }> = [
  { id: 'demo-photo-1', title: 'LED', bg: '#E6F4EE', fg: '#0A6E45' },
  { id: 'demo-photo-2', title: 'FAN', bg: '#E8F0FE', fg: '#1D4ED8' },
  { id: 'demo-photo-3', title: 'WIRE', bg: '#FEF3C7', fg: '#B45309' },
  { id: 'demo-photo-4', title: 'USB', bg: '#F3E8FF', fg: '#7E22CE' },
  { id: 'demo-photo-5', title: 'POWR', bg: '#FEE2E2', fg: '#B91C1C' },
  { id: 'demo-photo-6', title: 'CASE', bg: '#E0F2FE', fg: '#0369A1' },
];

export async function seedDemoProductPhotos(
  savePhoto: (photoId: string, blob: Blob) => Promise<void>
): Promise<void> {
  if (typeof Blob === 'undefined') return;
  for (const item of DEMO_PHOTO_SVGS) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160" viewBox="0 0 160 160"><rect width="160" height="160" rx="24" fill="${item.bg}"/><text x="80" y="90" text-anchor="middle" font-family="sans-serif" font-size="30" font-weight="700" fill="${item.fg}">${item.title}</text></svg>`;
    await savePhoto(item.id, new Blob([svg], { type: 'image/svg+xml' }));
  }
}

export function demoRecords(
  t: (key: TranslationKey) => string
): Pick<Ledger, 'customers' | 'transactions'> & Partial<Ledger> {
  const createdBase = isoOffset(90, 9);

  const shops: Shop[] = [
    {
      id: 'shop_default',
      name: 'Imran Electronics',
      profile: {
        shopName: 'Imran Electronics',
        ownerName: 'Imran Qureshi',
        phone: '03004123456',
        paymentNumber: '03004123456',
      },
      createdAt: createdBase,
    },
    {
      id: 'shop_mobile',
      name: 'Mobile Corner',
      profile: {
        shopName: 'Mobile Corner',
        ownerName: 'Imran Qureshi',
        phone: '03214567890',
        paymentNumber: '03214567890',
      },
      createdAt: createdBase,
    },
  ];

  // --- Customers: 25 per shop (50 total) ---
  const elecNames = [
    'Tariq Mahmood',
    'Haji Abdul Rehman',
    'Chaudhary Muhammad Tariq Mahmood & Sons Traders Lahore',
    'Zainab Electric Works',
    'Usman Farooq',
    'Kamran Hardware',
    'Nadia Bibi',
    'Faisal Iqbal',
    'Shazia Parveen',
    'Waqas Ahmed',
    'Rizwan Contractors',
    'Asif Mehmood',
    'Hina Malik',
    'Salman Yousaf',
    'Zubair Traders',
    'Farhan Siddiqui',
    'Mubeen Akhtar',
    'Naveed Hassan',
    'Sadia Butt',
    'Imtiaz Alam',
    'Javed Builders',
    'Khalid Pervaiz',
  ];

  const mobileNames = [
    'Hamza Mobile Lab',
    'Ahsan Raza',
    'Babar Telecom',
    'Danish Ali',
    'Ehsan Ullah',
    'Fahad Mustafa',
    'Ghulam Mustafa',
    'Haris Shakeel',
    'Irfan Junejo',
    'Jawad Khan',
    'Kashif Niaz',
    'Luqman Haider',
    'Mohsin Raza',
    'Noman Ijaz',
    'Omer Farooq',
    'Qaiser Abbas',
    'Rehan Gillani',
    'Saad Qureshi',
    'Taimoor Shah',
    'Umair Anwar',
    'Waleed Khalid',
    'Yasir Arafat',
    'Zeeshan Haider',
    'Adnan Sami',
    'Arslan Tariq',
  ];

  const cats = ['Regular', 'Wholesale', 'VIP'];
  const customers: Customer[] = [
    // Preserve core test customers in shop_default with exact IDs
    {
      id: 'demo-ali',
      shopId: 'shop_default',
      name: t('demoAli'),
      phone: '03001234567',
      note: t('demoCustomerNote'),
      category: 'Regular',
      creditLimitPaisa: 1000000,
      lastRemindedAt: isoOffset(3, 14),
    },
    {
      id: 'demo-sana',
      shopId: 'shop_default',
      name: t('demoSana'),
      phone: '03011234567',
      note: 'نقد ادائیگی ترجیح',
      category: 'VIP',
    },
    {
      id: 'demo-bilal',
      shopId: 'shop_default',
      name: t('demoBilal'),
      phone: '03021234567',
      note: '',
      category: 'Regular',
    },
  ];

  elecNames.forEach((name, idx) => {
    const id = `demo-elec-c-${idx + 1}`;
    customers.push({
      id,
      shopId: 'shop_default',
      name,
      phone: `030${(idx % 9) + 1}${String(1000000 + idx * 31337).slice(0, 7)}`,
      note: idx % 3 === 0 ? 'ماہانہ بل 10 تاریخ کو ادا کرتے ہیں' : idx % 5 === 0 ? 'Wholesale buyer - Hall Road' : '',
      category: cats[idx % cats.length],
      ...(idx % 4 === 0 ? { creditLimitPaisa: (idx + 2) * 500000 } : {}),
      ...(idx % 6 === 0 ? { lastRemindedAt: isoOffset(2, 16) } : {}),
    });
  });

  mobileNames.forEach((name, idx) => {
    const id = `demo-mob-c-${idx + 1}`;
    customers.push({
      id,
      shopId: 'shop_mobile',
      name,
      phone: `032${(idx % 8) + 1}${String(2000000 + idx * 41771).slice(0, 7)}`,
      note: idx % 4 === 0 ? 'موبائل اسیسریز ڈیلر' : '',
      category: cats[idx % cats.length],
      ...(idx % 5 === 0 ? { creditLimitPaisa: 1500000 } : {}),
      ...(idx % 7 === 0 ? { lastRemindedAt: isoOffset(1, 12) } : {}),
    });
  });

  // --- Transactions ---
  function entry(
    id: string,
    customerId: string,
    shopId: string,
    kind: TransactionKind,
    amountPaisa: number,
    daysAgo: number,
    note: string,
    opts?: { items?: TransactionItem[]; dueDate?: string; category?: string }
  ): LedgerTransaction {
    const day = dayOffsetStr(daysAgo);
    return {
      id,
      customerId,
      shopId,
      kind,
      amountPaisa,
      date: `${day}T00:00:00.000`,
      createdAt: isoOffset(daysAgo, 10),
      note,
      ...(opts?.items ? { items: opts.items } : {}),
      ...(opts?.dueDate ? { dueDate: opts.dueDate } : {}),
      ...(opts?.category ? { category: opts.category } : {}),
    };
  }

  const transactions: LedgerTransaction[] = [
    // Exact balances for demo-ali (250000), demo-sana (-20000), demo-bilal (0)
    entry('demo-1', 'demo-ali', 'shop_default', 'credit', 350000, 7, t('demoCreditNote'), {
      items: [
        { id: 'item-1', name: 'Aata / آٹا', qty: '10kg', pricePaisa: 200000 },
        { id: 'item-2', name: 'Cooking Oil / گھی', qty: '2L', pricePaisa: 150000 },
      ],
      dueDate: dayOffsetStr(1), // overdue
      category: 'Rashan',
    }),
    entry('demo-2', 'demo-ali', 'shop_default', 'payment', 100000, 2, t('demoPaymentNote')),
    entry('demo-3', 'demo-sana', 'shop_default', 'credit', 80000, 5, t('demoCreditNote'), {
      items: [{ id: 'item-3', name: 'Sugar / چینی', qty: '5kg', pricePaisa: 80000 }],
      category: 'Grocery',
    }),
    entry('demo-4', 'demo-sana', 'shop_default', 'payment', 100000, 1, t('demoAdvanceNote')),
    entry('demo-5', 'demo-bilal', 'shop_default', 'credit', 125000, 4, t('demoCreditNote'), {
      items: [{ id: 'item-4', name: 'Rice / چاول', qty: '3kg', pricePaisa: 125000 }],
    }),
    entry('demo-6', 'demo-bilal', 'shop_default', 'payment', 125000, 0, t('demoPaymentNote')),
  ];

  // Rich transactions for remaining shop_default customers
  elecNames.forEach((_, idx) => {
    const cid = `demo-elec-c-${idx + 1}`;
    const mode = idx % 4; // 0: overdue owe, 1: regular owe, 2: advance, 3: settled
    const baseAmt = ((idx % 6) + 2) * 150000;
    if (mode === 0) {
      transactions.push(
        entry(`demo-etx-${idx}-a`, cid, 'shop_default', 'credit', baseAmt, 14, 'LED Bulbs & Wire bundle', {
          dueDate: dayOffsetStr(3),
          category: 'Hardware',
          items: [
            { id: `ei-${idx}-1`, name: 'Philips 12W LED Bulb', qty: '10 pcs', pricePaisa: Math.round(baseAmt * 0.6) },
            { id: `ei-${idx}-2`, name: 'Pakistan Cable 3/29', qty: '1 coil', pricePaisa: Math.round(baseAmt * 0.4) },
          ],
        }),
        entry(`demo-etx-${idx}-b`, cid, 'shop_default', 'payment', Math.round(baseAmt * 0.3), 6, 'Cash partial')
      );
    } else if (mode === 1) {
      transactions.push(
        entry(`demo-etx-${idx}-a`, cid, 'shop_default', 'credit', baseAmt, 4, 'Ceiling Fan & Breakers', {
          dueDate: dayOffsetStr(-7), // due in future
          category: 'Appliances',
        })
      );
    } else if (mode === 2) {
      transactions.push(
        entry(`demo-etx-${idx}-a`, cid, 'shop_default', 'credit', 120000, 8, 'Extension Lead'),
        entry(`demo-etx-${idx}-b`, cid, 'shop_default', 'payment', 200000, 3, 'Advance deposit')
      );
    } else {
      transactions.push(
        entry(`demo-etx-${idx}-a`, cid, 'shop_default', 'credit', 180000, 10, 'UPS Battery Terminal'),
        entry(`demo-etx-${idx}-b`, cid, 'shop_default', 'payment', 180000, 2, 'Settled via JazzCash')
      );
    }
  });

  // Transactions for shop_mobile customers
  mobileNames.forEach((_, idx) => {
    const cid = `demo-mob-c-${idx + 1}`;
    const amt = ((idx % 5) + 1) * 120000;
    if (idx % 3 === 0) {
      transactions.push(
        entry(`demo-mtx-${idx}-a`, cid, 'shop_mobile', 'credit', amt, 12, 'Fast Chargers & Tempered Glass', {
          dueDate: dayOffsetStr(2),
          category: 'Accessories',
        })
      );
    } else if (idx % 3 === 1) {
      transactions.push(
        entry(`demo-mtx-${idx}-a`, cid, 'shop_mobile', 'credit', amt, 5, 'Power Bank & Handsfree'),
        entry(`demo-mtx-${idx}-b`, cid, 'shop_mobile', 'payment', Math.round(amt / 2), 1, 'Easypaisa transfer')
      );
    } else {
      transactions.push(
        entry(`demo-mtx-${idx}-a`, cid, 'shop_mobile', 'credit', amt, 9, 'USB-C Cables'),
        entry(`demo-mtx-${idx}-b`, cid, 'shop_mobile', 'payment', amt, 4, 'Paid cash')
      );
    }
  });

  // --- Products: 60 per shop (120 total) + Stock Movements ---
  const products: Product[] = [];
  const stockMovements: StockMovement[] = [];

  const elecCatalog: Array<{ name: string; cat: string; unit: ProductUnit; cost: number; sale: number }> = [
    { name: 'Philips 12W LED Bulb', cat: 'Lighting', unit: 'pcs', cost: 28000, sale: 36000 },
    { name: 'Osaka 18W Tube Light', cat: 'Lighting', unit: 'pcs', cost: 52000, sale: 68000 },
    { name: 'Pak Fan Ceiling 56"', cat: 'Fans', unit: 'pcs', cost: 820000, sale: 960000 },
    { name: 'GFC Bracket Fan 18"', cat: 'Fans', unit: 'pcs', cost: 450000, sale: 540000 },
    { name: 'Pakistan Cable 3/29', cat: 'Wiring', unit: 'packet', cost: 260000, sale: 315000 },
    { name: 'GM Copper Wire 7/29', cat: 'Wiring', unit: 'kg', cost: 185000, sale: 225000 },
    { name: 'Clipsal 6-Gang Switch Board', cat: 'Switches', unit: 'pcs', cost: 65000, sale: 85000 },
    { name: 'Schneider 32A Breaker', cat: 'Breakers', unit: 'pcs', cost: 110000, sale: 145000 },
    { name: 'Extension Lead 5-Socket', cat: 'Accessories', unit: 'pcs', cost: 72000, sale: 98000 },
    { name: 'Insulation Tape Roll', cat: 'Accessories', unit: 'dozen', cost: 32000, sale: 45000 },
    { name: 'Transformer Oil', cat: 'Hardware', unit: 'litre', cost: 95000, sale: 120000 },
    { name: 'Solder Wire 60/40', cat: 'Hardware', unit: 'g', cost: 45000, sale: 60000 },
  ];

  const mobileCatalog: Array<{ name: string; cat: string; unit: ProductUnit; cost: number; sale: number }> = [
    { name: 'Anker 20W PD Charger', cat: 'Chargers', unit: 'pcs', cost: 165000, sale: 220000 },
    { name: 'Baseus Type-C Cable 1m', cat: 'Cables', unit: 'pcs', cost: 38000, sale: 55000 },
    { name: 'Joyroom 10000mAh Power Bank', cat: 'Power', unit: 'pcs', cost: 240000, sale: 310000 },
    { name: 'Audionic Wireless Earbuds', cat: 'Audio', unit: 'pcs', cost: 210000, sale: 280000 },
    { name: '9D Tempered Glass Pack', cat: 'Protection', unit: 'dozen', cost: 60000, sale: 96000 },
    { name: 'Silicone Back Cover', cat: 'Cases', unit: 'pcs', cost: 18000, sale: 35000 },
    { name: 'Samsung 25W Adapter', cat: 'Chargers', unit: 'pcs', cost: 190000, sale: 250000 },
    { name: 'Handsfree Stereo Pro', cat: 'Audio', unit: 'pcs', cost: 32000, sale: 50000 },
    { name: 'Isopropyl Cleaning Solution', cat: 'Repair', unit: 'litre', cost: 85000, sale: 120000 },
    { name: 'Thermal Paste Tube', cat: 'Repair', unit: 'g', cost: 25000, sale: 40000 },
  ];

  function addShopProducts(
    shopId: string,
    prefix: string,
    catalog: typeof elecCatalog,
    barcodeBase: number
  ) {
    for (let i = 0; i < 60; i++) {
      const base = catalog[i % catalog.length];
      const variant = Math.floor(i / catalog.length) + 1;
      const pid = `${prefix}-p-${i + 1}`;
      const name = variant === 1 ? base.name : `${base.name} v${variant}`;
      const lowStockLevel = base.unit === 'kg' || base.unit === 'litre' ? 3 : 5;
      // Mix of healthy stock, low stock, and out-of-stock (0)
      let openingQty = 18 + (i % 15);
      if (i % 11 === 0) openingQty = 0; // out of stock
      else if (i % 7 === 0) openingQty = 2; // low stock

      let currentStock = 0;
      if (openingQty > 0) {
        stockMovements.push({
          id: `${pid}-mv-open`,
          productId: pid,
          shopId,
          qty: openingQty,
          reason: 'opening',
          date: dayOffsetStr(30),
          note: 'Opening stock',
          createdAt: isoOffset(30, 9),
        });
        currentStock += openingQty;
      }

      // Add varied stock-in / stock-out adjustments on first 8 products
      if (i < 8 && openingQty > 6) {
        const outReasons: StockMovementReason[] = ['damaged', 'expired', 'own_use', 'returned_to_supplier', 'lost'];
        const reason = outReasons[i % outReasons.length];
        stockMovements.push({
          id: `${pid}-mv-adj-out`,
          productId: pid,
          shopId,
          qty: -1,
          reason,
          date: dayOffsetStr(10),
          note: `Demo ${reason}`,
          createdAt: isoOffset(10, 12),
        });
        currentStock -= 1;

        if (i % 2 === 0) {
          stockMovements.push({
            id: `${pid}-mv-adj-in`,
            productId: pid,
            shopId,
            qty: 4,
            reason: i === 0 ? 'found' : 'purchase',
            date: dayOffsetStr(5),
            note: 'Restock batch',
            createdAt: isoOffset(5, 13),
          });
          currentStock += 4;
        }
      }

      const photoId = i < 3 ? DEMO_PHOTO_SVGS[(shopId === 'shop_default' ? 0 : 3) + i].id : undefined;

      products.push({
        id: pid,
        shopId,
        name,
        barcode: ean13(String(barcodeBase + i)),
        sku: `${prefix.toUpperCase()}-${String(i + 1).padStart(3, '0')}`,
        category: base.cat,
        unit: base.unit,
        costPricePaisa: base.cost,
        salePricePaisa: base.sale,
        stockQty: currentStock,
        lowStockLevel,
        ...(photoId ? { photoId } : {}),
        createdAt: createdBase,
        updatedAt: createdBase,
      });
    }
  }

  addShopProducts('shop_default', 'elec', elecCatalog, 896100000100);
  addShopProducts('shop_mobile', 'mob', mobileCatalog, 896200000100);

  // --- Sales (walk-in cash, JazzCash, partial-to-khata, voided) ---
  const sales: Sale[] = [];
  function recordDemoSale(opts: {
    id: string;
    shopId: string;
    daysAgo: number;
    productIdx: number;
    qty: number;
    paymentMethod: Sale['paymentMethod'];
    discountPaisa?: number;
    paidPaisa?: number;
    customerId?: string;
    voided?: boolean;
  }) {
    const shopProducts = products.filter(p => p.shopId === opts.shopId);
    const prod = shopProducts[opts.productIdx];
    const lineTotal = Math.round(opts.qty * prod.salePricePaisa);
    const discount = opts.discountPaisa ?? 0;
    const total = Math.max(0, lineTotal - discount);
    const paid =
      opts.paymentMethod === 'khata'
        ? 0
        : opts.paymentMethod === 'partial'
        ? opts.paidPaisa ?? Math.round(total / 2)
        : total;
    const khata = Math.max(0, total - paid);
    const date = dayOffsetStr(opts.daysAgo);
    const ts = isoOffset(opts.daysAgo, 15);

    let txId: string | undefined;
    if (khata > 0 && opts.customerId && !opts.voided) {
      txId = `tx-${opts.id}`;
      transactions.push({
        id: txId,
        customerId: opts.customerId,
        shopId: opts.shopId,
        kind: 'credit',
        amountPaisa: khata,
        date: `${date}T00:00:00.000`,
        createdAt: ts,
        note: `Sale #${opts.id}`,
        items: [{ id: `si-${opts.id}`, name: prod.name, qty: `${opts.qty} ${prod.unit}`, pricePaisa: lineTotal }],
      });
    }

    if (!opts.voided) {
      stockMovements.push({
        id: `mv-${opts.id}`,
        productId: prod.id,
        shopId: opts.shopId,
        qty: -opts.qty,
        reason: 'sale',
        refId: opts.id,
        date,
        createdAt: ts,
      });
      prod.stockQty = Number((prod.stockQty - opts.qty).toFixed(4));
    } else {
      // Sale followed by void reversal (net 0 stock impact)
      stockMovements.push(
        {
          id: `mv-${opts.id}-out`,
          productId: prod.id,
          shopId: opts.shopId,
          qty: -opts.qty,
          reason: 'sale',
          refId: opts.id,
          date,
          createdAt: ts,
        },
        {
          id: `mv-${opts.id}-void`,
          productId: prod.id,
          shopId: opts.shopId,
          qty: opts.qty,
          reason: 'return',
          refId: opts.id,
          date,
          note: 'Voided sale',
          createdAt: isoOffset(opts.daysAgo, 16),
        }
      );
    }

    sales.push({
      id: opts.id,
      shopId: opts.shopId,
      date,
      createdAt: ts,
      updatedAt: ts,
      lines: [
        {
          id: `line-${opts.id}`,
          productId: prod.id,
          name: prod.name,
          unit: prod.unit,
          qty: opts.qty,
          unitPricePaisa: prod.salePricePaisa,
          unitCostPaisa: prod.costPricePaisa,
          discountPaisa: 0,
          lineTotalPaisa: lineTotal,
        },
      ],
      subtotalPaisa: lineTotal,
      discountPaisa: discount,
      totalPaisa: total,
      paidPaisa: paid,
      khataPaisa: khata,
      paymentMethod: opts.paymentMethod,
      ...(opts.customerId ? { customerId: opts.customerId } : {}),
      ...(txId ? { transactionId: txId } : {}),
      ...(opts.voided ? { voidedAt: isoOffset(opts.daysAgo, 16), voidReason: 'Wrong item billed' } : {}),
    });
  }

  recordDemoSale({ id: 'sale-demo-1', shopId: 'shop_default', daysAgo: 0, productIdx: 1, qty: 2, paymentMethod: 'cash' });
  recordDemoSale({ id: 'sale-demo-2', shopId: 'shop_default', daysAgo: 0, productIdx: 5, qty: 1.5, paymentMethod: 'jazzcash', discountPaisa: 5000 });
  recordDemoSale({ id: 'sale-demo-3', shopId: 'shop_default', daysAgo: 1, productIdx: 2, qty: 1, paymentMethod: 'partial', paidPaisa: 500000, customerId: 'demo-elec-c-1' });
  recordDemoSale({ id: 'sale-demo-4', shopId: 'shop_default', daysAgo: 3, productIdx: 3, qty: 1, paymentMethod: 'cash', voided: true });
  recordDemoSale({ id: 'sale-demo-5', shopId: 'shop_mobile', daysAgo: 0, productIdx: 1, qty: 3, paymentMethod: 'easypaisa' });
  recordDemoSale({ id: 'sale-demo-6', shopId: 'shop_mobile', daysAgo: 2, productIdx: 2, qty: 1, paymentMethod: 'bank' });

  function monthDayStr(monthsAgo: number, targetDay: number): string {
    const now = new Date();
    const d = new Date(now.getFullYear(), now.getMonth() - monthsAgo, 1);
    const maxDay =
      monthsAgo === 0
        ? Math.max(1, now.getDate())
        : new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    const day = Math.min(targetDay, maxDay);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  }

  // --- Expenses: current month + 2 previous months, 1 exceeded budget + 1 near-limit + 2 recurring + 3 bills ---
  const expenses: Expense[] = [
    // Current month (always in current YYYY-MM)
    { id: 'exp-1', kind: 'expense', amountPaisa: 1850000, categoryId: 'rashan', date: monthDayStr(0, 1), createdAt: isoOffset(1), paymentMethod: 'Cash', note: 'Monthly grocery & tea' },
    { id: 'exp-2', kind: 'expense', amountPaisa: 1200000, categoryId: 'rashan', date: monthDayStr(0, 2), createdAt: isoOffset(0), paymentMethod: 'Cash', note: 'Flour & Sugar bulk' },
    { id: 'exp-3', kind: 'expense', amountPaisa: 1750000, categoryId: 'bills', date: monthDayStr(0, 1), createdAt: isoOffset(1), paymentMethod: 'Easypaisa', note: 'LESCO Electricity Bill' },
    { id: 'exp-4', kind: 'expense', amountPaisa: 350000, categoryId: 'internet', date: monthDayStr(0, 2), createdAt: isoOffset(0), paymentMethod: 'JazzCash', note: 'PTCL Fiber' },
    { id: 'exp-5', kind: 'expense', amountPaisa: 2500000, categoryId: 'rent', date: monthDayStr(0, 1), createdAt: isoOffset(1), paymentMethod: 'Bank', note: 'Shop monthly rent' },
    { id: 'exp-6', kind: 'expense', amountPaisa: 420000, categoryId: 'transport', date: monthDayStr(0, 2), createdAt: isoOffset(0), paymentMethod: 'Cash', note: 'Rickshaw & delivery fuel' },
    { id: 'exp-7', kind: 'income', amountPaisa: 4500000, categoryId: 'sale', date: monthDayStr(0, 2), createdAt: isoOffset(0), paymentMethod: 'Cash', note: 'Counter cash sales' },
    // Prior month (-1)
    { id: 'exp-8', kind: 'expense', amountPaisa: 2400000, categoryId: 'rent', date: monthDayStr(1, 5), createdAt: isoOffset(30), paymentMethod: 'Bank', note: 'Last month rent' },
    { id: 'exp-9', kind: 'expense', amountPaisa: 1150000, categoryId: 'bills', date: monthDayStr(1, 12), createdAt: isoOffset(25), paymentMethod: 'Easypaisa', note: 'Electricity bill' },
    { id: 'exp-10', kind: 'income', amountPaisa: 3800000, categoryId: 'sale', date: monthDayStr(1, 18), createdAt: isoOffset(20), paymentMethod: 'Cash', note: 'Last month counter sales' },
    // Two months ago (-2)
    { id: 'exp-11', kind: 'expense', amountPaisa: 1900000, categoryId: 'rashan', date: monthDayStr(2, 10), createdAt: isoOffset(60), paymentMethod: 'Cash', note: '2 months ago rashan' },
    { id: 'exp-12', kind: 'income', amountPaisa: 3200000, categoryId: 'sale', date: monthDayStr(2, 15), createdAt: isoOffset(55), paymentMethod: 'Cash', note: '2 months ago sales' },
  ];

  // rashan: 3,050,000 / 2,500,000 (122% exceeded), bills: 1,750,000 / 2,000,000 (87.5% near), transport: 420,000 / 800,000 (52.5% ok)
  const budgets: CategoryBudget[] = [
    { categoryId: 'rashan', limitPaisa: 2500000 },
    { categoryId: 'bills', limitPaisa: 2000000 },
    { categoryId: 'transport', limitPaisa: 800000 },
  ];

  const recurringRules: RecurringExpenseRule[] = [
    {
      id: 'rec-rent',
      title: 'Shop Rent',
      amountPaisa: 2500000,
      categoryId: 'rent',
      kind: 'expense',
      frequency: 'monthly',
      startDate: dayOffsetStr(45),
      paymentMethod: 'Bank',
      note: 'Monthly shop rent',
      createdAt: createdBase,
    },
    {
      id: 'rec-net',
      title: 'PTCL Fiber Internet',
      amountPaisa: 350000,
      categoryId: 'internet',
      kind: 'expense',
      frequency: 'monthly',
      startDate: dayOffsetStr(40),
      paymentMethod: 'JazzCash',
      note: 'Shop WiFi',
      createdAt: createdBase,
    },
  ];

  const bills: BillReminder[] = [
    {
      id: 'bill-1',
      title: 'Sui Gas Bill',
      amountPaisa: 480000,
      dueDayOrDate: dayOffsetStr(2), // 2 days ago -> overdue
      repeat: 'once',
      categoryId: 'bills',
      paymentMethod: 'Easypaisa',
      createdAt: createdBase,
    },
    {
      id: 'bill-2',
      title: 'LESCO Electricity',
      amountPaisa: 1450000,
      dueDayOrDate: dayOffsetStr(-2), // 2 days from now -> due soon
      repeat: 'once',
      categoryId: 'bills',
      paymentMethod: 'JazzCash',
      createdAt: createdBase,
    },
    {
      id: 'bill-3',
      title: 'PTCL Internet',
      amountPaisa: 350000,
      dueDayOrDate: dayOffsetStr(5),
      repeat: 'once',
      categoryId: 'internet',
      paymentMethod: 'JazzCash',
      lastPaidDate: dayOffsetStr(4), // already paid
      createdAt: createdBase,
    },
  ];

  return {
    shops,
    activeShopId: 'shop_default',
    customers,
    transactions,
    products,
    stockMovements,
    sales,
    expenses,
    budgets,
    recurringRules,
    bills,
    isDemo: true,
    demoLoadedAt: new Date().toISOString(),
  };
}

export function emptyResetPatch(
  ledger: Ledger
): Pick<Ledger, 'customers' | 'transactions'> & Partial<Ledger> {
  return {
    shops: [
      {
        id: DEFAULT_SHOP_ID,
        name: ledger.settings.profile?.shopName?.trim() || 'My Shop',
        ...(ledger.settings.profile ? { profile: ledger.settings.profile } : {}),
        createdAt: ledger.shops?.[0]?.createdAt || new Date().toISOString(),
      },
    ],
    activeShopId: DEFAULT_SHOP_ID,
    customers: [],
    transactions: [],
    products: [],
    stockMovements: [],
    sales: [],
    expenses: [],
    budgets: [],
    recurringRules: [],
    bills: [],
    isDemo: false,
    demoLoadedAt: undefined,
  };
}

export function hasRealRecords(ledger: Ledger): boolean {
  if (ledger.isDemo) return false;
  return (
    ledger.customers.length > 0 ||
    ledger.transactions.length > 0 ||
    (ledger.products?.length ?? 0) > 0 ||
    (ledger.sales?.length ?? 0) > 0 ||
    (ledger.expenses?.length ?? 0) > 0 ||
    (ledger.bills?.length ?? 0) > 0 ||
    (ledger.recurringRules?.length ?? 0) > 0
  );
}

export function countRecordsAfterDemo(ledger: Ledger): number {
  const since = ledger.demoLoadedAt;
  let count = 0;
  for (const c of ledger.customers) {
    if (!c.id.startsWith('demo-')) count++;
  }
  if (!since) return count;
  for (const tx of ledger.transactions) {
    if (tx.createdAt > since) count++;
  }
  for (const p of ledger.products ?? []) {
    if (p.createdAt > since) count++;
  }
  for (const s of ledger.sales ?? []) {
    if (s.createdAt > since) count++;
  }
  for (const e of ledger.expenses ?? []) {
    if (e.createdAt > since) count++;
  }
  for (const b of ledger.bills ?? []) {
    if (b.createdAt > since) count++;
  }
  for (const r of ledger.recurringRules ?? []) {
    if (r.createdAt > since) count++;
  }
  return count;
}
