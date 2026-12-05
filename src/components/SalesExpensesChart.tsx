import { useMemo, useState } from 'react';
import { useI18n } from '../i18n';
import { formatMoney } from '../utils/numberFormat';
import { useUiPrefs } from '../state/UiPrefsContext';

export interface DailySeriesPoint {
  date: string; // YYYY-MM-DD
  label: string;
  salesPaisa: number;
  expensesPaisa: number;
}

interface SalesExpensesChartProps {
  points: DailySeriesPoint[];
}

export function computeChartAxisScale(points: DailySeriesPoint[]): {
  axisMaxPaisa: number;
  isCapped: boolean;
} {
  const nonZero: number[] = [];
  let rawMax = 10000;
  for (const p of points) {
    if (p.salesPaisa > 0) nonZero.push(p.salesPaisa);
    if (p.expensesPaisa > 0) nonZero.push(p.expensesPaisa);
    if (p.salesPaisa > rawMax) rawMax = p.salesPaisa;
    if (p.expensesPaisa > rawMax) rawMax = p.expensesPaisa;
  }

  if (nonZero.length < 3) {
    return { axisMaxPaisa: rawMax, isCapped: false };
  }

  nonZero.sort((a, b) => a - b);
  const p95Idx = Math.min(nonZero.length - 1, Math.floor(0.95 * (nonZero.length - 1)));
  const p95 = nonZero[p95Idx];

  if (p95 > 0 && rawMax > p95 * 1.35) {
    return { axisMaxPaisa: Math.ceil(p95 * 1.1), isCapped: true };
  }
  return { axisMaxPaisa: rawMax, isCapped: false };
}

