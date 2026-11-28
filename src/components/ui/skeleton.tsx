/** A placeholder shape while something loads. The region around it says what is loading. */
export function Skeleton({ shape = 'line' }: { shape?: 'line' | 'message' }) {
  return <span className="skeleton" data-shape={shape} aria-hidden="true" />
}
