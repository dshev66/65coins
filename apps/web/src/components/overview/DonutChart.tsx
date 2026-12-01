export interface DonutSlice {
  id: string;
  color: string;
  amount: number;
  label: string;
}

interface DonutChartProps {
  slices: DonutSlice[];
  centerLabel?: string;
  centerValue?: string;
}

const SIZE = 180;
const STROKE = 28;
const R = (SIZE - STROKE) / 2;
const C = 2 * Math.PI * R;

export function DonutChart({ slices, centerLabel, centerValue }: DonutChartProps) {
  const total = slices.reduce((sum, s) => sum + s.amount, 0);
  if (total <= 0 || slices.length === 0) return null;

  let offset = 0;
  const arcs = slices.map((slice) => {
    const len = (slice.amount / total) * C;
    const arc = {
      ...slice,
      dash: `${len} ${C - len}`,
      offset: -offset,
    };
    offset += len;
    return arc;
  });

  return (
    <div className="donut" role="img" aria-label={centerLabel}>
      <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="donut__svg" aria-hidden>
        <g transform={`rotate(-90 ${SIZE / 2} ${SIZE / 2})`}>
          {arcs.map((arc) => (
            <circle
              key={arc.id}
              cx={SIZE / 2}
              cy={SIZE / 2}
              r={R}
              fill="none"
              stroke={arc.color}
              strokeWidth={STROKE}
              strokeDasharray={arc.dash}
              strokeDashoffset={arc.offset}
              strokeLinecap="butt"
            >
              <title>{`${arc.label}: ${arc.amount}`}</title>
            </circle>
          ))}
        </g>
      </svg>
      <div className="donut__center">
        {centerLabel && <span className="donut__center-label">{centerLabel}</span>}
        {centerValue && <span className="donut__center-value">{centerValue}</span>}
      </div>
    </div>
  );
}