export function SalesExpensesChart({ points }: SalesExpensesChartProps) {
  const { t } = useI18n();
  const { prefs } = useUiPrefs();
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const { axisMaxPaisa, isCapped } = useMemo(() => computeChartAxisScale(points), [points]);

  const width = 680;
  const height = 220;
  const padLeft = 12;
  const padRight = 12;
  const padTop = 16;
  const padBottom = 28;
  const chartW = width - padLeft - padRight;
  const chartH = height - padTop - padBottom;
  const count = Math.max(1, points.length);
  const groupW = chartW / count;
  const barW = Math.max(3, Math.min(9, groupW * 0.34));

  const activePoint = hoverIdx !== null ? points[hoverIdx] : null;

  return (
    <div className="tw-rounded-xl tw-border tw-border-border tw-bg-card tw-text-card-foreground tw-shadow-sm desktop-chart-card">
      <div className="desktop-card-header">
        <div>
          <h2 className="desktop-card-title">{t('salesVsExpenses30d')}</h2>
          <p className="desktop-card-sub" role="status" aria-live="polite">
            {activePoint
              ? `${activePoint.label}: ${t('salesLabel')} ${formatMoney(activePoint.salesPaisa, 'Rs', prefs.numberFormat)} · ${t('expensesLabel')} ${formatMoney(activePoint.expensesPaisa, 'Rs', prefs.numberFormat)}`
              : isCapped
              ? t('chartCappedNote')
              : t('last30Days')}
          </p>
        </div>
        <div className="desktop-chart-legend">
          <span className="legend-item">
            <span className="legend-swatch" style={{ backgroundColor: 'var(--color-primary)' }} />
            <span>{t('salesLabel')}</span>
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ backgroundColor: 'var(--color-owed)' }} />
            <span>{t('expensesLabel')}</span>
          </span>
        </div>
      </div>

      <div style={{ width: '100%', overflow: 'hidden' }}>
        <svg
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label={`${t('salesVsExpenses30d')}. ${isCapped ? t('chartCappedNote') : t('last30Days')}`}
          style={{ width: '100%', height: 'auto', display: 'block' }}
        >
          {/* Baseline + mid gridline */}
          <line
            x1={padLeft}
            y1={padTop + chartH * 0.5}
            x2={width - padRight}
            y2={padTop + chartH * 0.5}
            stroke="var(--color-border-subtle)"
            strokeDasharray="4 4"
            strokeWidth="1"
          />
          <line
            x1={padLeft}
            y1={padTop + chartH}
            x2={width - padRight}
            y2={padTop + chartH}
            stroke="var(--color-border)"
            strokeWidth="1"
          />

          {points.map((pt, idx) => {
            const xCenter = padLeft + idx * groupW + groupW / 2;
            const salesCapped = pt.salesPaisa > axisMaxPaisa;
            const expCapped = pt.expensesPaisa > axisMaxPaisa;
            const salesH = salesCapped
              ? chartH
              : Math.max(pt.salesPaisa > 0 ? 3 : 0, (pt.salesPaisa / axisMaxPaisa) * chartH);
            const expH = expCapped
              ? chartH
              : Math.max(pt.expensesPaisa > 0 ? 3 : 0, (pt.expensesPaisa / axisMaxPaisa) * chartH);
            const isHovered = hoverIdx === idx;

            const salesX = xCenter - barW - 1;
            const expX = xCenter + 1;
            const salesY = padTop + chartH - salesH;
            const expY = padTop + chartH - expH;

            return (
              <g
                key={pt.date}
                tabIndex={0}
                role="graphics-symbol"
                aria-label={`${pt.label}: ${t('salesLabel')} ${formatMoney(pt.salesPaisa, 'Rs', prefs.numberFormat)}, ${t('expensesLabel')} ${formatMoney(pt.expensesPaisa, 'Rs', prefs.numberFormat)}`}
                onMouseEnter={() => setHoverIdx(idx)}
                onMouseLeave={() => setHoverIdx(null)}
                onFocus={() => setHoverIdx(idx)}
                onBlur={() => setHoverIdx(null)}
                style={{ cursor: 'pointer', outline: 'none' }}
              >
                <rect
                  x={padLeft + idx * groupW}
                  y={padTop}
                  width={groupW}
                  height={chartH + padBottom}
                  fill={isHovered ? 'var(--color-surface-muted)' : 'transparent'}
                  rx="4"
                />
                <rect
                  x={salesX}
                  y={salesY}
                  width={barW}
                  height={salesH}
                  rx="2"
                  fill="var(--color-primary)"
                  opacity={hoverIdx === null || isHovered ? 1 : 0.65}
                />
                {salesCapped && (
                  <g aria-hidden="true">
                    <line
                      x1={salesX - 1}
                      y1={salesY + 10}
                      x2={salesX + barW + 1}
                      y2={salesY + 6}
                      stroke="var(--color-surface)"
                      strokeWidth="2.5"
                    />
                    <line
                      x1={salesX - 1}
                      y1={salesY + 15}
                      x2={salesX + barW + 1}
                      y2={salesY + 11}
                      stroke="var(--color-surface)"
                      strokeWidth="2.5"
                    />
                  </g>
                )}

                <rect
                  x={expX}
                  y={expY}
                  width={barW}
                  height={expH}
                  rx="2"
                  fill="var(--color-owed)"
                  opacity={hoverIdx === null || isHovered ? 1 : 0.65}
                />
                {expCapped && (
                  <g aria-hidden="true">
                    <line
                      x1={expX - 1}
                      y1={expY + 10}
                      x2={expX + barW + 1}
                      y2={expY + 6}
                      stroke="var(--color-surface)"
                      strokeWidth="2.5"
                    />
                    <line
                      x1={expX - 1}
                      y1={expY + 15}
                      x2={expX + barW + 1}
                      y2={expY + 11}
                      stroke="var(--color-surface)"
                      strokeWidth="2.5"
                    />
                  </g>
                )}

                {(idx === 0 || idx === 9 || idx === 19 || idx === points.length - 1) && (
                  <text
                    x={xCenter}
                    y={height - 8}
                    textAnchor="middle"
                    fontSize="10"
                    fill="var(--color-muted)"
                  >
                    {pt.label}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>

      {/* Accessible screen-reader data table */}
      <table className="sr-only" aria-label={t('salesVsExpenses30d')}>
        <thead>
          <tr>
            <th>{t('date')}</th>
            <th>{t('salesLabel')}</th>
            <th>{t('expensesLabel')}</th>
          </tr>
        </thead>
        <tbody>
          {points
            .filter(p => p.salesPaisa > 0 || p.expensesPaisa > 0)
            .map(p => (
              <tr key={p.date}>
                <td>{p.label}</td>
                <td>{formatMoney(p.salesPaisa, 'Rs', prefs.numberFormat)}</td>
                <td>{formatMoney(p.expensesPaisa, 'Rs', prefs.numberFormat)}</td>
              </tr>
            ))}
        </tbody>
      </table>
    </div>
  );
}
