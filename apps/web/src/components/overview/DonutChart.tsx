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
  /** Outer diameter in px (default 180). */
  size?: number;
  /** Ring thickness in px (scales down slightly for smaller donuts). */
  stroke?: number;
}

export function DonutChart({
  slices,
  centerLabel,
  centerValue,
  size = 180,
  stroke,
}: DonutChartProps) {
  const total = slices.reduce((sum, s) => sum + s.amount, 0);
  if (total <= 0 || slices.length === 0) return null;

  const strokeWidth = stroke ?? Math.max(16, Math.round(size * (28 / 180)));
  const r = (size - strokeWidth) / 2;
  const c = 2 * Math.PI * r;

  let offset = 0;
  const arcs = slices.map((slice) => {
    const len = (slice.amount / total) * c;
    const arc = {
      ...slice,
      dash: `${len} ${c - len}`,
      offset: -offset,
    };
    offset += len;
    return arc;
  });

  return (
    <div
      className="donut"
      role="img"
      aria-label={centerLabel}
      style={{ width: size, height: size }}
    >
      <svg viewBox={`0 0 ${size} ${size}`} className="donut__svg" aria-hidden>
        <g transform={`rotate(-90 ${size / 2} ${size / 2})`}>
          {arcs.map((arc) => (
            <circle
              key={arc.id}
              cx={size / 2}
              cy={size / 2}
              r={r}
              fill="none"
              stroke={arc.color}
              strokeWidth={strokeWidth}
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
        {centerLabel && (
          <span className="donut__center-label">{centerLabel}</span>
        )}
        {centerValue && (
          <span className="donut__center-value">{centerValue}</span>
        )}
      </div>
    </div>
  );
}
