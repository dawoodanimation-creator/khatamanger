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

export function SalesExpensesChart({ points }: SalesExpensesChartProps) {
  const { t } = useI18n();
  const { prefs } = useUiPrefs();
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const maxPaisa = useMemo(() => {
    let m = 10000; // minimum Rs 100 scale
    for (const p of points) {
      if (p.salesPaisa > m) m = p.salesPaisa;
      if (p.expensesPaisa > m) m = p.expensesPaisa;
    }
    return m;
  }, [points]);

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
    <div className="v3-card desktop-chart-card">
      <div className="desktop-card-header">
        <div>
          <h2 className="desktop-card-title">{t('salesVsExpenses30d')}</h2>
          <p className="desktop-card-sub">
            {activePoint
              ? `${activePoint.label}: ${t('salesLabel')} ${formatMoney(activePoint.salesPaisa, 'Rs', prefs.numberFormat)} · ${t('expensesLabel')} ${formatMoney(activePoint.expensesPaisa, 'Rs', prefs.numberFormat)}`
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
          aria-label={t('salesVsExpenses30d')}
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
            const salesH = Math.max(pt.salesPaisa > 0 ? 3 : 0, (pt.salesPaisa / maxPaisa) * chartH);
            const expH = Math.max(pt.expensesPaisa > 0 ? 3 : 0, (pt.expensesPaisa / maxPaisa) * chartH);
            const isHovered = hoverIdx === idx;

            return (
              <g
                key={pt.date}
                onMouseEnter={() => setHoverIdx(idx)}
                onMouseLeave={() => setHoverIdx(null)}
                style={{ cursor: 'pointer' }}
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
                  x={xCenter - barW - 1}
                  y={padTop + chartH - salesH}
                  width={barW}
                  height={salesH}
                  rx="2"
                  fill="var(--color-primary)"
                  opacity={hoverIdx === null || isHovered ? 1 : 0.65}
                />
                <rect
                  x={xCenter + 1}
                  y={padTop + chartH - expH}
                  width={barW}
                  height={expH}
                  rx="2"
                  fill="var(--color-owed)"
                  opacity={hoverIdx === null || isHovered ? 1 : 0.65}
                />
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
    </div>
  );
}
