import { cx } from '../lib/cx';

export interface SpinnerProps {
  /** Diameter in px. Defaults to 20. */
  size?: number;
  /** Accessible name. Defaults to "Loading". Pass an empty string for a decorative spinner. */
  label?: string;
  className?: string;
}

/** A small spinning ring in the current text color. */
export function Spinner({ size = 20, label = 'Loading', className }: SpinnerProps) {
  return (
    <span
      className={cx('spinner', className)}
      style={{ width: size, height: size }}
      role={label ? 'status' : undefined}
      aria-label={label || undefined}
      aria-hidden={label ? undefined : true}
    />
  );
}

export interface ListSkeletonProps {
  id?: string;
  /** Number of placeholder rows. Defaults to 5. */
  rows?: number;
}

const ROW_WIDTHS = ['62%', '44%', '71%', '38%', '55%', '48%'];

/** Placeholder card of shimmering rows, shown while the first load is running. */
export function ListSkeleton({ id, rows = 5 }: ListSkeletonProps) {
  return (
    <div id={id} className="card skeleton-list" role="status" aria-label="Loading" aria-busy="true">
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="row skeleton-row" aria-hidden="true">
          <span className="skeleton skeleton-box" />
          <span className="skeleton skeleton-line" style={{ width: ROW_WIDTHS[index % ROW_WIDTHS.length] }} />
          <span className="skeleton skeleton-pill" />
        </div>
      ))}
    </div>
  );
}
