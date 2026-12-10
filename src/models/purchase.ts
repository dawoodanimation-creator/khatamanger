export type PurchasePaymentMethod =
  | 'cash'
  | 'bank'
  | 'jazzcash'
  | 'easypaisa'
  | 'credit'
  | 'partial';

export interface PurchaseLine {
  id: string;
  productId?: string;
  name: string;
  unit?: string;
  qty: number;
  unitCostPaisa: number;
  lineTotalPaisa: number;
}

export interface Purchase {
  id: string;
  shopId: string;
  date: string; // YYYY-MM-DD
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
  supplierName: string;
  supplierPhone?: string;
  billNumber?: string;
  lines: PurchaseLine[];
  totalPaisa: number;
  paidPaisa: number;
  payablePaisa: number;
  paymentMethod: PurchasePaymentMethod;
  note?: string;
  /** Resized bill photo (data URL), stored with the purchase. */
  billPhotoDataUrl?: string;
}

export interface SupplierPayment {
  id: string;
  shopId: string;
  supplierName: string;
  amountPaisa: number;
  date: string; // YYYY-MM-DD
  note?: string;
  createdAt: string;
}
