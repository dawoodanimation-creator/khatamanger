export type ProductUnit = 'pcs' | 'kg' | 'g' | 'litre' | 'dozen' | 'packet';

export interface Product {
  id: string;
  shopId?: string;
  name: string;
  barcode?: string;
  sku?: string;
  category?: string;
  unit: ProductUnit;
  costPricePaisa: number;
  salePricePaisa: number;
  stockQty: number; // cached / derived from stock movements
  lowStockLevel: number;
  /** nearest expiry date of the stock on hand (YYYY-MM-DD), optional */
  expiryDate?: string;
  photoId?: string; // id linking to blob in storage or dataUrl
  note?: string;
  createdAt: string;
  updatedAt: string;
}
