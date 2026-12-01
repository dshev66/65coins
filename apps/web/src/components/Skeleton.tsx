type ListProps = {
  rows?: number;
};

type GridProps = {
  cells?: number;
};

type DayGroupsProps = {
  groups?: number;
  rowsPerGroup?: number;
};

export function SkeletonBone({ className = "" }: { className?: string }) {
  return <span className={`skeleton-bone ${className}`.trim()} aria-hidden />;
}

/** Account / settings-style rows. */
export function ListSkeleton({ rows = 5 }: ListProps) {
  return (
    <ul className="list skeleton-list" aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }, (_, i) => (
        <li key={i} className="list-item skeleton-list__row">
          <div className="skeleton-list__main">
            <SkeletonBone className="skeleton-bone--title" />
            <SkeletonBone className="skeleton-bone--meta" />
          </div>
          <SkeletonBone className="skeleton-bone--amount" />
        </li>
      ))}
    </ul>
  );
}

/** Category / icon picker grid. */
export function CategoryGridSkeleton({ cells = 8 }: GridProps) {
  return (
    <div
      className="category-grid skeleton-category-grid"
      aria-busy="true"
      aria-label="Loading"
    >
      {Array.from({ length: cells }, (_, i) => (
        <div key={i} className="category-grid__item skeleton-category-grid__item">
          <SkeletonBone className="skeleton-bone--icon" />
          <SkeletonBone className="skeleton-bone--caption" />
        </div>
      ))}
    </div>
  );
}

/** Transactions day groups. */
export function TransactionListSkeleton({
  groups = 2,
  rowsPerGroup = 3,
}: DayGroupsProps) {
  return (
    <div aria-busy="true" aria-label="Loading">
      {Array.from({ length: groups }, (_, g) => (
        <div key={g} className="day-group skeleton-day-group">
          <div className="day-group__header skeleton-day-group__header">
            <SkeletonBone className="skeleton-bone--title" />
            <SkeletonBone className="skeleton-bone--amount" />
          </div>
          <ul className="list">
            {Array.from({ length: rowsPerGroup }, (_, r) => (
              <li key={r} className="list-item skeleton-list__row">
                <div className="skeleton-list__main">
                  <SkeletonBone className="skeleton-bone--title" />
                  <SkeletonBone className="skeleton-bone--meta" />
                </div>
                <SkeletonBone className="skeleton-bone--amount" />
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

/** Overview donut + rows. */
export function OverviewSkeleton() {
  return (
    <div className="skeleton-overview" aria-busy="true" aria-label="Loading">
      <SkeletonBone className="skeleton-bone--balance" />
      <div className="skeleton-overview__segmented">
        <SkeletonBone className="skeleton-bone--segment" />
        <SkeletonBone className="skeleton-bone--segment" />
      </div>
      <SkeletonBone className="skeleton-bone--donut" />
      <ListSkeleton rows={4} />
    </div>
  );
}
