export interface StocktakeLine {
  productId: string;
  name: string;
  unit?: string;
  /** quantity the app expected on the shelf when the count was saved */
  systemQty: number;
  /** quantity actually counted */
  countedQty: number;
  /** cost price per unit at that time, to value the difference */
  unitCostPaisa: number;
}

export interface Stocktake {
  id: string;
  shopId: string;
  date: string; // YYYY-MM-DD
  createdAt: string;
  note?: string;
  lines: StocktakeLine[];
  reversedAt?: string;
}

/** Difference = counted - system. Negative is a shortage (loss), positive is a surplus. */
export function stocktakeTotals(st: Pick<Stocktake, 'lines'>) {
  let shortagePaisa = 0;
  let surplusPaisa = 0;
  let varianceLines = 0;
  for (const l of st.lines) {
    const diff = l.countedQty - l.systemQty;
    if (Math.abs(diff) < 1e-9) continue;
    varianceLines++;
    const value = Math.round(Math.abs(diff) * l.unitCostPaisa);
    if (diff < 0) shortagePaisa += value;
    else surplusPaisa += value;
  }
  return { counted: st.lines.length, varianceLines, shortagePaisa, surplusPaisa, netPaisa: surplusPaisa - shortagePaisa };
}
